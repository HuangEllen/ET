'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

/**
 * 終端機、腳本、SSH 等項目的暫存 PowerShell 啟動腳本管理（對應 DevDock ScriptStore.cs）。
 * 以 pwsh -File 執行實體 .ps1（UTF-8 BOM），腳本啟動後立即自刪，不使用 -EncodedCommand。
 */

const PREFIX = 'et-station-launcher-';
const SELF_DELETE_LINE =
  'Remove-Item -LiteralPath $PSCommandPath -Force -ErrorAction SilentlyContinue';

function getDefaultScriptDirectory() {
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  return path.join(localAppData, 'ETStation', 'run');
}

function createScriptPath(directory) {
  const id = crypto.randomBytes(16).toString('hex');
  return path.join(directory || getDefaultScriptDirectory(), `${PREFIX}${id}.ps1`);
}

function writeScriptFile(script) {
  const dir = path.dirname(script.path);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  // 加上 UTF-8 BOM，讓 Windows PowerShell 5.1 正確辨識中文
  fs.writeFileSync(script.path, `\uFEFF${script.content}`, 'utf8');
}

function deleteScriptFile(script) {
  if (!script || !script.path) {
    return;
  }
  try {
    if (fs.existsSync(script.path)) {
      fs.unlinkSync(script.path);
    }
  } catch {
    // ignore
  }
}

function cleanupStaleScripts(directory, olderThanMs = 60 * 60 * 1000) {
  const targetDir = directory || getDefaultScriptDirectory();
  if (!fs.existsSync(targetDir)) {
    return 0;
  }

  const cutoff = Date.now() - olderThanMs;
  let deleted = 0;

  try {
    const entries = fs.readdirSync(targetDir, { withFileTypes: true });
    for (const entry of entries) {
      if (
        !entry.isFile() ||
        entry.isSymbolicLink() ||
        !entry.name.startsWith(PREFIX) ||
        !entry.name.endsWith('.ps1')
      ) {
        continue;
      }
      const fullPath = path.join(targetDir, entry.name);
      try {
        const stat = fs.lstatSync(fullPath);
        if (!stat.isSymbolicLink() && stat.mtimeMs < cutoff) {
          fs.unlinkSync(fullPath);
          deleted += 1;
        }
      } catch {
        // 可能正被 pwsh 讀取，略過
      }
    }
  } catch {
    return deleted;
  }

  return deleted;
}

module.exports = {
  PREFIX,
  SELF_DELETE_LINE,
  getDefaultScriptDirectory,
  createScriptPath,
  writeScriptFile,
  deleteScriptFile,
  cleanupStaleScripts,
};
