'use strict';

const fs = require('fs');
const {
  ITEM_TYPES,
  DEFAULT_SSH_CATEGORY,
  SSH_PROD_ENV,
  SSH_IMPORT_SOURCE,
} = require('./constants');
const { isValidHost, isProdEnv } = require('./sshPolicy');
const { parseSshConfig } = require('./sshConfigParser');

/**
 * 支援 * 與 ? 的萬用字元比對，不分大小寫（對應 DevDock SshHostImporter.Matches）
 * @param {string} alias
 * @param {string[]|null|undefined} patterns
 * @returns {boolean}
 */
function matchesWildcard(alias, patterns) {
  if (!Array.isArray(patterns) || patterns.length === 0) {
    return false;
  }

  for (const rawPattern of patterns) {
    if (typeof rawPattern !== 'string' || rawPattern.trim().length === 0) {
      continue;
    }
    const escaped = rawPattern
      .trim()
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*')
      .replace(/\?/g, '.');
    const regex = new RegExp(`^${escaped}$`, 'i');
    if (regex.test(alias)) {
      return true;
    }
  }

  return false;
}

/**
 * 卡片上的小字，例如 deploy@10.0.0.5:2222
 */
function describeEntry(entry) {
  if (!entry.hostName && !entry.user) {
    return null;
  }

  const host = entry.hostName || entry.alias;
  const text = entry.user ? `${entry.user}@${host}` : host;
  return entry.port && entry.port !== 22 ? `${text}:${entry.port}` : text;
}

/**
 * 將解析出的 SSH Host 項目合併進 config.categories（不寫回設定檔）。
 * 若設定檔已手動建立相同 host 的項目，以手動設定為優先。
 */
function applySshEntries(config, entries, warnings) {
  const settings = config.ssh || {};
  const categoryName =
    typeof settings.category === 'string' && settings.category.trim().length > 0
      ? settings.category.trim()
      : DEFAULT_SSH_CATEGORY;

  // 收集已手動設定的 ssh host（不分大小寫）
  const manualHosts = new Set();
  for (const cat of config.categories || []) {
    for (const item of cat.items || []) {
      if (item.type === ITEM_TYPES.SSH && typeof item.host === 'string' && item.host.trim()) {
        manualHosts.add(item.host.trim().toLowerCase());
      }
    }
  }

  const imported = [];
  for (const entry of entries) {
    if (
      manualHosts.has(entry.alias.toLowerCase()) ||
      matchesWildcard(entry.alias, settings.exclude)
    ) {
      continue;
    }

    if (!isValidHost(entry.alias)) {
      warnings.push(`ssh config 的 Host「${entry.alias}」格式不支援，已略過。`);
      continue;
    }

    const env = matchesWildcard(entry.alias, settings.prodHosts) ? SSH_PROD_ENV : null;
    imported.push({
      name: entry.alias,
      type: ITEM_TYPES.SSH,
      host: entry.alias,
      user: null,
      port: null,
      identityFile: null,
      args: null,
      env,
      description: describeEntry(entry),
      priority: null,
      favorite: null,
      isFavorite: false,
      isProd: isProdEnv(env),
      source: SSH_IMPORT_SOURCE,
      isImported: true,
      sshConfigInfo: {
        hostName: entry.hostName,
        user: entry.user,
        port: entry.port,
      },
      params: [],
      profiles: [],
      terminal: true,
    });
  }

  if (imported.length === 0) {
    return;
  }

  let category = (config.categories || []).find((c) => c.name === categoryName);
  if (!category) {
    category = { name: categoryName, items: [] };
    config.categories.push(category);
  }

  category.items.push(...imported);
}

/**
 * 讀取 ssh config 並合併進 config；檔案不存在或關閉匯入時不做事。
 */
function applySshFromFile(config, warnings) {
  const settings = config.ssh || {};
  if (!settings.importConfig || !settings.configPath || !fs.existsSync(settings.configPath)) {
    return;
  }

  let text;
  try {
    text = fs.readFileSync(settings.configPath, 'utf8');
  } catch (err) {
    warnings.push(`無法讀取 ssh config：${err.message}`);
    return;
  }

  applySshEntries(config, parseSshConfig(text), warnings);
}

module.exports = {
  matchesWildcard,
  describeEntry,
  applySshEntries,
  applySshFromFile,
};
