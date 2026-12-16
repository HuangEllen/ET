'use strict';

const fs = require('fs');
const os = require('os');
const yaml = require('js-yaml');
const {
  ITEM_TYPES,
  ALL_ITEM_TYPES,
  REQUIRE_PATH_TYPES,
  PARAM_TYPES,
  ALL_PARAM_TYPES,
  EXECUTION_POLICIES,
  DEFAULT_SSH_CATEGORY,
} = require('./constants');
const { checkUrl, isValidBrowserProfile } = require('./urlPolicy');
const { checkSshItem, isProdEnv } = require('./sshPolicy');
const { applySshFromFile } = require('./sshHostImporter');

const PARAM_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_-]*$/;

/**
 * 展開 Windows 環境變數（例如 %USERPROFILE%、%LOCALAPPDATA%），不分大小寫比對 process.env。
 */
function expandEnvVars(value) {
  if (typeof value !== 'string' || value.length === 0) {
    return value ?? null;
  }

  const envLookup = new Map();
  for (const [k, v] of Object.entries(process.env)) {
    if (v !== undefined) {
      envLookup.set(k.toLowerCase(), v);
    }
  }
  if (!envLookup.has('userprofile')) {
    envLookup.set('userprofile', os.homedir());
  }

  return value.replace(/%([^%]+)%/g, (match, varName) => {
    const found = envLookup.get(varName.toLowerCase());
    return found !== undefined ? found : match;
  });
}

function createDefaultConfig() {
  return {
    settings: {
      browser: 'default',
      edgeProfile: null,
      allowedUrlSchemes: ['obsidian'],
      executionPolicy: null,
      logScriptOutput: true,
    },
    tools: {
      vscode: null,
      dockerDesktop: null,
      windowsTerminal: null,
      pwsh: null,
    },
    jdks: {},
    ssh: {
      importConfig: true,
      configPath: '%USERPROFILE%\\.ssh\\config',
      category: DEFAULT_SSH_CATEGORY,
      prodHosts: [],
      exclude: [],
    },
    categories: [],
  };
}

function getDefaultYamlTemplate() {
  return `# ET Station 快速啟動台 & SSH 設定檔
#
# 存檔後會於 500ms 內自動熱重載，不必重啟應用程式。
# 路徑可使用環境變數，例如 %USERPROFILE%、%LOCALAPPDATA%。
# 請勿在這裡存放密碼、token 等機密；SSH 建議搭配金鑰登入。

settings:
  browser: default          # url 項目預設瀏覽器：default（系統預設）或 edge
  # edgeProfile: Default    # 使用 Edge 時的預設 profile 資料夾名稱
  allowedUrlSchemes: [obsidian]
  # executionPolicy: RemoteSigned
  logScriptOutput: true

tools: {}
  # vscode: '%LOCALAPPDATA%\\Programs\\Microsoft VS Code\\Code.exe'
  # dockerDesktop: 'C:\\Program Files\\Docker\\Docker\\Docker Desktop.exe'

jdks: {}
  # "17": 'C:\\Program Files\\Microsoft\\jdk-17'

# SSH 主機連線：自動讀取 ~/.ssh/config 的 Host，點選後開 Windows Terminal 分頁執行 ssh <別名>
ssh:
  importConfig: true
  configPath: '%USERPROFILE%\\.ssh\\config'
  category: 主機連線
  prodHosts: []             # 正式機（支援 * ?），例如 ['*-prod', 'erp-*']
  exclude: []               # 排除清單（支援 * ?），例如 ['github.com']

categories:
  - name: 開發工具
    items:
      - name: 記事本
        type: app
        path: 'C:\\Windows\\System32\\notepad.exe'
        priority: 9

  - name: 專案
    items:
      - name: 使用者資料夾
        type: folder
        path: '%USERPROFILE%'

  - name: 終端機
    items:
      - name: Terminal
        type: terminal
        priority: 1

  - name: 主機連線
    items: []
      # - name: 測試機 web-01
      #   type: ssh
      #   host: 10.0.0.11
      #   user: deploy
      #   port: 22
      #   identityFile: '%USERPROFILE%\\.ssh\\id_ed25519'
      #   env: uat
      #   args: '-L 5432:localhost:5432'

  - name: 網站
    items:
      - name: GitHub
        type: url
        url: https://github.com
`;
}

function toStringOrNull(value) {
  if (value === null || value === undefined) {
    return null;
  }
  const str = String(value);
  return str.length > 0 ? str : null;
}

function toIntOrNull(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const num = Number(value);
  return Number.isInteger(num) ? num : null;
}

function normalizeParam(raw) {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  return {
    name: typeof raw.name === 'string' ? raw.name : '',
    label: toStringOrNull(raw.label),
    type: typeof raw.type === 'string' && raw.type.trim() ? raw.type.trim().toLowerCase() : PARAM_TYPES.TEXT,
    required: Boolean(raw.required),
    default: raw.default !== undefined && raw.default !== null ? String(raw.default) : null,
    options: Array.isArray(raw.options) ? raw.options.map((o) => String(o)) : [],
    sensitive: Boolean(raw.sensitive),
  };
}

function validateItem(item, settings) {
  if (!item.name || !item.name.trim()) {
    return '缺少 name';
  }
  if (!item.type || !item.type.trim()) {
    return '缺少 type';
  }
  const type = item.type.toLowerCase();
  if (!ALL_ITEM_TYPES.has(type)) {
    return `不支援的 type「${item.type}」`;
  }
  if (REQUIRE_PATH_TYPES.has(type) && (!item.path || !item.path.trim())) {
    return '缺少 path';
  }
  if (type === ITEM_TYPES.URL) {
    const urlProblem = checkUrl(item.url, settings.allowedUrlSchemes);
    if (urlProblem) {
      return urlProblem;
    }
    if (!isValidBrowserProfile(item.profile)) {
      return `profile「${item.profile}」格式不正確（只能使用英數字、空白與 . _ -，且不能以 - 開頭）`;
    }
  }
  if (type === ITEM_TYPES.SSH) {
    const sshProblem = checkSshItem(item);
    if (sshProblem) {
      return sshProblem;
    }
  }
  if (
    type === ITEM_TYPES.COMPOSE &&
    (!item.path || !item.path.trim()) &&
    (!item.file || !item.file.trim())
  ) {
    return '缺少 path 或 file';
  }

  for (const param of item.params || []) {
    if (!param.name || !param.name.trim()) {
      return '參數缺少 name';
    }
    if (!PARAM_NAME_PATTERN.test(param.name)) {
      return `參數名稱「${param.name}」只能使用英數字、底線與連字號，且不能以數字或連字號開頭`;
    }
    if (!ALL_PARAM_TYPES.has(param.type)) {
      return `參數 ${param.name} 的 type「${param.type}」不支援`;
    }
    if (param.type === PARAM_TYPES.SELECT && (!param.options || param.options.length === 0)) {
      return `參數 ${param.name} 是 select 但沒有 options`;
    }
    if (param.sensitive) {
      if (param.type !== PARAM_TYPES.TEXT) {
        return `參數 ${param.name} 設了 sensitive，但 sensitive 只能用在 text 參數`;
      }
      if (param.default !== null && param.default !== '') {
        return `參數 ${param.name} 設了 sensitive，不能再設定 default（機密不要寫在設定檔）`;
      }
    }
  }

  return null;
}

function normalizeConfig(raw, warnings) {
  const defaults = createDefaultConfig();
  const root = raw && typeof raw === 'object' ? raw : {};

  // settings
  const rawSettings = root.settings && typeof root.settings === 'object' ? root.settings : {};
  const settings = {
    browser: typeof rawSettings.browser === 'string' && rawSettings.browser.trim()
      ? rawSettings.browser.trim().toLowerCase()
      : defaults.settings.browser,
    edgeProfile: toStringOrNull(rawSettings.edgeProfile),
    allowedUrlSchemes: Array.isArray(rawSettings.allowedUrlSchemes)
      ? rawSettings.allowedUrlSchemes.map((s) => String(s))
      : defaults.settings.allowedUrlSchemes,
    executionPolicy: toStringOrNull(rawSettings.executionPolicy),
    logScriptOutput:
      typeof rawSettings.logScriptOutput === 'boolean'
        ? rawSettings.logScriptOutput
        : defaults.settings.logScriptOutput,
  };

  if (settings.executionPolicy && !EXECUTION_POLICIES.has(settings.executionPolicy.toLowerCase())) {
    warnings.push(`settings.executionPolicy 不支援「${settings.executionPolicy}」，改用系統預設。`);
    settings.executionPolicy = null;
  }

  if (!isValidBrowserProfile(settings.edgeProfile)) {
    warnings.push(`settings.edgeProfile「${settings.edgeProfile}」格式不正確，已忽略。`);
    settings.edgeProfile = null;
  }

  // tools
  const rawTools = root.tools && typeof root.tools === 'object' ? root.tools : {};
  const tools = {
    vscode: expandEnvVars(toStringOrNull(rawTools.vscode)),
    dockerDesktop: expandEnvVars(toStringOrNull(rawTools.dockerDesktop)),
    windowsTerminal: expandEnvVars(toStringOrNull(rawTools.windowsTerminal)),
    pwsh: expandEnvVars(toStringOrNull(rawTools.pwsh)),
  };

  // jdks
  const jdks = {};
  if (root.jdks && typeof root.jdks === 'object') {
    for (const [k, v] of Object.entries(root.jdks)) {
      if (v !== null && v !== undefined) {
        jdks[String(k)] = expandEnvVars(String(v)) || '';
      }
    }
  }

  // ssh
  const rawSsh = root.ssh && typeof root.ssh === 'object' ? root.ssh : {};
  const sshConfigPathRaw =
    typeof rawSsh.configPath === 'string' && rawSsh.configPath.trim().length > 0
      ? rawSsh.configPath.trim()
      : defaults.ssh.configPath;
  const ssh = {
    importConfig:
      typeof rawSsh.importConfig === 'boolean' ? rawSsh.importConfig : defaults.ssh.importConfig,
    configPathRaw: sshConfigPathRaw,
    configPath: expandEnvVars(sshConfigPathRaw) || '',
    category:
      typeof rawSsh.category === 'string' && rawSsh.category.trim().length > 0
        ? rawSsh.category.trim()
        : DEFAULT_SSH_CATEGORY,
    prodHosts: Array.isArray(rawSsh.prodHosts) ? rawSsh.prodHosts.map((s) => String(s)) : [],
    exclude: Array.isArray(rawSsh.exclude) ? rawSsh.exclude.map((s) => String(s)) : [],
  };

  // categories
  const rawCategories = Array.isArray(root.categories) ? root.categories : [];
  const categories = [];

  for (const rawCat of rawCategories) {
    if (!rawCat || typeof rawCat !== 'object') {
      continue;
    }
    const catName = typeof rawCat.name === 'string' ? rawCat.name.trim() : '';
    const rawItems = Array.isArray(rawCat.items) ? rawCat.items : [];
    const valid = [];

    for (let rawIdx = 0; rawIdx < rawItems.length; rawIdx += 1) {
      const rawItem = rawItems[rawIdx];
      if (!rawItem || typeof rawItem !== 'object') {
        continue;
      }

      const item = {
        name: typeof rawItem.name === 'string' ? rawItem.name.trim() : '',
        type: typeof rawItem.type === 'string' ? rawItem.type.trim().toLowerCase() : '',
        yamlIndex: rawIdx,
        priority: toIntOrNull(rawItem.priority),
        favorite: typeof rawItem.favorite === 'boolean' ? rawItem.favorite : null,
        description: toStringOrNull(rawItem.description),
        path: toStringOrNull(rawItem.path),
        url: toStringOrNull(rawItem.url),
        args: toStringOrNull(rawItem.args),
        workingDir: toStringOrNull(rawItem.workingDir),
        browser: toStringOrNull(rawItem.browser),
        profile: toStringOrNull(rawItem.profile),
        shell: toStringOrNull(rawItem.shell),
        terminal: typeof rawItem.terminal === 'boolean' ? rawItem.terminal : true,
        params: Array.isArray(rawItem.params)
          ? rawItem.params.map(normalizeParam).filter(Boolean)
          : [],
        jdk: toStringOrNull(rawItem.jdk),
        command: toStringOrNull(rawItem.command),
        profiles: Array.isArray(rawItem.profiles) ? rawItem.profiles.map((p) => String(p)) : [],
        defaultProfile: toStringOrNull(rawItem.defaultProfile),
        port: toIntOrNull(rawItem.port),
        file: toStringOrNull(rawItem.file),
        host: toStringOrNull(rawItem.host),
        user: toStringOrNull(rawItem.user),
        identityFile: toStringOrNull(rawItem.identityFile),
        env: toStringOrNull(rawItem.env),
        source: null,
        isImported: false,
      };

      const problem = validateItem(item, settings);
      if (problem) {
        warnings.push(`[${catName}] ${item.name || '(未命名)'}：${problem}，已略過。`);
        continue;
      }

      item.path = expandEnvVars(item.path);
      item.workingDir = expandEnvVars(item.workingDir);
      item.file = expandEnvVars(item.file);
      item.args = expandEnvVars(item.args);
      item.identityFile = expandEnvVars(item.identityFile);
      item.isFavorite = item.favorite !== null ? item.favorite : item.priority === 1;
      item.isProd = isProdEnv(item.env);

      valid.push(item);
    }

    // 依 priority 排序（數字越小越前面），沒填排最後，同 priority 保留原順序
    const sorted = valid
      .map((item, index) => ({ item, index }))
      .sort((a, b) => {
        const pa = a.item.priority !== null ? a.item.priority : Number.MAX_SAFE_INTEGER;
        const pb = b.item.priority !== null ? b.item.priority : Number.MAX_SAFE_INTEGER;
        if (pa !== pb) {
          return pa - pb;
        }
        return a.index - b.index;
      })
      .map((x) => x.item);

    categories.push({
      name: catName,
      items: sorted,
    });
  }

  return {
    settings,
    tools,
    jdks,
    ssh,
    categories,
  };
}

/**
 * 解析 YAML 字串，並可選擇是否自動套用 ~/.ssh/config 匯入
 */
function parseConfig(yamlText, options = {}) {
  const { includeSshImport = true } = options;
  let parsed;
  try {
    parsed = yaml.load(yamlText);
  } catch (err) {
    const line = err && err.mark && typeof err.mark.line === 'number' ? err.mark.line + 1 : null;
    const detail = err && err.reason ? err.reason : err.message;
    const message = line
      ? `設定檔第 ${line} 行有錯誤：${detail}`
      : `設定檔語法錯誤：${detail}`;
    return {
      success: false,
      config: null,
      warnings: [],
      error: message,
      errorLine: line,
    };
  }

  const warnings = [];
  const config = normalizeConfig(parsed, warnings);

  if (includeSshImport) {
    applySshFromFile(config, warnings);
  }

  return {
    success: true,
    config,
    warnings,
    error: null,
    errorLine: null,
  };
}

/**
 * 編輯器存檔瞬間檔案可能被短暫鎖住，重試讀取幾次
 */
function readFileWithRetry(filePath, maxAttempts = 5) {
  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return fs.readFileSync(filePath, 'utf8');
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts) {
        const end = Date.now() + 80;
        while (Date.now() < end) {
          // 短暫等待編輯器釋放鎖定
        }
      }
    }
  }
  throw lastError;
}

function loadConfigFile(filePath, options = {}) {
  let text;
  try {
    text = readFileWithRetry(filePath);
  } catch (err) {
    return {
      success: false,
      config: null,
      warnings: [],
      error: `無法讀取設定檔：${err.message}`,
      errorLine: null,
    };
  }
  return parseConfig(text, options);
}

module.exports = {
  expandEnvVars,
  createDefaultConfig,
  getDefaultYamlTemplate,
  parseConfig,
  loadConfigFile,
};
