const { app, BrowserWindow, ipcMain, nativeTheme, shell, dialog } = require('electron');
const fs = require('fs');
const path = require('path');
const dataFile = require('./data-file');
const connections = require('./connections');
const updater = require('./updater');
const tray = require('./tray');

let mainWindow;
let trayCtl = null;
const SYNC_HOSTS = ['firestore.googleapis.com', 'identitytoolkit.googleapis.com', 'securetoken.googleapis.com'];
// Recall (the DSA revision app) runs on this machine; Motion only ever reads its daily status.
// RECALL_URL can point at another port, but only on this machine.
const RECALL_STATUS_URL = (() => {
  const fallback = 'http://127.0.0.1:8000/api/motion';
  try {
    const u = new URL('/api/motion', process.env.RECALL_URL || fallback);
    return ['127.0.0.1', 'localhost'].includes(u.hostname) && u.protocol === 'http:' ? u.href : fallback;
  } catch (e) {
    return fallback;
  }
})();

// The GitHub pages of the apps Motion connects to (Settings › Connections links to them)
const PROJECT_PAGES = new Set(['/Arnax308/Cipher', '/Arnax308/Recall', '/Arnax308/Motion']);

// Pages Motion may show in your browser: Recall's own pages (on this machine, at its usual port
// or RECALL_URL's), Google Classroom, and the project pages above. Nothing else is opened.
function isOpenable(raw) {
  let u;
  try { u = new URL(raw); } catch (e) { return false; }
  if (u.username || u.password) return false;
  if (u.protocol === 'https:' && u.hostname === 'classroom.google.com' && !u.port) return true;
  if (u.protocol === 'https:' && u.hostname === 'github.com' && !u.port && !u.search && PROJECT_PAGES.has(u.pathname.replace(/\/$/, ''))) return true;
  // Motion's own releases: where the portable app sends you for a new version
  if (u.protocol === 'https:' && u.hostname === 'github.com' && !u.port && !u.search && u.pathname.startsWith('/Arnax308/Motion/releases/')) return true;
  const recallPorts = new Set(['8000', new URL(RECALL_STATUS_URL).port || '80']);
  return u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname) && recallPorts.has(u.port || '80');
}

// For test runs: a separate profile (local storage, Classroom sign-in) and no sync, so a
// throwaway MOTION_DATA_FILE never reaches your phone
if (process.env.MOTION_USER_DATA) app.setPath('userData', path.resolve(process.env.MOTION_USER_DATA));
const NO_SYNC = process.env.MOTION_NO_SYNC === '1';

// Packaged builds can't write inside the app archive, so they keep data in the user profile
const DATA_FILE = process.env.MOTION_DATA_FILE
  ? path.resolve(process.env.MOTION_DATA_FILE)
  : app.isPackaged
    ? path.join(app.getPath('userData'), 'data.json')
    : path.resolve(__dirname, 'data.json');
console.log('Using Motion database file at:', DATA_FILE);

// First run of the installed app: its data lives in the user profile, so offer to copy in the
// data.json you used before. The chosen file is only read, never changed.
async function offerImport() {
  if (!app.isPackaged || process.env.MOTION_DATA_FILE || fs.existsSync(DATA_FILE)) return;
  const { response } = await dialog.showMessageBox({
    type: 'question', buttons: ['Choose data.json…', 'Start fresh'], defaultId: 0, cancelId: 1,
    title: 'Welcome to Motion', message: 'Bring your Motion data over?',
    detail: 'If you used Motion before, pick its data.json (in the folder you ran it from) to carry over your tasks, points and history. It is copied; the original stays as it is.'
  });
  if (response !== 0) return;
  const pick = await dialog.showOpenDialog({ title: 'Choose your Motion data.json', filters: [{ name: 'Motion data', extensions: ['json'] }], properties: ['openFile'] });
  if (pick.canceled || !pick.filePaths[0]) return;
  try {
    const data = JSON.parse(fs.readFileSync(pick.filePaths[0], 'utf8'));
    if (!data || typeof data !== 'object' || !Array.isArray(data.active_tasks)) throw new Error('This doesn\u2019t look like a Motion data file.');
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    fs.copyFileSync(pick.filePaths[0], DATA_FILE);
  } catch (err) {
    dialog.showErrorBox('Could not bring the data over', `${err.message}\n\nMotion will start fresh; you can quit and try again.`);
  }
}

function themeBackground() {
  return nativeTheme.shouldUseDarkColors ? '#0B0B0F' : '#F7F7F9';
}

function createWindow(opts) {
  mainWindow = new BrowserWindow({
    show: !(opts && opts.hidden),
    width: 1320,
    height: 880,
    minWidth: 900,
    minHeight: 640,
    backgroundColor: themeBackground(),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true
    }
  });

  // The app is a single local page: never open new windows or navigate away
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', e => e.preventDefault());

  mainWindow.loadFile('index.html', NO_SYNC ? { search: 'nosync' } : undefined);
  if (trayCtl) trayCtl.watch(mainWindow);
}

// Two running copies would overwrite each other's saves
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // Opening Motion again brings back the running copy, also from the tray
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(async () => {
    // If an unreadable file couldn't be set aside, saving would destroy it, so block saves
    let saveBlockedReason = null;

    ipcMain.handle('data:load', () => {
      const result = dataFile.load(DATA_FILE);
      if (result.status === 'recovered' || result.status === 'corrupt') console.error('data.json could not be read:', result);
      if (result.unsafe) saveBlockedReason = `Saving is paused to protect ${DATA_FILE}: ${result.error}`;
      return result;
    });
    ipcMain.handle('data:save', (event, data) => {
      if (saveBlockedReason) return { success: false, error: saveBlockedReason };
      const result = dataFile.save(DATA_FILE, data);
      if (!result.success) console.error('Error saving data.json:', result.error);
      return result;
    });
    // Sync requests go through here: the page's file:// origin isn't reliably accepted by
    // Google's CORS checks. Only Firebase's REST hosts are allowed.
    ipcMain.handle('net:fetch', async (event, url, init) => {
      const host = new URL(url).hostname;
      if (new URL(url).protocol !== 'https:' || !SYNC_HOSTS.includes(host)) throw new Error(`Blocked request to ${host}`);
      const res = await fetch(url, { method: init.method, headers: init.headers, body: init.body });
      return { ok: res.ok, status: res.status, text: await res.text() };
    });
    // Today's DSA revision from Recall, or null when Recall isn't running. Fixed URL: the page can't
    // point this anywhere else.
    ipcMain.handle('recall:status', async () => {
      try {
        const res = await fetch(RECALL_STATUS_URL, { signal: AbortSignal.timeout(4000) });
        return res.ok ? await res.json() : null;
      } catch (e) {
        return null;
      }
    });
    // A task's Open action. The window itself still never navigates away (see createWindow).
    ipcMain.handle('shell:open', async (event, url) => {
      if (typeof url !== 'string' || !isOpenable(url)) return false;
      await shell.openExternal(url);
      return true;
    });
    // Valtr's password rotation dates and Google Classroom (see connections.js)
    connections.register(ipcMain, () => mainWindow);
    // New versions from GitHub releases (see updater.js)
    updater.register(ipcMain, () => mainWindow);
    ipcMain.handle('theme:set', (event, mode) => {
      nativeTheme.themeSource = ['light', 'dark'].includes(mode) ? mode : 'system';
      if (mainWindow) mainWindow.setBackgroundColor(themeBackground());
    });

    // The tray icon and starting with Windows (see tray.js)
    trayCtl = tray.register(ipcMain, { getWindow: () => mainWindow, iconPath: path.join(__dirname, 'build', 'icon.png') });

    const hidden = tray.startHidden();
    if (!hidden) await offerImport();
    createWindow({ hidden });

    // Clicking Motion in a Mac's Dock brings the window back, also when it's hidden in the menu bar
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
      else if (mainWindow) { mainWindow.show(); mainWindow.focus(); }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
