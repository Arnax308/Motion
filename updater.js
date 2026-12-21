// Keeps the laptop app up to date from Motion's GitHub releases.
// Installed copies download a new version in the background and install it on restart (or the
// next time Motion closes). The portable exe can't update itself, so it only says that a new
// version is out and links to it. So does the Mac app: without an Apple Developer certificate,
// macOS doesn't let an app replace itself, so it links to the new .dmg for your Mac's chip.
// Copies run from source (npm start) never check.
const { app, net } = require('electron');
const core = require('./js/update-core');

const FIRST_CHECK_MS = 15 * 1000;
const CHECK_EVERY_MS = 4 * 60 * 60 * 1000;

function register(ipcMain, getWindow) {
  const portable = !!process.env.PORTABLE_EXECUTABLE_DIR;
  const mac = process.platform === 'darwin';
  // These two only say a new version is out and link to it
  const linkOnly = portable || mac;
  let status = { state: app.isPackaged ? 'idle' : 'dev', current: app.getVersion(), portable, mac };
  let autoUpdater = null;

  const send = next => {
    status = Object.assign({ current: app.getVersion(), portable, mac }, next);
    const win = getWindow();
    if (win && !win.isDestroyed()) win.webContents.send('update:status', status);
  };

  // The download for this copy: the portable exe, or the .dmg for this Mac's chip
  function downloadFor(rel) {
    if (mac) return (process.arch === 'arm64' ? rel.macArm : rel.macIntel) || rel.page;
    return rel.portable || rel.page;
  }

  async function checkForLink() {
    send({ state: 'checking' });
    try {
      const res = await net.fetch(core.LATEST_API, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Motion-app' } });
      if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
      const rel = core.readRelease(await res.json());
      if (rel && core.compareVersions(rel.version, app.getVersion()) > 0) {
        send({ state: 'available', version: rel.version, url: downloadFor(rel), page: rel.page });
      } else send({ state: 'none' });
    } catch (e) {
      send({ state: 'error', message: 'Couldn’t reach GitHub to check for updates.' });
    }
  }

  function setUpInstaller() {
    autoUpdater = require('electron-updater').autoUpdater;
    autoUpdater.logger = null;
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    // For testing an update end to end: MOTION_UPDATE_URL points at a folder holding a latest.yml
    // and the installer it names, in place of GitHub
    const testUrl = process.env.MOTION_UPDATE_URL;
    if (testUrl && /^https?:\/\//.test(testUrl)) autoUpdater.setFeedURL({ provider: 'generic', url: testUrl });
    autoUpdater.on('checking-for-update', () => { if (status.state !== 'ready') send({ state: 'checking' }); });
    autoUpdater.on('update-not-available', () => send({ state: 'none' }));
    autoUpdater.on('update-available', info => send({ state: 'downloading', version: info.version, percent: 0 }));
    autoUpdater.on('download-progress', p => send({ state: 'downloading', version: status.version, percent: Math.round(p.percent || 0) }));
    autoUpdater.on('update-downloaded', info => send({ state: 'ready', version: info.version }));
    autoUpdater.on('error', () => {
      if (status.state !== 'ready') send({ state: 'error', message: 'Couldn’t check for updates. Motion will try again later.' });
    });
  }

  function check() {
    if (!app.isPackaged || status.state === 'ready' || status.state === 'downloading') return status;
    if (linkOnly) checkForLink();
    else autoUpdater.checkForUpdates().catch(() => {});
    return status;
  }

  ipcMain.handle('update:status', () => status);
  ipcMain.handle('update:check', () => check());
  ipcMain.handle('update:install', () => {
    if (status.state === 'ready' && autoUpdater) setImmediate(() => autoUpdater.quitAndInstall(true, true));
    return status.state === 'ready';
  });

  if (!app.isPackaged) return;
  if (!linkOnly) setUpInstaller();
  setTimeout(check, FIRST_CHECK_MS);
  setInterval(check, CHECK_EVERY_MS);
}

module.exports = { register };
