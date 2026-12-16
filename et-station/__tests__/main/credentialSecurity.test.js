/**
 * 憑證安全相關測試
 *
 * 1. 寫 log 前，token / 密碼一定要被遮蔽
 * 2. credentialStore 落地的檔案必須是密文，且位置在 userData（非專案目錄）
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

const mockUserDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ellen-cred-test-'));

// safeStorage 的假實作：用可逆的標記代替真正的 DPAPI，
// 測試重點是「落地的內容不是明文」而不是加密演算法本身
jest.mock('electron', () => ({
  app: {
    getPath: jest.fn(() => mockUserDataDir),
  },
  safeStorage: {
    isEncryptionAvailable: jest.fn(() => true),
    encryptString: jest.fn((text) => Buffer.from(`enc:${text}`, 'utf8')),
    decryptString: jest.fn((buf) => buf.toString('utf8').replace(/^enc:/, '')),
  },
  dialog: {},
  ipcMain: { handle: jest.fn() },
}));

jest.mock('uuid', () => ({ v4: jest.fn(() => 'test-uuid') }));

const SECRET = 'glpat-SuperSecretToken123';

describe('log 遮蔽', () => {
  let manager;

  beforeEach(() => {
    jest.resetModules();
    const PythonProcessManager = require('../../public/pythonProcessManager');
    manager = new PythonProcessManager();
  });

  afterEach(() => {
    if (manager) {
      manager.cleanup();
    }
  });

  test('gitlab-diff 的位置參數 index 2 會被遮蔽', () => {
    const masked = manager.maskArgsForLog('ellen-gitlab-diff', [
      'http://gitlab.example.com/g/p/-/commit/abc123',
      'ellen-huang',
      SECRET,
    ]);

    expect(masked[0]).toContain('commit/abc123');
    expect(masked[1]).toBe('ellen-huang');
    expect(masked[2]).toBe('[REDACTED]');
    expect(JSON.stringify(masked)).not.toContain(SECRET);
  });

  test('具名參數中的 password 會被遮蔽', () => {
    const masked = manager.maskArgsForLog('ellen-source-extract', {
      username: 'ellen-huang',
      password: SECRET,
      ref: 'main',
    });

    expect(masked.password).toBe('[REDACTED]');
    expect(masked.username).toBe('ellen-huang');
    expect(masked.ref).toBe('main');
  });

  test('展開後的命令列參數也會被遮蔽（值比對，不受位置影響）', () => {
    const secrets = manager._collectSecrets('ellen-gitlab-diff', [
      'http://gitlab.example.com/g/p/-/commit/abc123',
      'ellen-huang',
      SECRET,
    ]);
    const cmdArgs = manager._redactForLog(
      ['C:\\tools\\cli_gitlab_diff.py', 'http://x/-/commit/abc', 'ellen-huang', SECRET],
      secrets
    );

    expect(cmdArgs).toContain('[REDACTED]');
    expect(JSON.stringify(cmdArgs)).not.toContain(SECRET);
  });

  test('沒有機密時原樣回傳', () => {
    const args = { input: 'a.txt', output: 'b.txt' };
    expect(manager.maskArgsForLog('ellen-files-list', args)).toEqual(args);
  });
});

describe('credentialStore', () => {
  let credentialStore;

  beforeEach(() => {
    jest.resetModules();
    credentialStore = require('../../public/credentialStore');
  });

  afterEach(() => {
    const file = path.join(mockUserDataDir, 'credentials.dat');
    if (fs.existsSync(file)) {
      fs.unlinkSync(file);
    }
  });

  test('儲存位置在 userData，不在專案目錄', () => {
    const filePath = credentialStore.getFilePath();
    expect(filePath.startsWith(mockUserDataDir)).toBe(true);
    expect(filePath).not.toContain('et-station');
    expect(filePath).not.toContain('ellen-tools-manager');
  });

  test('存取可以往返，且落地檔案不含明文', () => {
    credentialStore.saveCredential('gitlab-diff', {
      username: 'ellen-huang',
      token: SECRET,
    });

    const onDisk = fs.readFileSync(credentialStore.getFilePath(), 'utf8');
    expect(onDisk).not.toContain(SECRET);
    expect(onDisk).not.toContain('ellen-huang');

    expect(credentialStore.loadCredential('gitlab-diff')).toEqual({
      username: 'ellen-huang',
      token: SECRET,
    });
  });

  test('清除後讀不回來', () => {
    credentialStore.saveCredential('gitlab-diff', { username: 'u', token: SECRET });
    credentialStore.clearCredential('gitlab-diff');
    expect(credentialStore.loadCredential('gitlab-diff')).toBeNull();
  });

  test('加密不可用時拒絕儲存，不做明文 fallback', () => {
    const { safeStorage } = require('electron');
    safeStorage.isEncryptionAvailable.mockReturnValueOnce(false);

    expect(() =>
      credentialStore.saveCredential('gitlab-diff', { token: SECRET })
    ).toThrow(/加密/);
    expect(fs.existsSync(credentialStore.getFilePath())).toBe(false);
  });

  test('共用 key gitlab 支援舊版 gitlab-diff 回退讀取，覆寫或清除時同步清理舊 key', async () => {
    jest.doMock('electron-store', () => jest.fn().mockImplementation(() => ({
      get: jest.fn(() => ({})),
      set: jest.fn(),
    })));
    jest.doMock('../../public/autoUpdater', () => ({
      autoUpdateManager: {},
      UPDATE_MODE: { GITHUB_FIRST: 'github_first' },
    }));

    const handlers = {};
    const mockIpcMain = {
      handle: jest.fn((channel, fn) => {
        handlers[channel] = fn;
      }),
    };

    const { registerIpcHandlers } = require('../../public/ipcHandlers');
    registerIpcHandlers(mockIpcMain, { maskArgsForLog: (t, a) => a }, () => null);

    // 模擬舊版僅存過 'gitlab-diff'
    credentialStore.saveCredential('gitlab-diff', {
      username: 'legacy-user',
      token: SECRET,
    });

    // 讀取共用 key 'gitlab' 會自動回退讀到舊版憑證
    const loaded = await handlers['credential:load'](null, 'gitlab');
    expect(loaded.success).toBe(true);
    expect(loaded.credential).toEqual({ username: 'legacy-user', token: SECRET });

    // 寫入共用 key 'gitlab' 後應清掉舊 key 'gitlab-diff'
    const saved = await handlers['credential:save'](null, 'gitlab', {
      username: 'new-user',
      token: 'glpat-NewToken999',
    });
    expect(saved.success).toBe(true);
    expect(credentialStore.loadCredential('gitlab')).toEqual({
      username: 'new-user',
      token: 'glpat-NewToken999',
    });
    expect(credentialStore.loadCredential('gitlab-diff')).toBeNull();

    // 清除共用 key 'gitlab' 後讀不到任何憑證
    const cleared = await handlers['credential:clear'](null, 'gitlab');
    expect(cleared.success).toBe(true);
    expect(credentialStore.loadCredential('gitlab')).toBeNull();
  });
});
