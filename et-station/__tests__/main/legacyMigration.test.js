const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  MARKER_FILE,
  migrateLegacyUserDataFromPaths,
} = require('../../public/legacyMigration');

describe('legacyMigration', () => {
  let tmpRoot;
  let appDataDir;
  let userDataDir;

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'et-station-migrate-'));
    appDataDir = path.join(tmpRoot, 'AppData');
    userDataDir = path.join(appDataDir, 'et-station');
    fs.mkdirSync(appDataDir, { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  test('找不到舊版目錄時不動作且不建立新目錄', () => {
    const res = migrateLegacyUserDataFromPaths({ appDataDir, userDataDir });
    expect(res.migrated).toBe(false);
    expect(res.reason).toBe('no-legacy-data');
    expect(fs.existsSync(userDataDir)).toBe(false);
  });

  test('自動從 ellen-tools-manager 複製設定、歷史、啟動台與憑證，且保留舊檔', () => {
    const legacyDir = path.join(appDataDir, 'ellen-tools-manager');
    fs.mkdirSync(legacyDir, { recursive: true });
    fs.writeFileSync(path.join(legacyDir, 'configs.json'), '{"theme":"dark"}', 'utf8');
    fs.writeFileSync(path.join(legacyDir, 'history.json'), '[]', 'utf8');
    fs.writeFileSync(path.join(legacyDir, 'launcher-config.yaml'), 'categories: []\n', 'utf8');
    fs.writeFileSync(path.join(legacyDir, 'credentials.dat'), '{"k":{"v":1}}', 'utf8');
    fs.writeFileSync(path.join(legacyDir, 'Local State'), '{"os_crypt":{}}', 'utf8');
    // 不應複製的 Chromium 雜檔
    fs.writeFileSync(path.join(legacyDir, 'Preferences'), '{}', 'utf8');

    const res = migrateLegacyUserDataFromPaths({ appDataDir, userDataDir });

    expect(res.migrated).toBe(true);
    expect(res.copiedFiles).toEqual(
      expect.arrayContaining([
        'configs.json',
        'history.json',
        'launcher-config.yaml',
        'credentials.dat',
        'Local State',
      ])
    );
    expect(res.copiedFiles).not.toContain('Preferences');
    expect(fs.readFileSync(path.join(userDataDir, 'configs.json'), 'utf8')).toBe(
      '{"theme":"dark"}'
    );
    expect(fs.existsSync(path.join(userDataDir, 'Preferences'))).toBe(false);
    expect(fs.existsSync(path.join(userDataDir, MARKER_FILE))).toBe(true);
    // 非破壞性複製：舊檔案仍在
    expect(fs.existsSync(path.join(legacyDir, 'configs.json'))).toBe(true);
  });

  test('已存在標記檔或較新設定檔時不會重複遷移或覆蓋', () => {
    const legacyDir = path.join(appDataDir, 'ellen-tools-manager');
    fs.mkdirSync(legacyDir, { recursive: true });
    fs.mkdirSync(userDataDir, { recursive: true });

    fs.writeFileSync(path.join(legacyDir, 'configs.json'), '{"theme":"old"}', 'utf8');
    fs.writeFileSync(path.join(legacyDir, 'history.json'), '[{"id":1}]', 'utf8');
    fs.writeFileSync(path.join(userDataDir, 'configs.json'), '{"theme":"new"}', 'utf8');

    const first = migrateLegacyUserDataFromPaths({ appDataDir, userDataDir });
    expect(first.migrated).toBe(true);
    expect(first.copiedFiles).toEqual(['history.json']);
    expect(fs.readFileSync(path.join(userDataDir, 'configs.json'), 'utf8')).toBe(
      '{"theme":"new"}'
    );

    const second = migrateLegacyUserDataFromPaths({ appDataDir, userDataDir });
    expect(second.migrated).toBe(false);
    expect(second.reason).toBe('already-migrated');
  });
});
