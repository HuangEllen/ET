/**
 * Config Service - Wrapper for Electron IPC calls to configuration management
 */

const CONFIG_KEYS = {
  SETTINGS: 'settings',
  NET_FOLDER_MAPPINGS: 'net-folder-mappings',
  FILES_LIST_PRESETS: 'files-list-presets',
  WINDOW_STATE: 'window-state',
};

/**
 * Load configuration by key
 * @param {string} key - Configuration key
 * @returns {Promise<any>} Configuration value
 */
export async function loadConfig(key) {
  if (!window.electronAPI) {
    throw new Error('Electron API not available');
  }

  return window.electronAPI.loadConfig(key);
}

/**
 * Save configuration
 * @param {string} key - Configuration key
 * @param {any} value - Configuration value
 * @returns {Promise<void>}
 */
export async function saveConfig(key, value) {
  if (!window.electronAPI) {
    throw new Error('Electron API not available');
  }

  return window.electronAPI.saveConfig(key, value);
}

/**
 * List all configuration keys
 * @returns {Promise<string[]>} List of configuration keys
 */
export async function listConfigs() {
  if (!window.electronAPI) {
    throw new Error('Electron API not available');
  }

  return window.electronAPI.listConfigs();
}

/**
 * Delete configuration
 * @param {string} key - Configuration key to delete
 * @returns {Promise<void>}
 */
export async function deleteConfig(key) {
  if (!window.electronAPI) {
    throw new Error('Electron API not available');
  }

  return window.electronAPI.deleteConfig(key);
}

/**
 * Load application settings
 * @returns {Promise<object>} Settings object
 */
export async function loadSettings() {
  return loadConfig(CONFIG_KEYS.SETTINGS);
}

/**
 * Save application settings
 * @param {object} settings - Settings object
 * @returns {Promise<void>}
 */
export async function saveSettings(settings) {
  return saveConfig(CONFIG_KEYS.SETTINGS, settings);
}

/**
 * Load Net Folder mappings
 * @returns {Promise<array>} Array of mappings
 */
export async function loadNetFolderMappings() {
  return loadConfig(CONFIG_KEYS.NET_FOLDER_MAPPINGS);
}

/**
 * Save Net Folder mappings
 * @param {array} mappings - Array of mappings
 * @returns {Promise<void>}
 */
export async function saveNetFolderMappings(mappings) {
  return saveConfig(CONFIG_KEYS.NET_FOLDER_MAPPINGS, mappings);
}

/**
 * Load Files List presets
 * @returns {Promise<array>} Array of presets
 */
export async function loadFilesListPresets() {
  return loadConfig(CONFIG_KEYS.FILES_LIST_PRESETS);
}

/**
 * Save Files List presets
 * @param {array} presets - Array of presets
 * @returns {Promise<void>}
 */
export async function saveFilesListPresets(presets) {
  return saveConfig(CONFIG_KEYS.FILES_LIST_PRESETS, presets);
}

/**
 * Load window state
 * @returns {Promise<object>} Window state object
 */
export async function loadWindowState() {
  return loadConfig(CONFIG_KEYS.WINDOW_STATE);
}

/**
 * Save window state
 * @param {object} state - Window state object
 * @returns {Promise<void>}
 */
export async function saveWindowState(state) {
  return saveConfig(CONFIG_KEYS.WINDOW_STATE, state);
}

export default {
  CONFIG_KEYS,
  loadConfig,
  saveConfig,
  listConfigs,
  deleteConfig,
  loadSettings,
  saveSettings,
  loadNetFolderMappings,
  saveNetFolderMappings,
  loadFilesListPresets,
  saveFilesListPresets,
  loadWindowState,
  saveWindowState,
};
