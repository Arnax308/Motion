// Keeps Motion running in the Windows tray when its window is closed, and can start it with
// Windows (in the tray, out of the way). Both are switches in Settings › Window.
const { app, Tray, Menu, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');

const DEFAULTS = { tray: true, startup: false, trayHinted: false };
const HIDDEN_ARG = '--hidden';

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

// The portable exe unpacks itself to a temp folder each run: start the exe you downloaded instead
function loginItem() {
  return { path: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath, args: [HIDDEN_ARG] };
}

// Whether this launch should stay in the tray: Windows started it and the tray is on
function startHidden() {
  return process.argv.includes(HIDDEN_ARG) && readPrefs().tray;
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
    const image = nativeImage.createFromPath(iconPath).resize({ width: 32, height: 32, quality: 'best' });
    tray = new Tray(image);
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
    return { tray: !!prefs.tray, startup, canStartup: app.isPackaged };
  }

  // Closing the window hides it while the tray is on; quitting from the tray (or an update) really quits
  function watch(win) {
    win.on('close', e => {
      if (quitting || !prefs.tray) return;
      e.preventDefault();
      win.hide();
      if (!prefs.trayHinted && tray) {
        tray.displayBalloon({
          title: 'Motion is still running',
          content: 'It’s in the tray, keeping sync and auto-miss going. Right-click the icon to quit, or turn this off in Settings.',
          iconType: 'info'
        });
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
