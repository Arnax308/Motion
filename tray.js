// Keeps Motion running in the Windows tray (the menu bar on a Mac) when its window is closed,
// and can start it when you sign in (in the tray, out of the way). Both are switches in
// Settings › Window.
const { app, Tray, Menu, nativeImage, Notification } = require('electron');
const fs = require('fs');
const path = require('path');

const DEFAULTS = { tray: true, startup: false, trayHinted: false };
const HIDDEN_ARG = '--hidden';
const MAC = process.platform === 'darwin';

function prefsFile() {
  return path.join(app.getPath('userData'), 'window-prefs.json');
}

function readPrefs() {
  try { return Object.assign({}, DEFAULTS, JSON.parse(fs.readFileSync(prefsFile(), 'utf8'))); } catch (e) { return Object.assign({}, DEFAULTS); }
}

function writePrefs(prefs) {
  try {
    fs.mkdirSync(path.dirname(prefsFile()), { recursive: true });
    fs.writeFileSync(prefsFile(), JSON.stringify(prefs, null, 2));
  } catch (e) { /* the choice just isn't remembered */ }
}

// The portable exe unpacks itself to a temp folder each run: start the exe you downloaded instead.
// macOS starts the app itself and takes no arguments.
function loginItem() {
  if (MAC) return {};
  return { path: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath, args: [HIDDEN_ARG] };
}

// Whether this launch should stay in the tray: it was started at sign-in and the tray is on
function startHidden() {
  let atLogin = process.argv.includes(HIDDEN_ARG);
  if (MAC && !atLogin) {
    try { atLogin = !!app.getLoginItemSettings().wasOpenedAtLogin; } catch (e) { /* older macOS answer */ }
  }
  return atLogin && readPrefs().tray;
}

// The tray icon: Motion's icon, small. A Mac's menu bar needs it at 18 points, with a sharper
// copy for Retina screens.
function trayImage(iconPath) {
  const icon = nativeImage.createFromPath(iconPath);
  if (!MAC) return icon.resize({ width: 32, height: 32, quality: 'best' });
  const image = nativeImage.createEmpty();
  image.addRepresentation({ scaleFactor: 1, buffer: icon.resize({ width: 18, height: 18, quality: 'best' }).toPNG() });
  image.addRepresentation({ scaleFactor: 2, buffer: icon.resize({ width: 36, height: 36, quality: 'best' }).toPNG() });
  return image;
}

function register(ipcMain, opts) {
  const { getWindow, iconPath } = opts;
  let prefs = readPrefs();
  let tray = null;
  let quitting = false;

  const show = () => {
    const win = getWindow();
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  };

  function buildTray() {
    if (tray) return;
    tray = new Tray(trayImage(iconPath));
    tray.setToolTip('Motion');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Open Motion', click: show },
      {
        label: 'Add a task', click: () => {
          show();
          const win = getWindow();
          if (win) win.webContents.send('app:quick-add');
        }
      },
      { type: 'separator' },
      { label: 'Quit Motion', click: () => { quitting = true; app.quit(); } }
    ]));
    tray.on('click', show);
  }

  function dropTray() {
    if (tray) { tray.destroy(); tray = null; }
  }

  function applyStartup() {
    if (!app.isPackaged) return; // a copy run from source would register electron.exe
    app.setLoginItemSettings(Object.assign({ openAtLogin: !!prefs.startup }, loginItem()));
  }

  function state() {
    const startup = app.isPackaged ? app.getLoginItemSettings(loginItem()).openAtLogin : false;
    return { tray: !!prefs.tray, startup, canStartup: app.isPackaged, mac: MAC };
  }

  // Closing the window hides it while the tray is on; quitting from the tray (or an update) really quits
  function watch(win) {
    win.on('close', e => {
      if (quitting || !prefs.tray) return;
      e.preventDefault();
      win.hide();
      if (!prefs.trayHinted && tray) {
        const title = 'Motion is still running';
        if (MAC) {
          if (Notification.isSupported()) new Notification({ title, body: 'It’s in the menu bar, keeping sync and auto-miss going. Quit from its icon, or turn this off in Settings.' }).show();
        } else {
          tray.displayBalloon({ title, content: 'It’s in the tray, keeping sync and auto-miss going. Right-click the icon to quit, or turn this off in Settings.', iconType: 'info' });
        }
        prefs.trayHinted = true;
        writePrefs(prefs);
      }
    });
  }

  app.on('before-quit', () => { quitting = true; });

  ipcMain.handle('window-prefs:get', () => state());
  ipcMain.handle('window-prefs:set', (event, patch) => {
    if (patch && typeof patch.tray === 'boolean') prefs.tray = patch.tray;
    if (patch && typeof patch.startup === 'boolean') prefs.startup = patch.startup;
    writePrefs(prefs);
    if (prefs.tray) buildTray(); else dropTray();
    applyStartup();
    return state();
  });

  if (prefs.tray) buildTray();
  // Keep Windows' entry pointing at this copy (the install folder can move after an update)
  if (prefs.startup) applyStartup();

  return { watch, show };
}

module.exports = { register, startHidden };
