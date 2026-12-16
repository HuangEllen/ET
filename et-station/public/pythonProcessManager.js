const { EventEmitter } = require('events');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');
const { v4: uuidv4 } = require('uuid');
const { pythonLogger: logger } = require('./logger');

// Try to use node-pty if available, fallback to child_process
// Temporarily disabled node-pty for debugging
let pty = null;
// try {
//   pty = require('node-pty');
// } catch (e) {
//   console.warn('node-pty not available, using child_process fallback');
//   pty = null;
// }
logger.info('Using child_process (node-pty disabled for debugging)');

class PythonProcessManager extends EventEmitter {
  constructor() {
    super();
    this.processes = new Map();
    this.pythonPath = null;
    this.toolsPath = null;
  }

  async initialize() {
    logger.info('PythonProcessManager initializing...');
    try {
      this.pythonPath = await this.detectPythonPath();
      this.toolsPath = this.detectToolsPath();
      logger.info('PythonProcessManager initialized', {
        pythonPath: this.pythonPath,
        toolsPath: this.toolsPath,
      });
    } catch (error) {
      logger.error('PythonProcessManager initialization failed', error.message);
      throw error;
    }
  }

  async detectPythonPath() {
    const commands = process.platform === 'win32'
      ? ['python', 'python3', 'py']
      : ['python3', 'python'];

    for (const cmd of commands) {
      try {
        const result = await this.execCommand(cmd, ['--version']);
        if (result.includes('Python 3')) {
          return cmd;
        }
      } catch (e) {
        continue;
      }
    }
    throw new Error('Python 3 not found. Please install Python 3.x');
  }

  execCommand(cmd, args) {
    return new Promise((resolve, reject) => {
      const proc = spawn(cmd, args);
      let output = '';
      proc.stdout.on('data', (data) => { output += data.toString(); });
      proc.stderr.on('data', (data) => { output += data.toString(); });
      proc.on('close', (code) => {
        if (code === 0) {
          resolve(output);
        } else {
          reject(new Error(`Command failed with code ${code}`));
        }
      });
      proc.on('error', reject);
    });
  }

  detectToolsPath() {
    // Both development and production use the unified python-tools directory
    const isPackaged = process.resourcesPath &&
      !process.resourcesPath.includes('node_modules');

    if (!isPackaged) {
      // Development mode - __dirname is et-station/public
      return path.join(__dirname, '../python-tools');
    }
    return path.join(process.resourcesPath, 'python-tools');
  }

  /**
   * Generate a temporary input file for ellen-files-list tool
   * The tool expects a file with [SOURCE] section containing the parent directory,
   * and [FOLDERS] section containing folder names to search within [SOURCE].
   *
   * When user provides a full path like "D:\Delivery\ProjectA\20260101_Batch":
   * - [SOURCE] = parent directory "D:\Delivery\ProjectA"
   * - [FOLDERS] = folder name "20260101_Batch"
   */
  generateTempInputFile(sourcePath, toolDir) {
    // 安全驗證：檢查路徑格式
    if (!sourcePath || typeof sourcePath !== 'string') {
      throw new Error('Invalid source path: path must be a non-empty string');
    }

    // 規範化路徑
    const normalizedPath = path.normalize(sourcePath);

    // 安全驗證：檢查路徑遍歷嘗試
    if (normalizedPath.includes('..') && !path.isAbsolute(normalizedPath)) {
      logger.warn('Path traversal attempt detected', { sourcePath, normalizedPath });
      throw new Error('Invalid path: path traversal not allowed');
    }

    // 安全驗證：檢查路徑是否存在且是目錄
    if (!fs.existsSync(normalizedPath)) {
      throw new Error(`Path does not exist: ${normalizedPath}`);
    }

    const stats = fs.statSync(normalizedPath);
    if (!stats.isDirectory()) {
      throw new Error(`Path is not a directory: ${normalizedPath}`);
    }

    const tempFile = path.join(toolDir, `_temp_input_${Date.now()}.txt`);

    // Split the path into parent directory (SOURCE) and folder name (FOLDERS)
    const parentDir = path.dirname(normalizedPath);
    const folderName = path.basename(normalizedPath);

    // 安全驗證：檢查 folderName 不包含可能危險的字元
    // 允許：字母、數字、中文、底線、連字號、點、空格
    if (!/^[a-zA-Z0-9_\-.\s\u4e00-\u9fff\u3400-\u4dbf]+$/.test(folderName)) {
      logger.warn('Invalid folder name characters', { folderName });
      throw new Error('Invalid folder name: contains disallowed characters');
    }

    // Create input file content with proper [SOURCE] and [FOLDERS] sections
    const content = `[SOURCE]\n${parentDir}\n\n[FOLDERS]\n${folderName}\n`;

    fs.writeFileSync(tempFile, content, 'utf-8');
    logger.info('Generated temp input file', {
      tempFile,
      exists: fs.existsSync(tempFile),
      contentLength: content.length,
    });

    return tempFile;
  }

  /**
   * Clean up temporary input file
   */
  cleanupTempFile(filePath) {
    try {
      if (filePath && filePath.includes('_temp_input_') && fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        logger.info('Cleaned up temp file', { filePath });
      }
    } catch (error) {
      logger.warn('Failed to cleanup temp file', { filePath, error: error.message });
    }
  }

  /**
   * 驗證參數值是否安全
   * @param {string} value - 參數值
   * @returns {boolean} - 是否安全
   */
  validateArgValue(value) {
    if (typeof value !== 'string') {
      return true; // 非字串類型（如 boolean）直接通過
    }

    // 檢查可能的命令注入字元
    const dangerousPatterns = [
      /[;&|`$]/,           // Shell 特殊字元
      /\$\(/,              // Command substitution
      /`.*`/,              // Backtick execution
      /\|\|/,              // OR operator
      /&&/,                // AND operator
      />\s*\/dev/,         // Redirect to device
      /<\(/,               // Process substitution
    ];

    for (const pattern of dangerousPatterns) {
      if (pattern.test(value)) {
        logger.warn('Dangerous pattern detected in argument', { pattern: pattern.toString() });
        return false;
      }
    }

    return true;
  }

  _getToolConfigs() {
    return {
      'ellen-files-list': {
        dir: 'ellen-files-list',
        script: 'file_inventory_tool.py',
        allowedArgs: ['input', 'output'],
      },
      'ellen-net-folder': {
        dir: 'ellen-net-folder',
        script: 'cli_path_mapper.py',
        allowedArgs: ['mode', 'output', 'copy', 'source', 'project_type', 'config', 'version'],
      },
      'ellen-tree-generator': {
        dir: 'ellen-file-tools',
        script: 'cli_tree_generator.py',
        allowedArgs: ['input', 'output', 'depth', 'exclude'],
      },
      'ellen-file-copy': {
        dir: 'ellen-file-tools',
        script: 'cli_file_copy.py',
        allowedArgs: ['source', 'dest', 'tree_file', 'dry_run'],
      },
      'ellen-folder-create': {
        dir: 'ellen-file-tools',
        script: 'cli_folder_create.py',
        allowedArgs: ['input', 'output', 'base_path', 'dry_run'],
      },
      'ellen-gitlab-diff': {
        dir: 'ellen-gitlab-diff',
        script: 'cli_gitlab_diff.py',
        allowedArgs: ['url', 'username', 'password'],
        // 位置參數 [url, username, token]，index 2 是機密，寫 log 前要遮蔽並改走一次性環境變數
        secretArgIndexes: [2],
        secretArgKeys: ['password'],
        secretEnvVar: 'ET_GITLAB_TOKEN_B64',
      },
      'ellen-source-extract': {
        dir: 'ellen-source-extract',
        script: 'cli_source_extract.py',
        allowedArgs: ['list', 'list_file', 'ref', 'projects', 'username', 'password', 'target', 'host'],
        secretArgKeys: ['password'],
        secretEnvVar: 'ET_GITLAB_TOKEN_B64',
      },
      'ellen-file-organizer': {
        dir: 'ellen-file-organizer',
        script: 'file-organizer.ps1',
        executable: 'powershell',
        allowedArgs: ['MonitorPaths', 'BasePath', 'CheckInterval', 'NamingStyle', 'ExcludeExtensions', 'ExcludeFolders', 'ShowDetailedLog', 'LogFile'],
      },
    };
  }

  /**
   * 蒐集這次呼叫中屬於機密的值（token / 密碼）。
   * 位置參數靠 secretArgIndexes 指定，具名參數靠 key 名稱判斷。
   */
  _collectSecrets(tool, args) {
    const secretKeys = ['password', 'token', 'secret', 'apikey', 'api_key', 'credential'];
    const toolConfig = this._getToolConfigs()[tool];
    const secrets = [];

    if (Array.isArray(args)) {
      (toolConfig?.secretArgIndexes || []).forEach((index) => {
        const value = args[index];
        if (typeof value === 'string' && value) {
          secrets.push(value);
        }
      });
    } else if (args && typeof args === 'object') {
      Object.entries(args).forEach(([key, value]) => {
        if (secretKeys.includes(key.toLowerCase()) && typeof value === 'string' && value) {
          secrets.push(value);
        }
      });
    }
    return secrets;
  }

  /**
   * 把機密值換成 [REDACTED]。用值比對，所以原始 args 與展開後的
   * cmdArgs / finalArgs 都能一併遮掉。
   */
  _redactForLog(value, secrets) {
    if (!secrets.length) {
      return value;
    }
    if (typeof value === 'string') {
      return secrets.includes(value) ? '[REDACTED]' : value;
    }
    if (Array.isArray(value)) {
      return value.map((item) => this._redactForLog(item, secrets));
    }
    if (value && typeof value === 'object') {
      const result = {};
      Object.entries(value).forEach(([key, item]) => {
        result[key] = this._redactForLog(item, secrets);
      });
      return result;
    }
    return value;
  }

  /** 供 IPC 層在寫 log 前遮蔽參數使用 */
  maskArgsForLog(tool, args) {
    return this._redactForLog(args, this._collectSecrets(tool, args));
  }

  buildCommandArgs(tool, args) {
    const toolConfigs = this._getToolConfigs();
    const toolConfig = toolConfigs[tool];
    if (!toolConfig) {
      throw new Error(`Unknown tool: ${tool}`);
    }

    // Both development and production use the flat python-tools directory
    const scriptPath = path.join(this.toolsPath, toolConfig.script);

    // Verify script exists
    logger.debug('Checking script path', { scriptPath, exists: fs.existsSync(scriptPath) });
    if (!fs.existsSync(scriptPath)) {
      logger.error('Script not found', { scriptPath });
      throw new Error(`Script not found: ${scriptPath}`);
    }

    const cmdArgs = [scriptPath];
    const envSecrets = {};
    let tempInputFile = null;

    // Working directory is the unified python-tools folder
    const toolCwd = this.toolsPath;

    // PowerShell tools: args are handled by buildPowerShellArgs in execute()
    if (toolConfig.executable === 'powershell') {
      return { cmdArgs, cwd: toolCwd, tempInputFile, envSecrets };
    }

    // Special handling for ellen-files-list - it needs an input file, not direct directory
    if (tool === 'ellen-files-list' && args && !Array.isArray(args)) {
      const sourcePath = args.input;
      if (sourcePath) {
        // Generate temporary input file in tool directory
        tempInputFile = this.generateTempInputFile(sourcePath, toolCwd);
        cmdArgs.push(tempInputFile);

        // Add output file if specified (with validation)
        if (args.output) {
          const outputPath = String(args.output);
          // 驗證輸出路徑
          if (!this.validateArgValue(outputPath)) {
            throw new Error('Invalid output path: contains disallowed characters');
          }
          // 規範化輸出路徑並檢查路徑遍歷
          const normalizedOutput = path.normalize(outputPath);
          if (normalizedOutput.startsWith('..')) {
            throw new Error('Invalid output path: path traversal not allowed');
          }
          cmdArgs.push(normalizedOutput);
        }
      }
    } else if (args) {
      // Handle other tools normally
      // Handle positional arguments (array) vs named arguments (object)
      if (Array.isArray(args)) {
        // Positional arguments - add directly (with validation)
        const secretIndexes = toolConfig.secretArgIndexes || [];
        args.forEach((arg, index) => {
          if (arg !== null && arg !== undefined) {
            const strArg = String(arg);
            // 驗證參數值
            if (!this.validateArgValue(strArg)) {
              logger.error('Invalid positional argument value', { index });
              throw new Error(`Invalid argument at position ${index}: contains disallowed characters`);
            }
            if (toolConfig.secretEnvVar && secretIndexes.includes(index)) {
              envSecrets[toolConfig.secretEnvVar] = strArg;
            } else {
              cmdArgs.push(strArg);
            }
          }
        });
      } else {
        // Named arguments - convert to --key value format (with whitelist validation)
        const allowedArgs = toolConfig.allowedArgs || [];
        const secretKeys = toolConfig.secretArgKeys || [];

        Object.entries(args).forEach(([key, value]) => {
          // 驗證參數名稱是否在白名單中
          if (allowedArgs.length > 0 && !allowedArgs.includes(key)) {
            logger.warn('Argument not in whitelist, skipping', { tool, key, allowedArgs });
            return; // Skip this argument
          }

          // 驗證參數值
          if (typeof value === 'string' && !this.validateArgValue(value)) {
            logger.error('Invalid argument value', { key });
            throw new Error(`Invalid value for argument '${key}': contains disallowed characters`);
          }

          if (value === true) {
            cmdArgs.push(`--${key}`);
          } else if (value !== false && value !== null && value !== undefined) {
            if (toolConfig.secretEnvVar && secretKeys.includes(key)) {
              envSecrets[toolConfig.secretEnvVar] = String(value);
            } else {
              cmdArgs.push(`--${key}`, String(value));
            }
          }
        });
      }
    }

    const secrets = this._collectSecrets(tool, args);
    logger.info('buildCommandArgs result', {
      tool,
      args: this._redactForLog(args, secrets),
      cmdArgs: this._redactForLog(cmdArgs, secrets),
      tempInputFile,
      toolCwd,
    });

    return { cmdArgs, cwd: toolCwd, tempInputFile, envSecrets };
  }

  /**
   * Build PowerShell arguments for .ps1 scripts
   * Handles array parameters (e.g. -MonitorPaths "path1","path2") and switches
   */
  buildPowerShellArgs(scriptPath, args, allowedArgs) {
    const psArgs = [
      '-NoProfile',
      '-ExecutionPolicy', 'Bypass',
      '-File', scriptPath,
    ];

    if (!args) { return psArgs; }

    if (Array.isArray(args)) {
      args.forEach((arg) => {
        if (arg !== null && arg !== undefined) {
          psArgs.push(String(arg));
        }
      });
    } else {
      Object.entries(args).forEach(([key, value]) => {
        if (allowedArgs.length > 0 && !allowedArgs.includes(key)) {
          logger.warn('PS argument not in whitelist, skipping', { key, allowedArgs });
          return;
        }

        if (value === true) {
          // Switch parameter
          psArgs.push(`-${key}`);
        } else if (Array.isArray(value)) {
          // Array parameter: comma-separated as single arg (PS -File mode)
          psArgs.push(`-${key}`);
          psArgs.push(value.map((v) => String(v)).join(','));
        } else if (value !== false && value !== null && value !== undefined) {
          psArgs.push(`-${key}`);
          psArgs.push(String(value));
        }
      });
    }

    return psArgs;
  }

  async execute(tool, args, options = {}) {
    const processId = uuidv4();
    const { cmdArgs, cwd: toolCwd, tempInputFile, envSecrets } = this.buildCommandArgs(tool, args);
    const workingDir = options.cwd || toolCwd;

    // Determine executable and final args based on tool config
    const toolConfigs = this._getToolConfigs();
    const toolConfig = toolConfigs[tool];
    const isPowerShell = toolConfig && toolConfig.executable === 'powershell';

    let executablePath;
    let finalArgs;

    if (isPowerShell) {
      executablePath = 'powershell.exe';
      // cmdArgs[0] is the script path; rebuild with PS-specific args
      const scriptPath = cmdArgs[0];
      finalArgs = this.buildPowerShellArgs(scriptPath, args, toolConfig.allowedArgs || []);
    } else {
      executablePath = this.pythonPath;
      finalArgs = cmdArgs;
    }

    // Log execution details for debugging（機密參數已遮蔽）
    const execSecrets = this._collectSecrets(tool, args);
    logger.info('Execute starting', {
      tool,
      args: this._redactForLog(args, execSecrets),
      executable: executablePath,
      finalArgs: this._redactForLog(finalArgs, execSecrets),
      workingDir,
      tempInputFile,
    });

    // Verify working directory exists
    if (!fs.existsSync(workingDir)) {
      throw new Error(`Working directory not found: ${workingDir}`);
    }

    let processHandle;

    if (pty) {
      // Use node-pty for better terminal emulation
      try {
        processHandle = pty.spawn(executablePath, finalArgs, {
          name: 'xterm-color',
          cols: 120,
          rows: 30,
          cwd: workingDir,
          env: {
            ...process.env,
            PYTHONUNBUFFERED: '1',
            TERM: 'xterm-256color',
            ...(envSecrets || {}),
          },
        });
      } catch (ptyError) {
        logger.error('node-pty spawn error', { error: ptyError.message, executable: executablePath, script: finalArgs[0], cwd: workingDir });
        throw new Error(`Failed to spawn process: ${ptyError.message} (Executable: ${executablePath}, Script: ${finalArgs[0]}, CWD: ${workingDir})`);
      }

      processHandle.onData((data) => {
        this.handleOutput(processId, data);
      });

      processHandle.onExit(({ exitCode }) => {
        this.handleExit(processId, exitCode);
      });
    } else {
      // Fallback to child_process
      processHandle = spawn(executablePath, finalArgs, {
        cwd: workingDir,
        env: {
          ...process.env,
          PYTHONUNBUFFERED: '1',
          PYTHONIOENCODING: 'utf-8',
          ...(envSecrets || {}),
        },
      });

      processHandle.stdout.on('data', (data) => {
        this.handleOutput(processId, data.toString());
      });

      processHandle.stderr.on('data', (data) => {
        this.handleError(processId, data.toString());
      });

      processHandle.on('close', (exitCode) => {
        this.handleExit(processId, exitCode);
      });

      processHandle.on('error', (error) => {
        this.handleError(processId, error.message);
      });
    }

    // Store process info
    this.processes.set(processId, {
      handle: processHandle,
      tool,
      args,
      status: 'running',
      startTime: Date.now(),
      output: [],
      tempInputFile, // Store for cleanup
    });

    // Set timeout if specified
    if (options.timeout) {
      setTimeout(() => {
        if (this.processes.has(processId)) {
          this.cancel(processId);
          this.emit(`error:${processId}`, 'Process timeout');
        }
      }, options.timeout);
    }

    return processId;
  }

  handleOutput(processId, data) {
    const processInfo = this.processes.get(processId);
    if (processInfo) {
      processInfo.output.push(data);
      this.emit(`output:${processId}`, data);
    }
  }

  handleError(processId, error) {
    this.emit(`error:${processId}`, error);
  }

  handleExit(processId, exitCode) {
    const processInfo = this.processes.get(processId);
    if (processInfo) {
      processInfo.status = exitCode === 0 ? 'completed' : 'failed';
      processInfo.exitCode = exitCode;
      processInfo.endTime = Date.now();
      this.emit(`exit:${processId}`, exitCode);

      // Clean up temp input file if exists
      if (processInfo.tempInputFile) {
        this.cleanupTempFile(processInfo.tempInputFile);
      }

      // Clean up after a delay
      setTimeout(() => this.processes.delete(processId), 5000);
    }
  }

  cancel(processId) {
    const processInfo = this.processes.get(processId);
    if (processInfo && processInfo.status === 'running') {
      try {
        if (pty && processInfo.handle.kill) {
          processInfo.handle.kill();
        } else if (processInfo.handle.kill) {
          processInfo.handle.kill('SIGTERM');
        }
        processInfo.status = 'cancelled';
        logger.info('Process cancelled', { processId });
      } catch (error) {
        logger.error('Error cancelling process', { processId, error: error.message });
      }
    }
  }

  getProcessInfo(processId) {
    return this.processes.get(processId);
  }

  getRunningProcesses() {
    const running = [];
    this.processes.forEach((info, id) => {
      if (info.status === 'running') {
        running.push({ id, ...info });
      }
    });
    return running;
  }

  cleanup() {
    // Kill all running processes
    this.processes.forEach((info, id) => {
      if (info.status === 'running') {
        this.cancel(id);
      }
    });
    this.processes.clear();
    this.removeAllListeners();
  }
}

module.exports = PythonProcessManager;
