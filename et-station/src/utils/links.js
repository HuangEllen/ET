/**
 * 外部文件與專案連結常數（單一來源）
 */

export const USER_GUIDE_URL =
  'https://github.com/HuangEllen/ET/blob/master/USER_GUIDE.md';

/**
 * 以系統預設瀏覽器開啟外部 HTTPS 連結（Electron 走 safe IPC，瀏覽器模式退回 window.open）
 * @param {string} url
 */
export function openExternalUrl(url) {
  if (!url || typeof url !== 'string' || !url.startsWith('https://')) {
    return Promise.resolve({ success: false, error: 'Invalid URL' });
  }
  if (window.electronAPI?.openExternal) {
    return window.electronAPI.openExternal(url);
  }
  window.open(url, '_blank', 'noopener,noreferrer');
  return Promise.resolve({ success: true });
}
