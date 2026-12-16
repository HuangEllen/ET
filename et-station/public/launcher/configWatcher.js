'use strict';

const fs = require('fs');
const path = require('path');

/**
 * 監看設定檔變更（對應 DevDock ConfigWatcher.cs）。
 * 監看所在資料夾並比對檔名（避免編輯器用暫存檔 rename 存檔導致監看失效），
 * 以 500ms debounce 合併多次檔案事件。
 */
class ConfigWatcher {
  constructor(configPath, onChange, delayMs = 500) {
    this.configPath = path.resolve(configPath);
    this.dir = path.dirname(this.configPath);
    this.fileName = path.basename(this.configPath).toLowerCase();
    this.onChange = onChange;
    this.delayMs = delayMs;
    this.watcher = null;
    this.timer = null;
    this.disposed = false;
  }

  start() {
    if (this.disposed || this.watcher) {
      return;
    }
    if (!fs.existsSync(this.dir)) {
      fs.mkdirSync(this.dir, { recursive: true });
    }

    this.watcher = fs.watch(this.dir, (_eventType, filename) => {
      if (this.disposed) {
        return;
      }
      // Windows 某些編輯器事件可能不傳 filename，一律觸發 debounce 重讀
      if (filename && String(filename).toLowerCase() !== this.fileName) {
        return;
      }
      this.schedule();
    });

    this.watcher.on('error', () => {
      // 忽略暫時性檔案監看錯誤，不讓主程序崩潰
    });
  }

  schedule() {
    if (this.timer) {
      clearTimeout(this.timer);
    }
    this.timer = setTimeout(() => {
      this.timer = null;
      if (!this.disposed && typeof this.onChange === 'function') {
        this.onChange();
      }
    }, this.delayMs);
  }

  dispose() {
    this.disposed = true;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.watcher) {
      try {
        this.watcher.close();
      } catch {
        // ignore
      }
      this.watcher = null;
    }
  }
}

module.exports = {
  ConfigWatcher,
};
