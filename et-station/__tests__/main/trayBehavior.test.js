/**
 * 系統匣與關閉視窗隱藏設定測試
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

const mockUserDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ellen-tray-test-'));

jest.mock('electron', () => ({
  app: {
    getPath: jest.fn(() => mockUserDataDir),
    requestSingleInstanceLock: jest.fn(() => true),
    on: jest.fn(),
    whenReady: jest.fn(() => new Promise(() => {})),
    quit: jest.fn(),
  },
  BrowserWindow: jest.fn(),
  Menu: {
    setApplicationMenu: jest.fn(),
    buildFromTemplate: jest.fn(),
  },
  Tray: jest.fn(),
  nativeImage: {
    createFromPath: jest.fn(),
  },
  screen: {
    getCursorScreenPoint: jest.fn(() => ({ x: 0, y: 0 })),
    getDisplayNearestPoint: jest.fn(() => ({ workArea: { x: 0, y: 0, width: 1920, height: 1080 } })),
  },
  ipcMain: { handle: jest.fn(), on: jest.fn() },
}));

const mockLogger = {
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  debug: jest.fn(),
};

jest.mock('../../public/logger', () => ({
  ipcLogger: mockLogger,
  mainLogger: mockLogger,
  pythonLogger: mockLogger,
}));

jest.mock('electron-store', () => jest.fn().mockImplementation(() => ({
  get: jest.fn(() => ({})),
  set: jest.fn(),
})));

jest.mock('../../public/autoUpdater', () => ({
  autoUpdateManager: {},
  UPDATE_MODE: { GITHUB_FIRST: 'github_first' },
  resolveGitlabHost: jest.fn(() => ''),
}));

const { shouldCloseToTray, compareSemver, detectVersionUpdate } = require('../../public/electron');

describe('shouldCloseToTray', () => {
  test('未設定時預設回傳 true', () => {
    const mockStore = { get: jest.fn(() => ({})) };
    expect(shouldCloseToTray(mockStore)).toBe(true);
  });

  test('settings.closeToTray 為 true 時回傳 true', () => {
    const mockStore = { get: jest.fn(() => ({ settings: { closeToTray: true } })) };
    expect(shouldCloseToTray(mockStore)).toBe(true);
  });

  test('settings.closeToTray 為 false 時回傳 false', () => {
    const mockStore = { get: jest.fn(() => ({ settings: { closeToTray: false } })) };
    expect(shouldCloseToTray(mockStore)).toBe(false);
  });

  test('讀取 store 拋出例外時安全 fallback 回傳 true', () => {
    const mockStore = {
      get: jest.fn(() => {
        throw new Error('store read failed');
      }),
    };
    expect(shouldCloseToTray(mockStore)).toBe(true);
  });
});

describe('detectVersionUpdate', () => {
  const notesMap = {
    '1.2.2': {
      title: '系統匣與分類器強化',
      items: ['功能 A', '功能 B'],
    },
  };

  test('compareSemver 可正確比較版本大小', () => {
    expect(compareSemver('1.2.2', '1.2.1')).toBe(1);
    expect(compareSemver('1.2.1', '1.2.1')).toBe(0);
    expect(compareSemver('1.2.0', '1.2.1')).toBe(-1);
  });

  test('全新安裝（無 lastSeenVersion 且無任何舊設定）不跳更新通知', () => {
    const uStore = { get: jest.fn(() => null), set: jest.fn(), store: {} };
    const cStore = { get: jest.fn(() => ({})) };
    const result = detectVersionUpdate({
      currentVersion: '1.2.2',
      uStore,
      cStore,
      releaseNotesMap: notesMap,
      migratedFromLegacy: false,
    });
    expect(result).toBeNull();
    expect(uStore.set).toHaveBeenCalledWith('lastSeenVersion', '1.2.2');
  });

  test('從舊版（無 lastSeenVersion 但已有舊設定）覆蓋升級時會回傳更新通知', () => {
    const uStore = { get: jest.fn(() => null), set: jest.fn(), store: { updateMode: 'github_first' } };
    const cStore = { get: jest.fn(() => ({})) };
    const result = detectVersionUpdate({
      currentVersion: '1.2.2',
      uStore,
      cStore,
      releaseNotesMap: notesMap,
      migratedFromLegacy: false,
    });
    expect(result).toEqual({
      version: '1.2.2',
      previousVersion: null,
      title: '系統匣與分類器強化',
      items: ['功能 A', '功能 B'],
    });
    expect(uStore.set).toHaveBeenCalledWith('lastSeenVersion', '1.2.2');
  });

  test('從 1.2.1 升級至 1.2.2 時會帶出 previousVersion 與更新內容', () => {
    const uStore = { get: jest.fn(() => '1.2.1'), set: jest.fn(), store: { lastSeenVersion: '1.2.1' } };
    const cStore = { get: jest.fn(() => ({})) };
    const result = detectVersionUpdate({
      currentVersion: '1.2.2',
      uStore,
      cStore,
      releaseNotesMap: notesMap,
      migratedFromLegacy: false,
    });
    expect(result).toEqual({
      version: '1.2.2',
      previousVersion: '1.2.1',
      title: '系統匣與分類器強化',
      items: ['功能 A', '功能 B'],
    });
  });

  test('同版本再次啟動不跳更新通知', () => {
    const uStore = { get: jest.fn(() => '1.2.2'), set: jest.fn(), store: { lastSeenVersion: '1.2.2' } };
    const cStore = { get: jest.fn(() => ({})) };
    const result = detectVersionUpdate({
      currentVersion: '1.2.2',
      uStore,
      cStore,
      releaseNotesMap: notesMap,
      migratedFromLegacy: false,
    });
    expect(result).toBeNull();
  });
});
