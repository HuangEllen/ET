# ET Station 安全性說明

## 安全性修復紀錄

### 已完成的安全性強化

#### P0 - 重大優先級
1. **Content Security Policy (CSP)** - 已在 `public/index.html` 實施
2. **路徑驗證** - `ipcHandlers.js` 中的 `file:openPath` 和 `file:checkExists` 已加入驗證
3. **DevTools 限制** - 僅在開發模式下可用

#### P1 - 高優先級
1. **路徑遍歷防護** - `pythonProcessManager.js` 中的 `generateTempInputFile()` 已加入驗證
2. **參數注入防護** - 新增 `validateArgValue()` 函數檢查危險字元
3. **參數白名單** - 每個工具都有允許的參數白名單
4. **設定儲存驗證** - 新增設定名稱格式和大小限制

#### P2 - 中優先級
1. **日誌敏感資訊遮蔽** - `logger.js` 已實施 `sanitizeString()` 和 `sanitizeData()`
2. **更新簽名驗證** - `autoUpdater.js` 中已加入簽名驗證機制
3. **移除有漏洞的套件** - 已移除 `electron-icon-builder`

---

## 已知依賴套件漏洞

### 無法自動修復的漏洞（15 個）

以下漏洞因技術限制無法自動修復：

#### 1. Electron 相關（11 個高嚴重性）
- **問題**: electron < 35.7.5 存在多個安全漏洞
- **阻擋原因**: node-pty 在 Windows 上的 winpty 編譯問題
  - 升級 electron 到 35.x 會導致 node-pty 編譯失敗
  - 錯誤訊息: "'GetCommitHash.bat' is not recognized"
- **緩解措施**:
  - CSP 已啟用
  - Context Isolation 已啟用
  - Node Integration 在 renderer 中已禁用
  - 僅載入本地內容，無遠端 URL

#### 2. electron-builder / tar（高嚴重性）
- **問題**: tar 套件存在漏洞
- **阻擋原因**: 與 electron 版本相依
- **緩解措施**: 僅在開發/構建時使用，不影響運行時安全

#### 3. react-scripts 相關（4 個中等嚴重性）
- **問題**: nth-check, postcss, webpack-dev-server 漏洞
- **阻擋原因**: 需要升級到 react-scripts 6.x（重大變更）
- **緩解措施**:
  - 這些漏洞僅影響開發環境
  - webpack-dev-server 僅在 `npm start` 時運行
  - 不影響生產環境的打包應用

---

## 建議的後續行動

### 短期
1. 持續監控 node-pty 的 Windows 相容性更新
2. 當 node-pty 支援新版 electron 時，立即升級

### 中期
1. 考慮將 node-pty 替換為純 JavaScript 的 PTY 實現
2. 評估是否需要 PTY 功能，或可使用 child_process

### 長期
1. 遷移到 react-scripts 6.x 或 Vite
2. 建立 CI/CD 自動安全掃描

---

## 版本資訊

- **文件更新日期**: 2026-02-06
- **當前版本**: 1.0.0
- **Node.js**: 建議使用 LTS 版本
- **Electron**: 28.0.0（因相容性限制）
- **electron-builder**: 24.9.0

---

## 安全性配置摘要

```javascript
// autoUpdater.js - 安全配置
const SECURITY_CONFIG = {
  requireCodeSignature: true,
  allowInsecureConnection: false,
  allowedExtensions: ['.exe', '.msi', '.dmg', '.pkg', '.AppImage', '.deb', '.rpm', '.zip'],
  signatureFailureAction: 'warn',
};

// logger.js - 敏感資訊遮蔽
const SANITIZE_CONFIG = {
  enabled: true,
  patterns: [
    // Windows 使用者路徑
    { regex: /([A-Za-z]:\\Users\\)([^\\]+)/gi, replacement: '$1***' },
    // Unix 使用者路徑
    { regex: /(\/home\/)([^\/]+)/gi, replacement: '$1***' },
    // Email 地址
    { regex: /([a-zA-Z0-9._%+-]+)@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi, replacement: '***@$2' },
  ],
};

// pythonProcessManager.js - 參數白名單
const toolConfigs = {
  'ellen-files-list': { allowedArgs: ['input', 'output'] },
  'ellen-net-folder': { allowedArgs: ['mode', 'output', 'copy', 'source', 'project_type', 'config'] },
  // ...
};
```

---

## 聯絡資訊

如發現安全性問題，請聯絡開發團隊。
