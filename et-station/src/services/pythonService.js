/**
 * Python Service - Wrapper for Electron IPC calls to Python tools
 */

const TOOLS = {
  FILES_LIST: 'files_list',
  NET_FOLDER: 'net_folder',
};

const DEFAULT_TIMEOUT = 300000; // 5 minutes

/**
 * Execute a Python tool with arguments
 * @param {string} tool - Tool identifier
 * @param {string[]} args - Command line arguments
 * @param {object} options - Execution options
 * @returns {Promise<object>} Execution result
 */
export async function executeTool(tool, args = [], options = {}) {
  if (!window.electronAPI) {
    throw new Error('Electron API not available');
  }

  const { timeout = DEFAULT_TIMEOUT, ...rest } = options;

  return window.electronAPI.executePython(tool, args, {
    timeout,
    ...rest,
  });
}

/**
 * Cancel a running Python process
 * @param {string} processId - Process ID to cancel
 */
export async function cancelProcess(processId) {
  if (!window.electronAPI) {
    throw new Error('Electron API not available');
  }

  return window.electronAPI.cancelPython(processId);
}

/**
 * Execute Files List tool
 * @param {object} config - Tool configuration
 * @returns {Promise<object>} Execution result
 */
export async function executeFilesList(config) {
  const args = [];

  // Required: source path
  if (config.sourcePath) {
    args.push(config.sourcePath);
  } else {
    throw new Error('Source path is required');
  }

  // Output format
  if (config.outputFormat) {
    args.push('--format', config.outputFormat);
  }

  // Output path
  if (config.outputPath) {
    args.push('--output', config.outputPath);
  }

  // Recursive
  if (config.recursive) {
    args.push('--recursive');
  }

  // Include hidden
  if (config.includeHidden) {
    args.push('--include-hidden');
  }

  // File pattern
  if (config.filePattern && config.filePattern !== '*') {
    args.push('--pattern', config.filePattern);
  }

  return executeTool(TOOLS.FILES_LIST, args, config.options);
}

/**
 * Execute Net Folder tool
 * @param {object} config - Tool configuration
 * @returns {Promise<object>} Execution result
 */
export async function executeNetFolder(config) {
  const args = [];

  // Test connection mode
  if (config.testConnection) {
    args.push('--test');
    if (config.uncPath) {
      args.push(config.uncPath);
    }
  }

  // List mappings
  if (config.listMappings) {
    args.push('--list');
  }

  // Add mapping
  if (config.addMapping) {
    args.push('--add');
    args.push('--name', config.name);
    args.push('--unc', config.uncPath);
    args.push('--local', config.localPath);
  }

  // Remove mapping
  if (config.removeMapping) {
    args.push('--remove', config.mappingId);
  }

  return executeTool(TOOLS.NET_FOLDER, args, config.options);
}

/**
 * Subscribe to Python output events
 * @param {function} callback - Callback function for output data
 * @returns {function} Unsubscribe function
 */
export function onPythonOutput(callback) {
  if (!window.electronAPI) {
    console.warn('Electron API not available');
    return () => {};
  }

  return window.electronAPI.onPythonOutput(callback);
}

/**
 * Subscribe to Python error events
 * @param {function} callback - Callback function for error data
 * @returns {function} Unsubscribe function
 */
export function onPythonError(callback) {
  if (!window.electronAPI) {
    console.warn('Electron API not available');
    return () => {};
  }

  return window.electronAPI.onPythonError(callback);
}

/**
 * Subscribe to Python exit events
 * @param {function} callback - Callback function for exit data
 * @returns {function} Unsubscribe function
 */
export function onPythonExit(callback) {
  if (!window.electronAPI) {
    console.warn('Electron API not available');
    return () => {};
  }

  return window.electronAPI.onPythonExit(callback);
}

export default {
  TOOLS,
  executeTool,
  cancelProcess,
  executeFilesList,
  executeNetFolder,
  onPythonOutput,
  onPythonError,
  onPythonExit,
};
