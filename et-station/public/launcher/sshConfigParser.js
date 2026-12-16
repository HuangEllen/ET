'use strict';

/**
 * 讀取 OpenSSH 的 config 檔，取出可以直接 ssh <別名> 的 Host（對應 DevDock SshConfigParser.cs）。
 * 只為了列出主機與顯示資訊；實際連線交給 OpenSSH 自行讀 config，不處理 Include / Match 等進階語法。
 */

function splitDirective(line) {
  const match = line.match(/[ \t=]/);
  if (!match) {
    return { keyword: line, value: '' };
  }
  const index = match.index;
  const keyword = line.slice(0, index);
  let value = line.slice(index + 1).replace(/^[ \t=]+/, '').trim();
  const hashIndex = value.indexOf(' #');
  if (hashIndex >= 0) {
    value = value.slice(0, hashIndex).trimEnd();
  }
  return { keyword, value };
}

function unquote(value) {
  return value.replace(/^"+|"+$/g, '');
}

/**
 * 解析 ~/.ssh/config 純文字內容
 * @param {string} text
 * @returns {Array<{ alias: string, hostName: string|null, user: string|null, port: number|null }>}
 */
function parseSshConfig(text) {
  if (typeof text !== 'string' || text.length === 0) {
    return [];
  }

  const result = [];
  let currentIndexes = [];

  const lines = text.split('\n');
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.length === 0 || line.startsWith('#')) {
      continue;
    }

    const { keyword, value } = splitDirective(line);
    if (keyword.length === 0) {
      continue;
    }

    switch (keyword.toLowerCase()) {
      case 'host': {
        currentIndexes = [];
        // 「Host web-01 10.0.0.11」只取第一個可直接連線的名稱；跳過萬用字元/排除樣式（* ? !）
        const tokens = value.split(/[ \t]+/).filter((t) => t.length > 0);
        const alias = tokens.find((p) => !/[*?!]/.test(p));
        if (
          alias &&
          !result.some((e) => e.alias.toLowerCase() === alias.toLowerCase())
        ) {
          currentIndexes.push(result.length);
          result.push({
            alias,
            hostName: null,
            user: null,
            port: null,
          });
        }
        break;
      }

      case 'match': {
        currentIndexes = [];
        break;
      }

      // OpenSSH 規則：第一次出現的值為準
      case 'hostname': {
        const hostName = unquote(value);
        for (const i of currentIndexes) {
          if (result[i].hostName === null) {
            result[i] = { ...result[i], hostName };
          }
        }
        break;
      }

      case 'user': {
        const user = unquote(value);
        for (const i of currentIndexes) {
          if (result[i].user === null) {
            result[i] = { ...result[i], user };
          }
        }
        break;
      }

      case 'port': {
        const parsedPort = Number.parseInt(value, 10);
        if (Number.isInteger(parsedPort) && String(parsedPort) === value.trim()) {
          for (const i of currentIndexes) {
            if (result[i].port === null) {
              result[i] = { ...result[i], port: parsedPort };
            }
          }
        }
        break;
      }

      default:
        break;
    }
  }

  return result;
}

module.exports = {
  parseSshConfig,
};
