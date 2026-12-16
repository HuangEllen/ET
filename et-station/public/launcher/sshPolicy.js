'use strict';

/**
 * ssh 項目的欄位安全檢查（對應 DevDock SshPolicy.cs）。
 * host、user 會組成 ssh 的目的地參數，只要以 - 開頭就會被 ssh 當成選項
 * （例如 -oProxyCommand=...），因此透過白名單正則嚴格擋掉。
 */
const HOST_PATTERN = /^[A-Za-z0-9_][A-Za-z0-9._:%-]{0,252}$/;
const USER_PATTERN = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,63}$/;
const ENV_PATTERN = /^[A-Za-z0-9_-]{1,16}$/;
const SSH_ARGS_MAX_LENGTH = 512;
const SSH_ARGS_UNSAFE_RE = /[\r\n\0;|&$`<>(){}'"]/;
const SSH_ARGS_PATTERN = /^[A-Za-z0-9\s._:/\\=@[\],+~*-]+$/;

function isValidHost(host) {
  return typeof host === 'string' && HOST_PATTERN.test(host);
}

function isValidUser(user) {
  return typeof user === 'string' && USER_PATTERN.test(user);
}

function isValidEnv(env) {
  return typeof env === 'string' && ENV_PATTERN.test(env);
}

const SSH_FLAG_CHARS = new Set([
  '4', '6', 'A', 'a', 'C', 'f', 'g', 'K', 'k', 'N', 'n', 'q', 'T', 't', 'V', 'v', 'X', 'x', 'Y',
]);
const SSH_VALUE_OPTIONS = new Set(['L', 'R', 'D', 'J', 'W', 'b', 'c', 'l', 'm', 'p', 'i', 'o']);
const ALLOWED_SSH_O_OPTIONS = new Set([
  'addressfamily',
  'batchmode',
  'ciphers',
  'compression',
  'compressionlevel',
  'connectionattempts',
  'connecttimeout',
  'exitonforwardfailure',
  'forwardagent',
  'forwardx11',
  'hostkeyalgorithms',
  'identitiesonly',
  'ipqos',
  'kexalgorithms',
  'loglevel',
  'macs',
  'numberofpasswordprompts',
  'pubkeyacceptedalgorithms',
  'pubkeyacceptedkeytypes',
  'sendenv',
  'serveralivecountmax',
  'serveraliveinterval',
  'setenv',
  'stricthostkeychecking',
  'tcpkeepalive',
  'userknownhostsfile',
]);

function checkSshOOption(value) {
  const eqIdx = value.indexOf('=');
  const key = (eqIdx === -1 ? value : value.slice(0, eqIdx)).trim().toLowerCase();
  if (!key || !ALLOWED_SSH_O_OPTIONS.has(key)) {
    return `SSH -o 選項「${key || value}」不在允許清單內`;
  }
  return null;
}

/**
 * 檢查 SSH 附加參數（args），防止換行、PowerShell 命令注入與危險 SSH 選項注入。
 * 僅允許安全選項白名單（-L/-R/-D/-J/-v/-N 及受限的 -o 等），沒問題則回傳 null。
 * @param {unknown} args
 * @returns {string|null}
 */
function checkSshArgs(args) {
  if (args === null || args === undefined) {
    return null;
  }
  if (typeof args !== 'string') {
    return 'SSH args 必須為字串';
  }
  const trimmed = args.trim();
  if (trimmed === '') {
    return null;
  }
  if (trimmed.length > SSH_ARGS_MAX_LENGTH) {
    return `SSH args 長度不可超過 ${SSH_ARGS_MAX_LENGTH} 字元`;
  }
  if (SSH_ARGS_UNSAFE_RE.test(args) || !SSH_ARGS_PATTERN.test(trimmed)) {
    return 'SSH args 含有不安全的字元或換行（禁止 ; | & $ ` < > ( ) { } \' " 及換行）';
  }

  const tokens = trimmed.split(/\s+/);
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (!token.startsWith('-') || token.length < 2 || token.startsWith('--')) {
      return `SSH args 包含不允許的參數「${token}」`;
    }

    const opt = token[1];
    if (SSH_VALUE_OPTIONS.has(opt)) {
      let value;
      if (token.length > 2) {
        value = token.slice(2);
      } else {
        i += 1;
        if (i >= tokens.length || tokens[i].startsWith('-')) {
          return `SSH 選項 -${opt} 缺少參數值`;
        }
        value = tokens[i];
      }
      if (opt === 'o') {
        const oProblem = checkSshOOption(value);
        if (oProblem) {
          return oProblem;
        }
      }
      continue;
    }

    const flags = token.slice(1);
    for (const ch of flags) {
      if (!SSH_FLAG_CHARS.has(ch)) {
        return `SSH 選項「-${ch}」不在允許清單內`;
      }
    }
  }

  return null;
}

function isValidSshArgs(args) {
  return checkSshArgs(args) === null;
}

function isProdEnv(env) {
  if (typeof env !== 'string') {
    return false;
  }
  const lower = env.trim().toLowerCase();
  return lower === 'prod' || lower === 'production';
}

/**
 * 檢查 SSH 項目欄位；回傳第一個錯誤訊息，沒問題則回傳 null。
 * @param {object} item
 * @returns {string|null}
 */
function checkSshItem(item) {
  if (!item || typeof item.host !== 'string' || item.host.trim() === '') {
    return '缺少 host';
  }

  if (!isValidHost(item.host)) {
    return `host「${item.host}」格式不正確（只能使用英數字與 . _ - : %，且不能以 - 開頭）`;
  }

  if (item.user !== null && item.user !== undefined && item.user !== '') {
    if (!isValidUser(item.user)) {
      return `user「${item.user}」格式不正確（只能使用英數字與 . _ -，且不能以 - 開頭）`;
    }
  }

  if (item.port !== null && item.port !== undefined && item.port !== '') {
    const port = Number(item.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      return `port ${item.port} 不在 1–65535 之間`;
    }
  }

  if (item.env !== null && item.env !== undefined && item.env !== '') {
    if (!isValidEnv(item.env)) {
      return `env「${item.env}」只能使用 1–16 個英數字、底線或連字號`;
    }
  }

  const argsProblem = checkSshArgs(item.args);
  if (argsProblem) {
    return argsProblem;
  }

  return null;
}

module.exports = {
  HOST_PATTERN,
  USER_PATTERN,
  ENV_PATTERN,
  SSH_ARGS_MAX_LENGTH,
  SSH_ARGS_UNSAFE_RE,
  SSH_ARGS_PATTERN,
  isValidHost,
  isValidUser,
  isValidEnv,
  isProdEnv,
  checkSshArgs,
  isValidSshArgs,
  checkSshItem,
};
