const { app, BrowserWindow, ipcMain, Menu, Tray, nativeImage, screen } = require('electron');
const fs = require('fs');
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
// 應用程式設定 Store（與 ipcHandlers 的 config:save 共用）
const configStore = new Store({ name: 'configs' });

let mainWindow;
let tray = null;
let trayMenuWindow = null;
let isQuitting = false;
let pendingUpdateNotice = null;
const TRAY_MENU_WIDTH = 248;
const TRAY_MENU_HEIGHT = 224;
const trayState = {
  organizerRunning: false,
};
let pythonManager;
let launcherManager;

/**
 * 比較兩個 Semver 版本號（回傳 1 表示 a > b，-1 表示 a < b，0 表示相等）
 */
function compareSemver(a, b) {
  const parse = (ver) =>
    String(ver || '0.0.0')
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => Number.parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na > nb) {
      return 1;
    }
    if (na < nb) {
      return -1;
    }
  }
  return 0;
}

/**
 * 讀取內建版本更新摘要對照表
 */
function loadReleaseNotesMap() {
  try {
    const notesPath = path.join(__dirname, 'releaseNotes.json');
    if (fs.existsSync(notesPath)) {
      return JSON.parse(fs.readFileSync(notesPath, 'utf8'));
    }
  } catch (error) {
    logger.warn('Failed to load releaseNotes.json', { error: error.message });
  }
  return {};
}

/**
 * 偵測是否剛完成版本更新（支援線上更新與本地 Setup 覆蓋安裝）
 */
function detectVersionUpdate({
  currentVersion,
  uStore = updateStore,
  cStore = configStore,
  releaseNotesMap = loadReleaseNotesMap(),
  migratedFromLegacy = legacyMigrationResult.migrated,
}) {
  try {
    const lastSeenVersion = uStore.get('lastSeenVersion', null);
    const hasExistingData =
      migratedFromLegacy ||
      Object.keys(uStore.store || {}).length > 0 ||
      Object.keys(cStore.get('configs', {}) || {}).length > 0;

    const isUpgrade =
      (lastSeenVersion && compareSemver(currentVersion, lastSeenVersion) > 0) ||
      (!lastSeenVersion && hasExistingData);

    uStore.set('lastSeenVersion', currentVersion);

    if (!isUpgrade) {
      return null;
    }

    const noteEntry = releaseNotesMap[currentVersion] || {};
    return {
      version: currentVersion,
      previousVersion: lastSeenVersion || null,
      title: noteEntry.title || `已更新至 v${currentVersion}`,
      items: Array.isArray(noteEntry.items) ? noteEntry.items : [],
    };
  } catch (error) {
    logger.warn('Failed to detect version update', { error: error.message });
    return null;
  }
}

/**
 * 讀取「關閉視窗時隱藏至系統匣」設定（預設為 true）
 */
function shouldCloseToTray(store = configStore) {
  try {
    const configs = store.get('configs', {});
    const closeToTray = configs?.settings?.closeToTray;
    return typeof closeToTray === 'boolean' ? closeToTray : true;
  } catch (error) {
    logger.warn('Failed to read closeToTray setting, fallback to true', { error: error.message });
    return true;
  }
}

/**
 * 顯示並聚焦主視窗（供系統匣雙擊、選單與 second-instance 共用）
 */
function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow();
    return;
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  if (!mainWindow.isVisible()) {
    mainWindow.show();
  }
  mainWindow.focus();
}

/**
 * 同步系統匣選單狀態至懸浮視窗
 */
function syncTrayMenuWindowState() {
  if (trayMenuWindow && !trayMenuWindow.isDestroyed()) {
    trayMenuWindow.webContents.send('tray:menu-state', trayState);
  }
}

/**
 * 隱藏系統匣懸浮選單
 */
function hideTrayMenu() {
  if (trayMenuWindow && !trayMenuWindow.isDestroyed() && trayMenuWindow.isVisible()) {
    trayMenuWindow.hide();
  }
}

/**
 * 建立自訂系統匣懸浮選單視窗
 */
function createTrayMenuWindow() {
  if (trayMenuWindow && !trayMenuWindow.isDestroyed()) {
    return trayMenuWindow;
  }

  trayMenuWindow = new BrowserWindow({
    width: TRAY_MENU_WIDTH,
    height: TRAY_MENU_HEIGHT,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      enableRemoteModule: false,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  trayMenuWindow.loadFile(path.join(__dirname, 'trayMenu.html'));

  trayMenuWindow.webContents.on('did-finish-load', () => {
    syncTrayMenuWindowState();
  });

  trayMenuWindow.on('blur', () => {
    hideTrayMenu();
  });

  trayMenuWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      hideTrayMenu();
    }
  });

  trayMenuWindow.on('closed', () => {
    trayMenuWindow = null;
  });

  return trayMenuWindow;
}

/**
 * 計算並顯示系統匣懸浮選單
 */
function showTrayMenu() {
  const menuWin = createTrayMenuWindow();
  syncTrayMenuWindowState();

  const cursor = screen.getCursorScreenPoint();
  const { workArea } = screen.getDisplayNearestPoint(cursor);
  const margin = 8;

  let x = Math.round(cursor.x - TRAY_MENU_WIDTH / 2);
  let y = Math.round(cursor.y - TRAY_MENU_HEIGHT + 6);

  if (y < workArea.y + margin) {
    y = Math.round(cursor.y + margin);
  }

  const maxX = workArea.x + workArea.width - TRAY_MENU_WIDTH - margin;
  const maxY = workArea.y + workArea.height - TRAY_MENU_HEIGHT - margin;
  x = Math.max(workArea.x + margin, Math.min(x, maxX));
  y = Math.max(workArea.y + margin, Math.min(y, maxY));

  menuWin.setPosition(x, y, false);
  menuWin.show();
  menuWin.focus();
}

/**
 * 處理系統匣選單點擊動作
 */
function handleTrayAction(action) {
  switch (action) {
    case 'show-window':
      hideTrayMenu();
      showMainWindow();
      break;
    case 'toggle-organizer':
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('tray:toggle-organizer');
      }
      break;
    case 'check-update':
      hideTrayMenu();
      showMainWindow();
      if (mainWindow && !mainWindow.isDestroyed()) {
        const sendCheckUpdate = () => mainWindow.webContents.send('tray:check-update');
        if (mainWindow.webContents.isLoading()) {
          mainWindow.webContents.once('did-finish-load', sendCheckUpdate);
        } else {
          sendCheckUpdate();
        }
      }
      break;
    case 'quit':
      hideTrayMenu();
      isQuitting = true;
      app.quit();
      break;
    case 'close-menu':
      hideTrayMenu();
      break;
    default:
      break;
  }
}

/**
 * 建立系統匣圖示與自訂右鍵選單
 */
function createTray() {
  if (tray) {
    return tray;
  }
  const iconPath = path.join(__dirname, '../resources/ET-real.ico');
  const trayIcon = nativeImage.createFromPath(iconPath);
  tray = new Tray(trayIcon);
  tray.setToolTip('ET Station');

  createTrayMenuWindow();

  tray.on('right-click', () => {
    showTrayMenu();
  });
  tray.on('double-click', () => {
    hideTrayMenu();
    showMainWindow();
  });

  return tray;
}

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
  // 當第二個實例嘗試啟動時，顯示並聚焦現有視窗
  app.on('second-instance', () => {
    showMainWindow();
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

  mainWindow.on('close', (event) => {
    if (!isQuitting && shouldCloseToTray()) {
      event.preventDefault();
      mainWindow.hide();
      logger.info('Main window hidden to system tray');
    }
  });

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
    ipcMain.on('tray:sync-state', (_event, nextState = {}) => {
      if (typeof nextState.organizerRunning === 'boolean') {
        trayState.organizerRunning = nextState.organizerRunning;
      }
      syncTrayMenuWindowState();
    });
    ipcMain.on('tray:action', (_event, action) => {
      handleTrayAction(action);
    });
    ipcMain.handle('update:consume-success-notice', () => {
      const notice = pendingUpdateNotice;
      pendingUpdateNotice = null;
      return notice;
    });
    pendingUpdateNotice = detectVersionUpdate({
      currentVersion: app.getVersion(),
    });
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
    createTray();
    logger.info('Window and tray created successfully');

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
  isQuitting = true;
  if (trayMenuWindow && !trayMenuWindow.isDestroyed()) {
    trayMenuWindow.destroy();
    trayMenuWindow = null;
  }
  if (tray) {
    tray.destroy();
    tray = null;
  }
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
  shouldCloseToTray,
  compareSemver,
  detectVersionUpdate,
};
