const { contextBridge, ipcRenderer } = require('electron');

// Expose protected methods to the renderer process
contextBridge.exposeInMainWorld('electronAPI', {
  // Python execution
  executePython: (tool, args, options) =>
    ipcRenderer.invoke('python:execute', tool, args, options),

  onPythonOutput: (callback) => {
    const subscription = (_event, data) => callback(data);
    ipcRenderer.on('python:output', subscription);
    return () => ipcRenderer.removeListener('python:output', subscription);
  },

  onPythonError: (callback) => {
    const subscription = (_event, data) => callback(data);
    ipcRenderer.on('python:error', subscription);
    return () => ipcRenderer.removeListener('python:error', subscription);
  },

  onPythonExit: (callback) => {
    const subscription = (_event, data) => callback(data);
    ipcRenderer.on('python:exit', subscription);
    return () => ipcRenderer.removeListener('python:exit', subscription);
  },

  cancelPython: (processId) => ipcRenderer.invoke('python:cancel', processId),

  // Configuration
  saveConfig: async (name, config) => {
    const result = await ipcRenderer.invoke('config:save', name, config);
    if (!result.success) {
      throw new Error(result.error || 'Failed to save config');
    }
    return result;
  },
  loadConfig: async (name) => {
    const result = await ipcRenderer.invoke('config:load', name);
    if (!result.success) {
      throw new Error(result.error || 'Failed to load config');
    }
    return result.config;
  },
  listConfigs: async () => {
    const result = await ipcRenderer.invoke('config:list');
    if (!result.success) {
      throw new Error(result.error || 'Failed to list configs');
    }
    return result.configs;
  },
  deleteConfig: async (name) => {
    const result = await ipcRenderer.invoke('config:delete', name);
    if (!result.success) {
      throw new Error(result.error || 'Failed to delete config');
    }
    return result;
  },

  // Credentials（加密儲存於 userData，僅限本機）
  saveCredential: async (key, payload) => {
    const result = await ipcRenderer.invoke('credential:save', key, payload);
    if (!result.success) {
      throw new Error(result.error || 'Failed to save credential');
    }
    return result;
  },
  loadCredential: async (key) => {
    const result = await ipcRenderer.invoke('credential:load', key);
    if (!result.success) {
      throw new Error(result.error || 'Failed to load credential');
    }
    return result.credential;
  },
  clearCredential: async (key) => {
    const result = await ipcRenderer.invoke('credential:clear', key);
    if (!result.success) {
      throw new Error(result.error || 'Failed to clear credential');
    }
    return result;
  },
  hasCredential: async (key) => {
    const result = await ipcRenderer.invoke('credential:has', key);
    if (!result.success) {
      throw new Error(result.error || 'Failed to check credential');
    }
    return Boolean(result.hasCredential);
  },
  getCredentialStatus: () => ipcRenderer.invoke('credential:status'),

  // History
  addHistory: async (entry) => {
    const result = await ipcRenderer.invoke('history:add', entry);
    if (!result.success) {
      throw new Error(result.error || 'Failed to add history');
    }
    return result;
  },
  getHistory: async (options) => {
    const result = await ipcRenderer.invoke('history:get', options);
    if (!result.success) {
      throw new Error(result.error || 'Failed to get history');
    }
    return { history: result.history, total: result.total };
  },
  clearHistory: async () => {
    const result = await ipcRenderer.invoke('history:clear');
    if (!result.success) {
      throw new Error(result.error || 'Failed to clear history');
    }
    return result;
  },

  // File dialogs
  selectDirectory: async () => {
    const result = await ipcRenderer.invoke('file:selectDirectory');
    return result.success ? result.path : null;
  },
  selectFile: async (options) => {
    const result = await ipcRenderer.invoke('file:selectFile', options);
    return result.success ? result.path : null;
  },
  checkFileExists: (filePath) => ipcRenderer.invoke('file:checkExists', filePath),
  readTextFile: async (filePath) => {
    const result = await ipcRenderer.invoke('file:readText', filePath);
    if (!result.success) {
      throw new Error(result.error || 'Failed to read file');
    }
    return result.content;
  },
  openPath: (folderPath) => ipcRenderer.invoke('file:openPath', folderPath),

  // Window controls
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  maximizeWindow: () => ipcRenderer.invoke('window:maximize'),
  closeWindow: () => ipcRenderer.invoke('window:close'),

  // App info
  getAppVersion: () => ipcRenderer.invoke('app:version'),
  getSystemPaths: () => ipcRenderer.invoke('app:getSystemPaths'),
  getPlatform: () => process.platform,
  getHomePath: () => process.env.USERPROFILE || process.env.HOME || '',

  // 寫入暫存清單檔案（手動輸入模式）
  writeTempFile: async (content) => {
    const result = await ipcRenderer.invoke('file:writeTempChecklist', content);
    return result;
  },

  // Net Folder Mapper config
  loadNetFolderConfig: async () => {
    const result = await ipcRenderer.invoke('netfolder:loadConfig');
    return result;
  },
  saveNetFolderConfig: async (config) => {
    const result = await ipcRenderer.invoke('netfolder:saveConfig', config);
    return result;
  },

  // =============================================
  // Auto Update API
  // =============================================

  // 檢查更新
  checkForUpdate: async () => {
    const result = await ipcRenderer.invoke('update:check');
    return result;
  },

  // 下載更新
  downloadUpdate: async () => {
    const result = await ipcRenderer.invoke('update:download');
    return result;
  },

  // 安裝更新並重啟
  installUpdate: async () => {
    const result = await ipcRenderer.invoke('update:install');
    return result;
  },

  // 取得更新狀態
  getUpdateStatus: async () => {
    const result = await ipcRenderer.invoke('update:getStatus');
    return result;
  },

  // 設定更新模式
  setUpdateMode: async (mode) => {
    const result = await ipcRenderer.invoke('update:setMode', mode);
    return result;
  },

  // 設定 GitLab 伺服器
  setGitLabHost: async (host) => {
    const result = await ipcRenderer.invoke('update:setGitLabHost', host);
    return result;
  },

  // 載入更新設定
  loadUpdateSettings: async () => {
    const result = await ipcRenderer.invoke('update:loadSettings');
    return result;
  },

  // 儲存更新設定
  saveUpdateSettings: async (settings) => {
    const result = await ipcRenderer.invoke('update:saveSettings', settings);
    return result;
  },

  // 監聽更新事件
  onUpdateChecking: (callback) => {
    const subscription = (_event) => callback();
    ipcRenderer.on('update:checking', subscription);
    return () => ipcRenderer.removeListener('update:checking', subscription);
  },

  onUpdateAvailable: (callback) => {
    const subscription = (_event, data) => callback(data);
    ipcRenderer.on('update:available', subscription);
    return () => ipcRenderer.removeListener('update:available', subscription);
  },

  onUpdateNotAvailable: (callback) => {
    const subscription = (_event, data) => callback(data);
    ipcRenderer.on('update:not-available', subscription);
    return () => ipcRenderer.removeListener('update:not-available', subscription);
  },

  onUpdateDownloadProgress: (callback) => {
    const subscription = (_event, data) => callback(data);
    ipcRenderer.on('update:download-progress', subscription);
    return () => ipcRenderer.removeListener('update:download-progress', subscription);
  },

  onUpdateDownloaded: (callback) => {
    const subscription = (_event, data) => callback(data);
    ipcRenderer.on('update:downloaded', subscription);
    return () => ipcRenderer.removeListener('update:downloaded', subscription);
  },

  onUpdateError: (callback) => {
    const subscription = (_event, data) => callback(data);
    ipcRenderer.on('update:error', subscription);
    return () => ipcRenderer.removeListener('update:error', subscription);
  },

  onUpdateDownloadStarted: (callback) => {
    const subscription = (_event) => callback();
    ipcRenderer.on('update:download-started', subscription);
    return () => ipcRenderer.removeListener('update:download-started', subscription);
  },

  // =============================================
  // GitHub Feedback API
  // =============================================
  githubGetLabels: () => ipcRenderer.invoke('github:getLabels'),
  githubSelectImages: () => ipcRenderer.invoke('github:selectImages'),
  githubUploadImage: (filePath, fileName) => ipcRenderer.invoke('github:uploadImage', filePath, fileName),
  githubCreateIssue: (data) => ipcRenderer.invoke('github:createIssue', data),
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),

  // =============================================
  // Quick Launcher & SSH Manager API
  // =============================================
  launcherGetState: () => ipcRenderer.invoke('launcher:getState'),
  launcherReload: () => ipcRenderer.invoke('launcher:reload'),
  launcherAddItem: (categoryName, item) =>
    ipcRenderer.invoke('launcher:addItem', categoryName, item),
  launcherUpdateItem: (oldCategoryName, oldItemName, newCategoryName, newItem, yamlIndex) =>
    ipcRenderer.invoke(
      'launcher:updateItem',
      oldCategoryName,
      oldItemName,
      newCategoryName,
      newItem,
      yamlIndex
    ),
  launcherSetFavorite: (categoryName, itemName, favorite, yamlIndex) =>
    ipcRenderer.invoke('launcher:setFavorite', categoryName, itemName, favorite, yamlIndex),
  launcherRemoveItem: (categoryName, itemName, yamlIndex) =>
    ipcRenderer.invoke('launcher:removeItem', categoryName, itemName, yamlIndex),
  launcherAddCategory: (categoryName) =>
    ipcRenderer.invoke('launcher:addCategory', categoryName),
  launcherRenameCategory: (oldName, newName) =>
    ipcRenderer.invoke('launcher:renameCategory', oldName, newName),
  launcherRemoveCategory: (categoryName, options) =>
    ipcRenderer.invoke('launcher:removeCategory', categoryName, options),
  launcherReorderCategories: (orderedNames) =>
    ipcRenderer.invoke('launcher:reorderCategories', orderedNames),
  launcherUpdateSshSettings: (sshSettings) =>
    ipcRenderer.invoke('launcher:updateSshSettings', sshSettings),
  launcherOpenConfig: () => ipcRenderer.invoke('launcher:openConfig'),
  launcherDetectPath: (targetPath) => ipcRenderer.invoke('launcher:detectPath', targetPath),
  launcherGetIcon: (iconPath) => ipcRenderer.invoke('launcher:getIcon', iconPath),
  launcherPreviewLaunch: (item, values) =>
    ipcRenderer.invoke('launcher:previewLaunch', item, values),
  launcherLaunch: (item, values) => ipcRenderer.invoke('launcher:launch', item, values),
  launcherBrowsePath: (options) => ipcRenderer.invoke('launcher:browsePath', options),
  onLauncherConfigUpdated: (callback) => {
    const subscription = (_event, state) => callback(state);
    ipcRenderer.on('launcher:config-updated', subscription);
    return () => ipcRenderer.removeListener('launcher:config-updated', subscription);
  },
  onLauncherConfigError: (callback) => {
    const subscription = (_event, errInfo) => callback(errInfo);
    ipcRenderer.on('launcher:config-error', subscription);
    return () => ipcRenderer.removeListener('launcher:config-error', subscription);
  },

  // =============================================
  // System Tray API
  // =============================================
  syncTrayState: (state) => ipcRenderer.send('tray:sync-state', state),
  sendTrayAction: (action) => ipcRenderer.send('tray:action', action),
  onTrayMenuState: (callback) => {
    const subscription = (_event, state) => callback(state);
    ipcRenderer.on('tray:menu-state', subscription);
    return () => ipcRenderer.removeListener('tray:menu-state', subscription);
  },
  onTrayToggleOrganizer: (callback) => {
    const subscription = () => callback();
    ipcRenderer.on('tray:toggle-organizer', subscription);
    return () => ipcRenderer.removeListener('tray:toggle-organizer', subscription);
  },
  onTrayCheckUpdate: (callback) => {
    const subscription = () => callback();
    ipcRenderer.on('tray:check-update', subscription);
    return () => ipcRenderer.removeListener('tray:check-update', subscription);
  },

  consumeUpdateSuccessNotice: () => ipcRenderer.invoke('update:consume-success-notice'),
});
