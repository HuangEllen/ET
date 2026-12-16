'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { dialog, shell } = require('electron');
const { ITEM_TYPES } = require('./constants');
const { checkUrl, isValidBrowserProfile } = require('./urlPolicy');
const { checkSshItem } = require('./sshPolicy');
const {
  createDefaultConfig,
  getDefaultYamlTemplate,
  loadConfigFile,
  expandEnvVars,
} = require('./configLoader');
const {
  addItemToYaml,
  updateItemInYaml,
  setFavoriteInYaml,
  removeItemFromYaml,
  addCategoryToYaml,
  renameCategoryInYaml,
  removeCategoryFromYaml,
  reorderCategoriesInYaml,
  hasCategoryInYaml,
  updateSshSettingsInYaml,
  writeConfigSafely,
} = require('./configWriter');
const { ConfigWatcher } = require('./configWatcher');
const { detectPath, suggestCategory } = require('./itemDetector');
const { resolveTools, detectJdks } = require('./toolLocator');
const { IconLoader } = require('./iconLoader');
const { cleanupStaleScripts } = require('./scriptStore');
const {
  getParameters,
  getPrecheck,
  validateParamValues,
  checkPowerShellArgs,
  resolveShell,
  buildLaunchPlan,
} = require('./launchPlanner');
const { startPlan } = require('./launcherService');

/**
 * 快速啟動台與 SSH 連線管理中心（Electron Main Process）
 */
class LauncherManager {
  constructor(electronApp, logger) {
    this.app = electronApp;
    this.logger = logger;
    this.configPath = path.join(electronApp.getPath('userData'), 'launcher-config.yaml');
    this.config = createDefaultConfig();
    this.warnings = [];
    this.lastError = null;
    this.lastErrorLine = null;
    this.tools = resolveTools({});
    this.jdks = detectJdks({});
    this.iconLoader = new IconLoader(electronApp);
    this.watcher = null;
    this.getMainWindow = null;
  }

  initialize(getMainWindow) {
    this.getMainWindow = getMainWindow;
    cleanupStaleScripts();
    this.ensureConfigExists();
    this.reload(false);

    this.watcher = new ConfigWatcher(
      this.configPath,
      () => {
        this.reload(true);
      },
      500
    );
    this.watcher.start();
  }

  dispose() {
    if (this.watcher) {
      this.watcher.dispose();
      this.watcher = null;
    }
  }

  ensureConfigExists() {
    const dir = path.dirname(this.configPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (!fs.existsSync(this.configPath)) {
      fs.writeFileSync(this.configPath, getDefaultYamlTemplate(), 'utf8');
    }
  }

  reload(notifyRenderer = true) {
    this.ensureConfigExists();
    const result = loadConfigFile(this.configPath, { includeSshImport: true });

    if (result.success) {
      this.config = result.config;
      this.warnings = result.warnings || [];
      this.lastError = null;
      this.lastErrorLine = null;
      this.tools = resolveTools(this.config.tools || {});
      this.jdks = detectJdks(this.config.jdks || {});

      if (notifyRenderer) {
        this.sendToRenderer('launcher:config-updated', this.getState());
      }
      return { success: true, state: this.getState() };
    }

    // YAML 語法錯誤時保留原本可用的設定，只回報錯誤與行號
    this.lastError = result.error;
    this.lastErrorLine = result.errorLine;

    if (notifyRenderer) {
      this.sendToRenderer('launcher:config-error', {
        error: result.error,
        errorLine: result.errorLine,
      });
    }
    return {
      success: false,
      error: result.error,
      errorLine: result.errorLine,
      state: this.getState(),
    };
  }

  sendToRenderer(channel, payload) {
    if (!this.getMainWindow) {
      return;
    }
    const win = this.getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send(channel, payload);
    }
  }

  enrichCategories() {
    const defaultBrowser = this.config.settings?.browser || 'default';
    return (this.config.categories || []).map((cat) => ({
      name: cat.name,
      items: (cat.items || []).map((item) => ({
        ...item,
        iconPath: IconLoader.resolveIconPath(item, this.tools, defaultBrowser),
        parameters: getParameters(item),
        precheck: getPrecheck(item),
      })),
    }));
  }

  getState() {
    const jdkList = Object.values(this.jdks)
      .sort((a, b) => a.major - b.major)
      .map((j) => ({ major: j.major, version: j.version, homePath: j.homePath }));

    return {
      configPath: this.configPath,
      settings: this.config.settings,
      ssh: this.config.ssh,
      categories: this.enrichCategories(),
      categoryNames: (this.config.categories || []).map((c) => c.name),
      warnings: this.warnings,
      error: this.lastError,
      errorLine: this.lastErrorLine,
      tools: this.tools,
      jdks: jdkList,
    };
  }

  validateNewItem(categoryName, item) {
    if (!item || typeof item.name !== 'string' || item.name.trim().length === 0) {
      return '請填寫名稱。';
    }
    if (typeof categoryName !== 'string' || categoryName.trim().length === 0) {
      return '請選擇或輸入分類。';
    }

    if (item.type === ITEM_TYPES.URL) {
      if (!item.url || !String(item.url).trim()) {
        return '請填寫網址。';
      }
      const urlProblem = checkUrl(item.url, this.config.settings?.allowedUrlSchemes);
      if (urlProblem) {
        return `${urlProblem}。`;
      }
      if (!isValidBrowserProfile(item.profile)) {
        return `Edge profile「${item.profile}」格式不正確。`;
      }
      return null;
    }

    if (item.type === ITEM_TYPES.SSH) {
      const sshProblem = checkSshItem(item);
      if (sshProblem) {
        return `${sshProblem}。`;
      }
      if (item.identityFile && String(item.identityFile).trim().length > 0) {
        const expandedKey = expandEnvVars(item.identityFile.trim());
        if (expandedKey && !fs.existsSync(expandedKey)) {
          return `找不到私鑰檔：${expandedKey}`;
        }
      }
      return null;
    }

    const rawPath =
      item.type === ITEM_TYPES.TERMINAL ? item.workingDir : item.file || item.path;
    if (!rawPath || String(rawPath).trim().length === 0) {
      return item.type === ITEM_TYPES.TERMINAL ? null : '請填寫路徑。';
    }
    if (String(rawPath).trim().toLowerCase().startsWith('shell:')) {
      return null;
    }

    const expanded = expandEnvVars(String(rawPath).trim());
    if (expanded && !fs.existsSync(expanded)) {
      return `找不到路徑：${expanded}`;
    }

    if (
      item.type === ITEM_TYPES.SCRIPT ||
      item.type === ITEM_TYPES.SPRINGBOOT ||
      item.type === ITEM_TYPES.COMPOSE
    ) {
      const shell =
        item.type === ITEM_TYPES.SCRIPT
          ? resolveShell(item)
          : item.type === ITEM_TYPES.SPRINGBOOT
            ? 'cmd'
            : 'pwsh';
      const argsProblem = checkPowerShellArgs(item.args, shell);
      if (argsProblem) {
        return argsProblem;
      }
    }

    return null;
  }

  hasDuplicateItem(categoryName, itemName, exclude = null) {
    const targetCat = (this.config.categories || []).find(
      (c) => c.name === String(categoryName || '').trim()
    );
    if (!targetCat) {
      return false;
    }
    const targetName = String(itemName || '').trim();
    return (targetCat.items || []).some((existing) => {
      if (existing.isImported) {
        return false;
      }
      if (
        exclude &&
        exclude.category === targetCat.name &&
        ((Number.isInteger(exclude.yamlIndex) && existing.yamlIndex === exclude.yamlIndex) ||
          (!Number.isInteger(exclude.yamlIndex) && existing.name === exclude.name))
      ) {
        return false;
      }
      return existing.name === targetName;
    });
  }

  addItem(categoryName, item) {
    const validationError = this.validateNewItem(categoryName, item);
    if (validationError) {
      throw new Error(validationError);
    }
    const trimmedCategory = categoryName.trim();
    if (!(this.config.categories || []).some((c) => c.name === trimmedCategory)) {
      throw new Error(`分類「${trimmedCategory}」不存在，請先於「管理分類」建立後再選擇。`);
    }
    if (this.hasDuplicateItem(trimmedCategory, item.name)) {
      throw new Error(`分類「${trimmedCategory}」中已存在同名項目「${item.name.trim()}」，請更換名稱。`);
    }

    this.ensureConfigExists();
    const rawYaml = fs.readFileSync(this.configPath, 'utf8');
    const updatedYaml = addItemToYaml(rawYaml, trimmedCategory, item);
    writeConfigSafely(this.configPath, updatedYaml);
    return this.reload(true);
  }

  updateItem(oldCategoryName, oldItemName, newCategoryName, newItem, yamlIndex = null) {
    const validationError = this.validateNewItem(newCategoryName, newItem);
    if (validationError) {
      throw new Error(validationError);
    }
    const trimmedCategory = newCategoryName.trim();
    if (!(this.config.categories || []).some((c) => c.name === trimmedCategory)) {
      throw new Error(`分類「${trimmedCategory}」不存在，請先於「管理分類」建立後再選擇。`);
    }
    if (
      this.hasDuplicateItem(trimmedCategory, newItem.name, {
        category: oldCategoryName,
        name: oldItemName,
        yamlIndex,
      })
    ) {
      throw new Error(
        `分類「${trimmedCategory}」中已存在同名項目「${newItem.name.trim()}」，請更換名稱。`
      );
    }

    this.ensureConfigExists();
    const rawYaml = fs.readFileSync(this.configPath, 'utf8');
    const updatedYaml = updateItemInYaml(
      rawYaml,
      oldCategoryName,
      oldItemName,
      trimmedCategory,
      newItem,
      yamlIndex
    );
    writeConfigSafely(this.configPath, updatedYaml);
    return this.reload(true);
  }

  setFavorite(categoryName, itemName, favorite, yamlIndex = null) {
    this.ensureConfigExists();
    const rawYaml = fs.readFileSync(this.configPath, 'utf8');
    const updatedYaml = setFavoriteInYaml(
      rawYaml,
      categoryName,
      itemName,
      Boolean(favorite),
      yamlIndex
    );
    writeConfigSafely(this.configPath, updatedYaml);
    return this.reload(true);
  }

  removeItem(categoryName, itemName, yamlIndex = null) {
    this.ensureConfigExists();
    const rawYaml = fs.readFileSync(this.configPath, 'utf8');
    const updatedYaml = removeItemFromYaml(rawYaml, categoryName, itemName, yamlIndex);
    writeConfigSafely(this.configPath, updatedYaml);
    return this.reload(true);
  }

  addCategory(categoryName) {
    const trimmed = String(categoryName || '').trim();
    if (!trimmed) {
      throw new Error('分類名稱不可空白。');
    }
    if ((this.config.categories || []).some((c) => c.name === trimmed)) {
      throw new Error(`分類「${trimmed}」已存在。`);
    }

    this.ensureConfigExists();
    const rawYaml = fs.readFileSync(this.configPath, 'utf8');
    const updatedYaml = addCategoryToYaml(rawYaml, trimmed);
    writeConfigSafely(this.configPath, updatedYaml);
    return this.reload(true);
  }

  renameCategory(oldName, newName) {
    const fromName = String(oldName || '').trim();
    const toName = String(newName || '').trim();
    if (!fromName || !toName) {
      throw new Error('分類名稱不可空白。');
    }
    if (fromName === toName) {
      return { success: true, state: this.getState() };
    }
    if ((this.config.categories || []).some((c) => c.name === toName)) {
      throw new Error(`分類「${toName}」已存在，請使用其他名稱。`);
    }

    this.ensureConfigExists();
    let updatedYaml = fs.readFileSync(this.configPath, 'utf8');
    const inYaml = hasCategoryInYaml(updatedYaml, fromName);
    const isSshCat = Boolean(this.config.ssh && this.config.ssh.category === fromName);

    if (!inYaml && !isSshCat) {
      throw new Error(`設定檔中找不到分類「${fromName}」。`);
    }

    if (inYaml) {
      updatedYaml = renameCategoryInYaml(updatedYaml, fromName, toName);
    }

    if (isSshCat) {
      updatedYaml = updateSshSettingsInYaml(updatedYaml, {
        importConfig: this.config.ssh.importConfig,
        configPath: this.config.ssh.configPathRaw || this.config.ssh.configPath,
        category: toName,
        prodHosts: this.config.ssh.prodHosts || [],
        exclude: this.config.ssh.exclude || [],
      });
    }

    writeConfigSafely(this.configPath, updatedYaml);
    return this.reload(true);
  }

  removeCategory(categoryName, options = {}) {
    const trimmed = String(categoryName || '').trim();
    if (!trimmed) {
      throw new Error('分類名稱不可空白。');
    }
    if (this.config.ssh?.importConfig && this.config.ssh?.category === trimmed) {
      throw new Error(
        `分類「${trimmed}」目前是 SSH 自動匯入的目標分類，請先在「SSH 設定」變更目標分類或關閉自動匯入，或直接重新命名此分類。`
      );
    }

    this.ensureConfigExists();
    const rawYaml = fs.readFileSync(this.configPath, 'utf8');
    const updatedYaml = removeCategoryFromYaml(rawYaml, trimmed, options);
    writeConfigSafely(this.configPath, updatedYaml);
    return this.reload(true);
  }

  reorderCategories(orderedNames) {
    this.ensureConfigExists();
    const rawYaml = fs.readFileSync(this.configPath, 'utf8');
    const updatedYaml = reorderCategoriesInYaml(rawYaml, orderedNames);
    writeConfigSafely(this.configPath, updatedYaml);
    return this.reload(true);
  }

  updateSshSettings(sshSettings) {
    this.ensureConfigExists();
    const rawYaml = fs.readFileSync(this.configPath, 'utf8');
    const updatedYaml = updateSshSettingsInYaml(rawYaml, sshSettings);
    writeConfigSafely(this.configPath, updatedYaml);
    return this.reload(true);
  }

  async openConfigFile() {
    this.ensureConfigExists();
    const errMsg = await shell.openPath(this.configPath);
    if (errMsg) {
      throw new Error(`無法開啟設定檔：${errMsg}`);
    }
    return { success: true, configPath: this.configPath };
  }

  detectDroppedPath(targetPath) {
    const draft = detectPath(targetPath);
    const categories = (this.config.categories || []).map((c) => c.name);
    const suggestedCategory = suggestCategory(draft.type, categories);
    return { draft, suggestedCategory };
  }

  async getIcon(iconPath) {
    return this.iconLoader.load(iconPath);
  }

  buildLaunchContext() {
    return {
      tools: this.tools,
      jdks: this.jdks,
      settings: this.config.settings || {},
    };
  }

  previewLaunch(item, values = {}) {
    const params = getParameters(item);
    const validationError = validateParamValues(params, values);
    const plan = buildLaunchPlan(item, values, this.buildLaunchContext());
    return {
      displayCommand: plan.displayCommand,
      validationError,
      precheck: getPrecheck(item),
    };
  }

  async launch(item, values = {}) {
    const params = getParameters(item);
    const validationError = validateParamValues(params, values);
    if (validationError) {
      throw new Error(validationError);
    }

    const plan = buildLaunchPlan(item, values, this.buildLaunchContext());
    return startPlan(plan, shell, this.logger);
  }

  async browsePath(options = {}) {
    const win = this.getMainWindow ? this.getMainWindow() : null;
    const { mode = 'file', itemType = ITEM_TYPES.APP } = options;

    if (mode === 'folder') {
      const result = await dialog.showOpenDialog(win, {
        properties: ['openDirectory'],
      });
      if (result.canceled || !result.filePaths[0]) {
        return null;
      }
      return result.filePaths[0];
    }

    if (mode === 'ssh-key') {
      const sshDir = path.join(os.homedir(), '.ssh');
      const result = await dialog.showOpenDialog(win, {
        defaultPath: fs.existsSync(sshDir) ? sshDir : os.homedir(),
        properties: ['openFile', 'showHiddenFiles'],
        filters: [{ name: '所有檔案', extensions: ['*'] }],
      });
      if (result.canceled || !result.filePaths[0]) {
        return null;
      }
      return result.filePaths[0];
    }

    const filtersMap = {
      [ITEM_TYPES.APP]: [
        { name: '程式與捷徑', extensions: ['exe', 'lnk', 'bat', 'cmd'] },
        { name: '所有檔案', extensions: ['*'] },
      ],
      [ITEM_TYPES.VS]: [{ name: 'Visual Studio 方案', extensions: ['sln', 'slnx'] }],
      [ITEM_TYPES.SCRIPT]: [{ name: '腳本', extensions: ['ps1', 'bat', 'cmd'] }],
      [ITEM_TYPES.VSCODE]: [{ name: 'VS Code 工作區', extensions: ['code-workspace'] }],
      [ITEM_TYPES.COMPOSE]: [{ name: 'Docker Compose', extensions: ['yml', 'yaml'] }],
    };

    const result = await dialog.showOpenDialog(win, {
      properties: ['openFile'],
      filters: filtersMap[itemType] || [{ name: '所有檔案', extensions: ['*'] }],
    });
    if (result.canceled || !result.filePaths[0]) {
      return null;
    }
    return result.filePaths[0];
  }
}

module.exports = {
  LauncherManager,
};
