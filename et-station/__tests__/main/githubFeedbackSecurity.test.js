/**
 * GitHub Feedback GAS 中繼安全與打包排除測試
 *
 * 1. credentialStore 仍維持 github-feedback 僅主進程可讀（防禦縱深）
 * 2. github:getLabels / github:uploadImage / github:createIssue 透過 GAS Web App 中繼，支援 302 轉導並封鎖非白名單轉導主機
 * 3. electron-builder.json 明確排除 github-token.js、憑證檔與 build/*.js 重複主程序檔案，且 ipcHandlers.js 不依賴 ./github-token
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

const mockUserDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ellen-gh-cred-test-'));
const mockShowOpenDialog = jest.fn();

jest.mock('electron', () => ({
  app: {
    getPath: jest.fn(() => mockUserDataDir),
  },
  safeStorage: {
    isEncryptionAvailable: jest.fn(() => true),
    encryptString: jest.fn((text) => Buffer.from(`enc:${text}`, 'utf8')),
    decryptString: jest.fn((buf) => buf.toString('utf8').replace(/^enc:/, '')),
  },
  dialog: {
    showOpenDialog: (...args) => mockShowOpenDialog(...args),
  },
  ipcMain: { handle: jest.fn() },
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
}));

jest.mock('electron-store', () => jest.fn().mockImplementation(() => ({
  get: jest.fn(() => ({})),
  set: jest.fn(),
})));

jest.mock('../../public/autoUpdater', () => ({
  autoUpdateManager: {},
  UPDATE_MODE: { GITHUB_FIRST: 'github_first' },
}));

const https = require('https');

describe('GitHub Feedback GAS 中繼與安全性', () => {
  let handlers;
  let credentialStore;
  let requestSpy;

  beforeEach(() => {
    jest.clearAllMocks();
    handlers = {};

    const mockIpcMain = {
      handle: jest.fn((channel, fn) => {
        handlers[channel] = fn;
      }),
    };

    credentialStore = require('../../public/credentialStore');
    const { registerIpcHandlers } = require('../../public/ipcHandlers');
    registerIpcHandlers(mockIpcMain, { maskArgsForLog: (t, a) => a }, () => null);
  });

  afterEach(() => {
    if (requestSpy) requestSpy.mockRestore();
    delete process.env.ET_GAS_FEEDBACK_URL;
    const credFile = path.join(mockUserDataDir, 'credentials.dat');
    if (fs.existsSync(credFile)) {
      fs.unlinkSync(credFile);
    }
  });

  test('credential:load 仍禁止對 Renderer 暴露 github-feedback 明文', async () => {
    await handlers['credential:save'](null, 'github-feedback', { token: 'ghp_TestSecret' });
    const loadRes = await handlers['credential:load'](null, 'github-feedback');
    expect(loadRes.success).toBe(false);
    expect(loadRes.credential).toBeUndefined();
    expect(credentialStore.loadCredential('github-feedback')).toEqual({ token: 'ghp_TestSecret' });
  });

  test('getLabels / uploadImage / createIssue 透過 GAS 中繼並正確處理 302 轉導', async () => {
    let callCount = 0;
    requestSpy = jest.spyOn(https, 'request').mockImplementation((options, callback) => {
      const { EventEmitter } = require('events');
      const res = new EventEmitter();
      const req = new EventEmitter();
      req.write = jest.fn();
      req.end = jest.fn(() => {
        callCount += 1;
        // 模擬 GAS POST/GET 先回 302 轉往 script.googleusercontent.com
        if (options.hostname === 'script.google.com') {
          res.statusCode = 302;
          res.headers = { location: `https://script.googleusercontent.com/macros/echo?seq=${callCount}` };
          res.resume = jest.fn();
          callback(res);
          return;
        }
        res.statusCode = 200;
        res.headers = {};
        callback(res);
        if (callCount <= 2) {
          res.emit('data', JSON.stringify({ success: true, labels: [{ id: 1, name: 'bug', color: 'd73a4a' }] }));
        } else if (callCount <= 4) {
          res.emit('data', JSON.stringify({ success: true, url: 'https://example.com/img.png', name: 'shot.png' }));
        } else {
          res.emit('data', JSON.stringify({ success: true, issue: { number: 42, url: 'https://github.com/HuangEllen/ellen-tools/issues/42', title: 'Bug report' } }));
        }
        res.emit('end');
      });
      return req;
    });

    const tempImg = path.join(mockUserDataDir, 'shot.png');
    fs.writeFileSync(tempImg, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]));

    try {
      const labelsRes = await handlers['github:getLabels']();
      expect(labelsRes.success).toBe(true);
      expect(labelsRes.labels).toHaveLength(1);

      mockShowOpenDialog.mockResolvedValue({ canceled: false, filePaths: [tempImg] });
      const selectRes = await handlers['github:selectImages']();
      expect(selectRes.success).toBe(true);

      const uploadRes = await handlers['github:uploadImage'](null, tempImg, 'shot.png');
      expect(uploadRes.success).toBe(true);
      expect(uploadRes.url).toBe('https://example.com/img.png');

      const issueRes = await handlers['github:createIssue'](null, {
        title: 'Bug report',
        body: 'Details',
        labels: ['bug'],
      });
      expect(issueRes.success).toBe(true);
      expect(issueRes.issue.number).toBe(42);
      expect(requestSpy.mock.calls.every(([opts]) =>
        opts.hostname === 'script.google.com' || opts.hostname === 'script.googleusercontent.com'
      )).toBe(true);
    } finally {
      if (fs.existsSync(tempImg)) fs.unlinkSync(tempImg);
    }
  });

  test('封鎖 GAS 轉導至非白名單主機與不合法的 ET_GAS_FEEDBACK_URL', async () => {
    process.env.ET_GAS_FEEDBACK_URL = 'https://evil.example.com/exec';
    const badUrlRes = await handlers['github:getLabels']();
    expect(badUrlRes.success).toBe(false);
    expect(badUrlRes.error).toMatch(/Invalid GAS feedback URL/);
    delete process.env.ET_GAS_FEEDBACK_URL;

    requestSpy = jest.spyOn(https, 'request').mockImplementation((_options, callback) => {
      const { EventEmitter } = require('events');
      const res = new EventEmitter();
      res.statusCode = 302;
      res.headers = { location: 'https://evil.example.com/steal' };
      res.resume = jest.fn();
      const req = new EventEmitter();
      req.write = jest.fn();
      req.end = jest.fn(() => callback(res));
      return req;
    });

    const redirectRes = await handlers['github:getLabels']();
    expect(redirectRes.success).toBe(false);
    expect(redirectRes.error).toMatch(/Blocked GAS redirect host/);
  });
});

describe('打包設定與靜態依賴檢查', () => {
  test('electron-builder.json 明確排除 github-token.js、憑證檔與 build/*.js 重複檔案', () => {
    const builderConfigPath = path.join(__dirname, '../../electron-builder.json');
    const config = JSON.parse(fs.readFileSync(builderConfigPath, 'utf8'));
    expect(Array.isArray(config.files)).toBe(true);

    expect(config.files).toContain('!**/github-token.js');
    expect(config.files).toContain('!**/credentials.dat');
    expect(config.files).toContain('!**/*.credentials');
    expect(config.files).toContain('!**/.env*');
    expect(config.files).toContain('!build/*.js');

    const extraFilter = config.extraResources?.[0]?.filter || [];
    expect(extraFilter).toContain('!**/.env*');
    expect(extraFilter).toContain('!**/credentials.dat');
    expect(extraFilter).toContain('!**/*.credentials');
    expect(extraFilter).toContain('!**/github-token.js');
  });

  test('ipcHandlers.js 不再依賴 public/github-token.js', () => {
    const ipcPath = path.join(__dirname, '../../public/ipcHandlers.js');
    const content = fs.readFileSync(ipcPath, 'utf8');
    expect(content).not.toMatch(/github-token/);
  });
});
