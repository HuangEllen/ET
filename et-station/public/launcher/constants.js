'use strict';

/**
 * 支援的啟動項目類型（對應 YAML 的 type 欄位）
 */
const ITEM_TYPES = {
  APP: 'app',
  FOLDER: 'folder',
  URL: 'url',
  VSCODE: 'vscode',
  VS: 'vs',
  SCRIPT: 'script',
  TERMINAL: 'terminal',
  SPRINGBOOT: 'springboot',
  COMPOSE: 'compose',
  SSH: 'ssh',
};

const ALL_ITEM_TYPES = new Set(Object.values(ITEM_TYPES));

/** 需要 path 欄位的類型 */
const REQUIRE_PATH_TYPES = new Set([
  ITEM_TYPES.APP,
  ITEM_TYPES.FOLDER,
  ITEM_TYPES.VSCODE,
  ITEM_TYPES.VS,
  ITEM_TYPES.SCRIPT,
  ITEM_TYPES.SPRINGBOOT,
]);

const PARAM_TYPES = {
  TEXT: 'text',
  SWITCH: 'switch',
  SELECT: 'select',
};

const ALL_PARAM_TYPES = new Set(Object.values(PARAM_TYPES));

const EXECUTION_POLICIES = new Set([
  'remotesigned',
  'allsigned',
  'bypass',
  'unrestricted',
]);

const COMPOSE_ACTIONS = ['up -d', 'down', 'logs -f', 'ps', 'restart'];

const PROFILE_PARAM = 'profile';
const COMPOSE_ACTION_PARAM = 'action';

/** 正式機分頁的顏色（Windows Terminal --tabColor） */
const PROD_TAB_COLOR = '#C42B1C';

const DEFAULT_SSH_CATEGORY = '主機連線';
const SSH_PROD_ENV = 'prod';
const SSH_IMPORT_SOURCE = 'ssh-config';
const SENSITIVE_MASK = '***';

module.exports = {
  ITEM_TYPES,
  ALL_ITEM_TYPES,
  REQUIRE_PATH_TYPES,
  PARAM_TYPES,
  ALL_PARAM_TYPES,
  EXECUTION_POLICIES,
  COMPOSE_ACTIONS,
  PROFILE_PARAM,
  COMPOSE_ACTION_PARAM,
  PROD_TAB_COLOR,
  DEFAULT_SSH_CATEGORY,
  SSH_PROD_ENV,
  SSH_IMPORT_SOURCE,
  SENSITIVE_MASK,
};
