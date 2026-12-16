'use strict';

const fs = require('fs');
const path = require('path');

/**
 * 舊版應用程式名稱（改名成 ET Station / et-station 前使用的 userData 資料夾名稱）
 */
const LEGACY_APP_DIR_NAMES = ['ellen-tools-manager', 'Ellen Tools Manager'];

/**
 * 需要遷移至新 userData 目錄的使用者資料檔清單。
 * 包含 Local State 是為了保留 Chromium os_crypt 的 DPAPI 保護金鑰，
 * 讓 credentials.dat 搬遷後仍可由 safeStorage 正常解密。
 */
const MIGRATABLE_FILES = [
  'configs.json',
  'history.json',
  'update-settings.json',
  'config.json',
  'launcher-config.yaml',
  'launcher-config.yaml.bak',
  'credentials.dat',
  'regular.json',
  'Local State',
];

const MARKER_FILE = '.migrated-from-legacy';

function normalizeDirForCompare(dirPath) {
  const resolved = path.resolve(dirPath);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

/**
 * 判斷目錄內是否確實存有舊版應用程式的使用者資料（不含純 Chromium 系統檔）
 */
function hasLegacyAppData(dirPath) {
  return MIGRATABLE_FILES.some(
    (name) => name !== 'Local State' && fs.existsSync(path.join(dirPath, name))
  );
}

/**
 * 在首次啟動 ET Station 時，將舊版 %APPDATA%\ellen-tools-manager（或 Ellen Tools Manager）
 * 的設定檔、歷史紀錄、快速啟動台與加密憑證以「非破壞性複製」方式遷移到新的 userData 目錄。
 *
 * 必須在載入 logger / electron-store / LauncherManager 之前呼叫，
 * 避免新目錄先被建立預設檔或產生新的 Local State 加密金鑰。
 *
 * @param {{ appDataDir: string, userDataDir: string }} options
 * @returns {{ migrated: boolean, reason?: string, sourceDir?: string, copiedFiles: string[], errors: Array<{file: string, error: string}> }}
 */
function migrateLegacyUserDataFromPaths({ appDataDir, userDataDir }) {
  const result = {
    migrated: false,
    copiedFiles: [],
    errors: [],
  };

  if (!appDataDir || !userDataDir) {
    result.reason = 'invalid-paths';
    return result;
  }

  const markerPath = path.join(userDataDir, MARKER_FILE);
  if (fs.existsSync(markerPath)) {
    result.reason = 'already-migrated';
    return result;
  }

  const targetNorm = normalizeDirForCompare(userDataDir);
  let sourceDir = null;

  for (const legacyName of LEGACY_APP_DIR_NAMES) {
    const candidate = path.join(appDataDir, legacyName);
    if (normalizeDirForCompare(candidate) === targetNorm) {
      continue;
    }
    try {
      if (
        fs.existsSync(candidate) &&
        fs.statSync(candidate).isDirectory() &&
        hasLegacyAppData(candidate)
      ) {
        sourceDir = candidate;
        break;
      }
    } catch {
      // 忽略無法讀取的候選目錄
    }
  }

  if (!sourceDir) {
    result.reason = 'no-legacy-data';
    return result;
  }

  try {
    fs.mkdirSync(userDataDir, { recursive: true });
  } catch (err) {
    result.reason = 'mkdir-failed';
    result.errors.push({ file: userDataDir, error: err.message });
    return result;
  }

  for (const fileName of MIGRATABLE_FILES) {
    const src = path.join(sourceDir, fileName);
    const dest = path.join(userDataDir, fileName);

    if (!fs.existsSync(src) || fs.existsSync(dest)) {
      continue;
    }

    try {
      const stat = fs.lstatSync(src);
      if (!stat.isFile() || stat.isSymbolicLink()) {
        continue;
      }
      fs.copyFileSync(src, dest);
      result.copiedFiles.push(fileName);
    } catch (err) {
      result.errors.push({ file: fileName, error: err.message });
    }
  }

  // 寫入標記檔，避免後續啟動重複執行遷移
  try {
    fs.writeFileSync(
      markerPath,
      JSON.stringify(
        {
          migratedAt: new Date().toISOString(),
          sourceDir,
          copiedFiles: result.copiedFiles,
        },
        null,
        2
      ),
      'utf8'
    );
  } catch (err) {
    result.errors.push({ file: MARKER_FILE, error: err.message });
  }

  result.migrated = result.copiedFiles.length > 0;
  result.sourceDir = sourceDir;
  result.reason = result.migrated ? 'ok' : 'nothing-to-copy';
  return result;
}

/**
 * 供 Electron 主進程在初始化最早期呼叫的入口
 * @param {Electron.App} electronApp
 */
function migrateLegacyUserData(electronApp) {
  try {
    const appDataDir = electronApp.getPath('appData');
    const userDataDir = electronApp.getPath('userData');
    return migrateLegacyUserDataFromPaths({ appDataDir, userDataDir });
  } catch (err) {
    return {
      migrated: false,
      reason: 'exception',
      copiedFiles: [],
      errors: [{ file: 'userData', error: err.message }],
    };
  }
}

module.exports = {
  LEGACY_APP_DIR_NAMES,
  MIGRATABLE_FILES,
  MARKER_FILE,
  migrateLegacyUserData,
  migrateLegacyUserDataFromPaths,
};
