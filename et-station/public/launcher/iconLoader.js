'use strict';

const fs = require('fs');
const { ITEM_TYPES } = require('./constants');

/**
 * 延遲載入 Windows Shell 原生透明圖示（對應 DevDock IconLoader.cs）。
 * 在 Electron 主程序透過 app.getFileIcon(path, { size: 'normal' }) 取得透明 PNG Data URL 並快取。
 */
class IconLoader {
  constructor(electronApp) {
    this.app = electronApp;
    this.cache = new Map();
  }

  /**
   * 決定該項目要向系統查詢圖示的檔案路徑（對應 LaunchItemViewModel.ResolveIconPath）
   */
  static resolveIconPath(item, tools, defaultBrowser) {
    if (!item) {
      return null;
    }
    switch (item.type) {
      case ITEM_TYPES.APP:
      case ITEM_TYPES.FOLDER:
      case ITEM_TYPES.VS:
        return item.path || null;
      case ITEM_TYPES.VSCODE:
        return tools?.vscode || null;
      case ITEM_TYPES.URL: {
        const browser = (item.browser || defaultBrowser || 'default').toLowerCase();
        if (browser === 'edge' && /^https?:/i.test(item.url || '')) {
          return tools?.edge || null;
        }
        return null;
      }
      case ITEM_TYPES.COMPOSE:
        return tools?.dockerDesktop || null;
      default:
        return null;
    }
  }

  async load(iconPath) {
    if (!iconPath || typeof iconPath !== 'string' || iconPath.trim().length === 0) {
      return null;
    }

    const trimmed = iconPath.trim();
    const cacheKey = trimmed.toLowerCase();
    if (this.cache.has(cacheKey)) {
      return this.cache.get(cacheKey);
    }

    // shell:AppsFolder\... 無法直接以 app.getFileIcon 查詢，退回前端類型圖示
    if (trimmed.toLowerCase().startsWith('shell:')) {
      this.cache.set(cacheKey, null);
      return null;
    }

    if (!fs.existsSync(trimmed)) {
      this.cache.set(cacheKey, null);
      return null;
    }

    if (!this.app || typeof this.app.getFileIcon !== 'function') {
      return null;
    }

    try {
      const nativeImage = await this.app.getFileIcon(trimmed, { size: 'large' });
      const dataUrl = nativeImage && !nativeImage.isEmpty() ? nativeImage.toDataURL() : null;
      this.cache.set(cacheKey, dataUrl);
      return dataUrl;
    } catch {
      this.cache.set(cacheKey, null);
      return null;
    }
  }

  clear() {
    this.cache.clear();
  }
}

module.exports = {
  IconLoader,
};
