/* eslint-disable no-console */
/**
 * UI 改版視覺基線截圖腳本(Stage 0 / 任務 0.6)
 *
 * 用 Playwright 的 Electron driver 啟動「本機 node_modules 內的 Electron」,
 * 逐一走完 11 個路由 × light / dark 兩種主題並截圖,產出可機器比對的檔名與 manifest.json。
 *
 * 特色:
 * - 不需要 Chromium browser binary(走 Electron,不下載瀏覽器)
 * - 不 spawn dev server;build 模式完全不需要 dev server,dev 模式只「連上」已在跑的 dev server
 * - 用獨立的 --user-data-dir,不會撞到你正在開的 app(single instance lock)也不會寫壞真實設定
 * - 主題切換走 app 自己的快捷鍵 Ctrl+Shift+T,全程不動滑鼠 → 沒有 hover / focus ring 雜訊
 * - 凍結所有 transition / animation / 文字游標,同一份程式碼跑兩次應得到相同像素
 *
 * 用法(在 et-station/ 執行):
 *   node scripts/screenshot-pages.js --list
 *   node scripts/screenshot-pages.js                      # build 模式,label=before
 *   node scripts/screenshot-pages.js --label=after        # 改完某頁後產 after 圖
 *   node scripts/screenshot-pages.js --mode=dev --port=3388
 *   node scripts/screenshot-pages.js --pages=dashboard,settings --themes=dark
 *
 * 參數:
 *   --mode=build|dev      build(預設)= 讀 build/index.html;dev = 連 http://localhost:<port>
 *   --port=<n>            dev 模式的 port(預設 3388,對應 electron.js 的 PORT || 3388)
 *   --label=<name>        輸出子資料夾名稱,預設 before
 *   --out=<dir>           輸出根目錄,預設 <repo>/.kiro/specs/ui-redesign/screenshots
 *   --pages=a,b           只截指定頁(用 --list 看 key)
 *   --themes=light,dark   只截指定主題
 *   --width / --height    視窗「內容區」尺寸,預設 1440 x 900
 *   --dsf=<n>             device scale factor,預設 1(排除 Windows 顯示縮放的影響)
 *   --settle=<ms>         每頁截圖前的沉澱時間,預設 800
 *   --profile=copy|temp|default
 *                         copy(預設)= 複製真實設定到暫存 profile(有真資料、不影響真設定)
 *                         temp = 全新空 profile(空狀態、最可重現)
 *                         default = 直接用真實 userData(app 不能同時開著)
 *   --tall                額外把視窗拉高到內容全高再截一張 <page>-<theme>-tall.png
 *                         (Settings / NetFolderMapper 這種長頁,可視區截不到下半部)
 *   --tall-max=<px>       --tall 的高度上限,預設 4000
 *   --keep-profile        保留暫存 profile 目錄(除錯用)
 *   --allow-stale-build   build 比 src 舊時仍繼續(預設會直接中止)
 *
 * manifest.json 會累加合併:只截部分頁面時不會把之前的紀錄洗掉。
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { execFileSync } = require('child_process');

const APP_ROOT = path.join(__dirname, '..');
const REPO_ROOT = path.join(APP_ROOT, '..');
const DEFAULT_OUT_ROOT = path.join(REPO_ROOT, '.kiro', 'specs', 'ui-redesign', 'screenshots');

/**
 * 11 個頁面的單一來源。
 * key      → 檔名用的 kebab-case(與路由一致)
 * hash     → HashRouter 的 hash
 * heading  → 頁面 h1 的完整文字(等這個出現才算頁面就緒)
 * nav      → Sidebar.jsx 的選單標籤
 * shortcut → 現行 useKeyboardShortcuts.js 的快捷鍵(null = 改版前沒有,Stage 17.3 會補)
 */
const PAGES = [
  { key: 'dashboard', route: '/', hash: '#/', component: 'Dashboard.jsx', heading: '首頁', nav: '首頁', shortcut: 'Ctrl+1' },
  { key: 'files-list', route: '/files-list', hash: '#/files-list', component: 'FilesList.jsx', heading: '檔案清單產生器', nav: '檔案清單產生器', shortcut: 'Ctrl+2' },
  { key: 'file-tools', route: '/file-tools', hash: '#/file-tools', component: 'FileTools.jsx', heading: '檔案管理工具', nav: '檔案管理工具', shortcut: 'Ctrl+3' },
  { key: 'net-folder-mapper', route: '/net-folder-mapper', hash: '#/net-folder-mapper', component: 'NetFolderMapper.jsx', heading: '文采部署路徑', nav: '文采部署路徑', shortcut: 'Ctrl+4' },
  { key: 'gitlab-diff', route: '/gitlab-diff', hash: '#/gitlab-diff', component: 'GitLabDiff.jsx', heading: 'GitLab 異動抓取', nav: 'GitLab 異動抓取', shortcut: 'Ctrl+5' },
  { key: 'source-extract', route: '/source-extract', hash: '#/source-extract', component: 'SourceExtract.jsx', heading: '版本原始碼擷取', nav: '版本原始碼擷取', shortcut: null },
  { key: 'file-organizer', route: '/file-organizer', hash: '#/file-organizer', component: 'FileOrganizer.jsx', heading: '下載自動分類器', nav: '下載自動分類器', shortcut: 'Ctrl+8' },
  { key: 'feedback', route: '/feedback', hash: '#/feedback', component: 'Feedback.jsx', heading: '回報問題 / 意見反應', nav: '回報問題', shortcut: 'Ctrl+9' },
  { key: 'history', route: '/history', hash: '#/history', component: 'History.jsx', heading: '歷史紀錄', nav: '歷史紀錄', shortcut: 'Ctrl+6' },
  { key: 'parameters', route: '/parameters', hash: '#/parameters', component: 'Parameters.jsx', heading: '參數維護', nav: '參數維護', shortcut: null },
  { key: 'settings', route: '/settings', hash: '#/settings', component: 'Settings.jsx', heading: '設定', nav: '設定', shortcut: 'Ctrl+7' },
];

const THEMES = ['light', 'dark'];

// 凍結動畫 / 過場 / 文字游標,讓同樣的頁面每次截出來一樣
const FREEZE_CSS = `
*, *::before, *::after {
  transition: none !important;
  animation: none !important;
}
* { caret-color: transparent !important; }
`;

function parseArgs(argv) {
  const opts = {
    mode: 'build',
    port: 3388,
    label: 'before',
    out: DEFAULT_OUT_ROOT,
    pages: null,
    themes: THEMES,
    width: 1440,
    height: 900,
    dsf: 1,
    settle: 800,
    profile: 'copy',
    tall: false,
    tallMax: 4000,
    keepProfile: false,
    allowStaleBuild: false,
    list: false,
  };

  for (const raw of argv) {
    const [flag, value] = raw.startsWith('--') ? raw.slice(2).split('=') : [raw, undefined];
    switch (flag) {
      case 'mode':
        opts.mode = value;
        break;
      case 'port':
        opts.port = Number(value);
        break;
      case 'label':
        opts.label = value;
        break;
      case 'out':
        opts.out = path.resolve(value);
        break;
      case 'pages':
        opts.pages = value.split(',').map((s) => s.trim()).filter(Boolean);
        break;
      case 'themes':
        opts.themes = value.split(',').map((s) => s.trim()).filter(Boolean);
        break;
      case 'width':
        opts.width = Number(value);
        break;
      case 'height':
        opts.height = Number(value);
        break;
      case 'dsf':
        opts.dsf = Number(value);
        break;
      case 'settle':
        opts.settle = Number(value);
        break;
      case 'profile':
        opts.profile = value;
        break;
      case 'tall':
        opts.tall = true;
        break;
      case 'tall-max':
        opts.tallMax = Number(value);
        break;
      case 'keep-profile':
        opts.keepProfile = true;
        break;
      case 'allow-stale-build':
        opts.allowStaleBuild = true;
        break;
      case 'list':
        opts.list = true;
        break;
      default:
        throw new Error(`未知參數: ${raw}`);
    }
  }

  if (!['build', 'dev'].includes(opts.mode)) {
    throw new Error(`--mode 只能是 build 或 dev,收到 ${opts.mode}`);
  }
  if (!['copy', 'temp', 'default'].includes(opts.profile)) {
    throw new Error(`--profile 只能是 copy / temp / default,收到 ${opts.profile}`);
  }
  for (const t of opts.themes) {
    if (!THEMES.includes(t)) {
      throw new Error(`--themes 只能是 light / dark,收到 ${t}`);
    }
  }
  if (opts.pages) {
    for (const key of opts.pages) {
      if (!PAGES.some((p) => p.key === key)) {
        throw new Error(`--pages 有不存在的 key: ${key}(用 --list 看可用值)`);
      }
    }
  }
  return opts;
}

function printPageTable() {
  console.log('11 個頁面(路由 / 元件 / 導覽標籤 / 快捷鍵):\n');
  for (const p of PAGES) {
    console.log(
      `  ${p.key.padEnd(19)} ${p.route.padEnd(20)} ${p.component.padEnd(22)} ${(p.nav || '').padEnd(9)} ${p.shortcut || '(無)'}`
    );
  }
  console.log(`\n共 ${PAGES.length} 頁 × ${THEMES.length} 主題 = ${PAGES.length * THEMES.length} 張圖`);
}

function readJsonSafe(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch {
    return null;
  }
}

function userDataDir() {
  const appData =
    process.env.APPDATA ||
    (process.platform === 'darwin'
      ? path.join(os.homedir(), 'Library', 'Application Support')
      : path.join(os.homedir(), '.config'));
  return path.join(appData, 'et-station');
}

/**
 * 準備一個獨立 profile:
 * - 不撞 single instance lock(真的 app 可以同時開著)
 * - 不會寫壞真實設定
 * - 關掉啟動時自動檢查更新(否則第 5 秒的更新事件會在 Settings 頁彈對話框)
 * - 主題固定從 light 起跑
 */
function prepareProfile(kind) {
  if (kind === 'default') {
    return { dir: null, source: userDataDir(), copied: [] };
  }

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'et-ui-shot-'));
  const copied = [];

  if (kind === 'copy') {
    const src = userDataDir();
    for (const name of ['configs.json', 'history.json', 'regular.json', 'update-settings.json']) {
      const from = path.join(src, name);
      if (fs.existsSync(from)) {
        fs.copyFileSync(from, path.join(dir, name));
        copied.push(name);
      }
    }
  }

  // 更新設定:關掉啟動自動檢查
  const updateFile = path.join(dir, 'update-settings.json');
  const update = readJsonSafe(updateFile) || {};
  update.autoCheckOnStartup = false;
  fs.writeFileSync(updateFile, JSON.stringify(update, null, 2), 'utf-8');

  // 一般設定:主題固定 light、字級固定 medium
  const configsFile = path.join(dir, 'configs.json');
  const store = readJsonSafe(configsFile) || {};
  store.configs = store.configs || {};
  store.configs.settings = { ...(store.configs.settings || {}), theme: 'light', fontSize: 'medium' };
  fs.writeFileSync(configsFile, JSON.stringify(store, null, 2), 'utf-8');

  return { dir, source: kind === 'copy' ? userDataDir() : null, copied };
}

function probeHttp(port, timeoutMs = 2000) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: '/', timeout: timeoutMs }, (res) => {
      res.resume();
      resolve(true);
    });
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
    req.on('error', () => resolve(false));
  });
}

function newestMtime(dir, exts) {
  let newest = 0;
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (exts.some((e) => entry.name.endsWith(e))) {
        const m = fs.statSync(full).mtimeMs;
        if (m > newest) {
          newest = m;
        }
      }
    }
  };
  walk(dir);
  return newest;
}

function assertBuildUsable(allowStale) {
  const indexHtml = path.join(APP_ROOT, 'build', 'index.html');
  if (!fs.existsSync(indexHtml)) {
    throw new Error(
      'build/index.html 不存在。請先在 et-station/ 執行 `npm run build`,' +
        '或改用 `--mode=dev`(需要你自己先開 `npm run dev`)。'
    );
  }
  const builtAt = fs.statSync(indexHtml).mtimeMs;
  const srcAt = Math.max(
    newestMtime(path.join(APP_ROOT, 'src'), ['.js', '.jsx', '.css']),
    newestMtime(path.join(APP_ROOT, 'public'), ['.js', '.html', '.css'])
  );
  if (srcAt > builtAt && !allowStale) {
    throw new Error(
      `build/ 比 src/ 舊(build: ${new Date(builtAt).toLocaleString()} / src: ${new Date(srcAt).toLocaleString()})。\n` +
        '   截出來的會是舊版畫面,基線會失真。請先跑 `npm run build`,' +
        '或加 `--allow-stale-build` 明示你知道自己在做什麼。'
    );
  }
  return { builtAt, srcAt, stale: srcAt > builtAt };
}

function gitInfo() {
  const run = (args) => {
    try {
      return execFileSync('git', args, { cwd: REPO_ROOT, encoding: 'utf-8' }).trim();
    } catch {
      return null;
    }
  };
  return { branch: run(['rev-parse', '--abbrev-ref', 'HEAD']), commit: run(['rev-parse', '--short', 'HEAD']) };
}

function pngSize(file) {
  const buf = fs.readFileSync(file);
  // PNG: 8 bytes signature + 4 length + 4 'IHDR' → width@16, height@20
  if (buf.length < 24 || buf.toString('ascii', 12, 16) !== 'IHDR') {
    return null;
  }
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), bytes: buf.length };
}

async function detectTheme(page) {
  return page.evaluate(() => {
    const bg = getComputedStyle(document.body).backgroundColor;
    const nums = (bg.match(/\d+(\.\d+)?/g) || []).map(Number);
    const [r = 255, g = 255, b = 255] = nums;
    return 0.299 * r + 0.587 * g + 0.114 * b < 128 ? 'dark' : 'light';
  });
}

/** 用 app 自己的 Ctrl+Shift+T 切主題,不動滑鼠 → 不留 hover / focus 痕跡 */
async function ensureTheme(page, want) {
  for (let i = 0; i < 3; i += 1) {
    if ((await detectTheme(page)) === want) {
      return;
    }
    await page.keyboard.press('Control+Shift+T');
    await page.waitForTimeout(350);
  }
  const got = await detectTheme(page);
  if (got !== want) {
    throw new Error(`切換主題失敗:想要 ${want},實際 ${got}`);
  }
}

/** 設定視窗內容區尺寸,回傳實際拿到的尺寸(OS 可能夾限) */
async function setContentSize(app, width, height) {
  return app.evaluate(
    async ({ BrowserWindow }, size) => {
      const [win] = BrowserWindow.getAllWindows();
      win.setResizable(true);
      win.setContentSize(size.width, size.height);
      win.webContents.setZoomFactor(1);
      win.show();
      win.focus();
      const content = win.getContentBounds();
      return { width: content.width, height: content.height };
    },
    { width, height }
  );
}

/** 量測「要多高才看得到整頁」:取最大的內捲容器溢出量 */
async function measureContentHeight(page) {
  return page.evaluate(() => {
    let needed = document.documentElement.scrollHeight;
    for (const el of document.querySelectorAll('*')) {
      const style = getComputedStyle(el);
      const scrollable = ['auto', 'scroll', 'overlay'].includes(style.overflowY);
      if (scrollable && el.scrollHeight > el.clientHeight + 1) {
        needed = Math.max(needed, window.innerHeight + (el.scrollHeight - el.clientHeight));
      }
    }
    return Math.ceil(needed);
  });
}

async function gotoPage(page, target, settle) {
  await page.evaluate((hash) => {
    window.location.hash = hash;
  }, target.hash);
  await page.locator('h1', { hasText: target.heading }).first().waitFor({ state: 'visible', timeout: 20000 });
  await page.evaluate(() => {
    if (document.activeElement && document.activeElement !== document.body) {
      document.activeElement.blur();
    }
    window.scrollTo(0, 0);
    document.querySelectorAll('*').forEach((el) => {
      if (el.scrollTop) {
        el.scrollTop = 0;
      }
    });
  });
  await page.waitForTimeout(settle);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));

  if (opts.list) {
    printPageTable();
    return 0;
  }

  const targets = opts.pages ? PAGES.filter((p) => opts.pages.includes(p.key)) : PAGES;
  const outDir = path.join(opts.out, opts.label);
  const pkg = readJsonSafe(path.join(APP_ROOT, 'package.json')) || {};

  let buildInfo = null;
  if (opts.mode === 'build') {
    buildInfo = assertBuildUsable(opts.allowStaleBuild);
  } else {
    const up = await probeHttp(opts.port);
    if (!up) {
      throw new Error(
        `http://localhost:${opts.port} 沒有回應。dev 模式需要你先在另一個終端執行:\n` +
          '     cd et-station; npm run dev\n' +
          '   (本腳本刻意不會替你啟動 dev server)。' +
          `\n   若 dev server 用的不是 ${opts.port},請加 --port=<實際 port>。`
      );
    }
  }

  const { _electron: electron } = require('playwright');
  const playwrightVersion = (readJsonSafe(path.join(APP_ROOT, 'node_modules', 'playwright', 'package.json')) || {}).version;

  const profile = prepareProfile(opts.profile);
  fs.mkdirSync(outDir, { recursive: true });

  const args = [APP_ROOT, `--force-device-scale-factor=${opts.dsf}`];
  if (profile.dir) {
    args.push(`--user-data-dir=${profile.dir}`);
  }

  const env = { ...process.env };
  if (opts.mode === 'build') {
    env.ELECTRON_IS_DEV = '0';
    env.NODE_ENV = 'production';
  } else {
    env.ELECTRON_IS_DEV = '1';
    env.NODE_ENV = 'development';
    env.PORT = String(opts.port);
  }

  console.log(`[shot] 模式 ${opts.mode} / label ${opts.label} / profile ${opts.profile}`);
  console.log(`[shot] 輸出 ${outDir}`);
  if (profile.dir) {
    console.log(`[shot] 暫存 profile ${profile.dir}${profile.copied.length ? ` (複製 ${profile.copied.join(', ')})` : ' (空白)'}`);
  }

  const app = await electron.launch({ args, env, cwd: APP_ROOT, timeout: 90000 });
  const shots = [];
  const failures = [];

  try {
    const page = await app.firstWindow();
    page.setDefaultTimeout(30000);
    await page.waitForLoadState('domcontentloaded');
    await page.waitForSelector('button[aria-label="toggle theme"]', { timeout: 90000 });

    const bounds = await setContentSize(app, opts.width, opts.height);
    console.log(`[shot] 內容區 ${bounds.width} x ${bounds.height}`);

    await page.addStyleTag({ content: FREEZE_CSS });
    const dpr = await page.evaluate(() => window.devicePixelRatio);
    const capturedAt = new Date().toISOString();

    for (const theme of opts.themes) {
      await ensureTheme(page, theme);
      for (const target of targets) {
        const file = `${target.key}-${theme}.png`;
        const meta = {
          page: target.key,
          route: target.route,
          component: target.component,
          theme,
          dsf: opts.dsf,
          devicePixelRatio: dpr,
          capturedAt,
        };
        try {
          await gotoPage(page, target, opts.settle);
          await page.screenshot({ path: path.join(outDir, file) });
          const size = pngSize(path.join(outDir, file));
          shots.push({ file, layout: 'viewport', ...meta, ...size });
          console.log(`[shot] ok   ${file}  ${size.width}x${size.height}  ${size.bytes} bytes`);

          if (opts.tall) {
            const tallFile = `${target.key}-${theme}-tall.png`;
            const needed = Math.min(Math.max(await measureContentHeight(page), opts.height), opts.tallMax);
            const got = await setContentSize(app, opts.width, needed);
            await page.waitForTimeout(300);
            await page.screenshot({ path: path.join(outDir, tallFile) });
            const tallSize = pngSize(path.join(outDir, tallFile));
            shots.push({
              file: tallFile,
              layout: 'tall',
              requestedHeight: needed,
              clamped: got.height !== needed,
              ...meta,
              ...tallSize,
            });
            console.log(
              `[shot] ok   ${tallFile}  ${tallSize.width}x${tallSize.height}` +
                `${got.height !== needed ? `  (要 ${needed}px,OS 只給 ${got.height}px)` : ''}`
            );
            await setContentSize(app, opts.width, opts.height);
            await page.waitForTimeout(200);
          }
        } catch (error) {
          failures.push({ file, page: target.key, theme, reason: error.message.split('\n')[0] });
          console.error(`[shot] FAIL ${file}  ${error.message.split('\n')[0]}`);
        }
      }
    }

    // manifest 累加合併:部分重跑不會把之前的紀錄洗掉
    const manifestFile = path.join(outDir, 'manifest.json');
    const previous = readJsonSafe(manifestFile) || {};
    const takenFiles = new Set(shots.map((s) => s.file));
    const failedFiles = new Set(failures.map((f) => f.file));
    const mergedShots = [
      ...(previous.shots || []).filter((s) => !takenFiles.has(s.file)),
      ...shots,
    ].sort((a, b) => a.file.localeCompare(b.file));
    const mergedFailures = [
      ...(previous.failures || []).filter((f) => !takenFiles.has(f.file) && !failedFiles.has(f.file)),
      ...failures,
    ];

    const manifest = {
      task: 'Stage 0 / 0.6',
      label: opts.label,
      pages: PAGES,
      appearance: {
        theme: 'per-file(檔名後綴)',
        fontSize: 'medium',
        sidebar: 'open(預設展開)',
        accent: 'n/a — 改版前沒有 accent 開關(Stage 1 才導入)',
        density: 'n/a — 改版前沒有 density 開關(Stage 1 才導入)',
        glow: 'n/a — 改版前沒有 glow 開關(Stage 1 才導入)',
      },
      lastRun: {
        generatedAt: capturedAt,
        git: gitInfo(),
        app: {
          name: pkg.name,
          version: pkg.version,
          mode: opts.mode,
          devPort: opts.mode === 'dev' ? opts.port : null,
          buildBuiltAt: buildInfo ? new Date(buildInfo.builtAt).toISOString() : null,
          electron: (readJsonSafe(path.join(APP_ROOT, 'node_modules', 'electron', 'package.json')) || {}).version,
          playwright: playwrightVersion,
          node: process.version,
        },
        capture: {
          contentWidth: bounds.width,
          contentHeight: bounds.height,
          forcedDeviceScaleFactor: opts.dsf,
          devicePixelRatio: dpr,
          zoomFactor: 1,
          tall: opts.tall,
          settleMs: opts.settle,
          animationsFrozen: true,
        },
        profile: { kind: opts.profile, copiedFrom: profile.source, copiedFiles: profile.copied },
        pagesCaptured: targets.map((t) => t.key),
        themesCaptured: opts.themes,
      },
      shots: mergedShots,
      failures: mergedFailures,
    };
    fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2), 'utf-8');
  } finally {
    await app.close().catch(() => {});
    if (profile.dir && !opts.keepProfile) {
      try {
        fs.rmSync(profile.dir, { recursive: true, force: true });
      } catch {
        console.warn(`[shot] 暫存 profile 清不掉,可手動刪:${profile.dir}`);
      }
    }
  }

  console.log(`\n[shot] 完成 ${shots.length} 張,失敗 ${failures.length} 張 → ${outDir}`);
  return failures.length === 0 ? 0 : 1;
}

main()
  .then((code) => process.exit(code))
  .catch((error) => {
    console.error(`\n[shot] 中止:${error.message}`);
    process.exit(2);
  });
