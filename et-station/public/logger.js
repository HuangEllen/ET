const fs = require('fs');
const path = require('path');
const os = require('os');
const { app } = require('electron');

// 敏感資訊遮蔽配置
const SANITIZE_CONFIG = {
  enabled: true, // 是否啟用遮蔽
  maskChar: '*',
  patterns: [
    // Windows 使用者路徑 (e.g., C:\Users\username -> C:\Users\***)
    {
      regex: /([A-Za-z]:\\Users\\)([^\\]+)/gi,
      replacement: '$1***',
    },
    // Unix 使用者路徑 (e.g., /home/username -> /home/***)
    {
      regex: /(\/home\/)([^\/]+)/gi,
      replacement: '$1***',
    },
    // macOS 使用者路徑
    {
      regex: /(\/Users\/)([^\/]+)/gi,
      replacement: '$1***',
    },
    // Email 地址
    {
      regex: /([a-zA-Z0-9._%+-]+)@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi,
      replacement: '***@$2',
    },
    // IP 地址 (保留前兩段)
    {
      regex: /(\d{1,3}\.\d{1,3}\.)\d{1,3}\.\d{1,3}/g,
      replacement: '$1***.***',
    },
  ],
};

/**
 * 遮蔽字串中的敏感資訊
 * @param {string} str - 原始字串
 * @returns {string} - 遮蔽後的字串
 */
function sanitizeString(str) {
  if (!SANITIZE_CONFIG.enabled || typeof str !== 'string') {
    return str;
  }

  let result = str;
  for (const pattern of SANITIZE_CONFIG.patterns) {
    result = result.replace(pattern.regex, pattern.replacement);
  }
  return result;
}

/**
 * 遞迴遮蔽物件中的敏感資訊
 * @param {any} data - 原始資料
 * @param {number} depth - 當前深度（防止無限遞迴）
 * @returns {any} - 遮蔽後的資料
 */
function sanitizeData(data, depth = 0) {
  if (!SANITIZE_CONFIG.enabled) {
    return data;
  }

  // 防止無限遞迴
  if (depth > 10) {
    return '[Max depth exceeded]';
  }

  if (data === null || data === undefined) {
    return data;
  }

  if (typeof data === 'string') {
    return sanitizeString(data);
  }

  if (Array.isArray(data)) {
    return data.map(item => sanitizeData(item, depth + 1));
  }

  if (typeof data === 'object') {
    const result = {};
    for (const [key, value] of Object.entries(data)) {
      // 完全遮蔽某些敏感欄位
      if (['password', 'token', 'secret', 'apiKey', 'api_key', 'credential'].includes(key.toLowerCase())) {
        result[key] = '[REDACTED]';
      } else {
        result[key] = sanitizeData(value, depth + 1);
      }
    }
    return result;
  }

  return data;
}

// 嘗試從 electron-store 讀取自訂 log 路徑
function getCustomLogPath() {
  try {
    const Store = require('electron-store');
    const configStore = new Store({ name: 'configs' });
    const configs = configStore.get('configs', {});
    const settings = configs['settings'];
    if (settings?.logPath && settings.logPath.trim()) {
      return settings.logPath.trim();
    }
  } catch (e) {
    // electron-store 可能尚未初始化，使用預設路徑
  }
  return null;
}

// 日誌等級優先順序 (數字越大越嚴重)
const LOG_LEVELS = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

// 從設定讀取日誌等級
function getConfiguredLogLevel() {
  try {
    const Store = require('electron-store');
    const configStore = new Store({ name: 'configs' });
    const configs = configStore.get('configs', {});
    const settings = configs['settings'];
    if (settings?.logLevel && LOG_LEVELS[settings.logLevel] !== undefined) {
      return settings.logLevel;
    }
  } catch (e) {
    // 預設使用 info
  }
  return 'info';
}

class Logger {
  constructor(name = 'app') {
    this.name = name;
    this.logLevel = getConfiguredLogLevel();

    // 取得 log 路徑：優先使用自訂路徑，否則使用預設的 logs 資料夾
    const customPath = getCustomLogPath();
    this.logDir = customPath || path.join(app.getPath('userData'), 'logs');
    this.ensureLogDir();

    // 每次啟動建立新的日誌檔案
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    this.logFile = path.join(this.logDir, `${name}_${timestamp}.log`);

    // 寫入啟動標記
    this.info('='.repeat(60));
    this.info(`Logger initialized: ${this.name}`);
    this.info(`Log directory: ${this.logDir}`);
    this.info(`Log file: ${this.logFile}`);
    this.info('='.repeat(60));
  }

  ensureLogDir() {
    if (!fs.existsSync(this.logDir)) {
      fs.mkdirSync(this.logDir, { recursive: true });
    }
  }

  // 取得 log 資料夾路徑
  getLogDir() {
    return this.logDir;
  }

  formatMessage(level, message, data = null) {
    const timestamp = new Date().toISOString();
    // 遮蔽訊息中的敏感資訊
    const sanitizedMessage = sanitizeString(message);
    let formatted = `[${timestamp}] [${level}] [${this.name}] ${sanitizedMessage}`;
    if (data !== null) {
      try {
        // 遮蔽資料中的敏感資訊
        const sanitizedData = sanitizeData(data);
        const dataStr = typeof sanitizedData === 'object' ? JSON.stringify(sanitizedData, null, 2) : String(sanitizedData);
        formatted += `\n  Data: ${dataStr}`;
      } catch (e) {
        formatted += `\n  Data: [Unable to stringify: ${e.message}]`;
      }
    }
    return formatted;
  }

  write(level, message, data = null) {
    // 根據設定的日誌等級過濾
    const levelValue = LOG_LEVELS[level.toLowerCase()] ?? 0;
    const configuredValue = LOG_LEVELS[this.logLevel] ?? 1;
    if (levelValue < configuredValue) {
      return;
    }

    const formatted = this.formatMessage(level, message, data);

    // 輸出到 console
    if (level === 'ERROR') {
      console.error(formatted);
    } else {
      console.log(formatted);
    }

    // 寫入檔案
    try {
      fs.appendFileSync(this.logFile, formatted + '\n');
    } catch (e) {
      console.error(`Failed to write log: ${e.message}`);
    }
  }

  // 動態更新日誌等級
  setLogLevel(level) {
    if (LOG_LEVELS[level] !== undefined) {
      this.logLevel = level;
    }
  }

  debug(message, data = null) {
    this.write('DEBUG', message, data);
  }

  info(message, data = null) {
    this.write('INFO', message, data);
  }

  warn(message, data = null) {
    this.write('WARN', message, data);
  }

  error(message, data = null) {
    this.write('ERROR', message, data);
  }

  // 取得最新的日誌檔案路徑
  getLogFilePath() {
    return this.logFile;
  }

  // 取得所有日誌檔案
  getLogFiles() {
    try {
      return fs.readdirSync(this.logDir)
        .filter(f => f.endsWith('.log'))
        .map(f => path.join(this.logDir, f))
        .sort()
        .reverse();
    } catch (e) {
      return [];
    }
  }

  // 清理舊日誌（保留最近 10 個）
  cleanOldLogs(keepCount = 10) {
    const files = this.getLogFiles();
    if (files.length > keepCount) {
      files.slice(keepCount).forEach(f => {
        try {
          fs.unlinkSync(f);
          this.info(`Cleaned old log: ${f}`);
        } catch (e) {
          // ignore
        }
      });
    }
  }
}

// 建立共享的 logger 實例
const mainLogger = new Logger('main');
const pythonLogger = new Logger('python');
const ipcLogger = new Logger('ipc');

/**
 * 設定是否啟用敏感資訊遮蔽
 * @param {boolean} enabled - 是否啟用
 */
function setSanitizeEnabled(enabled) {
  SANITIZE_CONFIG.enabled = enabled;
}

module.exports = {
  Logger,
  mainLogger,
  pythonLogger,
  ipcLogger,
  sanitizeString,
  sanitizeData,
  setSanitizeEnabled,
};
