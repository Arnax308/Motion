const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  // 'win32' or 'darwin': Settings words the tray and startup switches for the system
  platform: process.platform,
  loadData: () => ipcRenderer.invoke('data:load'),
  saveData: (data) => ipcRenderer.invoke('data:save', data),
  setTheme: (mode) => ipcRenderer.invoke('theme:set', mode),
  netFetch: (url, init) => ipcRenderer.invoke('net:fetch', url, init),
  recallStatus: () => ipcRenderer.invoke('recall:status'),
  openExternal: (url) => ipcRenderer.invoke('shell:open', url),
  valtrRotation: () => ipcRenderer.invoke('valtr:rotation'),
  windowPrefs: {
    get: () => ipcRenderer.invoke('window-prefs:get'),
    set: (patch) => ipcRenderer.invoke('window-prefs:set', patch)
  },
  onQuickAdd: (cb) => ipcRenderer.on('app:quick-add', () => cb()),
  updates: {
    status: () => ipcRenderer.invoke('update:status'),
    check: () => ipcRenderer.invoke('update:check'),
    install: () => ipcRenderer.invoke('update:install'),
    onStatus: (cb) => ipcRenderer.on('update:status', (event, status) => cb(status))
  },
  classroom: {
    status: () => ipcRenderer.invoke('classroom:status'),
    pickClient: () => ipcRenderer.invoke('classroom:pick-client'),
    signIn: () => ipcRenderer.invoke('classroom:sign-in'),
    signOut: () => ipcRenderer.invoke('classroom:sign-out'),
    snapshot: () => ipcRenderer.invoke('classroom:snapshot')
  }
});
