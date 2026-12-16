'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const { parseSshConfig } = require('../../public/launcher/sshConfigParser');
const { applySshEntries, matchesWildcard } = require('../../public/launcher/sshHostImporter');
const {
  checkSshItem,
  checkSshArgs,
  isValidHost,
  isValidUser,
  isValidSshArgs,
} = require('../../public/launcher/sshPolicy');
const { checkUrl, isValidBrowserProfile } = require('../../public/launcher/urlPolicy');
const { detectPath, suggestCategory } = require('../../public/launcher/itemDetector');
const { parseConfig } = require('../../public/launcher/configLoader');
const {
  addItemToYaml,
  updateItemInYaml,
  setFavoriteInYaml,
  removeItemFromYaml,
  addCategoryToYaml,
  renameCategoryInYaml,
  removeCategoryFromYaml,
  reorderCategoriesInYaml,
  updateSshSettingsInYaml,
  writeConfigSafely,
} = require('../../public/launcher/configWriter');
const { LauncherManager } = require('../../public/launcher/launcherManager');
const {
  buildLaunchPlan,
  buildSshCommand,
  buildScriptCommand,
  buildSpringBootCommand,
  getPrecheck,
} = require('../../public/launcher/launchPlanner');
const { PROD_TAB_COLOR } = require('../../public/launcher/constants');

describe('SSH Config Parser & Policy & Importer', () => {
  test('parseSshConfig parses hosts, skips wildcards, picks first alias, first-value-wins', () => {
    const sample = `
# Global defaults
Host *
  ServerAliveInterval 60

Host web-01 10.0.0.11
  HostName 10.0.0.11
  User deploy
  Port 2222
  User ignored-second-user

Host *.internal !bastion
  User ops

Host erp-prod
  HostName "10.1.9.10"
  User ops

Match host foo
  User bar
`;
    const entries = parseSshConfig(sample);
    expect(entries).toHaveLength(2);
    expect(entries[0]).toEqual({
      alias: 'web-01',
      hostName: '10.0.0.11',
      user: 'deploy',
      port: 2222,
    });
    expect(entries[1]).toEqual({
      alias: 'erp-prod',
      hostName: '10.1.9.10',
      user: 'ops',
      port: null,
    });
  });

  test('SshPolicy blocks dash-prefixed host/user option injection', () => {
    expect(isValidHost('-oProxyCommand=calc')).toBe(false);
    expect(isValidUser('-evil')).toBe(false);
    expect(isValidHost('10.0.0.11')).toBe(true);
    expect(isValidHost('web-prod.local')).toBe(true);
    expect(checkSshItem({ host: '-oProxyCommand=evil' })).toMatch(/格式不正確/);
    expect(checkSshItem({ host: '10.0.0.1', port: 70000 })).toMatch(/1–65535/);
    expect(checkSshItem({ host: '10.0.0.1', user: 'deploy', port: 22, env: 'prod' })).toBeNull();
  });

  test('SshPolicy allows valid SSH args and blocks newline / PowerShell injection payloads', () => {
    const validArgsList = [
      '',
      '   ',
      null,
      undefined,
      '-L 5432:localhost:5432',
      '-L [::1]:5432:localhost:5432 -N',
      '-R 8080:127.0.0.1:80',
      '-D 1080',
      '-J bastion.example.com,jump2',
      '-v -N -o ServerAliveInterval=60',
      '-o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null',
    ];
    for (const args of validArgsList) {
      expect(isValidSshArgs(args)).toBe(true);
      expect(checkSshArgs(args)).toBeNull();
      expect(checkSshItem({ host: '10.0.0.1', args })).toBeNull();
    }

    const injectionPayloads = [
      '-L 5432:localhost:5432\ncalc.exe',
      '-N\r\nwhoami',
      '-N; calc.exe',
      '-N | Out-Host',
      '-N & calc.exe',
      '-N && whoami',
      '-N `calc',
      '-N $(calc.exe)',
      '-o User=$env:USERNAME',
      '-N > C:\\temp\\out.txt',
      '-N < C:\\temp\\in.txt',
      '-N (calc)',
      '-N {calc}',
      "-o ProxyCommand='calc'",
      '-o ProxyCommand="calc"',
      12345,
    ];
    for (const payload of injectionPayloads) {
      expect(isValidSshArgs(payload)).toBe(false);
      expect(checkSshArgs(payload)).not.toBeNull();
      expect(checkSshItem({ host: '10.0.0.1', args: payload })).not.toBeNull();
    }
  });

  test('SshHostImporter supports exclude, prodHosts wildcards, and manual override priority', () => {
    expect(matchesWildcard('erp-prod', ['*-prod'])).toBe(true);
    expect(matchesWildcard('github.com', ['github.com'])).toBe(true);

    const config = {
      ssh: {
        importConfig: true,
        category: '主機連線',
        exclude: ['github.com'],
        prodHosts: ['*-prod'],
      },
      categories: [
        {
          name: '主機連線',
          items: [
            {
              name: '手動覆蓋 web-01',
              type: 'ssh',
              host: 'web-01',
              user: 'custom',
              isImported: false,
            },
          ],
        },
      ],
    };

    const warnings = [];
    applySshEntries(
      config,
      [
        { alias: 'web-01', hostName: '10.0.0.11', user: 'deploy', port: 22 },
        { alias: 'github.com', hostName: 'github.com', user: 'git', port: 22 },
        { alias: 'erp-prod', hostName: '10.1.9.10', user: 'ops', port: 2222 },
        { alias: '-oBadHost', hostName: '1.2.3.4', user: 'x', port: 22 },
      ],
      warnings
    );

    const sshItems = config.categories[0].items;
    expect(sshItems).toHaveLength(2);
    expect(sshItems[0].name).toBe('手動覆蓋 web-01');
    expect(sshItems[1]).toMatchObject({
      name: 'erp-prod',
      host: 'erp-prod',
      env: 'prod',
      isProd: true,
      isImported: true,
      source: 'ssh-config',
      description: 'ops@10.1.9.10:2222',
    });
    expect(warnings).toHaveLength(1);
  });
});

describe('URL Policy', () => {
  test('allows http/https and configured custom schemes, blocks file/UNC/dangerous schemes', () => {
    expect(checkUrl('https://github.com', ['obsidian'])).toBeNull();
    expect(checkUrl('obsidian://open?vault=notes', ['obsidian'])).toBeNull();
    expect(checkUrl('file:///C:/Windows/win.ini', ['file'])).toMatch(/不允許/);
    expect(checkUrl('\\\\server\\share\\file.txt', [])).toMatch(/UNC/);
    expect(checkUrl('javascript:alert(1)', ['javascript'])).toMatch(/不允許/);
    expect(checkUrl('C:\\Windows\\notepad.exe', [])).toMatch(/完整網址/);
    expect(isValidBrowserProfile('Profile 1')).toBe(true);
    expect(isValidBrowserProfile('--remote-debugging-port=9222')).toBe(false);
  });
});

describe('ItemDetector & Category Suggestion', () => {
  let tmpDir;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ellen-launcher-detect-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  test('detects .lnk shortcut suffix stripping, .url, compose, springboot, vscode, and folder', () => {
    const lnkPath = path.join(tmpDir, 'DBeaver - 捷徑.lnk');
    fs.writeFileSync(lnkPath, '');
    expect(detectPath(lnkPath)).toEqual({ name: 'DBeaver', type: 'app', path: lnkPath });

    const urlPath = path.join(tmpDir, 'Swagger.url');
    fs.writeFileSync(urlPath, '[InternetShortcut]\r\nURL=http://localhost:8080/swagger\r\n');
    expect(detectPath(urlPath)).toEqual({
      name: 'Swagger',
      type: 'url',
      url: 'http://localhost:8080/swagger',
    });

    const composePath = path.join(tmpDir, 'compose.yaml');
    fs.writeFileSync(composePath, 'services: {}\n');
    const detectedCompose = detectPath(composePath);
    expect(detectedCompose.type).toBe('compose');
    expect(detectedCompose.file).toBe(composePath);

    const sbDir = path.join(tmpDir, 'order-service');
    fs.mkdirSync(sbDir);
    fs.writeFileSync(path.join(sbDir, 'pom.xml'), '<project/>');
    expect(detectPath(sbDir)).toEqual({
      name: 'order-service',
      type: 'springboot',
      path: sbDir,
    });

    const vsDir = path.join(tmpDir, 'frontend-app');
    fs.mkdirSync(vsDir);
    fs.writeFileSync(path.join(vsDir, 'package.json'), '{}');
    expect(detectPath(vsDir)).toEqual({
      name: 'frontend-app',
      type: 'vscode',
      path: vsDir,
    });

    const plainDir = path.join(tmpDir, 'docs');
    fs.mkdirSync(plainDir);
    expect(detectPath(plainDir)).toEqual({
      name: 'docs',
      type: 'folder',
      path: plainDir,
    });

    expect(suggestCategory('ssh', ['開發工具', '主機連線', '網站'])).toBe('主機連線');
    expect(suggestCategory('url', ['開發工具', '主機連線', '網站'])).toBe('網站');
  });
});

describe('ConfigLoader & ConfigWriter (Surgical YAML Edit + Backup)', () => {
  test('parses valid config, sorts by priority, sets favorite fallback, and reports syntax error line', () => {
    const yamlText = `
categories:
  - name: 開發工具
    items:
      - name: Low
        type: app
        path: C:\\a.exe
        priority: 5
      - name: Top
        type: app
        path: C:\\b.exe
        priority: 1
      - name: ExplicitFav
        type: url
        url: https://example.com
        favorite: true
`;
    const res = parseConfig(yamlText, { includeSshImport: false });
    expect(res.success).toBe(true);
    const items = res.config.categories[0].items;
    expect(items.map((i) => i.name)).toEqual(['Top', 'Low', 'ExplicitFav']);
    expect(items[0].isFavorite).toBe(true);
    expect(items[1].isFavorite).toBe(false);
    expect(items[2].isFavorite).toBe(true);

    const bad = parseConfig('categories:\n  - name: [broken\n', { includeSshImport: false });
    expect(bad.success).toBe(false);
    expect(bad.errorLine).toBeGreaterThan(0);
  });

  test('surgically adds, toggles favorite (block & flow), removes items, preserves comments, and creates .bak', () => {
    const original = `# Header comment\ncategories:\n  - name: 開發工具\n    items:\n      - { name: Quick, type: url, url: 'https://example.com' }\n  - name: 空分類\n    items: []  # keep comment\n`;

    const afterAdd = addItemToYaml(original, '空分類', {
      name: 'MyApp',
      type: 'app',
      path: 'C:\\app.exe',
    });
    expect(afterAdd).toContain('# Header comment');
    expect(afterAdd).toContain('# keep comment');
    expect(afterAdd).toContain("name: 'MyApp'");

    const afterFlowFav = setFavoriteInYaml(afterAdd, '開發工具', 'Quick', true);
    expect(afterFlowFav).toContain('favorite: true }');

    const afterBlockFav = setFavoriteInYaml(afterFlowFav, '空分類', 'MyApp', true);
    expect(afterBlockFav).toContain('favorite: true');

    const afterRemove = removeItemFromYaml(afterBlockFav, '空分類', 'MyApp');
    expect(afterRemove).toContain('items: []  # keep comment');

    const afterSsh = updateSshSettingsInYaml(afterRemove, {
      importConfig: true,
      configPath: '%USERPROFILE%\\.ssh\\config',
      category: '主機連線',
      prodHosts: ['*-prod'],
      exclude: ['github.com'],
    });
    expect(afterSsh).toContain("prodHosts: ['*-prod']");
    expect(afterSsh).toContain("exclude: ['github.com']");

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ellen-launcher-bak-'));
    try {
      const cfgPath = path.join(tmpDir, 'launcher-config.yaml');
      fs.writeFileSync(cfgPath, original, 'utf8');
      writeConfigSafely(cfgPath, afterSsh);
      expect(fs.readFileSync(`${cfgPath}.bak`, 'utf8')).toBe(original);
      expect(fs.readFileSync(cfgPath, 'utf8')).toBe(afterSsh);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test('supports yamlIndex targeting for duplicate names and in-place / cross-category updateItemInYaml', () => {
    const dupYaml = `# Top comment
categories:
  - name: 開發工具
    items:
      - name: SameName
        type: app
        path: 'C:\\first.exe'
      - name: SameName
        type: app
        path: 'C:\\second.exe'
  - name: 網站
    items: []
`;
    // 透過 yamlIndex 精準刪除第二筆同名項目
    const afterRemoveSecond = removeItemFromYaml(dupYaml, '開發工具', 'SameName', 1);
    expect(afterRemoveSecond).toContain('first.exe');
    expect(afterRemoveSecond).not.toContain('second.exe');

    // 同分類就地編輯並保留註解與 params
    const afterEdit = updateItemInYaml(
      afterRemoveSecond,
      '開發工具',
      'SameName',
      '開發工具',
      {
        name: 'RenamedTool',
        type: 'script',
        path: 'D:\\deploy.ps1',
        params: [{ name: 'Tag', type: 'text', required: true }],
      },
      0
    );
    expect(afterEdit).toContain('# Top comment');
    expect(afterEdit).toContain("name: 'RenamedTool'");
    expect(afterEdit).toContain("name: 'Tag'");

    // 跨分類移動編輯
    const afterMove = updateItemInYaml(
      afterEdit,
      '開發工具',
      'RenamedTool',
      '網站',
      { name: 'Portal', type: 'url', url: 'https://example.com' },
      0
    );
    expect(afterMove).toContain('items: []');
    expect(afterMove).toContain("name: 'Portal'");
  });

  test('supports category CRUD and reordering while preserving comments and moving items', () => {
    const baseYaml = `# Top header
categories:
  - name: 開發工具  # dev tools
    items:
      - name: 記事本
        type: app
        path: 'C:\\Windows\\System32\\notepad.exe'

  - name: 主機連線
    items: []
      # - name: 範例主機
      #   type: ssh

  - name: 網站
    items:
      - name: GitHub
        type: url
        url: 'https://github.com'
`;

    // 新增空白分類
    const added = addCategoryToYaml(baseYaml, 'AI 工具');
    const parsedAdded = parseConfig(added, { includeSshImport: false });
    expect(parsedAdded.success).toBe(true);
    expect(parsedAdded.config.categories.map((c) => c.name)).toEqual([
      '開發工具',
      '主機連線',
      '網站',
      'AI 工具',
    ]);
    expect(() => addCategoryToYaml(added, 'AI 工具')).toThrow(/已存在/);
    expect(() => addCategoryToYaml(added, '   ')).toThrow(/不可空白/);

    // 重新命名分類（保留註解與項目，支援含 # 的名稱）
    const renamed = renameCategoryInYaml(added, '開發工具', 'C# 工具');
    expect(renamed).toContain('# dev tools');
    expect(renamed).toContain('# Top header');
    const parsedRenamed = parseConfig(renamed, { includeSshImport: false });
    expect(parsedRenamed.success).toBe(true);
    expect(parsedRenamed.config.categories[0].name).toBe('C# 工具');
    expect(parsedRenamed.config.categories[0].items.map((i) => i.name)).toEqual(['記事本']);
    expect(() => renameCategoryInYaml(renamed, 'C# 工具', '網站')).toThrow(/已存在/);

    // 調整順序（保留主機連線底下的註解範例）
    const reordered = reorderCategoriesInYaml(renamed, ['AI 工具', '主機連線', 'C# 工具', '網站']);
    expect(reordered).toContain('# - name: 範例主機');
    const parsedReordered = parseConfig(reordered, { includeSshImport: false });
    expect(parsedReordered.success).toBe(true);
    expect(parsedReordered.config.categories.map((c) => c.name)).toEqual([
      'AI 工具',
      '主機連線',
      'C# 工具',
      '網站',
    ]);

    // 刪除分類並將項目移轉至目標分類
    const movedAndRemoved = removeCategoryFromYaml(reordered, 'C# 工具', {
      moveToCategory: 'AI 工具',
    });
    const parsedMoved = parseConfig(movedAndRemoved, { includeSshImport: false });
    expect(parsedMoved.success).toBe(true);
    expect(parsedMoved.config.categories.map((c) => c.name)).toEqual([
      'AI 工具',
      '主機連線',
      '網站',
    ]);
    expect(parsedMoved.config.categories[0].items.map((i) => i.name)).toEqual(['記事本']);

    // 直接刪除含項目分類
    const removedDirect = removeCategoryFromYaml(movedAndRemoved, '網站');
    const parsedDirect = parseConfig(removedDirect, { includeSshImport: false });
    expect(parsedDirect.config.categories.map((c) => c.name)).toEqual(['AI 工具', '主機連線']);

    // 刪到最後一個分類時轉成 categories: []
    const onlyOne = removeCategoryFromYaml(removedDirect, '主機連線');
    const zero = removeCategoryFromYaml(onlyOne, 'AI 工具');
    expect(zero).toContain('categories: []');
    const parsedZero = parseConfig(zero, { includeSshImport: false });
    expect(parsedZero.success).toBe(true);
    expect(parsedZero.config.categories).toEqual([]);
  });

  test('LauncherManager syncs ssh.category on rename and blocks removing active SSH import category', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ellen-launcher-mgr-'));
    try {
      const mockApp = { getPath: () => tmpDir };
      const manager = new LauncherManager(mockApp, null);
      manager.ensureConfigExists();
      manager.reload(false);

      // 新增自訂分類
      const addRes = manager.addCategory('AI 工具');
      expect(addRes.success).toBe(true);
      expect(addRes.state.categoryNames).toContain('AI 工具');

      // 重新命名 SSH 匯入目標分類，應同步更新 ssh.category
      const renameRes = manager.renameCategory('主機連線', '雲端伺服器');
      expect(renameRes.success).toBe(true);
      expect(renameRes.state.ssh.category).toBe('雲端伺服器');
      expect(renameRes.state.categoryNames).toContain('雲端伺服器');
      expect(renameRes.state.categoryNames).not.toContain('主機連線');

      // 啟用 SSH 自動匯入時禁止刪除匯入目標分類
      expect(() => manager.removeCategory('雲端伺服器')).toThrow(/SSH 自動匯入/);

      // 一般空分類可順利刪除
      const removeRes = manager.removeCategory('AI 工具');
      expect(removeRes.success).toBe(true);
      expect(removeRes.state.categoryNames).not.toContain('AI 工具');

      // 已刪除或不存在的分類不可透過 addItem 自動建回
      expect(() =>
        manager.addItem('AI 工具', { name: 'Test', type: 'url', url: 'https://example.com' })
      ).toThrow(/不存在/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('LaunchPlanner', () => {
  test('builds SSH command and PROD red tabColor + warning', () => {
    const item = {
      name: 'ERP 正式機',
      type: 'ssh',
      host: '10.1.9.10',
      user: 'ops',
      port: 2222,
      identityFile: 'C:\\Users\\demo\\.ssh\\id_ed25519',
      args: '-L 5432:localhost:5432',
      env: 'prod',
      isProd: true,
    };

    const cmd = buildSshCommand(item);
    expect(cmd).toBe(
      "ssh -p 2222 -i 'C:\\Users\\demo\\.ssh\\id_ed25519' '-L' '5432:localhost:5432' 'ops@10.1.9.10'"
    );

    const commaCmd = buildSshCommand({
      host: '10.1.9.10',
      args: '-J bastion1,bastion2',
    });
    expect(commaCmd).toBe("ssh '-J' 'bastion1,bastion2' '10.1.9.10'");

    const precheck = getPrecheck(item);
    expect(precheck.confirmMessage).toContain('正式環境');

    const plan = buildLaunchPlan(item, {}, {
      tools: { windowsTerminal: 'wt.exe', pwsh: 'pwsh.exe' },
      jdks: {},
      settings: {},
    });
    expect(plan.arguments).toContain('--tabColor');
    expect(plan.arguments).toContain(PROD_TAB_COLOR);
    expect(plan.script.content).toContain('-ForegroundColor Red');
  });

  test('builds Store app shell:AppsFolder and Edge profile URL plans safely', () => {
    const storePlan = buildLaunchPlan(
      {
        name: 'Windows Terminal',
        type: 'app',
        path: 'shell:AppsFolder\\Microsoft.WindowsTerminal_8wekyb3d8bbwe!App',
      },
      {},
      { tools: {}, jdks: {}, settings: {} }
    );
    expect(storePlan.fileName).toBe('explorer.exe');
    expect(storePlan.arguments[0]).toMatch(/^shell:AppsFolder\\/);

    const edgePlan = buildLaunchPlan(
      {
        name: 'Swagger',
        type: 'url',
        url: 'https://example.com',
        browser: 'edge',
        profile: 'Profile 1',
      },
      {},
      { tools: { edge: 'C:\\msedge.exe' }, jdks: {}, settings: { allowedUrlSchemes: [] } }
    );
    expect(edgePlan.arguments).toEqual(['--profile-directory=Profile 1', '--', 'https://example.com']);
  });

  test('masks sensitive script params in display command and blocks unsafe cmd chars', () => {
    const params = [
      { name: 'Tag', type: 'text', required: true },
      { name: 'DryRun', type: 'switch' },
      { name: 'Token', type: 'text', sensitive: true },
    ];
    const masked = buildScriptCommand(
      'D:\\deploy.ps1',
      'pwsh',
      params,
      { Tag: 'v1.0', DryRun: 'true', Token: 'super-secret' },
      null,
      null,
      true
    );
    expect(masked).toContain("-Tag 'v1.0'");
    expect(masked).toContain('-DryRun');
    expect(masked).toContain('-Token ***');
    expect(masked).not.toContain('super-secret');

    expect(() =>
      buildScriptCommand('D:\\run.bat', 'cmd', params, { Tag: 'v1 & calc' }, null, null, false)
    ).toThrow(/不安全的字元/);
  });

  test('blocks unsafe args across ssh, script, springboot, and compose while allowing valid args', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ellen-launcher-args-'));
    try {
      const psScript = path.join(tmpDir, 'run.ps1');
      const batScript = path.join(tmpDir, 'run.bat');
      const composeFile = path.join(tmpDir, 'docker-compose.yml');
      fs.writeFileSync(psScript, 'Write-Host "ok"', 'utf8');
      fs.writeFileSync(batScript, '@echo off', 'utf8');
      fs.writeFileSync(composeFile, 'services: {}', 'utf8');

      // 1. SSH: 啟動前檢查攔截注入
      expect(() =>
        buildLaunchPlan(
          { name: 'bad-ssh', type: 'ssh', host: '10.0.0.1', args: '-N; calc.exe' },
          {},
          { tools: {}, jdks: {}, settings: {} }
        )
      ).toThrow(/args|不安全|無法連線/);

      expect(() =>
        buildSshCommand({ host: '10.0.0.1', args: '-N $(whoami)' })
      ).toThrow();
      expect(() =>
        buildSshCommand({ host: '10.0.0.1', args: '-o ProxyCommand=calc.exe' })
      ).toThrow(/允許清單/);
      expect(() =>
        buildSshCommand({ host: '10.0.0.1', args: '-oProxyCommand=calc.exe' })
      ).toThrow(/允許清單/);
      expect(() =>
        buildSshCommand({ host: '10.0.0.1', args: '-o LocalCommand=calc.exe' })
      ).toThrow(/允許清單/);
      expect(() =>
        buildSshCommand({ host: '10.0.0.1', args: '-F \\\\attacker\\share\\cfg' })
      ).toThrow(/允許清單/);

      // 2. Script: 允許合法參數（包含雙引號參數），攔截 PowerShell 與 cmd 注入
      expect(
        buildScriptCommand(psScript, 'pwsh', [], {}, '-Verbose -Tag "v1.0"', null, false)
      ).toContain('-Verbose -Tag "v1.0"');
      expect(() =>
        buildScriptCommand(psScript, 'pwsh', [], {}, '-Verbose; calc.exe', null, false)
      ).toThrow(/args/);
      expect(() =>
        buildScriptCommand(psScript, 'pwsh', [], {}, '-Verbose\ncalc.exe', null, false)
      ).toThrow(/args/);
      expect(() =>
        buildScriptCommand(batScript, 'cmd', [], {}, '%COMSPEC% /c calc', null, false)
      ).toThrow(/args/);

      // 3. Spring Boot: 允許常見 JVM/Spring 參數，攔截 PowerShell 與 cmd (.cmd/.bat) 注入
      expect(
        buildSpringBootCommand(tmpDir, 'dev', '-Dserver.port=8081 --debug')
      ).toContain('-Dserver.port=8081 --debug');
      expect(() =>
        buildSpringBootCommand(tmpDir, 'dev', '-Dserver.port=8081 | calc')
      ).toThrow(/args/);
      expect(() =>
        buildSpringBootCommand(tmpDir, 'dev', '-Dsecret=%API_KEY%')
      ).toThrow(/args/);

      // 4. Compose: 允許合法 compose 參數，攔截 PowerShell 注入
      const okComposePlan = buildLaunchPlan(
        { name: 'app-compose', type: 'compose', file: composeFile, args: '--build --remove-orphans' },
        {},
        { tools: {}, jdks: {}, settings: {} }
      );
      expect(okComposePlan.script.content).toContain('--build --remove-orphans');
      expect(() =>
        buildLaunchPlan(
          { name: 'bad-compose', type: 'compose', file: composeFile, args: '--build; calc.exe' },
          {},
          { tools: {}, jdks: {}, settings: {} }
        )
      ).toThrow(/args/);

      // 5. LauncherManager.validateNewItem 在新增/編輯時一致攔截
      const mockApp = { getPath: () => tmpDir };
      const manager = new LauncherManager(mockApp, null);
      expect(
        manager.validateNewItem('主機連線', {
          name: 'ssh-ok',
          type: 'ssh',
          host: '10.0.0.1',
          args: '-L 5432:localhost:5432 -o ServerAliveInterval=60',
        })
      ).toBeNull();
      expect(
        manager.validateNewItem('主機連線', {
          name: 'ssh-bad',
          type: 'ssh',
          host: '10.0.0.1',
          args: '-L 5432:localhost:5432; calc',
        })
      ).not.toBeNull();
      expect(
        manager.validateNewItem('工具', {
          name: 'script-bad',
          type: 'script',
          path: psScript,
          args: '$(calc.exe)',
        })
      ).not.toBeNull();
      expect(
        manager.validateNewItem('後端', {
          name: 'sb-bad',
          type: 'springboot',
          path: tmpDir,
          args: '-Dfoo=1\ncalc',
        })
      ).not.toBeNull();
      expect(
        manager.validateNewItem('容器', {
          name: 'compose-bad',
          type: 'compose',
          file: composeFile,
          args: '--build | calc',
        })
      ).not.toBeNull();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
