const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getState: (filters) => ipcRenderer.invoke('app:get-state', filters),
  importJson: (options) => ipcRenderer.invoke('app:import-json', options),
  selectDataset: (datasetId) => ipcRenderer.invoke('app:select-dataset', datasetId),
  clearAllData: () => ipcRenderer.invoke('app:clear-all-data'),
  updateCompany: (payload) => ipcRenderer.invoke('app:update-company', payload),
  deleteCompany: (id) => ipcRenderer.invoke('app:delete-company', id),
  openWebsite: (website) => ipcRenderer.invoke('app:open-website', website),
  exportBackup: () => ipcRenderer.invoke('app:export-backup')
});
