const { app, BrowserWindow, ipcMain, Menu } = require('electron');
const path = require('path');
const { fileURLToPath } = require('url');
const Store = require('electron-store');
const isDev = require('electron-is-dev') || process.env.NODE_ENV === 'development';

/**
 * 判斷目標導航 URL 是否為允許的開發伺服器或應用自身頁面
 */
function isAllowedNavigationUrl(targetUrl, { isDev: devMode, devPort, prodHtmlPath }) {
  if (!targetUrl || typeof targetUrl !== 'string') {
    return false;
  }
  try {
    const parsed = new URL(targetUrl);
    if (devMode) {
      return parsed.origin === `http://localhost:${devPort}`;
    }
    if (parsed.protocol !== 'file:') {
      return false;
    }
    const targetPath = path.resolve(fileURLToPath(parsed));
    const expectedPath = path.resolve(prodHtmlPath);
    if (process.platform === 'win32') {
      return targetPath.toLowerCase() === expectedPath.toLowerCase();
    }
    return targetPath === expectedPath;
  } catch {
    return false;
  }
}

/**
 * 套用主視窗導航攔截與新視窗拒絕策略
 */
function applyWindowSecurity(windowInstance, { isDev: devMode, devPort, prodHtmlPath }) {
  const { webContents } = windowInstance;
  webContents.on('will-navigate', (event, navigationUrl) => {
    if (!isAllowedNavigationUrl(navigationUrl, { isDev: devMode, devPort, prodHtmlPath })) {
      logger.warn('Blocked unauthorized navigation', { navigationUrl });
      event.preventDefault();
    }
  });
  webContents.setWindowOpenHandler(({ url: targetUrl }) => {
    logger.warn('Blocked window.open request', { targetUrl });
    return { action: 'deny' };
  });
}

// 在 logger / electron-store / LauncherManager 初始化之前，自動遷移舊版 userData
const { migrateLegacyUserData } = require('./legacyMigration');
const legacyMigrationResult = migrateLegacyUserData(app);

// 移除原生選單列 (File, Edit, View, Window, Help)
Menu.setApplicationMenu(null);

// Import handlers
const { registerIpcHandlers } = require('./ipcHandlers');
const PythonProcessManager = require('./pythonProcessManager');
const { LauncherManager } = require('./launcher/launcherManager');
const { mainLogger: logger } = require('./logger');
const { autoUpdateManager, UPDATE_MODE, resolveGitlabHost } = require('./autoUpdater');

// 更新設定 Store
const updateStore = new Store({ name: 'update-settings' });

let mainWindow;
let pythonManager;
let launcherManager;

if (legacyMigrationResult.migrated) {
  logger.info('Migrated legacy user data to ET Station', {
    copiedFiles: legacyMigrationResult.copiedFiles,
  });
}

logger.info('Electron app starting...', { isDev, nodeVersion: process.version, platform: process.platform });

// 單一實例鎖定 - 防止多開
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  // 已有實例在運行，直接退出
  app.quit();
} else {
  // 當第二個實例嘗試啟動時，聚焦到現有視窗
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.focus();
    }
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      enableRemoteModule: false,
      preload: path.join(__dirname, 'preload.js'),
    },
    icon: path.join(__dirname, '../resources/ET-real.ico'),
    show: false,
  });

  // Load the app
  const devPort = process.env.PORT || 3388;
  const prodHtmlPath = path.join(__dirname, '../build/index.html');
  const startUrl = isDev
    ? `http://localhost:${devPort}`
    : `file://${prodHtmlPath}`;

  applyWindowSecurity(mainWindow, { isDev, devPort, prodHtmlPath });

  if (isDev) {
    // Dev mode: retry loading if dev server isn't ready yet
    const loadWithRetry = (retries = 0) => {
      mainWindow.loadURL(startUrl).catch(() => {
        if (retries < 30) {
          setTimeout(() => loadWithRetry(retries + 1), 1000);
        } else {
          logger.error('Failed to connect to dev server after 30 retries');
        }
      });
    };
    loadWithRetry();
  } else {
    mainWindow.loadURL(startUrl);
  }

  // Show window when ready
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  // F12 快捷鍵開啟/關閉 DevTools（僅在開發模式允許）
  if (isDev) {
    mainWindow.webContents.on('before-input-event', (event, input) => {
      if (input.key === 'F12' && input.type === 'keyDown') {
        mainWindow.webContents.toggleDevTools();
        event.preventDefault();
      }
    });
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

async function initialize() {
  logger.info('Initializing application...');
  try {
    // Initialize Python process manager
    pythonManager = new PythonProcessManager();
    await pythonManager.initialize();
    logger.info('PythonProcessManager ready');

    // Initialize Quick Launcher & SSH manager
    launcherManager = new LauncherManager(app, logger);
    launcherManager.initialize(() => mainWindow);
    logger.info('LauncherManager ready');

    // Register IPC handlers
    registerIpcHandlers(ipcMain, pythonManager, () => mainWindow, launcherManager);
    logger.info('IPC handlers registered');
  } catch (error) {
    logger.error('Initialization failed', { error: error.message, stack: error.stack });
    throw error;
  }
}

app.whenReady().then(async () => {
  logger.info('App ready event received');
  try {
    await initialize();
    createWindow();
    logger.info('Window created successfully');

    // 初始化自動更新（僅在打包環境中）
    if (!isDev) {
      initializeAutoUpdater();
    } else {
      logger.info('Auto updater skipped in development mode');
    }
  } catch (error) {
    logger.error('App startup failed', { error: error.message });
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

/**
 * 初始化自動更新管理器
 */
function initializeAutoUpdater() {
  logger.info('Initializing auto updater...');

  // 從 store 載入設定（預設為環境變數或空字串，保留既有 userData 設定）
  const updateMode = updateStore.get('updateMode', UPDATE_MODE.GITHUB_FIRST);
  const gitlabHost = resolveGitlabHost(updateStore.get('gitlabHost', ''));
  const autoCheckOnStartup = updateStore.get('autoCheckOnStartup', true);

  // 初始化 autoUpdateManager
  autoUpdateManager.initialize(mainWindow, {
    updateMode,
    gitlabHost,
  });

  // 如果啟用了啟動時自動檢查，延遲幾秒後檢查
  if (autoCheckOnStartup) {
    logger.info('Auto check on startup enabled, will check in 5 seconds...');
    setTimeout(async () => {
      try {
        logger.info('Starting automatic update check...');
        await autoUpdateManager.checkForUpdates();
        // 更新上次檢查時間
        updateStore.set('lastCheckTime', new Date().toISOString());
      } catch (error) {
        logger.error('Automatic update check failed', { error: error.message });
      }
    }, 5000); // 延遲 5 秒，讓應用完全載入
  }
}

app.on('window-all-closed', () => {
  // Cleanup Python processes & launcher watcher
  if (pythonManager) {
    pythonManager.cleanup();
  }
  if (launcherManager) {
    launcherManager.dispose();
  }

  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  // Ensure all Python processes & watchers are terminated
  if (pythonManager) {
    pythonManager.cleanup();
  }
  if (launcherManager) {
    launcherManager.dispose();
  }
});

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception', { error: error.message, stack: error.stack });
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection', { reason: String(reason) });
});

module.exports = {
  isAllowedNavigationUrl,
  applyWindowSecurity,
};
