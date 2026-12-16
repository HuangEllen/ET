/**
 * 憑證儲存（Access Token / 帳號）
 *
 * 安全設計：
 * 1. 內容用 Electron safeStorage 加密後才落地。Windows 走 DPAPI，
 *    金鑰綁定目前登入的 Windows 使用者帳戶 —— 檔案被複製到別台電腦
 *    或被其他 Windows 使用者開啟都無法解密。
 * 2. 檔案固定寫在 app.getPath('userData')，永遠在專案資料夾之外，
 *    不會被 git 追蹤、不會被打包、不會隨程式碼上傳。
 * 3. 明文只在記憶體中短暫存在，不寫 log、不進歷史紀錄。
 * 4. 加密不可用時一律拒絕儲存（不做明文 fallback）。
 */

const fs = require('fs');
const path = require('path');
const { app, safeStorage } = require('electron');
const { mainLogger: logger } = require('./logger');

const FILE_NAME = 'credentials.dat';

function getFilePath() {
  return path.join(app.getPath('userData'), FILE_NAME);
}

function readAll() {
  const filePath = getFilePath();
  if (!fs.existsSync(filePath)) {
    return {};
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (error) {
    // 檔案損毀時直接當作沒有儲存，不讓它擋住整個功能
    logger.warn('Credential store unreadable, ignoring', { error: error.message });
    return {};
  }
}

function writeAll(data) {
  const filePath = getFilePath();
  fs.writeFileSync(filePath, JSON.stringify(data), { encoding: 'utf8', mode: 0o600 });
  try {
    // 既有檔案不會因為 mode 參數而改權限，明確再設一次（僅限擁有者可讀寫）
    fs.chmodSync(filePath, 0o600);
  } catch {
    // Windows 上 chmod 是 no-op，失敗不影響功能
  }
}

function isEncryptionAvailable() {
  try {
    return safeStorage.isEncryptionAvailable();
  } catch {
    return false;
  }
}

/**
 * 儲存一組憑證
 * @param {string} key - 識別碼，例如 'gitlab-diff'
 * @param {object} payload - 要保存的內容，例如 { username, token }
 */
function saveCredential(key, payload) {
  if (!key || typeof key !== 'string') {
    throw new Error('Invalid credential key');
  }
  if (!isEncryptionAvailable()) {
    throw new Error('此系統無法使用加密儲存，為避免明文外洩，已取消儲存。');
  }

  const encrypted = safeStorage.encryptString(JSON.stringify(payload ?? {}));
  const data = readAll();
  data[key] = {
    v: 1,
    data: encrypted.toString('base64'),
    savedAt: new Date().toISOString(),
  };
  writeAll(data);
  // 只記錄「存了哪個 key」，絕不記錄內容
  logger.info('Credential saved', { key });
}

/**
 * 讀回一組憑證
 * @returns {object|null}
 */
function loadCredential(key) {
  const entry = readAll()[key];
  if (!entry || !entry.data) {
    return null;
  }
  if (!isEncryptionAvailable()) {
    throw new Error('此系統無法使用加密儲存，無法讀取已儲存的憑證。');
  }
  try {
    const plain = safeStorage.decryptString(Buffer.from(entry.data, 'base64'));
    return JSON.parse(plain);
  } catch (error) {
    // 換電腦或換 Windows 帳號後解不開屬正常情況，清掉讓使用者重新輸入
    logger.warn('Credential decrypt failed, removing entry', { key, error: error.message });
    clearCredential(key);
    return null;
  }
}

function clearCredential(key) {
  const data = readAll();
  if (key in data) {
    delete data[key];
    writeAll(data);
    logger.info('Credential cleared', { key });
  }
}

module.exports = {
  saveCredential,
  loadCredential,
  clearCredential,
  isEncryptionAvailable,
  getFilePath,
};
