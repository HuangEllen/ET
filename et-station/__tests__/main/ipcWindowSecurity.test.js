/**
 * S2：Electron 視窗安全與 IPC 檔案存取白名單防護測試
 *
 * 1. github:selectImages / github:uploadImage 白名單、副檔名、檔案類型（非目錄/符號連結）與 5MB 上限
 * 2. file:readText 敏感路徑黑名單、副檔名白名單、檔案類型與大小上限
 * 3. Electron 主視窗 will-navigate 攔截與 setWindowOpenHandler 一律 deny
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

const mockUserDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ellen-s2-sec-test-'));

const mockShowOpenDialog = jest.fn();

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
  pythonLogger: mockLogger,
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
const { EventEmitter } = require('events');

const FAKE_GH_TOKEN = 'ghp_TestSecretTokenDoNotLog123456';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const JPG_MAGIC = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

describe('S2：IPC 檔案存取白名單防護', () => {
  let handlers;
  let mockWin;
  let requestSpy;
  let tempDir;

  beforeEach(() => {
    jest.clearAllMocks();
    handlers = {};
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ellen-s2-files-'));

    mockWin = new EventEmitter();

    const mockIpcMain = {
      handle: jest.fn((channel, fn) => {
        handlers[channel] = fn;
      }),
    };

    const { registerIpcHandlers } = require('../../public/ipcHandlers');
    registerIpcHandlers(mockIpcMain, { maskArgsForLog: (t, a) => a }, () => mockWin);

    requestSpy = jest.spyOn(https, 'request').mockImplementation((options, callback) => {
      const res = new EventEmitter();
      res.statusCode = 200;
      const req = new EventEmitter();
      req.write = jest.fn();
      req.end = jest.fn(() => {
        callback(res);
        res.emit('data', JSON.stringify({ success: true, url: 'https://example.com/img.png' }));
        res.emit('end');
      });
      return req;
    });
  });

  afterEach(async () => {
    if (requestSpy) requestSpy.mockRestore();
    if (handlers['credential:clear']) {
      await handlers['credential:clear'](null, 'github-feedback');
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe('github:selectImages 與 github:uploadImage 白名單與檔案驗證', () => {
    beforeEach(async () => {
      await handlers['credential:save'](null, 'github-feedback', { token: FAKE_GH_TOKEN });
    });

    test('未透過 github:selectImages 選取的檔案，github:uploadImage 必須拒絕上傳', async () => {
      const arbitraryFile = path.join(tempDir, 'secret.png');
      fs.writeFileSync(arbitraryFile, PNG_MAGIC);

      const res = await handlers['github:uploadImage'](null, arbitraryFile, 'secret.png');
      expect(res.success).toBe(false);
      expect(res.error).toMatch(/白名單|授權|選圖/);
      expect(requestSpy).not.toHaveBeenCalled();
    });

    test('透過 github:selectImages 選取的合法圖片可上傳，忽略渲染端偽造 fileName，且上傳成功後與視窗關閉時清理白名單', async () => {
      const img1 = path.join(tempDir, 'valid1.PNG');
      const img2 = path.join(tempDir, 'valid2.jpg');
      fs.writeFileSync(img1, PNG_MAGIC);
      fs.writeFileSync(img2, JPG_MAGIC);

      mockShowOpenDialog.mockResolvedValue({ canceled: false, filePaths: [img1, img2] });

      const selectRes = await handlers['github:selectImages']();
      expect(selectRes.success).toBe(true);
      expect(selectRes.files).toHaveLength(2);

      // 即使渲染端傳入 evil.html，實際上傳路徑仍應使用受信任檔名 valid1.PNG
      const uploadRes1 = await handlers['github:uploadImage'](null, img1, 'evil.html');
      expect(uploadRes1.success).toBe(true);
      expect(uploadRes1.name).toBe('valid1.PNG');
      expect(requestSpy).toHaveBeenCalledTimes(1);
      const sentReq = requestSpy.mock.results[0].value;
      const sentBody = JSON.parse(sentReq.write.mock.calls[0][0]);
      expect(sentBody.action).toBe('uploadImage');
      expect(sentBody.name).toBe('valid1.PNG');

      // 上傳成功後應已從白名單移除，重複上傳同一路徑應被拒絕
      const replayRes = await handlers['github:uploadImage'](null, img1, 'valid1.PNG');
      expect(replayRes.success).toBe(false);

      // 視窗關閉後，未上傳的 img2 也應被清空
      mockWin.emit('closed');
      const afterCloseRes = await handlers['github:uploadImage'](null, img2, 'valid2.jpg');
      expect(afterCloseRes.success).toBe(false);
    });

    test('拒絕偽造副檔名的非圖片內容（Magic Bytes 不符）', async () => {
      const fakePng = path.join(tempDir, 'spoofed.png');
      fs.writeFileSync(fakePng, Buffer.from('<script>alert(1)</script>'));

      mockShowOpenDialog.mockResolvedValue({ canceled: false, filePaths: [fakePng] });
      await handlers['github:selectImages']();

      const res = await handlers['github:uploadImage'](null, fakePng, 'spoofed.png');
      expect(res.success).toBe(false);
      expect(res.error).toMatch(/格式不符/);
      expect(requestSpy).not.toHaveBeenCalled();
    });

    test('拒絕非允許副檔名、目錄與超過 5MB 的圖片檔案', async () => {
      const txtFile = path.join(tempDir, 'not-image.txt');
      fs.writeFileSync(txtFile, 'hello');

      const subDir = path.join(tempDir, 'folder.png');
      fs.mkdirSync(subDir);

      const bigImg = path.join(tempDir, 'huge.png');
      fs.writeFileSync(bigImg, Buffer.alloc(5 * 1024 * 1024 + 1));

      mockShowOpenDialog.mockResolvedValue({
        canceled: false,
        filePaths: [txtFile, subDir, bigImg],
      });
      await handlers['github:selectImages']();

      const resTxt = await handlers['github:uploadImage'](null, txtFile, 'not-image.txt');
      expect(resTxt.success).toBe(false);

      const resDir = await handlers['github:uploadImage'](null, subDir, 'folder.png');
      expect(resDir.success).toBe(false);

      const resBig = await handlers['github:uploadImage'](null, bigImg, 'huge.png');
      expect(resBig.success).toBe(false);
      expect(resBig.error).toMatch(/5MB/);

      expect(requestSpy).not.toHaveBeenCalled();
    });

    test('拒絕符號連結檔案上傳', async () => {
      const targetImg = path.join(tempDir, 'real.png');
      const linkImg = path.join(tempDir, 'link.png');
      fs.writeFileSync(targetImg, Buffer.from('png-data'));

      try {
        fs.symlinkSync(targetImg, linkImg);
      } catch {
        // Windows 無權限建立 symlink 時改用 lstatSync spy 模擬
        const origLstat = fs.lstatSync;
        const lstatSpy = jest.spyOn(fs, 'lstatSync').mockImplementation((p) => {
          if (path.resolve(p) === path.resolve(linkImg)) {
            return {
              isSymbolicLink: () => true,
              isFile: () => false,
              size: 8,
            };
          }
          return origLstat(p);
        });
        fs.writeFileSync(linkImg, Buffer.from('png-data'));

        mockShowOpenDialog.mockResolvedValue({ canceled: false, filePaths: [linkImg] });
        await handlers['github:selectImages']();
        const res = await handlers['github:uploadImage'](null, linkImg, 'link.png');
        expect(res.success).toBe(false);
        lstatSpy.mockRestore();
        return;
      }

      mockShowOpenDialog.mockResolvedValue({ canceled: false, filePaths: [linkImg] });
      await handlers['github:selectImages']();
      const res = await handlers['github:uploadImage'](null, linkImg, 'link.png');
      expect(res.success).toBe(false);
      expect(requestSpy).not.toHaveBeenCalled();
    });
  });

  describe('file:readText 安全邊界防護', () => {
    test('允許讀取正常的 organizer-log.jsonl 檔案', async () => {
      const logFile = path.join(tempDir, 'organizer-log.jsonl');
      fs.writeFileSync(logFile, '{"action":"move"}\n', 'utf8');

      const res = await handlers['file:readText'](null, logFile);
      expect(res.success).toBe(true);
      expect(res.content).toBe('{"action":"move"}\n');
    });

    test('檔案不存在時維持回傳空字串', async () => {
      const missingLog = path.join(tempDir, 'organizer-log.jsonl');
      const res = await handlers['file:readText'](null, missingLog);
      expect(res).toEqual({ success: true, content: '' });
    });

    test('拒絕 UNC 網路路徑與裝置路徑', async () => {
      const uncRes = await handlers['file:readText'](null, '\\\\evil-server\\share\\organizer-log.jsonl');
      expect(uncRes.success).toBe(false);
      expect(uncRes.error).toMatch(/UNC/);

      const deviceRes = await handlers['file:readText'](null, '//evil-server/share/organizer-log.jsonl');
      expect(deviceRes.success).toBe(false);

      const mixedUnc1 = await handlers['file:readText'](null, '/\\evil\\s\\organizer-log.jsonl');
      expect(mixedUnc1.success).toBe(false);
      expect(mixedUnc1.error).toMatch(/UNC/);

      const mixedUnc2 = await handlers['file:readText'](null, '\\/evil/s/organizer-log.jsonl');
      expect(mixedUnc2.success).toBe(false);
      expect(mixedUnc2.error).toMatch(/UNC/);
    });

    test('拒絕路徑遍歷（..）與敏感路徑（.ssh、credentials.dat、.env、github-token.js）', async () => {
      const sshDir = path.join(tempDir, '.ssh');
      fs.mkdirSync(sshDir);
      const sshLog = path.join(sshDir, 'organizer-log.jsonl');
      fs.writeFileSync(sshLog, 'secret', 'utf8');

      const credFile = path.join(tempDir, 'credentials.dat');
      fs.writeFileSync(credFile, 'encrypted', 'utf8');

      const envFile = path.join(tempDir, '.env.local');
      fs.writeFileSync(envFile, 'SECRET=1', 'utf8');

      const tokenJs = path.join(tempDir, 'github-token.js');
      fs.writeFileSync(tokenJs, 'module.exports = "ghp_xxx";', 'utf8');

      const traversal = await handlers['file:readText'](null, '../organizer-log.jsonl');
      expect(traversal.success).toBe(false);

      const resSsh = await handlers['file:readText'](null, sshLog);
      expect(resSsh.success).toBe(false);

      const resCred = await handlers['file:readText'](null, credFile);
      expect(resCred.success).toBe(false);

      const resEnv = await handlers['file:readText'](null, envFile);
      expect(resEnv.success).toBe(false);

      const resToken = await handlers['file:readText'](null, tokenJs);
      expect(resToken.success).toBe(false);
    });

    test('拒絕非白名單檔名（如任意 .txt/.js）與超過 10MB 的檔案', async () => {
      const txtFile = path.join(tempDir, 'notes.txt');
      fs.writeFileSync(txtFile, 'arbitrary text', 'utf8');

      const jsFile = path.join(tempDir, 'app.js');
      fs.writeFileSync(jsFile, 'console.log(1);', 'utf8');

      const hugeLog = path.join(tempDir, 'organizer-log.jsonl');
      fs.writeFileSync(hugeLog, Buffer.alloc(10 * 1024 * 1024 + 1, 'a'));

      const resTxt = await handlers['file:readText'](null, txtFile);
      expect(resTxt.success).toBe(false);

      const resJs = await handlers['file:readText'](null, jsFile);
      expect(resJs.success).toBe(false);

      const resHuge = await handlers['file:readText'](null, hugeLog);
      expect(resHuge.success).toBe(false);
    });
  });
});

describe('S2：Electron 主視窗安全設定', () => {
  test('will-navigate 僅允許開發伺服器或應用自身頁面，並攔截外部網址；setWindowOpenHandler 一律 deny', () => {
    const { applyWindowSecurity } = require('../../public/electron');

    const listeners = {};
    let openHandler = null;
    const mockWindow = {
      webContents: {
        on: jest.fn((eventName, cb) => {
          listeners[eventName] = cb;
        }),
        setWindowOpenHandler: jest.fn((cb) => {
          openHandler = cb;
        }),
      },
    };

    const prodHtmlPath = path.resolve(__dirname, '../../build/index.html');
    applyWindowSecurity(mockWindow, {
      isDev: false,
      devPort: 3388,
      prodHtmlPath,
    });

    expect(typeof listeners['will-navigate']).toBe('function');
    expect(typeof openHandler).toBe('function');

    // setWindowOpenHandler 一律 deny
    expect(openHandler({ url: 'https://evil.example.com' })).toEqual({ action: 'deny' });
    expect(openHandler({ url: 'http://localhost:3388' })).toEqual({ action: 'deny' });

    // 正式模式：允許自身 index.html，阻擋外部網址與其他本機檔案
    const allowedEvent = { preventDefault: jest.fn() };
    const { pathToFileURL } = require('url');
    listeners['will-navigate'](allowedEvent, pathToFileURL(prodHtmlPath).href);
    expect(allowedEvent.preventDefault).not.toHaveBeenCalled();

    const blockedExternalEvent = { preventDefault: jest.fn() };
    listeners['will-navigate'](blockedExternalEvent, 'https://evil.example.com/phish');
    expect(blockedExternalEvent.preventDefault).toHaveBeenCalledTimes(1);

    const blockedFileEvent = { preventDefault: jest.fn() };
    listeners['will-navigate'](blockedFileEvent, 'file:///C:/Windows/System32/drivers/etc/hosts');
    expect(blockedFileEvent.preventDefault).toHaveBeenCalledTimes(1);
  });

  test('開發模式下 will-navigate 僅允許 localhost 指定 devPort', () => {
    const { applyWindowSecurity } = require('../../public/electron');

    const listeners = {};
    const mockWindow = {
      webContents: {
        on: jest.fn((eventName, cb) => {
          listeners[eventName] = cb;
        }),
        setWindowOpenHandler: jest.fn(),
      },
    };

    applyWindowSecurity(mockWindow, {
      isDev: true,
      devPort: 3388,
      prodHtmlPath: path.resolve(__dirname, '../../build/index.html'),
    });

    const devEvent = { preventDefault: jest.fn() };
    listeners['will-navigate'](devEvent, 'http://localhost:3388/#/feedback');
    expect(devEvent.preventDefault).not.toHaveBeenCalled();

    const wrongPortEvent = { preventDefault: jest.fn() };
    listeners['will-navigate'](wrongPortEvent, 'http://localhost:9999/');
    expect(wrongPortEvent.preventDefault).toHaveBeenCalledTimes(1);

    const externalEvent = { preventDefault: jest.fn() };
    listeners['will-navigate'](externalEvent, 'https://github.com');
    expect(externalEvent.preventDefault).toHaveBeenCalledTimes(1);
  });
});
