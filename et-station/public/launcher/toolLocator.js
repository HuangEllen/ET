'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

/**
 * 外部工具路徑定位與本機 JDK 偵測（對應 DevDock ToolLocator.cs + JdkDetector.cs）
 */

function firstExisting(...candidates) {
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim().length > 0) {
      try {
        if (fs.existsSync(c)) {
          return c;
        }
      } catch {
        // ignore invalid path
      }
    }
  }
  return null;
}

function findOnPath(fileName) {
  const pathEnv = process.env.PATH || process.env.Path || '';
  const dirs = pathEnv.split(path.delimiter).filter(Boolean);
  for (const dir of dirs) {
    try {
      const cleaned = dir.trim().replace(/^"+|"+$/g, '');
      const candidate = path.join(cleaned, fileName);
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    } catch {
      // ignore invalid segment
    }
  }
  return null;
}

function resolveTools(overrides = {}) {
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
  const programFilesX86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';

  const windowsTerminal = firstExisting(
    overrides.windowsTerminal,
    findOnPath('wt.exe'),
    path.join(localAppData, 'Microsoft', 'WindowsApps', 'wt.exe')
  );

  const pwsh =
    firstExisting(
      overrides.pwsh,
      findOnPath('pwsh.exe'),
      path.join(programFiles, 'PowerShell', '7', 'pwsh.exe')
    ) || 'powershell.exe';

  const vscode = firstExisting(
    overrides.vscode,
    path.join(localAppData, 'Programs', 'Microsoft VS Code', 'Code.exe'),
    path.join(programFiles, 'Microsoft VS Code', 'Code.exe')
  );

  const dockerDesktop = firstExisting(
    overrides.dockerDesktop,
    path.join(programFiles, 'Docker', 'Docker', 'Docker Desktop.exe')
  );

  const edge = firstExisting(
    path.join(programFilesX86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(programFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe')
  );

  return {
    windowsTerminal,
    pwsh,
    vscode,
    dockerDesktop,
    edge,
  };
}

// ── JDK 偵測 ─────────────────────────────────────────────

const RELEASE_VERSION_RE = /^JAVA_VERSION="?([^"]+)"?/;
const FOLDER_VERSION_RE = /jdk-?(\d+(?:[._]\d+)*)/i;

function parseMajorVersion(version) {
  const parts = String(version).split(/[._+-]/);
  const first = Number.parseInt(parts[0], 10);
  if (Number.isNaN(first)) {
    return null;
  }
  if (first === 1 && parts.length > 1) {
    const second = Number.parseInt(parts[1], 10);
    if (!Number.isNaN(second)) {
      return second;
    }
  }
  return first;
}

function compareVersions(a, b) {
  const left = (String(a).match(/\d+/g) || []).map((n) => Number.parseInt(n, 10));
  const right = (String(b).match(/\d+/g) || []).map((n) => Number.parseInt(n, 10));
  const len = Math.max(left.length, right.length);
  for (let i = 0; i < len; i += 1) {
    const l = i < left.length ? left[i] : 0;
    const r = i < right.length ? right[i] : 0;
    if (l !== r) {
      return l - r;
    }
  }
  return 0;
}

function tryReadJdk(home) {
  try {
    if (!fs.existsSync(path.join(home, 'bin', 'java.exe'))) {
      return null;
    }

    let version = null;
    const releaseFile = path.join(home, 'release');
    if (fs.existsSync(releaseFile)) {
      const lines = fs.readFileSync(releaseFile, 'utf8').split(/\r?\n/);
      for (const line of lines) {
        const m = line.match(RELEASE_VERSION_RE);
        if (m) {
          version = m[1];
          break;
        }
      }
    }

    if (!version) {
      const m = path.basename(home).match(FOLDER_VERSION_RE);
      if (m) {
        version = m[1];
      }
    }

    if (!version) {
      return null;
    }

    const major = parseMajorVersion(version);
    if (major === null) {
      return null;
    }

    return {
      major,
      version,
      homePath: home,
      binPath: path.join(home, 'bin'),
    };
  } catch {
    return null;
  }
}

function defaultJdkSearchRoots() {
  const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
  return [
    path.join(programFiles, 'Eclipse Adoptium'),
    path.join(programFiles, 'Microsoft'),
    path.join(programFiles, 'Java'),
    path.join(programFiles, 'Zulu'),
    path.join(programFiles, 'Amazon Corretto'),
    path.join(os.homedir(), '.jdks'),
  ];
}

function detectJdks(overrides = {}, searchRoots = null) {
  const roots = searchRoots || defaultJdkSearchRoots();
  const found = {};

  for (const root of roots) {
    if (!fs.existsSync(root)) {
      continue;
    }
    let entries;
    try {
      entries = fs.readdirSync(root, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) {
        continue;
      }
      const info = tryReadJdk(path.join(root, entry.name));
      if (!info) {
        continue;
      }
      const existing = found[info.major];
      if (!existing || compareVersions(info.version, existing.version) > 0) {
        found[info.major] = info;
      }
    }
  }

  if (overrides && typeof overrides === 'object') {
    for (const [key, home] of Object.entries(overrides)) {
      const major = Number.parseInt(key, 10);
      if (Number.isNaN(major) || typeof home !== 'string' || home.trim().length === 0) {
        continue;
      }
      const info = tryReadJdk(home);
      found[major] =
        info && info.major === major
          ? info
          : {
              major,
              version: String(key),
              homePath: home,
              binPath: path.join(home, 'bin'),
            };
    }
  }

  return found;
}

module.exports = {
  firstExisting,
  findOnPath,
  resolveTools,
  detectJdks,
  parseMajorVersion,
  compareVersions,
};
