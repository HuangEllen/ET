/**
 * 快速啟動台 & SSH 前端輔助邏輯（對應 DevDock ItemPresentation / LaunchItemViewModel / ConfigWriter.ItemBlock）
 */

export const ITEM_TYPE_LIST = [
  {
    value: 'app',
    label: '程式／捷徑',
    shortLabel: '程式',
    color: '#0EA5E9',
    bgLight: '#E0F2FE',
    bgDark: 'rgba(14, 165, 233, 0.16)',
    pathLabel: '執行檔或捷徑（Store app 可填 shell:AppsFolder\\AppID）',
    browseFile: true,
    browseFolder: false,
  },
  {
    value: 'folder',
    label: '資料夾',
    shortLabel: '資料夾',
    color: '#F59E0B',
    bgLight: '#FEF3C7',
    bgDark: 'rgba(245, 158, 11, 0.16)',
    pathLabel: '資料夾路徑',
    browseFile: false,
    browseFolder: true,
  },
  {
    value: 'url',
    label: '網址',
    shortLabel: '網址',
    color: '#10B981',
    bgLight: '#D1FAE5',
    bgDark: 'rgba(16, 185, 129, 0.16)',
    pathLabel: '',
    browseFile: false,
    browseFolder: false,
  },
  {
    value: 'vscode',
    label: 'VS Code 專案',
    shortLabel: 'VS Code',
    color: '#3B82F6',
    bgLight: '#DBEAFE',
    bgDark: 'rgba(59, 130, 246, 0.16)',
    pathLabel: '專案資料夾或 .code-workspace',
    browseFile: true,
    browseFolder: true,
  },
  {
    value: 'vs',
    label: 'Visual Studio 方案',
    shortLabel: 'VS 方案',
    color: '#8B5CF6',
    bgLight: '#EDE9FE',
    bgDark: 'rgba(139, 92, 246, 0.16)',
    pathLabel: '方案檔（.sln／.slnx）',
    browseFile: true,
    browseFolder: false,
  },
  {
    value: 'script',
    label: '腳本',
    shortLabel: '腳本',
    color: '#EC4899',
    bgLight: '#FCE7F3',
    bgDark: 'rgba(236, 72, 153, 0.16)',
    pathLabel: '腳本（.ps1、.bat、.cmd）',
    browseFile: true,
    browseFolder: false,
  },
  {
    value: 'terminal',
    label: '終端機',
    shortLabel: '終端機',
    color: '#14B8A6',
    bgLight: '#CCFBF1',
    bgDark: 'rgba(20, 184, 166, 0.16)',
    pathLabel: '起始目錄（選填）',
    browseFile: false,
    browseFolder: true,
  },
  {
    value: 'springboot',
    label: 'Spring Boot 專案',
    shortLabel: 'Spring Boot',
    color: '#22C55E',
    bgLight: '#DCFCE7',
    bgDark: 'rgba(34, 197, 94, 0.16)',
    pathLabel: '專案資料夾（自動判斷 mvnw／gradlew／mvn）',
    browseFile: false,
    browseFolder: true,
  },
  {
    value: 'compose',
    label: 'docker compose',
    shortLabel: 'Compose',
    color: '#0284C7',
    bgLight: '#E0F2FE',
    bgDark: 'rgba(2, 132, 199, 0.16)',
    pathLabel: 'compose 檔，或放 compose 檔的資料夾',
    browseFile: true,
    browseFolder: true,
  },
  {
    value: 'ssh',
    label: 'SSH 主機',
    shortLabel: 'SSH',
    color: '#6366F1',
    bgLight: '#E0E7FF',
    bgDark: 'rgba(99, 102, 241, 0.16)',
    pathLabel: '',
    browseFile: false,
    browseFolder: false,
  },
];

export const ITEM_TYPE_MAP = ITEM_TYPE_LIST.reduce((acc, item) => {
  acc[item.value] = item;
  return acc;
}, {});

export function getTypeMeta(type) {
  return ITEM_TYPE_MAP[type] || ITEM_TYPE_MAP.app;
}

export function quoteYaml(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

/**
 * 產生即時預覽用的 YAML 區塊（與主程序 configWriter.itemBlock 一致）
 */
export function formatItemYamlPreview(item) {
  const fields = [
    ['name', quoteYaml(item.name || '')],
    ['type', item.type || 'app'],
  ];

  const add = (key, value) => {
    if (typeof value === 'string' && value.trim().length > 0) {
      fields.push([key, quoteYaml(value.trim())]);
    }
  };

  add('description', item.description);
  add('path', item.path);
  add('url', item.url);
  add('file', item.file);
  add('workingDir', item.workingDir);
  add('args', item.args);
  add('browser', item.browser);
  add('profile', item.profile);
  add('shell', item.shell);
  add('jdk', item.jdk);
  add('command', item.command);
  add('host', item.host);
  add('user', item.user);
  add('identityFile', item.identityFile);
  add('env', item.env);

  if (item.terminal === false) {
    fields.push(['terminal', 'false']);
  }

  if (Array.isArray(item.profiles) && item.profiles.length > 0) {
    fields.push(['profiles', `[${item.profiles.map(quoteYaml).join(', ')}]`]);
  }

  add('defaultProfile', item.defaultProfile);

  if (Number.isInteger(item.port)) {
    fields.push(['port', String(item.port)]);
  }

  if (Number.isInteger(item.priority)) {
    fields.push(['priority', String(item.priority)]);
  }

  if (typeof item.favorite === 'boolean') {
    fields.push(['favorite', item.favorite ? 'true' : 'false']);
  }

  return fields
    .map(([key, value], idx) => `${idx === 0 ? '- ' : '  '}${key}: ${value}`)
    .join('\n');
}

function lastSegment(rawPath) {
  if (!rawPath || typeof rawPath !== 'string') {
    return '';
  }
  const trimmed = rawPath.replace(/[\\/]+$/, '');
  const parts = trimmed.split(/[\\/]/);
  return parts[parts.length - 1] || trimmed;
}

function shortUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return '';
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.host) {
      return parsed.host;
    }
  } catch {
    // ignore
  }
  return rawUrl;
}

export function formatSshTarget(item) {
  if (!item) {
    return '';
  }
  const host = item.host || '';
  const target = item.user ? `${item.user}@${host}` : host;
  return item.port && item.port !== 22 ? `${target}:${item.port}` : target;
}

export function buildItemSubtitle(item) {
  if (item.description && item.description.trim()) {
    return item.description.trim();
  }

  const label = getTypeMeta(item.type).shortLabel;
  let detail = '';

  switch (item.type) {
    case 'url':
      detail = shortUrl(item.url);
      break;
    case 'terminal':
      detail = lastSegment(item.workingDir);
      break;
    case 'compose':
      detail = lastSegment(item.file || item.path);
      break;
    case 'ssh':
      detail = formatSshTarget(item);
      break;
    case 'app':
      detail = String(item.path || '').toLowerCase().startsWith('shell:')
        ? 'Store app'
        : lastSegment(item.path);
      break;
    default:
      detail = lastSegment(item.path);
      break;
  }

  return detail ? `${label} · ${detail}` : label;
}

export function buildItemTag(item) {
  if (item.env && item.env.trim()) {
    return item.env.trim().toUpperCase();
  }
  if (item.jdk && String(item.jdk).trim()) {
    return `JDK ${item.jdk}`;
  }
  if (Array.isArray(item.params) && item.params.length > 0) {
    return `${item.params.length} 個參數`;
  }
  if (item.port && item.type !== 'ssh') {
    return `:${item.port}`;
  }
  return null;
}

export function buildItemTooltip(item) {
  const lines = [`${item.name}（${getTypeMeta(item.type).label}）`];
  if (item.description) {
    lines.push(item.description);
  }

  let target = '';
  if (item.type === 'url') {
    target = item.url || '';
  } else if (item.type === 'ssh') {
    target = `ssh ${formatSshTarget(item)}${item.isImported ? '（來自 ~/.ssh/config）' : ''}`;
  } else {
    target = item.path || item.file || item.workingDir || item.command || '';
  }

  if (target) {
    lines.push(target);
  }
  if (item.command && item.command !== target) {
    lines.push(item.command);
  }
  return lines.join('\n');
}

export function matchesSearch(item, categoryName, keyword) {
  const kw = String(keyword || '').trim().toLowerCase();
  if (!kw) {
    return true;
  }
  const subtitle = buildItemSubtitle(item).toLowerCase();
  return (
    String(item.name || '').toLowerCase().includes(kw) ||
    String(categoryName || '').toLowerCase().includes(kw) ||
    subtitle.includes(kw) ||
    String(item.description || '').toLowerCase().includes(kw) ||
    String(item.host || '').toLowerCase().includes(kw) ||
    String(item.type || '').toLowerCase().includes(kw)
  );
}

export function suggestCategoryClient(type, categories) {
  const list = Array.isArray(categories) ? categories : [];
  if (list.length === 0) {
    return '';
  }
  const hintsMap = {
    url: ['網站', '網址', '連結'],
    script: ['腳本'],
    terminal: ['終端機'],
    springboot: ['Spring'],
    compose: ['Docker'],
    ssh: ['主機', 'SSH'],
    vscode: ['專案'],
    vs: ['專案'],
    folder: ['專案'],
  };
  const hints = hintsMap[type] || ['工具'];
  const match = list.find((c) =>
    hints.some((h) => String(c).toLowerCase().includes(h.toLowerCase()))
  );
  return match || list[0];
}

export const DEMO_LAUNCHER_STATE = {
  configPath: '%APPDATA%\\et-station\\launcher-config.yaml',
  settings: {
    browser: 'default',
    edgeProfile: null,
    allowedUrlSchemes: ['obsidian'],
    executionPolicy: null,
    logScriptOutput: true,
  },
  ssh: {
    importConfig: true,
    configPath: '%USERPROFILE%\\.ssh\\config',
    configPathRaw: '%USERPROFILE%\\.ssh\\config',
    category: '主機連線',
    prodHosts: ['*-prod'],
    exclude: ['github.com'],
  },
  categoryNames: ['開發工具', '主機連線', '網站'],
  categories: [
    {
      name: '開發工具',
      items: [
        {
          name: 'VS Code',
          type: 'app',
          path: 'C:\\Users\\User\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe',
          priority: 1,
          isFavorite: true,
          isImported: false,
          isProd: false,
          parameters: [],
          precheck: { port: null, requiresDocker: false, confirmMessage: null },
        },
        {
          name: 'Terminal',
          type: 'terminal',
          jdk: '17',
          priority: 2,
          isFavorite: false,
          isImported: false,
          isProd: false,
          parameters: [],
          precheck: { port: null, requiresDocker: false, confirmMessage: null },
        },
      ],
    },
    {
      name: '主機連線',
      items: [
        {
          name: 'uat-app-01',
          type: 'ssh',
          host: '10.0.0.11',
          user: 'deploy',
          env: 'uat',
          isFavorite: true,
          favorite: true,
          isImported: false,
          isProd: false,
          parameters: [],
          precheck: { port: null, requiresDocker: false, confirmMessage: null },
        },
        {
          name: 'erp-prod',
          type: 'ssh',
          host: 'erp-prod',
          description: 'ops@10.1.9.10',
          env: 'prod',
          source: 'ssh-config',
          isFavorite: false,
          isImported: true,
          isProd: true,
          parameters: [],
          precheck: {
            port: null,
            requiresDocker: false,
            confirmMessage: '「erp-prod」標記為正式環境（prod）。\n\n確定要連線嗎？',
          },
        },
      ],
    },
    {
      name: '網站',
      items: [
        {
          name: 'GitHub',
          type: 'url',
          url: 'https://github.com',
          isFavorite: false,
          isImported: false,
          isProd: false,
          parameters: [],
          precheck: { port: null, requiresDocker: false, confirmMessage: null },
        },
      ],
    },
  ],
  warnings: [],
  error: null,
  errorLine: null,
  tools: {},
  jdks: [{ major: 17, version: '17.0.12', homePath: 'C:\\Program Files\\Java\\jdk-17' }],
};
