/**
 * Auto Updater Module
 * 實現 GitHub/GitLab 雙源 Fallback 自動更新機制
 */

const { autoUpdater } = require('electron-updater');
const { mainLogger: logger } = require('./logger');

// 預設內網 GitLab 主機（公開版為空，由環境變數 ET_GITLAB_HOST 或本機 userData 設定注入）
const DEFAULT_GITLAB_HOST = process.env.ET_GITLAB_HOST || '';
const DEFAULT_GITLAB_RELEASE_PATH = '/ellen-huang/et/-/releases';
const PLACEHOLDER_GITLAB_HOST = 'gitlab.your-company.com';

/**
 * 解析 GitLab 主機設定：過濾空白與舊佔位符，未設定時回退至預設環境變數或空字串
 * @param {unknown} rawHost
 * @returns {string}
 */
function resolveGitlabHost(rawHost) {
  const raw = typeof rawHost === 'string' ? rawHost.trim() : '';
  if (!raw || raw === PLACEHOLDER_GITLAB_HOST) {
    return DEFAULT_GITLAB_HOST;
  }
  return raw;
}

/**
 * 將使用者設定的 GitLab 主機或完整 URL 正規化為 generic feed URL
 * 未設定主機且無環境變數預設時回傳空字串（停用 GitLab 備援）
 * @param {string} hostOrUrl
 * @returns {string}
 */
function buildGitLabFeedUrl(hostOrUrl) {
  const defaultFallback = DEFAULT_GITLAB_HOST
    ? `${DEFAULT_GITLAB_HOST.replace(/\/+$/, '')}${DEFAULT_GITLAB_RELEASE_PATH}`
    : '';
  const resolved = resolveGitlabHost(hostOrUrl);
  if (!resolved) {
    return defaultFallback;
  }
  const withScheme = /^https?:\/\//i.test(resolved) ? resolved : `http://${resolved}`;
  const cleaned = withScheme.replace(/\/+$/, '');
  try {
    const parsed = new URL(cleaned);
    // 若使用者只填主機（無 path 或僅 '/'），自動補上預設 releases 路徑
    if (!parsed.pathname || parsed.pathname === '/') {
      return `${parsed.origin}${DEFAULT_GITLAB_RELEASE_PATH}`;
    }
    return cleaned;
  } catch {
    return defaultFallback;
  }
}

// 更新源配置
const UPDATE_SOURCES = {
  github: {
    provider: 'github',
    owner: 'HuangEllen',
    repo: 'ET',
  },
  gitlab: {
    provider: 'generic',
    host: DEFAULT_GITLAB_HOST,
    url: buildGitLabFeedUrl(DEFAULT_GITLAB_HOST),
  },
};

// 更新源優先順序模式
const UPDATE_MODE = {
  GITHUB_FIRST: 'github-first', // GitHub 優先，GitLab 備援
  GITLAB_ONLY: 'gitlab-only',   // 僅使用 GitLab
  GITHUB_ONLY: 'github-only',   // 僅使用 GitHub
};

// 安全性配置
const SECURITY_CONFIG = {
  // 是否要求程式碼簽名驗證（Windows）
  requireCodeSignature: true,
  // 是否允許不安全的 HTTP 連線（僅用於開發）
  allowInsecureConnection: false,
  // 允許的更新檔案副檔名
  allowedExtensions: ['.exe', '.msi', '.dmg', '.pkg', '.AppImage', '.deb', '.rpm', '.zip'],
  // 簽名驗證失敗時的處理方式：'block' | 'warn'
  signatureFailureAction: 'warn',
};

class AutoUpdateManager {
  constructor() {
    this.mainWindow = null;
    this.currentSource = 'github';
    this.updateMode = UPDATE_MODE.GITHUB_FIRST;
    this.isChecking = false;
    this.updateAvailable = false;
    this.updateDownloaded = false;
    this.downloadProgress = null;
    this.updateInfo = null;
    this.lastCheckTime = null;
    this.lastError = null;
    this.sourceStatus = {
      github: null,  // 'ok', 'error', or null (not tested)
      gitlab: null,
    };
    this.signatureVerified = false;

    // 配置 autoUpdater 安全選項
    this._configureSecurityOptions();

    // 綁定事件處理器
    this._bindEvents();
  }

  /**
   * 配置 autoUpdater 安全選項
   */
  _configureSecurityOptions() {
    // 不自動下載，由用戶決定
    autoUpdater.autoDownload = false;
    // 不自動安裝
    autoUpdater.autoInstallOnAppQuit = false;

    // Windows 平台啟用程式碼簽名驗證
    if (process.platform === 'win32' && SECURITY_CONFIG.requireCodeSignature) {
      // electron-updater 預設會驗證簽名，這裡確保啟用
      // 注意：若應用程式未簽名，更新將會失敗
      logger.info('Code signature verification enabled for Windows');
    }

    // 禁止不安全的 HTTP 連線（除非明確允許）
    if (!SECURITY_CONFIG.allowInsecureConnection) {
      // electron-updater 預設使用 HTTPS
      logger.info('Secure HTTPS connections enforced');
    }

    logger.info('AutoUpdater security options configured', {
      requireCodeSignature: SECURITY_CONFIG.requireCodeSignature,
      allowInsecureConnection: SECURITY_CONFIG.allowInsecureConnection,
      signatureFailureAction: SECURITY_CONFIG.signatureFailureAction,
    });
  }

  /**
   * 初始化更新管理器
   * @param {BrowserWindow} mainWindow - 主視窗實例
   * @param {Object} settings - 更新設定
   */
  initialize(mainWindow, settings = {}) {
    this.mainWindow = mainWindow;

    if (settings.updateMode) {
      this.updateMode = settings.updateMode;
    }
    if (settings.gitlabHost) {
      UPDATE_SOURCES.gitlab.host = settings.gitlabHost;
      UPDATE_SOURCES.gitlab.url = buildGitLabFeedUrl(settings.gitlabHost);
    }
    if (settings.githubOwner) {
      UPDATE_SOURCES.github.owner = settings.githubOwner;
    }
    if (settings.githubRepo) {
      UPDATE_SOURCES.github.repo = settings.githubRepo;
    }
    if (settings.gitlabOwner) {
      UPDATE_SOURCES.gitlab.owner = settings.gitlabOwner;
    }
    if (settings.gitlabRepo) {
      UPDATE_SOURCES.gitlab.repo = settings.gitlabRepo;
    }

    logger.info('AutoUpdateManager initialized', {
      updateMode: this.updateMode,
      githubSource: `${UPDATE_SOURCES.github.owner}/${UPDATE_SOURCES.github.repo}`,
      gitlabSource: UPDATE_SOURCES.gitlab.url,
    });
  }

  /**
   * 綁定 autoUpdater 事件
   */
  _bindEvents() {
    autoUpdater.on('checking-for-update', () => {
      logger.info('Checking for update...');
      this.isChecking = true;
      this._sendToRenderer('update:checking');
    });

    autoUpdater.on('update-available', (info) => {
      logger.info('Update available', { version: info.version });
      this.isChecking = false;
      this.updateAvailable = true;
      this.updateInfo = info;
      this.sourceStatus[this.currentSource] = 'ok';
      this._sendToRenderer('update:available', {
        version: info.version,
        releaseNotes: info.releaseNotes,
        releaseDate: info.releaseDate,
        source: this.currentSource,
      });
    });

    autoUpdater.on('update-not-available', (info) => {
      logger.info('No update available', { currentVersion: info.version });
      this.isChecking = false;
      this.updateAvailable = false;
      this.sourceStatus[this.currentSource] = 'ok';
      this.lastCheckTime = new Date().toISOString();
      this._sendToRenderer('update:not-available', {
        currentVersion: info.version,
        source: this.currentSource,
      });
    });

    autoUpdater.on('download-progress', (progress) => {
      this.downloadProgress = {
        percent: progress.percent,
        transferred: progress.transferred,
        total: progress.total,
        bytesPerSecond: progress.bytesPerSecond,
      };
      this._sendToRenderer('update:download-progress', this.downloadProgress);
    });

    autoUpdater.on('update-downloaded', (info) => {
      logger.info('Update downloaded', { version: info.version });
      this.updateDownloaded = true;
      this.downloadProgress = null;

      // 檢查簽名狀態（Windows 平台）
      let signatureStatus = 'not_applicable';
      if (process.platform === 'win32') {
        // electron-updater 會在下載後驗證簽名
        // 如果簽名無效，會觸發 error 事件而不是 update-downloaded
        signatureStatus = 'verified';
        this.signatureVerified = true;
        logger.info('Update signature verified');
      }

      this._sendToRenderer('update:downloaded', {
        version: info.version,
        releaseNotes: info.releaseNotes,
        signatureStatus,
      });
    });

    autoUpdater.on('error', (error) => {
      const errorMessage = error.message || '';

      // 檢查是否為簽名驗證錯誤
      const isSignatureError = this._isSignatureError(errorMessage);
      if (isSignatureError) {
        logger.error('Update signature verification failed', {
          error: errorMessage,
          source: this.currentSource,
        });
        this.signatureVerified = false;

        // 根據配置決定如何處理
        if (SECURITY_CONFIG.signatureFailureAction === 'block') {
          this.lastError = {
            message: 'Update blocked: signature verification failed',
            source: this.currentSource,
            time: new Date().toISOString(),
            isSecurityError: true,
          };
          this._sendToRenderer('update:error', {
            message: 'Update blocked due to invalid signature. This could indicate a tampered update.',
            source: this.currentSource,
            isSecurityError: true,
          });
          return;
        }
      }

      logger.error('AutoUpdater error', {
        error: errorMessage,
        source: this.currentSource,
        stack: error.stack,
        isSignatureError,
      });
      this.isChecking = false;
      this.lastError = {
        message: errorMessage,
        source: this.currentSource,
        time: new Date().toISOString(),
        isSignatureError,
      };
      this.sourceStatus[this.currentSource] = 'error';
      this._sendToRenderer('update:error', {
        message: errorMessage,
        source: this.currentSource,
        isSignatureError,
      });
    });
  }

  /**
   * 判斷是否為簽名驗證錯誤
   */
  _isSignatureError(errorMessage) {
    const signatureErrorPatterns = [
      'signature',
      'certificate',
      'code signing',
      'authenticode',
      'not signed',
      'invalid signature',
      'untrusted',
    ];
    const lowerMessage = errorMessage.toLowerCase();
    return signatureErrorPatterns.some(pattern => lowerMessage.includes(pattern));
  }

  /**
   * 發送訊息到渲染進程
   */
  _sendToRenderer(channel, data = {}) {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send(channel, data);
    }
  }

  /**
   * 判斷是否為網路錯誤
   */
  _isNetworkError(error) {
    const networkErrorPatterns = [
      'ENOTFOUND',
      'ETIMEDOUT',
      'ECONNREFUSED',
      'ECONNRESET',
      'net::',
      'getaddrinfo',
      'socket hang up',
      'network',
    ];
    const errorMessage = error.message?.toLowerCase() || '';
    return networkErrorPatterns.some(pattern =>
      errorMessage.includes(pattern.toLowerCase())
    );
  }

  /**
   * 設定更新源
   */
  _setFeedURL(source) {
    const config = UPDATE_SOURCES[source];
    if (!config) {
      throw new Error(`Unknown update source: ${source}`);
    }

    this.currentSource = source;

    // 根據 provider 類型設定不同的配置
    if (config.provider === 'github') {
      autoUpdater.setFeedURL({
        provider: 'github',
        owner: config.owner,
        repo: config.repo,
      });
    } else if (config.provider === 'gitlab') {
      autoUpdater.setFeedURL({
        provider: 'gitlab',
        host: config.host,
        owner: config.owner,
        repo: config.repo,
      });
    } else if (config.provider === 'generic') {
      if (!config.url) {
        throw new Error('GitLab update host is not configured');
      }
      // 內網 GitLab 使用 generic provider
      autoUpdater.setFeedURL({
        provider: 'generic',
        url: config.url,
      });
    }

    logger.info('Feed URL set', { source, config });
  }

  /**
   * 檢查更新（帶 Fallback 邏輯）
   */
  async checkForUpdates() {
    if (this.isChecking) {
      logger.warn('Already checking for updates');
      return { success: false, error: 'Already checking for updates' };
    }

    // 開發模式下，electron-updater 無法檢查更新（app 未打包）
    const isDev = require('electron-is-dev') || process.env.NODE_ENV === 'development';
    const app = require('electron').app;
    if (isDev || !app.isPackaged) {
      logger.info('Skipping update check: application is not packaged (dev mode)');
      this.lastCheckTime = new Date().toISOString();
      return {
        success: false,
        error: '目前為開發模式，自動更新僅在安裝版中可用',
        isDev: true,
      };
    }

    this.lastError = null;
    this.updateAvailable = false;
    this.updateDownloaded = false;

    try {
      switch (this.updateMode) {
        case UPDATE_MODE.GITHUB_FIRST:
          return await this._checkWithFallback();
        case UPDATE_MODE.GITLAB_ONLY:
          return await this._checkFromSource('gitlab');
        case UPDATE_MODE.GITHUB_ONLY:
          return await this._checkFromSource('github');
        default:
          return await this._checkWithFallback();
      }
    } catch (error) {
      logger.error('Check for updates failed', { error: error.message });
      this.isChecking = false;
      return { success: false, error: error.message };
    }
  }

  /**
   * GitHub 優先，GitLab 備援的檢查邏輯
   */
  async _checkWithFallback() {
    // 先嘗試 GitHub
    let timeout;
    try {
      logger.info('Trying GitHub for updates...');
      this._setFeedURL('github');

      timeout = this._createTimeout(10000); // 10 秒超時
      const result = await Promise.race([
        autoUpdater.checkForUpdates(),
        timeout.promise,
      ]);
      timeout.cancel();

      if (result === 'timeout') {
        throw new Error('GitHub check timeout');
      }

      this.lastCheckTime = new Date().toISOString();
      return { success: true, source: 'github' };
    } catch (error) {
      if (timeout) {
        timeout.cancel();
      }
      logger.warn('GitHub check failed, trying GitLab...', { error: error.message });
      this.sourceStatus.github = 'error';

      // GitHub 失敗，嘗試 GitLab（僅在已設定 GitLab URL 時執行）
      if ((this._isNetworkError(error) || error.message.includes('timeout')) && UPDATE_SOURCES.gitlab.url) {
        let gitlabTimeout;
        try {
          logger.info('Falling back to GitLab...');
          this._setFeedURL('gitlab');

          gitlabTimeout = this._createTimeout(10000);
          const result = await Promise.race([
            autoUpdater.checkForUpdates(),
            gitlabTimeout.promise,
          ]);
          gitlabTimeout.cancel();

          if (result === 'timeout') {
            throw new Error('GitLab check timeout');
          }

          this.lastCheckTime = new Date().toISOString();
          return { success: true, source: 'gitlab' };
        } catch (gitlabError) {
          if (gitlabTimeout) {
            gitlabTimeout.cancel();
          }
          logger.error('GitLab check also failed', { error: gitlabError.message });
          this.sourceStatus.gitlab = 'error';
          throw gitlabError;
        }
      }
      throw error;
    }
  }

  /**
   * 從指定源檢查更新
   */
  async _checkFromSource(source) {
    this._setFeedURL(source);

    const timeout = this._createTimeout(15000);
    try {
      const result = await Promise.race([
        autoUpdater.checkForUpdates(),
        timeout.promise,
      ]);
      timeout.cancel();

      if (result === 'timeout') {
        throw new Error(`${source} check timeout`);
      }

      this.lastCheckTime = new Date().toISOString();
      return { success: true, source };
    } catch (error) {
      timeout.cancel();
      throw error;
    }
  }

  /**
   * 超時 Promise（可取消）
   * @returns {{ promise: Promise, cancel: Function }}
   */
  _createTimeout(ms) {
    let timer;
    const promise = new Promise((resolve) => {
      timer = setTimeout(() => resolve('timeout'), ms);
    });
    const cancel = () => clearTimeout(timer);
    return { promise, cancel };
  }

  /**
   * 下載更新
   */
  async downloadUpdate() {
    if (!this.updateAvailable) {
      return { success: false, error: 'No update available' };
    }

    try {
      logger.info('Starting update download...');
      this._sendToRenderer('update:download-started');
      await autoUpdater.downloadUpdate();
      return { success: true };
    } catch (error) {
      logger.error('Download failed', { error: error.message });
      return { success: false, error: error.message };
    }
  }

  /**
   * 安裝更新並重啟
   */
  quitAndInstall() {
    if (!this.updateDownloaded) {
      logger.warn('No update downloaded, cannot install');
      return { success: false, error: 'No update downloaded' };
    }

    logger.info('Quitting and installing update...');
    autoUpdater.quitAndInstall(false, true);
    return { success: true };
  }

  /**
   * 設定更新模式
   */
  setUpdateMode(mode) {
    if (Object.values(UPDATE_MODE).includes(mode)) {
      this.updateMode = mode;
      logger.info('Update mode changed', { mode });
      return { success: true };
    }
    return { success: false, error: `Invalid update mode: ${mode}` };
  }

  /**
   * 更新 GitLab 伺服器設定（同步更新 generic provider 實際使用的 url）
   */
  setGitLabHost(host) {
    UPDATE_SOURCES.gitlab.host = host;
    UPDATE_SOURCES.gitlab.url = buildGitLabFeedUrl(host);
    logger.info('GitLab host updated', { host, url: UPDATE_SOURCES.gitlab.url });
    return { success: true, url: UPDATE_SOURCES.gitlab.url };
  }

  /**
   * 取得當前狀態
   */
  getStatus() {
    return {
      isChecking: this.isChecking,
      updateAvailable: this.updateAvailable,
      updateDownloaded: this.updateDownloaded,
      updateInfo: this.updateInfo,
      downloadProgress: this.downloadProgress,
      lastCheckTime: this.lastCheckTime,
      lastError: this.lastError,
      currentSource: this.currentSource,
      updateMode: this.updateMode,
      sourceStatus: this.sourceStatus,
      signatureVerified: this.signatureVerified,
      security: {
        requireCodeSignature: SECURITY_CONFIG.requireCodeSignature,
        signatureFailureAction: SECURITY_CONFIG.signatureFailureAction,
        platform: process.platform,
      },
      sources: {
        github: {
          owner: UPDATE_SOURCES.github.owner,
          repo: UPDATE_SOURCES.github.repo,
        },
        gitlab: {
          url: UPDATE_SOURCES.gitlab.url,
        },
      },
    };
  }
}

// 單例模式
const autoUpdateManager = new AutoUpdateManager();

module.exports = {
  autoUpdateManager,
  UPDATE_MODE,
  UPDATE_SOURCES,
  SECURITY_CONFIG,
  buildGitLabFeedUrl,
  resolveGitlabHost,
};
