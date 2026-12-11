const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  loadData: () => ipcRenderer.invoke('data:load'),
  saveData: (data) => ipcRenderer.invoke('data:save', data),
  setTheme: (mode) => ipcRenderer.invoke('theme:set', mode),
  netFetch: (url, init) => ipcRenderer.invoke('net:fetch', url, init),
  recallStatus: () => ipcRenderer.invoke('recall:status'),
  openExternal: (url) => ipcRenderer.invoke('shell:open', url),
  valtrRotation: () => ipcRenderer.invoke('valtr:rotation'),
  classroom: {
    status: () => ipcRenderer.invoke('classroom:status'),
    pickClient: () => ipcRenderer.invoke('classroom:pick-client'),
    signIn: () => ipcRenderer.invoke('classroom:sign-in'),
    signOut: () => ipcRenderer.invoke('classroom:sign-out'),
    snapshot: () => ipcRenderer.invoke('classroom:snapshot')
  }
});
