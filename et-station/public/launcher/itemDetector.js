'use strict';

const fs = require('fs');
const path = require('path');
const { ITEM_TYPES, DEFAULT_SSH_CATEGORY } = require('./constants');

const COMPOSE_FILE_NAMES = new Set([
  'docker-compose.yml',
  'docker-compose.yaml',
  'compose.yml',
  'compose.yaml',
]);

/**
 * 讀取 .url 網際網路捷徑中的 URL= 行
 */
function tryReadInternetShortcut(filePath) {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (line.toLowerCase().startsWith('url=')) {
        const url = line.slice(4).trim();
        return url.length > 0 ? url : null;
      }
    }
    return null;
  } catch {
    return null;
  }
}

function detectDirectory(dirPath) {
  const trimmed = dirPath.replace(/[\\/]+$/, '');
  const name = path.basename(trimmed) || dirPath;

  const hasFile = (nameToCheck) => {
    try {
      return fs.statSync(path.join(dirPath, nameToCheck)).isFile();
    } catch {
      return false;
    }
  };

  const hasDir = (nameToCheck) => {
    try {
      return fs.statSync(path.join(dirPath, nameToCheck)).isDirectory();
    } catch {
      return false;
    }
  };

  // Spring Boot 專案（有 Maven / Gradle wrapper 或建置檔）
  if (
    hasFile('mvnw.cmd') ||
    hasFile('pom.xml') ||
    hasFile('gradlew.bat') ||
    hasFile('build.gradle') ||
    hasFile('build.gradle.kts')
  ) {
    return { name, type: ITEM_TYPES.SPRINGBOOT, path: dirPath };
  }

  // 程式專案資料夾 → VS Code
  if (hasDir('.git') || hasFile('package.json') || hasDir('.vscode')) {
    return { name, type: ITEM_TYPES.VSCODE, path: dirPath };
  }

  return { name, type: ITEM_TYPES.FOLDER, path: dirPath };
}

/**
 * 依拖放或選取的檔案／資料夾自動辨識項目類型與草稿（對應 DevDock ItemDetector.cs）
 * @param {string} rawPath
 */
function detectPath(rawPath) {
  const cleaned = String(rawPath || '').trim().replace(/^"+|"+$/g, '');
  const fullPath = path.resolve(cleaned);

  try {
    if (fs.existsSync(fullPath) && fs.statSync(fullPath).isDirectory()) {
      return detectDirectory(fullPath);
    }
  } catch {
    // 往下當一般檔案處理
  }

  const ext = path.extname(fullPath).toLowerCase();
  const baseName = path.basename(fullPath, ext);
  const fileName = path.basename(fullPath).toLowerCase();

  if (ext === '.url') {
    const url = tryReadInternetShortcut(fullPath);
    if (url) {
      return { name: baseName, type: ITEM_TYPES.URL, url };
    }
  }

  if (COMPOSE_FILE_NAMES.has(fileName)) {
    const dirName = path.basename(path.dirname(fullPath)) || baseName;
    return { name: `${dirName}（compose）`, type: ITEM_TYPES.COMPOSE, file: fullPath };
  }

  if (ext === '.sln' || ext === '.slnx') {
    return { name: baseName, type: ITEM_TYPES.VS, path: fullPath };
  }

  if (ext === '.code-workspace') {
    return { name: baseName, type: ITEM_TYPES.VSCODE, path: fullPath };
  }

  if (ext === '.ps1' || ext === '.bat' || ext === '.cmd') {
    return { name: baseName, type: ITEM_TYPES.SCRIPT, path: fullPath };
  }

  if (ext === '.lnk') {
    const cleanName = baseName.replace(/ - 捷徑$/i, '').replace(/ - Shortcut$/i, '');
    return { name: cleanName, type: ITEM_TYPES.APP, path: fullPath };
  }

  return { name: baseName, type: ITEM_TYPES.APP, path: fullPath };
}

/**
 * 自動推薦最相近的現有分類（對應 DevDock AddItemDialog.SuggestCategory）
 */
function suggestCategory(type, categories) {
  const list = Array.isArray(categories) ? categories : [];
  if (list.length === 0) {
    return type === ITEM_TYPES.SSH ? DEFAULT_SSH_CATEGORY : '未分類';
  }

  let hints;
  switch (type) {
    case ITEM_TYPES.URL:
      hints = ['網站', '網址', '連結'];
      break;
    case ITEM_TYPES.SCRIPT:
      hints = ['腳本'];
      break;
    case ITEM_TYPES.TERMINAL:
      hints = ['終端機'];
      break;
    case ITEM_TYPES.SPRINGBOOT:
      hints = ['Spring'];
      break;
    case ITEM_TYPES.COMPOSE:
      hints = ['Docker'];
      break;
    case ITEM_TYPES.SSH:
      hints = ['主機', 'SSH'];
      break;
    case ITEM_TYPES.VSCODE:
    case ITEM_TYPES.VS:
    case ITEM_TYPES.FOLDER:
      hints = ['專案'];
      break;
    default:
      hints = ['工具'];
      break;
  }

  const found = list.find((cat) =>
    hints.some((h) => String(cat).toLowerCase().includes(h.toLowerCase()))
  );
  if (found) {
    return found;
  }

  return type === ITEM_TYPES.SSH ? DEFAULT_SSH_CATEGORY : list[0];
}

module.exports = {
  detectPath,
  suggestCategory,
};
