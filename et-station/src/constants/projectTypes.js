export const PROJECT_TYPES = ['adm', 'admh', 'trans'];

export const PROJECT_TYPE_LABELS = {
  adm: 'ADM (高等行政法院)',
  admh: 'ADMH (最高行政法院)',
  trans: 'TRANS (傳輸/過渡專案)',
};

export const PROJECT_TYPE_SHORT_LABELS = {
  adm: 'ADM',
  admh: 'ADMH',
  trans: 'TRANS',
};

export const DEFAULT_NET_FOLDER_CONFIG = {
  roots: {
    'fs-adm': 'fs-adm',
    'fs-admh': 'fs-admh',
    'fs-trans': 'fs-trans',
    current: 'fs-adm',
  },
  paths: {
    resources: 'sys\\self-sync\\ws2\\resources',
    'resources/app/build': 'sys\\self-sync\\ws2\\resources\\app\\build',
    plugin: 'sys\\self-sync\\ws2_plugin\\adm',
    'plugin/lib': 'sys\\self-sync\\ws2_plugin\\adm\\lib',
    'context-menu': 'nw\\G\\ws\\ws_contextMenu\\a',
    profile: 'nw\\G\\ws\\ws_profile\\a',
    dll: 'sys\\sync\\jud3n\\bin\\dll\\adm\\x86',
  },
  project_code: 'adm',
  version_paths: [
    'sys\\self-sync\\ws2',
    'sys\\self-sync\\ws2_plugin\\adm',
    'sys\\sync\\jud3n\\bin\\dll',
  ],
  source_paths: {
    adm: {
      base: '',
      resources: '',
      dll: '',
      proxy: '',
    },
    admh: {
      base: '',
      resources: '',
      dll: '',
      proxy: '',
    },
    trans: {
      base: '',
      resources: '',
      dll: '',
      proxy: '',
    },
  },
};

export const DEFAULT_EXTRACT_PROJECTS = [];

export const DEFAULT_GITLAB_SETTINGS = {
  gitlabHost: '',
  defaultRef: 'master',
};

export const DEFAULT_TOOL_PARAMETERS = {
  filesList: {
    defaultFormat: 'excel',
    defaultRecursive: true,
    defaultSourcePath: '',
    defaultOutputPath: '',
  },
  fileOrganizer: {
    basePath: '',
    excludeExtensions: 'tmp, crdownload, part, download',
    excludeFolders: 'Organized, Temp, Cache',
    checkInterval: 2,
  },
  systemLogs: {
    logPath: '',
    tempRetainDays: 5,
  },
};
