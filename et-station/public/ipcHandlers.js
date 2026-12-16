const { dialog, app } = require('electron');
const https = require('https');
const Store = require('electron-store');
const { ipcLogger: logger } = require('./logger');
const { autoUpdateManager, UPDATE_MODE, resolveGitlabHost } = require('./autoUpdater');
const credentialStore = require('./credentialStore');

const configStore = new Store({ name: 'configs' });
const historyStore = new Store({ name: 'history' });
const updateStore = new Store({ name: 'update-settings' });

const ALLOWED_IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp']);
const MAX_UPLOAD_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_READ_TEXT_FILENAMES = new Set(['organizer-log.jsonl']);
const MAX_READ_TEXT_BYTES = 10 * 1024 * 1024;
const SENSITIVE_PATH_SEGMENTS = new Set(['.ssh', '.gnupg', '.aws', '.kube', '.azure', '.git']);
const SENSITIVE_FILENAMES = new Set([
  'credentials.dat',
  'id_rsa',
  'id_ed25519',
  'id_ecdsa',
  'id_dsa',
  'known_hosts',
  'authorized_keys',
  '.npmrc',
  '.pypirc',
  '.netrc',
]);

function isUncOrDevicePath(filePath) {
  return /^[\\/]{2}/.test(filePath);
}

function hasValidImageMagicBytes(buffer, ext) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 2) {
    return false;
  }
  switch (ext) {
    case '.png':
      return (
        buffer.length >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
      );
    case '.jpg':
    case '.jpeg':
      return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case '.gif': {
      if (buffer.length < 6) return false;
      const header = buffer.subarray(0, 6).toString('ascii');
      return header === 'GIF87a' || header === 'GIF89a';
    }
    case '.webp':
      return (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    case '.bmp':
      return buffer[0] === 0x42 && buffer[1] === 0x4d;
    default:
      return false;
  }
}

function isSensitiveReadPath(resolvedPath) {
  const path = require('path');
  const segments = resolvedPath.split(/[/\\]+/).map((s) => s.toLowerCase());
  if (segments.some((seg) => SENSITIVE_PATH_SEGMENTS.has(seg))) {
    return true;
  }
  const baseName = path.basename(resolvedPath).toLowerCase();
  if (SENSITIVE_FILENAMES.has(baseName)) {
    return true;
  }
  if (baseName === '.env' || baseName.startsWith('.env.') || baseName.endsWith('.credentials')) {
    return true;
  }
  return false;
}

const DEFAULT_GAS_FEEDBACK_URL =
  'https://script.google.com/macros/s/AKfycbyW_DsEJJtxu9o3tBLQGYbvSGPZX6ov-qhWCsHhkG1eYOIH2TQa5IJJR48VKfU56QSzGA/exec';
const ALLOWED_GAS_REDIRECT_HOSTS = new Set(['script.google.com', 'script.googleusercontent.com']);
const MAX_GAS_REDIRECTS = 5;
const GAS_REQUEST_TIMEOUT_MS = 15000;

function getGasFeedbackUrl() {
  const raw = (process.env.ET_GAS_FEEDBACK_URL || DEFAULT_GAS_FEEDBACK_URL).trim();
  const parsed = new URL(raw);
  if (parsed.protocol !== 'https:' || parsed.hostname !== 'script.google.com') {
    throw new Error('Invalid GAS feedback URL');
  }
  return parsed;
}

function gasRequest({ method, action, body = null }) {
  const send = (targetUrl, reqMethod, payloadStr, redirectsLeft) =>
    new Promise((resolve, reject) => {
      const headers = {
        Accept: 'application/json',
        'User-Agent': 'ETStation/1.0',
      };
      if (payloadStr !== null) {
        headers['Content-Type'] = 'application/json';
        headers['Content-Length'] = Buffer.byteLength(payloadStr);
      }
      const req = https.request(
        {
          hostname: targetUrl.hostname,
          path: `${targetUrl.pathname}${targetUrl.search}`,
          method: reqMethod,
          headers,
          timeout: GAS_REQUEST_TIMEOUT_MS,
        },
        (res) => {
          const status = res.statusCode || 0;
          const location = res.headers?.location;
          if ([301, 302, 303, 307, 308].includes(status) && location) {
            res.resume();
            if (redirectsLeft <= 0) {
              reject(new Error('GAS redirect limit exceeded'));
              return;
            }
            let nextUrl;
            try {
              nextUrl = new URL(location, targetUrl);
            } catch {
              reject(new Error('Invalid GAS redirect URL'));
              return;
            }
            if (nextUrl.protocol !== 'https:' || !ALLOWED_GAS_REDIRECT_HOSTS.has(nextUrl.hostname)) {
              reject(new Error(`Blocked GAS redirect host: ${nextUrl.hostname}`));
              return;
            }
            const nextMethod = [301, 302, 303].includes(status) ? 'GET' : reqMethod;
            const nextPayload = nextMethod === 'GET' ? null : payloadStr;
            send(nextUrl, nextMethod, nextPayload, redirectsLeft - 1).then(resolve, reject);
            return;
          }

          let data = '';
          res.on('data', (chunk) => {
            data += chunk;
          });
          res.on('end', () => {
            try {
              resolve({ status, data: JSON.parse(data) });
            } catch {
              resolve({ status, data });
            }
          });
        }
      );
      req.on('timeout', () => {
        req.destroy(new Error('GAS request timeout'));
      });
      req.on('error', reject);
      if (payloadStr !== null) {
        req.write(payloadStr);
      }
      req.end();
    });

  const baseUrl = getGasFeedbackUrl();
  if (method === 'GET') {
    baseUrl.searchParams.set('action', action);
    return send(baseUrl, 'GET', null, MAX_GAS_REDIRECTS);
  }
  const payloadStr = JSON.stringify({ action, ...(body || {}) });
  return send(baseUrl, method, payloadStr, MAX_GAS_REDIRECTS);
}

function registerIpcHandlers(ipcMain, pythonManager, getMainWindow, launcherManager) {
  logger.info('Registering IPC handlers...');
  const allowedUploadImagePaths = new Set();
  const hookedUploadWindows = new WeakSet();

  // Python execution handlers
  ipcMain.handle('python:execute', async (_event, tool, args, options) => {
    // 機密參數（token / 密碼）在寫入 log 前先遮蔽
    logger.info('IPC python:execute received', {
      tool,
      args: pythonManager.maskArgsForLog(tool, args),
      options,
    });
    try {
      const processId = await pythonManager.execute(tool, args, options);
      logger.info('Python process started', { processId, tool });

      // Keep the output so a non-zero exit can be explained in the log
      let collectedOutput = '';

      // Forward output events to renderer
      pythonManager.on(`output:${processId}`, (data) => {
        collectedOutput += data || '';
        logger.debug('Python output', { processId, dataLength: data?.length });
        const mainWindow = getMainWindow();
        if (mainWindow) {
          mainWindow.webContents.send('python:output', {
            processId,
            data,
          });
        }
      });

      pythonManager.on(`error:${processId}`, (error) => {
        logger.error('Python error', { processId, error });
        const mainWindow = getMainWindow();
        if (mainWindow) {
          mainWindow.webContents.send('python:error', {
            processId,
            error,
          });
        }
      });

      pythonManager.on(`exit:${processId}`, (exitCode) => {
        logger.info('Python exit', { processId, exitCode });
        if (exitCode !== 0) {
          // Surface the reason at ERROR level; stdout is only logged at debug,
          // so otherwise the log shows nothing but "exitCode: 1".
          const raw = collectedOutput.trim();
          let reason = raw.slice(-1000) || '(no output)';
          try {
            const parsed = JSON.parse(raw);
            if (parsed && parsed.error) {
              reason = parsed.error;
            }
          } catch {
            // not JSON: keep the raw tail
          }
          logger.error('Python exited with failure', { processId, tool, exitCode, reason });
        }
        const mainWindow = getMainWindow();
        if (mainWindow) {
          mainWindow.webContents.send('python:exit', {
            processId,
            exitCode,
          });
        }
      });

      return { success: true, processId };
    } catch (error) {
      logger.error('IPC python:execute failed', { tool, error: error.message });
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('python:cancel', async (_event, processId) => {
    try {
      pythonManager.cancel(processId);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  // Configuration handlers
  ipcMain.handle('config:save', async (_event, name, config) => {
    try {
      // 驗證配置名稱
      if (!name || typeof name !== 'string') {
        logger.warn('config:save - Invalid config name type', { name });
        return { success: false, error: 'Invalid config name: must be a non-empty string' };
      }

      // 限制配置名稱長度
      if (name.length > 100) {
        logger.warn('config:save - Config name too long', { nameLength: name.length });
        return { success: false, error: 'Config name too long (max 100 characters)' };
      }

      // 驗證配置名稱格式（只允許字母、數字、底線、連字號）
      if (!/^[a-zA-Z0-9_-]+$/.test(name)) {
        logger.warn('config:save - Invalid config name characters', { name });
        return { success: false, error: 'Config name contains invalid characters (only a-z, A-Z, 0-9, _, - allowed)' };
      }

      // 驗證配置內容
      if (config === null || config === undefined) {
        logger.warn('config:save - Config is null or undefined');
        return { success: false, error: 'Config cannot be null or undefined' };
      }

      // 限制配置大小（100KB）
      const configStr = JSON.stringify(config);
      const maxSize = 100 * 1024; // 100KB
      if (configStr.length > maxSize) {
        logger.warn('config:save - Config too large', { size: configStr.length, maxSize });
        return { success: false, error: `Config too large (max ${maxSize / 1024}KB)` };
      }

      // 限制配置數量（最多 50 個）
      const configs = configStore.get('configs', {});
      const configCount = Object.keys(configs).length;
      if (configCount >= 50 && !configs[name]) {
        logger.warn('config:save - Too many configs', { count: configCount });
        return { success: false, error: 'Too many configs (max 50)' };
      }

      configs[name] = {
        ...config,
        updatedAt: new Date().toISOString(),
      };
      configStore.set('configs', configs);
      logger.info('Config saved', { name, size: configStr.length });
      return { success: true };
    } catch (error) {
      logger.error('config:save error', { name, error: error.message });
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('config:load', async (_event, name) => {
    try {
      // 驗證配置名稱
      if (!name || typeof name !== 'string') {
        return { success: false, error: 'Invalid config name' };
      }
      if (!/^[a-zA-Z0-9_-]+$/.test(name)) {
        return { success: false, error: 'Invalid config name format' };
      }

      const configs = configStore.get('configs', {});
      return { success: true, config: configs[name] || null };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('config:list', async () => {
    try {
      const configs = configStore.get('configs', {});
      return { success: true, configs: Object.keys(configs) };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('config:delete', async (_event, name) => {
    try {
      // 驗證配置名稱
      if (!name || typeof name !== 'string') {
        return { success: false, error: 'Invalid config name' };
      }
      if (!/^[a-zA-Z0-9_-]+$/.test(name)) {
        return { success: false, error: 'Invalid config name format' };
      }

      const configs = configStore.get('configs', {});
      if (!configs[name]) {
        return { success: false, error: 'Config not found' };
      }
      delete configs[name];
      configStore.set('configs', configs);
      logger.info('Config deleted', { name });
      return { success: true };
    } catch (error) {
      logger.error('config:delete error', { name, error: error.message });
      return { success: false, error: error.message };
    }
  });

  // Credential handlers（加密儲存於 userData，絕不寫入專案目錄或 log）
  // 'gitlab' 為 GitLab 異動抓取與版本原始碼擷取共用的憑證 key；
  // 保留舊 key ('gitlab-diff', 'source-extract') 以相容舊版已存憑證與既有呼叫。
  const CREDENTIAL_KEYS = ['gitlab', 'gitlab-diff', 'source-extract', 'github-feedback'];
  const MAIN_ONLY_CREDENTIAL_KEYS = ['github-feedback'];
  const LEGACY_GITLAB_KEYS = ['gitlab-diff', 'source-extract'];

  const isValidCredentialKey = (key) =>
    typeof key === 'string' && CREDENTIAL_KEYS.includes(key);

  ipcMain.handle('credential:save', async (_event, key, payload) => {
    try {
      if (!isValidCredentialKey(key)) {
        return { success: false, error: 'Invalid credential key' };
      }
      if (!payload || typeof payload !== 'object') {
        return { success: false, error: 'Invalid credential payload' };
      }
      credentialStore.saveCredential(key, payload);
      // 寫入共用 key 'gitlab' 時順手清除舊版分開儲存的 key，避免殘留舊憑證
      if (key === 'gitlab') {
        LEGACY_GITLAB_KEYS.forEach((legacyKey) => credentialStore.clearCredential(legacyKey));
      }
      return { success: true };
    } catch (error) {
      // 不要把 payload 放進 log
      logger.error('credential:save error', { key, error: error.message });
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('credential:load', async (_event, key) => {
    try {
      if (!isValidCredentialKey(key)) {
        return { success: false, error: 'Invalid credential key' };
      }
      if (MAIN_ONLY_CREDENTIAL_KEYS.includes(key)) {
        return { success: false, error: 'Credential is restricted to main process' };
      }
      let credential = credentialStore.loadCredential(key);
      // 共用 key 'gitlab' 尚未建立時，自動回退讀取舊版 key，讓既有使用者無痛升級
      if (!credential && key === 'gitlab') {
        for (const legacyKey of LEGACY_GITLAB_KEYS) {
          const legacyCred = credentialStore.loadCredential(legacyKey);
          if (legacyCred) {
            credential = legacyCred;
            break;
          }
        }
      }
      return { success: true, credential };
    } catch (error) {
      logger.error('credential:load error', { key, error: error.message });
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('credential:clear', async (_event, key) => {
    try {
      if (!isValidCredentialKey(key)) {
        return { success: false, error: 'Invalid credential key' };
      }
      credentialStore.clearCredential(key);
      // 清除共用 key 時一併清掉舊版殘留 key
      if (key === 'gitlab') {
        LEGACY_GITLAB_KEYS.forEach((legacyKey) => credentialStore.clearCredential(legacyKey));
      }
      return { success: true };
    } catch (error) {
      logger.error('credential:clear error', { key, error: error.message });
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('credential:has', async (_event, key) => {
    try {
      if (!isValidCredentialKey(key)) {
        return { success: false, error: 'Invalid credential key' };
      }
      let credential = credentialStore.loadCredential(key);
      if (!credential && key === 'gitlab') {
        for (const legacyKey of LEGACY_GITLAB_KEYS) {
          const legacyCred = credentialStore.loadCredential(legacyKey);
          if (legacyCred) {
            credential = legacyCred;
            break;
          }
        }
      }
      const hasCredential = Boolean(
        credential && (typeof credential.token !== 'string' || credential.token.trim().length > 0)
      );
      return { success: true, hasCredential };
    } catch (error) {
      logger.error('credential:has error', { key, error: error.message });
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('credential:status', async () => ({
    success: true,
    encryptionAvailable: credentialStore.isEncryptionAvailable(),
    filePath: credentialStore.getFilePath(),
  }));

  // History handlers
  ipcMain.handle('history:add', async (_event, entry) => {
    try {
      const history = historyStore.get('history', []);
      history.unshift({
        ...entry,
        id: Date.now().toString(),
        timestamp: new Date().toISOString(),
      });
      // Limit history to 100 entries
      if (history.length > 100) {
        history.pop();
      }
      historyStore.set('history', history);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('history:get', async (_event, options = {}) => {
    try {
      const history = historyStore.get('history', []);
      const { limit = 50, offset = 0 } = options;
      return {
        success: true,
        history: history.slice(offset, offset + limit),
        total: history.length,
      };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('history:clear', async () => {
    try {
      historyStore.set('history', []);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  // File dialog handlers
  ipcMain.handle('file:selectDirectory', async () => {
    const result = await dialog.showOpenDialog(getMainWindow(), {
      properties: ['openDirectory'],
    });
    return {
      success: !result.canceled,
      path: result.filePaths[0] || null,
    };
  });

  ipcMain.handle('file:selectFile', async (_event, options = {}) => {
    const result = await dialog.showOpenDialog(getMainWindow(), {
      properties: ['openFile'],
      filters: options.filters || [],
    });
    return {
      success: !result.canceled,
      path: result.filePaths[0] || null,
    };
  });

  ipcMain.handle('file:checkExists', async (_event, filePath) => {
    const fs = require('fs');
    const path = require('path');

    try {
      // 驗證路徑格式
      if (!filePath || typeof filePath !== 'string') {
        return false;
      }

      // 規範化路徑
      const normalizedPath = path.normalize(filePath);

      // 檢查路徑遍歷嘗試
      if (normalizedPath.startsWith('..')) {
        logger.warn('file:checkExists - Path traversal attempt', { filePath });
        return false;
      }

      return fs.existsSync(normalizedPath);
    } catch (error) {
      logger.error('Error checking file exists', { filePath, error: error.message });
      return false;
    }
  });

  // Read text file (for reading log files)
  ipcMain.handle('file:readText', async (_event, filePath) => {
    const fs = require('fs');
    const path = require('path');
    try {
      if (!filePath || typeof filePath !== 'string') {
        return { success: false, error: 'Invalid path' };
      }
      if (isUncOrDevicePath(filePath)) {
        logger.warn('file:readText - Blocked UNC/device path', { filePath });
        return { success: false, error: 'UNC or device path not allowed' };
      }
      const normalizedPath = path.normalize(filePath);
      if (normalizedPath.startsWith('..') || /(?:^|[\\/])\.\.(?:[\\/]|$)/.test(filePath)) {
        logger.warn('file:readText - Path traversal attempt', { filePath });
        return { success: false, error: 'Path traversal not allowed' };
      }
      const resolvedPath = path.resolve(filePath);
      if (isUncOrDevicePath(resolvedPath) || isSensitiveReadPath(resolvedPath)) {
        logger.warn('file:readText - Blocked sensitive path access', { filePath: resolvedPath });
        return { success: false, error: 'Access to sensitive path is not allowed' };
      }
      const baseName = path.basename(resolvedPath).toLowerCase();
      if (!ALLOWED_READ_TEXT_FILENAMES.has(baseName)) {
        logger.warn('file:readText - Blocked unsupported filename', { filePath: resolvedPath, baseName });
        return { success: false, error: 'File not allowed' };
      }
      if (!fs.existsSync(resolvedPath)) {
        return { success: true, content: '' };
      }
      const stats = fs.lstatSync(resolvedPath);
      if (stats.isSymbolicLink() || !stats.isFile()) {
        logger.warn('file:readText - Blocked non-regular file', { filePath: resolvedPath });
        return { success: false, error: 'Only regular files are allowed' };
      }
      const realPath = fs.realpathSync(resolvedPath);
      if (
        isUncOrDevicePath(realPath) ||
        isSensitiveReadPath(realPath) ||
        !ALLOWED_READ_TEXT_FILENAMES.has(path.basename(realPath).toLowerCase())
      ) {
        logger.warn('file:readText - Blocked resolved sensitive path', { filePath: realPath });
        return { success: false, error: 'Access to sensitive path is not allowed' };
      }
      if (stats.size > MAX_READ_TEXT_BYTES) {
        logger.warn('file:readText - File size exceeds limit', { filePath: realPath, size: stats.size });
        return { success: false, error: 'File size exceeds limit' };
      }
      const content = fs.readFileSync(realPath, 'utf-8');
      return { success: true, content };
    } catch (error) {
      logger.error('file:readText error', { filePath, error: error.message });
      return { success: false, error: error.message };
    }
  });

  // Open path in file explorer (with security validation)
  ipcMain.handle('file:openPath', async (_event, folderPath) => {
    const { shell } = require('electron');
    const fs = require('fs');
    const path = require('path');

    try {
      // 1. 驗證路徑格式
      if (!folderPath || typeof folderPath !== 'string') {
        logger.warn('file:openPath - Invalid path format', { folderPath });
        return { success: false, error: 'Invalid path format' };
      }

      // 2. 規範化路徑（防止路徑遍歷）
      const normalizedPath = path.normalize(folderPath);

      // 3. 檢查路徑遍歷嘗試（不允許 .. 在規範化後的路徑中出現在開頭）
      if (normalizedPath.startsWith('..')) {
        logger.warn('file:openPath - Path traversal attempt detected', { folderPath, normalizedPath });
        return { success: false, error: 'Invalid path: path traversal not allowed' };
      }

      // 4. 檢查路徑是否存在
      if (!fs.existsSync(normalizedPath)) {
        logger.warn('file:openPath - Path does not exist', { normalizedPath });
        return { success: false, error: 'Path does not exist' };
      }

      // 5. 檢查是否為目錄（僅允許開啟目錄，不允許直接開啟檔案）
      const stats = fs.statSync(normalizedPath);
      if (!stats.isDirectory()) {
        logger.warn('file:openPath - Not a directory', { normalizedPath });
        return { success: false, error: 'Only directories can be opened' };
      }

      // 6. 記錄操作並開啟路徑
      logger.info('file:openPath - Opening directory', { normalizedPath });
      const result = await shell.openPath(normalizedPath);

      if (result) {
        // result is non-empty string if there was an error
        return { success: false, error: result };
      }
      return { success: true };
    } catch (error) {
      logger.error('Error opening path', { folderPath, error: error.message });
      return { success: false, error: error.message };
    }
  });

  // Window control handlers
  ipcMain.handle('window:minimize', () => {
    const mainWindow = getMainWindow();
    if (mainWindow) {
      mainWindow.minimize();
    }
  });

  ipcMain.handle('window:maximize', () => {
    const mainWindow = getMainWindow();
    if (mainWindow) {
      if (mainWindow.isMaximized()) {
        mainWindow.unmaximize();
      } else {
        mainWindow.maximize();
      }
    }
  });

  ipcMain.handle('window:close', () => {
    const mainWindow = getMainWindow();
    if (mainWindow) {
      mainWindow.close();
    }
  });

  // App info handlers
  ipcMain.handle('app:version', () => {
    return app.getVersion();
  });

  ipcMain.handle('app:getSystemPaths', () => {
    const os = require('os');
    const path = require('path');
    const home = app.getPath('home') || os.homedir() || '';
    const downloads = app.getPath('downloads') || (home ? path.join(home, 'Downloads') : '');
    let username = '';
    try {
      username = os.userInfo().username || '';
    } catch {
      username = process.env.USERNAME || process.env.USER || '';
    }
    return {
      success: true,
      home,
      downloads,
      username,
    };
  });

  // Net Folder Mapper - regular.json handlers
  ipcMain.handle('netfolder:loadConfig', async () => {
    const fs = require('fs');
    const path = require('path');
    try {
      const isPackaged = process.resourcesPath && !process.resourcesPath.includes('node_modules');
      // 打包後：優先讀 userData（使用者設定），不存在則從 resources 複製預設值
      // 開發模式：直接讀 python-tools/regular.json
      let configPath;
      if (isPackaged) {
        const userDataPath = path.join(app.getPath('userData'), 'regular.json');
        const defaultPath = path.join(process.resourcesPath, 'python-tools', 'regular.json');
        if (!fs.existsSync(userDataPath) && fs.existsSync(defaultPath)) {
          fs.copyFileSync(defaultPath, userDataPath);
        }
        configPath = userDataPath;
      } else {
        configPath = path.join(__dirname, '../python-tools/regular.json');
      }

      if (!fs.existsSync(configPath)) {
        return { success: false, error: 'Config file not found' };
      }

      const content = fs.readFileSync(configPath, 'utf-8');
      const config = JSON.parse(content);
      return { success: true, config, configPath };
    } catch (error) {
      logger.error('Failed to load netfolder config', { error: error.message });
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('netfolder:saveConfig', async (_event, config) => {
    const fs = require('fs');
    const path = require('path');
    try {
      const isPackaged = process.resourcesPath && !process.resourcesPath.includes('node_modules');
      // 打包後：儲存到 userData，避免寫入 resources（可能沒有寫入權限）
      const configPath = isPackaged
        ? path.join(app.getPath('userData'), 'regular.json')
        : path.join(__dirname, '../python-tools/regular.json');

      fs.writeFileSync(configPath, JSON.stringify(config, null, 4), 'utf-8');
      logger.info('Saved netfolder config', { configPath });
      return { success: true };
    } catch (error) {
      logger.error('Failed to save netfolder config', { error: error.message });
      return { success: false, error: error.message };
    }
  });

  // 寫入暫存清單檔案（手動輸入模式使用）
  // 固定存放於 userData/temp/YYYY-MM-DD/checklist_HHmmss.txt
  // 每次寫入時自動清除超過保留天數的舊日期資料夾
  ipcMain.handle('file:writeTempChecklist', async (_event, content) => {
    const fs = require('fs');
    const path = require('path');
    try {
      if (!content || typeof content !== 'string') {
        return { success: false, error: 'Invalid content' };
      }

      const tempRoot = path.join(app.getPath('userData'), 'temp');

      // 讀取保留天數設定（預設 5 天）
      const configs = configStore.get('configs', {});
      const retainDays = Number((configs['settings'] || {}).tempRetainDays) || 5;

      // 自動清理超過保留天數的日期資料夾
      if (fs.existsSync(tempRoot)) {
        const cutoff = new Date();
        cutoff.setHours(0, 0, 0, 0);
        cutoff.setDate(cutoff.getDate() - retainDays);
        try {
          fs.readdirSync(tempRoot).forEach(dir => {
            const dirDate = new Date(dir);
            if (!isNaN(dirDate.getTime()) && dirDate < cutoff) {
              fs.rmSync(path.join(tempRoot, dir), { recursive: true, force: true });
              logger.info('file:writeTempChecklist - Removed old temp dir', { dir });
            }
          });
        } catch (cleanErr) {
          logger.warn('file:writeTempChecklist - Cleanup failed', { error: cleanErr.message });
        }
      }

      // 建立今日日期子目錄
      const today = new Date();
      const dateStr = today.toISOString().slice(0, 10); // YYYY-MM-DD
      const timeStr = today.toTimeString().slice(0, 8).replace(/:/g, ''); // HHmmss
      const dateDir = path.join(tempRoot, dateStr);
      fs.mkdirSync(dateDir, { recursive: true });

      // 寫入暫存檔
      const filePath = path.join(dateDir, `checklist_${timeStr}.txt`);
      fs.writeFileSync(filePath, content, 'utf-8');
      logger.info('file:writeTempChecklist - Temp file written', { filePath, retainDays });
      return { success: true, filePath };
    } catch (error) {
      logger.error('file:writeTempChecklist error', { error: error.message });
      return { success: false, error: error.message };
    }
  });

  // =============================================
  // Auto Update Handlers
  // =============================================

  // 檢查更新（含 15 秒超時保護）
  ipcMain.handle('update:check', async () => {
    logger.info('IPC update:check received');
    const CHECK_TIMEOUT = 15000; // 15 秒
    let timer;
    try {
      const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('檢查更新逾時（15 秒），請確認網路連線後重試')), CHECK_TIMEOUT);
      });
      const result = await Promise.race([
        autoUpdateManager.checkForUpdates(),
        timeoutPromise,
      ]);
      clearTimeout(timer);
      return result;
    } catch (error) {
      clearTimeout(timer);
      logger.error('Update check failed', { error: error.message, timeout: CHECK_TIMEOUT });
      return { success: false, error: error.message };
    }
  });

  // 下載更新
  ipcMain.handle('update:download', async () => {
    logger.info('IPC update:download received');
    try {
      const result = await autoUpdateManager.downloadUpdate();
      return result;
    } catch (error) {
      logger.error('Update download failed', { error: error.message });
      return { success: false, error: error.message };
    }
  });

  // 安裝更新並重啟
  ipcMain.handle('update:install', async () => {
    logger.info('IPC update:install received');
    try {
      const result = autoUpdateManager.quitAndInstall();
      return result;
    } catch (error) {
      logger.error('Update install failed', { error: error.message });
      return { success: false, error: error.message };
    }
  });

  // 取得更新狀態
  ipcMain.handle('update:getStatus', async () => {
    try {
      const status = autoUpdateManager.getStatus();
      return { success: true, status };
    } catch (error) {
      logger.error('Get update status failed', { error: error.message });
      return { success: false, error: error.message };
    }
  });

  // 設定更新模式
  ipcMain.handle('update:setMode', async (_event, mode) => {
    logger.info('IPC update:setMode received', { mode });
    try {
      const result = autoUpdateManager.setUpdateMode(mode);
      if (result.success) {
        // 儲存設定
        updateStore.set('updateMode', mode);
      }
      return result;
    } catch (error) {
      logger.error('Set update mode failed', { error: error.message });
      return { success: false, error: error.message };
    }
  });

  // 設定 GitLab 伺服器
  ipcMain.handle('update:setGitLabHost', async (_event, host) => {
    logger.info('IPC update:setGitLabHost received', { host });
    try {
      const result = autoUpdateManager.setGitLabHost(host);
      if (result.success) {
        // 儲存設定
        updateStore.set('gitlabHost', host);
      }
      return result;
    } catch (error) {
      logger.error('Set GitLab host failed', { error: error.message });
      return { success: false, error: error.message };
    }
  });

  // 載入更新設定
  ipcMain.handle('update:loadSettings', async () => {
    try {
      const gitlabHost = resolveGitlabHost(updateStore.get('gitlabHost', ''));
      const settings = {
        updateMode: updateStore.get('updateMode', UPDATE_MODE.GITHUB_FIRST),
        gitlabHost,
        autoCheckOnStartup: updateStore.get('autoCheckOnStartup', true),
        lastCheckTime: updateStore.get('lastCheckTime', null),
      };
      return { success: true, settings };
    } catch (error) {
      logger.error('Load update settings failed', { error: error.message });
      return { success: false, error: error.message };
    }
  });

  // 儲存更新設定
  ipcMain.handle('update:saveSettings', async (_event, settings) => {
    logger.info('IPC update:saveSettings received', { settings });
    try {
      if (settings.updateMode !== undefined) {
        updateStore.set('updateMode', settings.updateMode);
        autoUpdateManager.setUpdateMode(settings.updateMode);
      }
      if (settings.gitlabHost !== undefined) {
        updateStore.set('gitlabHost', settings.gitlabHost);
        autoUpdateManager.setGitLabHost(settings.gitlabHost);
      }
      if (settings.autoCheckOnStartup !== undefined) {
        updateStore.set('autoCheckOnStartup', settings.autoCheckOnStartup);
      }
      return { success: true };
    } catch (error) {
      logger.error('Save update settings failed', { error: error.message });
      return { success: false, error: error.message };
    }
  });

  // =============================================
  // GitHub Feedback Handlers
  // =============================================

  ipcMain.handle('github:getLabels', async () => {
    try {
      const result = await gasRequest({ method: 'GET', action: 'labels' });
      if (result.status !== 200 || !result.data?.success) {
        return { success: false, error: result.data?.error || `GAS 錯誤: ${result.status}` };
      }
      return { success: true, labels: Array.isArray(result.data.labels) ? result.data.labels : [] };
    } catch (error) {
      logger.error('github:getLabels error', { error: error.message });
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('github:selectImages', async () => {
    const win = getMainWindow();
    if (win && typeof win.once === 'function' && !hookedUploadWindows.has(win)) {
      hookedUploadWindows.add(win);
      win.once('closed', () => {
        allowedUploadImagePaths.clear();
      });
    }
    const result = await dialog.showOpenDialog(win, {
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: '圖片', extensions: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'] }],
    });
    const path = require('path');
    const selectedFiles = (result.filePaths || [])
      .map((p) => path.resolve(p))
      .filter((resolved) => {
        const ext = path.extname(resolved).toLowerCase();
        if (!ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
          return false;
        }
        allowedUploadImagePaths.add(resolved);
        return true;
      });
    return {
      success: !result.canceled,
      files: selectedFiles.map((p) => ({ path: p, name: path.basename(p) })),
    };
  });

  ipcMain.handle('github:uploadImage', async (_event, filePath, fileName) => {
    const fs = require('fs');
    const path = require('path');
    if (!filePath || typeof filePath !== 'string' || !fileName || typeof fileName !== 'string') {
      return { success: false, error: '無效的檔案參數' };
    }
    try {
      const resolvedPath = path.resolve(filePath);
      if (!allowedUploadImagePaths.has(resolvedPath)) {
        logger.warn('github:uploadImage - Blocked unauthorized file path', { filePath: resolvedPath });
        return { success: false, error: '檔案未經選圖對話框授權' };
      }
      const ext = path.extname(resolvedPath).toLowerCase();
      if (!ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
        logger.warn('github:uploadImage - Blocked unsupported image extension', { filePath: resolvedPath, ext });
        return { success: false, error: '不支援的圖片格式' };
      }
      if (!fs.existsSync(resolvedPath)) {
        return { success: false, error: '找不到檔案' };
      }
      const stats = fs.lstatSync(resolvedPath);
      if (stats.isSymbolicLink() || !stats.isFile()) {
        logger.warn('github:uploadImage - Blocked non-regular file', { filePath: resolvedPath });
        return { success: false, error: '僅允許上傳一般圖片檔案' };
      }
      if (stats.size > MAX_UPLOAD_IMAGE_BYTES) {
        return { success: false, error: '檔案過大（最大 5MB）' };
      }
      const content = fs.readFileSync(resolvedPath);
      if (!hasValidImageMagicBytes(content, ext)) {
        logger.warn('github:uploadImage - Invalid image magic bytes', { filePath: resolvedPath, ext });
        return { success: false, error: '檔案內容與圖片格式不符' };
      }
      const base64Content = content.toString('base64');
      const trustedName = path.basename(resolvedPath);
      const safeName = trustedName.replace(/[^a-zA-Z0-9._-]/g, '_');
      const result = await gasRequest({
        method: 'POST',
        action: 'uploadImage',
        body: { name: safeName, contentBase64: base64Content },
      });
      if (result.status !== 200 || !result.data?.success || !result.data.url) {
        return { success: false, error: result.data?.error || `上傳失敗: ${result.status}` };
      }
      allowedUploadImagePaths.delete(resolvedPath);
      const url = result.data.url;
      logger.info('github:uploadImage success', { safeName, url });
      return { success: true, url, name: safeName };
    } catch (error) {
      logger.error('github:uploadImage error', { error: error.message });
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('github:createIssue', async (_event, { title, body, labels }) => {
    if (!title || !title.trim()) {
      return { success: false, error: '標題不能為空' };
    }
    if (title.length > 256) {
      return { success: false, error: '標題太長（最多 256 字）' };
    }
    try {
      const result = await gasRequest({
        method: 'POST',
        action: 'createIssue',
        body: {
          title: title.trim(),
          body: body || '',
          labels: Array.isArray(labels) ? labels : [],
        },
      });
      if (result.status !== 200 || !result.data?.success || !result.data.issue) {
        return { success: false, error: result.data?.error || `GAS 錯誤: ${result.status}` };
      }
      logger.info('github:createIssue success', { number: result.data.issue.number });
      return {
        success: true,
        issue: result.data.issue,
      };
    } catch (error) {
      logger.error('github:createIssue error', { error: error.message });
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('shell:openExternal', async (_event, url) => {
    const { shell } = require('electron');
    if (!url || typeof url !== 'string' || !url.startsWith('https://')) {
      return { success: false, error: 'Invalid URL' };
    }
    try {
      await shell.openExternal(url);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  // =============================================
  // Quick Launcher & SSH Manager API
  // =============================================
  const ensureLauncher = () => {
    if (!launcherManager) {
      throw new Error('Quick Launcher 尚未初始化');
    }
    return launcherManager;
  };

  ipcMain.handle('launcher:getState', async () => {
    try {
      return { success: true, state: ensureLauncher().getState() };
    } catch (error) {
      logger.error('launcher:getState error', { error: error.message });
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('launcher:reload', async () => {
    try {
      const result = ensureLauncher().reload(false);
      return {
        success: result.success,
        state: result.state,
        error: result.error || null,
        errorLine: result.errorLine || null,
      };
    } catch (error) {
      logger.error('launcher:reload error', { error: error.message });
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('launcher:addItem', async (_event, categoryName, item) => {
    try {
      const result = ensureLauncher().addItem(categoryName, item);
      return { success: result.success, state: result.state, error: result.error || null };
    } catch (error) {
      logger.error('launcher:addItem error', { error: error.message });
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle(
    'launcher:updateItem',
    async (_event, oldCategoryName, oldItemName, newCategoryName, newItem, yamlIndex) => {
      try {
        const result = ensureLauncher().updateItem(
          oldCategoryName,
          oldItemName,
          newCategoryName,
          newItem,
          yamlIndex
        );
        return { success: result.success, state: result.state, error: result.error || null };
      } catch (error) {
        logger.error('launcher:updateItem error', { error: error.message });
        return { success: false, error: error.message };
      }
    }
  );

  ipcMain.handle(
    'launcher:setFavorite',
    async (_event, categoryName, itemName, favorite, yamlIndex) => {
      try {
        const result = ensureLauncher().setFavorite(categoryName, itemName, favorite, yamlIndex);
        return { success: result.success, state: result.state, error: result.error || null };
      } catch (error) {
        logger.error('launcher:setFavorite error', { error: error.message });
        return { success: false, error: error.message };
      }
    }
  );

  ipcMain.handle('launcher:removeItem', async (_event, categoryName, itemName, yamlIndex) => {
    try {
      const result = ensureLauncher().removeItem(categoryName, itemName, yamlIndex);
      return { success: result.success, state: result.state, error: result.error || null };
    } catch (error) {
      logger.error('launcher:removeItem error', { error: error.message });
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('launcher:addCategory', async (_event, categoryName) => {
    try {
      const result = ensureLauncher().addCategory(categoryName);
      return { success: result.success, state: result.state, error: result.error || null };
    } catch (error) {
      logger.error('launcher:addCategory error', { error: error.message });
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('launcher:renameCategory', async (_event, oldName, newName) => {
    try {
      const result = ensureLauncher().renameCategory(oldName, newName);
      return { success: result.success, state: result.state, error: result.error || null };
    } catch (error) {
      logger.error('launcher:renameCategory error', { error: error.message });
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('launcher:removeCategory', async (_event, categoryName, options) => {
    try {
      const result = ensureLauncher().removeCategory(categoryName, options);
      return { success: result.success, state: result.state, error: result.error || null };
    } catch (error) {
      logger.error('launcher:removeCategory error', { error: error.message });
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('launcher:reorderCategories', async (_event, orderedNames) => {
    try {
      const result = ensureLauncher().reorderCategories(orderedNames);
      return { success: result.success, state: result.state, error: result.error || null };
    } catch (error) {
      logger.error('launcher:reorderCategories error', { error: error.message });
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('launcher:updateSshSettings', async (_event, sshSettings) => {
    try {
      const result = ensureLauncher().updateSshSettings(sshSettings);
      return { success: result.success, state: result.state, error: result.error || null };
    } catch (error) {
      logger.error('launcher:updateSshSettings error', { error: error.message });
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('launcher:openConfig', async () => {
    try {
      return await ensureLauncher().openConfigFile();
    } catch (error) {
      logger.error('launcher:openConfig error', { error: error.message });
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('launcher:detectPath', async (_event, targetPath) => {
    try {
      const detected = ensureLauncher().detectDroppedPath(targetPath);
      return { success: true, ...detected };
    } catch (error) {
      logger.error('launcher:detectPath error', { error: error.message });
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('launcher:getIcon', async (_event, iconPath) => {
    try {
      const dataUrl = await ensureLauncher().getIcon(iconPath);
      return { success: true, dataUrl };
    } catch (error) {
      return { success: false, dataUrl: null, error: error.message };
    }
  });

  ipcMain.handle('launcher:previewLaunch', async (_event, item, values) => {
    try {
      const preview = ensureLauncher().previewLaunch(item, values);
      return { success: true, ...preview };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('launcher:launch', async (_event, item, values) => {
    try {
      const result = await ensureLauncher().launch(item, values);
      return { success: true, ...result };
    } catch (error) {
      logger.error('launcher:launch error', { error: error.message });
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('launcher:browsePath', async (_event, options) => {
    try {
      const selectedPath = await ensureLauncher().browsePath(options);
      return { success: Boolean(selectedPath), path: selectedPath };
    } catch (error) {
      logger.error('launcher:browsePath error', { error: error.message });
      return { success: false, path: null, error: error.message };
    }
  });
}

module.exports = { registerIpcHandlers };
