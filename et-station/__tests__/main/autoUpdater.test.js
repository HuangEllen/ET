/**
 * AutoUpdateManager GitLab 主機 / URL 對應測試
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

const mockUserDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ellen-updater-test-'));

jest.mock('electron', () => ({
  app: {
    getPath: jest.fn(() => mockUserDataDir),
    isPackaged: false,
  },
}));

jest.mock('electron-updater', () => ({
  autoUpdater: {
    autoDownload: false,
    autoInstallOnAppQuit: false,
    on: jest.fn(),
    setFeedURL: jest.fn(),
    checkForUpdates: jest.fn(),
  },
}));

describe('AutoUpdateManager GitLab host/URL wiring', () => {
  let autoUpdateManager;
  let UPDATE_SOURCES;
  let buildGitLabFeedUrl;
  let resolveGitlabHost;

  beforeEach(() => {
    delete process.env.ET_GITLAB_HOST;
    jest.resetModules();
    ({
      autoUpdateManager,
      UPDATE_SOURCES,
      buildGitLabFeedUrl,
      resolveGitlabHost,
    } = require('../../public/autoUpdater'));
  });

  afterEach(() => {
    delete process.env.ET_GITLAB_HOST;
  });

  test('buildGitLabFeedUrl 將純主機轉為含預設 releases 路徑的 URL', () => {
    expect(buildGitLabFeedUrl('https://gitlab.example.com')).toBe(
      'https://gitlab.example.com/ellen-huang/et/-/releases'
    );
    expect(buildGitLabFeedUrl('10.2.3.4:9090/')).toBe(
      'http://10.2.3.4:9090/ellen-huang/et/-/releases'
    );
  });

  test('buildGitLabFeedUrl 保留完整 releases URL 並移除尾斜線', () => {
    expect(buildGitLabFeedUrl('https://git.internal/team/app/-/releases/')).toBe(
      'https://git.internal/team/app/-/releases'
    );
  });

  test('未設定 ET_GITLAB_HOST 時，空白或舊佔位符 gitlab.your-company.com 回傳空字串（不洩漏內網 IP）', () => {
    expect(buildGitLabFeedUrl('gitlab.your-company.com')).toBe('');
    expect(buildGitLabFeedUrl('')).toBe('');
    expect(UPDATE_SOURCES.gitlab.host).toBe('');
    expect(UPDATE_SOURCES.gitlab.url).toBe('');
    expect(() => autoUpdateManager._setFeedURL('gitlab')).toThrow(/not configured/);
  });

  test('設定 ET_GITLAB_HOST 環境變數時，會作為預設 GitLab 主機注入', () => {
    process.env.ET_GITLAB_HOST = 'https://gitlab.corp.example';
    jest.resetModules();
    const fresh = require('../../public/autoUpdater');
    expect(fresh.UPDATE_SOURCES.gitlab.host).toBe('https://gitlab.corp.example');
    expect(fresh.UPDATE_SOURCES.gitlab.url).toBe(
      'https://gitlab.corp.example/ellen-huang/et/-/releases'
    );
    expect(fresh.buildGitLabFeedUrl('')).toBe(
      'https://gitlab.corp.example/ellen-huang/et/-/releases'
    );
  });

  test('setGitLabHost 會同步更新 UPDATE_SOURCES.gitlab.url 供 generic provider 使用', () => {
    const res = autoUpdateManager.setGitLabHost('http://10.9.9.9:8080');
    expect(res.success).toBe(true);
    expect(UPDATE_SOURCES.gitlab.host).toBe('http://10.9.9.9:8080');
    expect(UPDATE_SOURCES.gitlab.url).toBe('http://10.9.9.9:8080/ellen-huang/et/-/releases');
    expect(autoUpdateManager.getStatus().sources.gitlab.url).toBe(
      'http://10.9.9.9:8080/ellen-huang/et/-/releases'
    );
  });

  test('initialize 傳入既有 userData gitlabHost 會同步更新 UPDATE_SOURCES.gitlab.url', () => {
    autoUpdateManager.initialize(null, { gitlabHost: 'https://gitlab.internal.local' });
    expect(UPDATE_SOURCES.gitlab.url).toBe('https://gitlab.internal.local/ellen-huang/et/-/releases');
  });

  test('resolveGitlabHost 共用邏輯正確保留既有設定並過濾空白與舊佔位符', () => {
    expect(resolveGitlabHost('http://10.8.8.8:8080')).toBe('http://10.8.8.8:8080');
    expect(resolveGitlabHost('gitlab.your-company.com')).toBe('');
    expect(resolveGitlabHost('')).toBe('');
    expect(resolveGitlabHost(undefined)).toBe('');
  });
});
