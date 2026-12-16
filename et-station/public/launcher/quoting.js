'use strict';

/**
 * 各種 shell 的字串跳脫規則（對應 DevDock Quoting.cs）
 */

/** PowerShell 單引號字串：內容中的 ' 寫成 '' */
function quotePowerShell(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

/**
 * 依 Windows CommandLineToArgvW 規則組合單一參數
 */
function quoteWindowsArg(arg) {
  const str = String(arg);
  if (str.length > 0 && !/[ \t"]/.test(str)) {
    return str;
  }

  let out = '"';
  let backslashes = 0;

  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (ch === '\\') {
      backslashes += 1;
      continue;
    }

    if (ch === '"') {
      out += '\\'.repeat(backslashes * 2 + 1);
    } else {
      out += '\\'.repeat(backslashes);
    }

    backslashes = 0;
    out += ch;
  }

  out += '\\'.repeat(backslashes * 2);
  out += '"';
  return out;
}

function quoteWindowsArgs(args) {
  return (args || []).map(quoteWindowsArg).join(' ');
}

/**
 * Windows Terminal 把 ; 當成子命令分隔符號，標題、目錄等字串要跳脫成 \;
 */
function escapeForWindowsTerminal(value) {
  return String(value).replace(/;/g, '\\;');
}

module.exports = {
  quotePowerShell,
  quoteWindowsArg,
  quoteWindowsArgs,
  escapeForWindowsTerminal,
};
