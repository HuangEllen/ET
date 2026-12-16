'use strict';

/**
 * url 項目可開啟的網址規則（對應 DevDock UrlPolicy.cs）。
 * 網址最後交給作業系統開啟，先擋掉會執行本機檔案、UNC 憑證洩漏或已知危險 URI handler。
 */
const ALWAYS_ALLOWED = new Set(['http', 'https']);

const ALWAYS_BLOCKED = new Set([
  'file',
  'javascript',
  'vbscript',
  'data',
  'shell',
  'ms-msdt',
  'search-ms',
  'search',
  'ms-officecmd',
  'ms-appinstaller',
  'ms-cxh',
  'ms-cxh-full',
  'ms-excel',
  'ms-word',
  'ms-powerpoint',
  'ms-settings',
  'ms-help',
  'hcp',
  'its',
  'mk',
  'res',
  'telnet',
]);

/**
 * Edge profile 資料夾名稱（例如 Default、Profile 1）：
 * 只接受英數字、空白、. _ -，且不能以 - 開頭，避免被當成瀏覽器命令列選項。
 */
const BROWSER_PROFILE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,63}$/;

function isValidBrowserProfile(profile) {
  if (profile === null || profile === undefined || String(profile).trim() === '') {
    return true;
  }
  return BROWSER_PROFILE_PATTERN.test(String(profile));
}

/**
 * 檢查網址是否可開啟；可開啟回傳 null，否則回傳錯誤原因。
 * @param {string|null|undefined} url
 * @param {string[]|null|undefined} allowedSchemes
 * @returns {string|null}
 */
function checkUrl(url, allowedSchemes) {
  if (!url || typeof url !== 'string' || url.trim() === '') {
    return '缺少 url';
  }

  const trimmed = url.trim();

  // UNC 網路路徑（\\host\share）可能觸發 Windows NTLM 認證連線
  if (trimmed.startsWith('\\\\') || trimmed.startsWith('//')) {
    return '不允許 UNC 網路路徑';
  }

  // 本機磁碟機路徑（如 C:\...）
  if (/^[A-Za-z]:[\\/]/.test(trimmed)) {
    return '網址必須是完整網址（例如 https://...），不可為本機路徑';
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return '網址必須是完整網址（例如 https://...），不可為本機路徑';
  }

  const scheme = parsed.protocol.replace(/:$/, '').toLowerCase();
  if (!scheme) {
    return '網址必須是完整網址（例如 https://...），不可為本機路徑';
  }

  if (ALWAYS_BLOCKED.has(scheme)) {
    return `不允許的網址協定「${scheme}:」`;
  }

  if (ALWAYS_ALLOWED.has(scheme)) {
    return null;
  }

  if (Array.isArray(allowedSchemes)) {
    const allowedSet = new Set(
      allowedSchemes
        .filter((s) => typeof s === 'string' && s.trim().length > 0)
        .map((s) => s.trim().toLowerCase())
    );
    if (allowedSet.has(scheme)) {
      return null;
    }
  }

  return `網址協定「${scheme}:」未允許，如需使用請加到 settings.allowedUrlSchemes`;
}

module.exports = {
  ALWAYS_ALLOWED,
  ALWAYS_BLOCKED,
  isValidBrowserProfile,
  checkUrl,
};
