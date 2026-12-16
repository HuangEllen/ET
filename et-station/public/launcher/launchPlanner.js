'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  ITEM_TYPES,
  PARAM_TYPES,
  EXECUTION_POLICIES,
  COMPOSE_ACTIONS,
  PROFILE_PARAM,
  COMPOSE_ACTION_PARAM,
  PROD_TAB_COLOR,
  SENSITIVE_MASK,
} = require('./constants');
const { checkUrl, isValidBrowserProfile } = require('./urlPolicy');
const { checkSshItem, checkSshArgs, isProdEnv } = require('./sshPolicy');
const {
  quotePowerShell,
  quoteWindowsArg,
  quoteWindowsArgs,
  escapeForWindowsTerminal,
} = require('./quoting');
const { SELF_DELETE_LINE, createScriptPath } = require('./scriptStore');

/** 傳給 .bat/.cmd 時會被 cmd.exe 解讀的危險字元 */
const CMD_UNSAFE_RE = /[&|<>^%!"\r\n]/;

/** 拼接進 PowerShell 暫存腳本的 args 禁止字元（含換行、串接、變數展開、跳脫與重導向） */
const POWERSHELL_ARGS_UNSAFE_RE = /[\r\n\0;|&$`<>(){}]/;
const CMD_ARGS_EXTRA_UNSAFE_RE = /[%^!]/;

/**
 * 檢查要拼接進 PowerShell 暫存腳本的附加參數（script / springboot / compose），
 * 防止換行與 shell 命令注入，沒問題則回傳 null。
 */
function checkPowerShellArgs(rawArgs, shell = 'pwsh') {
  if (rawArgs === null || rawArgs === undefined) {
    return null;
  }
  if (typeof rawArgs !== 'string') {
    return 'args 必須為字串。';
  }
  if (rawArgs.trim().length === 0) {
    return null;
  }
  if (POWERSHELL_ARGS_UNSAFE_RE.test(rawArgs)) {
    return 'args 含有不安全的字元或換行（禁止 ; | & $ ` < > ( ) { } 及換行），請移除後再執行。';
  }
  if (shell === 'cmd' && CMD_ARGS_EXTRA_UNSAFE_RE.test(rawArgs)) {
    return 'args 含有批次檔不安全的字元（% ^ !），請移除後再執行。';
  }
  return null;
}

class LaunchError extends Error {
  constructor(message) {
    super(message);
    this.name = 'LaunchError';
  }
}

function isSwitch(param) {
  return String(param?.type || '').toLowerCase() === PARAM_TYPES.SWITCH;
}

function isTrue(value) {
  return String(value || '').toLowerCase() === 'true';
}

function valueOf(param, values) {
  if (values && Object.prototype.hasOwnProperty.call(values, param.name)) {
    return values[param.name] !== undefined && values[param.name] !== null
      ? String(values[param.name])
      : '';
  }
  return param.default !== undefined && param.default !== null ? String(param.default) : '';
}

function joinCommand(cmd, rawArgs) {
  return typeof rawArgs === 'string' && rawArgs.trim().length > 0 ? `${cmd} ${rawArgs}` : cmd;
}

function maskSensitiveText(text, sensitiveValues) {
  if (!text || !Array.isArray(sensitiveValues) || sensitiveValues.length === 0) {
    return text;
  }
  const sorted = [...sensitiveValues].filter(Boolean).sort((a, b) => b.length - a.length);
  let out = String(text);
  for (const secret of sorted) {
    out = out.split(secret).join(SENSITIVE_MASK);
  }
  return out;
}

function executionPolicyArgs(policy) {
  if (typeof policy !== 'string' || policy.trim().length === 0) {
    return [];
  }
  if (!EXECUTION_POLICIES.has(policy.trim().toLowerCase())) {
    throw new LaunchError(`不支援的 executionPolicy「${policy}」`);
  }
  return ['-ExecutionPolicy', policy.trim()];
}

function resolveShell(item) {
  if (typeof item.shell === 'string' && item.shell.trim().length > 0) {
    return item.shell.trim().toLowerCase();
  }
  const ext = path.extname(item.path || '').toLowerCase();
  return ext === '.bat' || ext === '.cmd' ? 'cmd' : 'pwsh';
}

/**
 * 啟動前需要使用者填寫的參數（沒有參數時直接啟動）
 */
function getParameters(item) {
  if (!item) {
    return [];
  }
  switch (item.type) {
    case ITEM_TYPES.SCRIPT:
      return Array.isArray(item.params) ? item.params : [];
    case ITEM_TYPES.SPRINGBOOT:
      if (Array.isArray(item.profiles) && item.profiles.length > 0) {
        return [
          {
            name: PROFILE_PARAM,
            label: 'Profile',
            type: PARAM_TYPES.SELECT,
            options: item.profiles,
            default: item.defaultProfile || item.profiles[0],
            required: false,
            sensitive: false,
          },
        ];
      }
      return [];
    case ITEM_TYPES.COMPOSE:
      return [
        {
          name: COMPOSE_ACTION_PARAM,
          label: '動作',
          type: PARAM_TYPES.SELECT,
          options: [...COMPOSE_ACTIONS],
          default: 'up -d',
          required: false,
          sensitive: false,
        },
      ];
    default:
      return [];
  }
}

/**
 * 啟動前防呆檢查（PROD SSH 確認訊息、Spring Boot port、Docker 需求）
 */
function getPrecheck(item) {
  if (!item) {
    return { port: null, requiresDocker: false, confirmMessage: null };
  }
  if (item.type === ITEM_TYPES.SPRINGBOOT) {
    return { port: item.port || null, requiresDocker: false, confirmMessage: null };
  }
  if (item.type === ITEM_TYPES.COMPOSE) {
    return { port: null, requiresDocker: true, confirmMessage: null };
  }
  if (item.type === ITEM_TYPES.SSH && (item.isProd || isProdEnv(item.env))) {
    return {
      port: null,
      requiresDocker: false,
      confirmMessage: `「${item.name}」標記為正式環境（${item.env || 'prod'}）。\n\n確定要連線嗎？`,
    };
  }
  return { port: null, requiresDocker: false, confirmMessage: null };
}

function validateParamValues(parameters, values) {
  for (const param of parameters || []) {
    if (param.required && !isSwitch(param)) {
      const val = valueOf(param, values);
      if (!val || val.trim().length === 0) {
        return `「${param.label || param.name}」為必填`;
      }
    }
  }
  return null;
}

function powerShellParams(parameters, values, maskSensitive) {
  const parts = [];
  for (const param of parameters || []) {
    const val = valueOf(param, values);
    if (isSwitch(param)) {
      if (isTrue(val)) {
        parts.push(`-${param.name}`);
      }
    } else if (val.length > 0) {
      parts.push(`-${param.name}`);
      parts.push(maskSensitive && param.sensitive ? SENSITIVE_MASK : quotePowerShell(val));
    }
  }
  return parts;
}

function buildScriptCommand(
  scriptPath,
  shell,
  parameters,
  values,
  rawArgs,
  executionPolicy = null,
  maskSensitive = false
) {
  const parts = [];

  if (shell === 'powershell') {
    parts.push('& powershell.exe -NoProfile');
    parts.push(...executionPolicyArgs(executionPolicy));
    parts.push('-File');
    parts.push(quotePowerShell(scriptPath));
    parts.push(...powerShellParams(parameters, values, maskSensitive));
  } else if (shell === 'cmd') {
    parts.push('&');
    parts.push(quotePowerShell(scriptPath));
    for (const param of parameters || []) {
      const val = valueOf(param, values);
      if (isSwitch(param)) {
        if (isTrue(val)) {
          parts.push(`-${param.name}`);
        }
      } else if (val.length > 0) {
        if (CMD_UNSAFE_RE.test(val)) {
          throw new LaunchError(
            `「${param.label || param.name}」含有批次檔不安全的字元（& | < > ^ % ! " 或換行），請移除後再執行。`
          );
        }
        parts.push(maskSensitive && param.sensitive ? SENSITIVE_MASK : quotePowerShell(val));
      }
    }
  } else {
    parts.push('&');
    parts.push(quotePowerShell(scriptPath));
    parts.push(...powerShellParams(parameters, values, maskSensitive));
  }

  if (typeof rawArgs === 'string' && rawArgs.trim().length > 0) {
    const argsProblem = checkPowerShellArgs(rawArgs, shell);
    if (argsProblem) {
      throw new LaunchError(argsProblem);
    }
    parts.push(rawArgs.trim());
  }

  return parts.join(' ');
}

function buildSpringBootCommand(projectDir, profile, rawArgs) {
  const argsProblem = checkPowerShellArgs(rawArgs, 'cmd');
  if (argsProblem) {
    throw new LaunchError(argsProblem);
  }
  const hasProfile = typeof profile === 'string' && profile.trim().length > 0;
  let command;

  if (fs.existsSync(path.join(projectDir, 'mvnw.cmd'))) {
    command = '& .\\mvnw.cmd spring-boot:run';
    if (hasProfile) {
      command += ` ${quotePowerShell(`-Dspring-boot.run.profiles=${profile.trim()}`)}`;
    }
  } else if (fs.existsSync(path.join(projectDir, 'gradlew.bat'))) {
    command = '& .\\gradlew.bat bootRun';
    if (hasProfile) {
      command += ` ${quotePowerShell(`--args=--spring.profiles.active=${profile.trim()}`)}`;
    }
  } else {
    command = 'mvn spring-boot:run';
    if (hasProfile) {
      command += ` ${quotePowerShell(`-Dspring-boot.run.profiles=${profile.trim()}`)}`;
    }
  }

  return joinCommand(command, rawArgs);
}

/**
 * 組出 ssh 指令：ssh [-p port] [-i 'key'] [args] '[user@]host'
 */
function buildSshCommand(item) {
  const argsProblem = checkSshArgs(item?.args);
  if (argsProblem) {
    throw new LaunchError(`無法連線：${argsProblem}`);
  }
  const parts = ['ssh'];
  if (Number.isInteger(item.port)) {
    parts.push('-p', String(item.port));
  }
  if (typeof item.identityFile === 'string' && item.identityFile.trim().length > 0) {
    parts.push('-i', quotePowerShell(item.identityFile.trim()));
  }
  if (typeof item.args === 'string' && item.args.trim().length > 0) {
    for (const token of item.args.trim().split(/\s+/)) {
      parts.push(quotePowerShell(token));
    }
  }
  const destination =
    typeof item.user === 'string' && item.user.trim().length > 0
      ? `${item.user.trim()}@${item.host}`
      : item.host;
  parts.push(quotePowerShell(destination));
  return parts.join(' ');
}

function appendJdkLines(lines, jdk, context) {
  if (typeof jdk !== 'string' || jdk.trim().length === 0) {
    return;
  }
  const major = Number.parseInt(jdk.trim(), 10);
  const jdks = context.jdks || {};
  const info = Number.isNaN(major) ? null : jdks[major];
  if (!info) {
    const keys = Object.keys(jdks)
      .map((k) => Number(k))
      .sort((a, b) => a - b);
    const available = keys.length === 0 ? '無' : keys.join(', ');
    throw new LaunchError(
      `找不到 JDK ${jdk}（目前偵測到：${available}）。請確認已安裝，或在設定檔 jdks 指定路徑。`
    );
  }
  lines.push(`$env:JAVA_HOME = ${quotePowerShell(info.homePath)}`);
  lines.push(`$env:PATH = ${quotePowerShell(`${info.binPath};`)} + $env:PATH`);
  lines.push(
    `Write-Host ${quotePowerShell(`JDK ${info.major} (${info.version}) → ${info.homePath}`)} -ForegroundColor Cyan`
  );
}

function createTempScript(context, body) {
  return {
    path: createScriptPath(context.scriptDirectory),
    content: `${SELF_DELETE_LINE}\n${body}`,
  };
}

function buildInTerminal(title, workingDir, scriptBody, displayCommand, context, tabColor = null) {
  if (!fs.existsSync(workingDir) || !fs.statSync(workingDir).isDirectory()) {
    throw new LaunchError(`工作目錄不存在：${workingDir}`);
  }

  const fullBody =
    `$Host.UI.RawUI.WindowTitle = ${quotePowerShell(title)}\n` +
    `Set-Location -LiteralPath ${quotePowerShell(workingDir)}\n` +
    scriptBody;
  const scriptFile = createTempScript(context, fullBody);

  const shellArgs = [
    '-NoExit',
    '-NoLogo',
    ...executionPolicyArgs(context.settings?.executionPolicy),
    '-File',
  ];

  const wt = context.tools?.windowsTerminal;
  const pwsh = context.tools?.pwsh || 'powershell.exe';

  if (wt) {
    const args = [
      '-w',
      '0',
      'new-tab',
      '--title',
      escapeForWindowsTerminal(title),
      '-d',
      escapeForWindowsTerminal(workingDir),
    ];
    if (tabColor) {
      args.push('--tabColor', tabColor);
    }
    args.push(pwsh, ...shellArgs, escapeForWindowsTerminal(scriptFile.path));

    return {
      kind: 'process',
      fileName: wt,
      arguments: args,
      rawArguments: null,
      workingDirectory: workingDir,
      useShellExecute: false,
      runHidden: false,
      script: scriptFile,
      displayCommand,
      sensitiveValues: [],
      logOutput: true,
    };
  }

  return {
    kind: 'process',
    fileName: pwsh,
    arguments: [...shellArgs, scriptFile.path],
    rawArguments: null,
    workingDirectory: workingDir,
    useShellExecute: true,
    runHidden: false,
    script: scriptFile,
    displayCommand,
    sensitiveValues: [],
    logOutput: true,
  };
}

function buildHidden(workingDir, scriptBody, displayCommand, context) {
  if (!fs.existsSync(workingDir) || !fs.statSync(workingDir).isDirectory()) {
    throw new LaunchError(`工作目錄不存在：${workingDir}`);
  }

  const fullBody =
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8\n' +
    '$OutputEncoding = [System.Text.Encoding]::UTF8\n' +
    scriptBody +
    'exit $LASTEXITCODE\n';
  const scriptFile = createTempScript(context, fullBody);

  const args = [
    '-NoProfile',
    '-NonInteractive',
    ...executionPolicyArgs(context.settings?.executionPolicy),
    '-File',
    scriptFile.path,
  ];

  return {
    kind: 'hidden',
    fileName: context.tools?.pwsh || 'powershell.exe',
    arguments: args,
    rawArguments: null,
    workingDirectory: workingDir,
    useShellExecute: false,
    runHidden: true,
    script: scriptFile,
    displayCommand,
    sensitiveValues: [],
    logOutput: context.settings?.logScriptOutput !== false,
  };
}

function ensureFileExists(filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    throw new LaunchError(`檔案不存在：${filePath || '(空)'}`);
  }
}

function resolveCompose(item) {
  if (typeof item.file === 'string' && item.file.trim().length > 0) {
    ensureFileExists(item.file);
    const dir =
      item.path && fs.existsSync(item.path) && fs.statSync(item.path).isDirectory()
        ? item.path
        : path.dirname(item.file);
    return { directory: dir, file: item.file };
  }

  const target = item.path;
  if (!target || !fs.existsSync(target)) {
    throw new LaunchError(`compose 路徑不存在：${target || '(空)'}`);
  }

  if (fs.statSync(target).isFile()) {
    return { directory: path.dirname(target), file: target };
  }

  return { directory: target, file: null };
}

/**
 * 將 ItemConfig 轉成實際要執行的 LaunchPlan（純組指令，不啟動程序）
 */
function buildLaunchPlan(item, values = {}, context = {}) {
  const safeValues = values || {};
  const settings = context.settings || {};
  const tools = context.tools || {};

  switch (item.type) {
    case ITEM_TYPES.APP: {
      const targetPath = item.path || '';
      if (targetPath.toLowerCase().startsWith('shell:')) {
        return {
          kind: 'process',
          fileName: 'explorer.exe',
          arguments: [targetPath],
          rawArguments: null,
          workingDirectory: null,
          useShellExecute: true,
          runHidden: false,
          script: null,
          displayCommand: `explorer.exe ${targetPath}`,
          sensitiveValues: [],
          logOutput: true,
        };
      }

      ensureFileExists(targetPath);
      const isShortcut = targetPath.toLowerCase().endsWith('.lnk');
      return {
        kind: isShortcut && !item.args ? 'shell-open-path' : 'process',
        fileName: targetPath,
        arguments: [],
        rawArguments: item.args || null,
        workingDirectory: item.workingDir || path.dirname(targetPath),
        useShellExecute: true,
        runHidden: false,
        script: null,
        displayCommand: joinCommand(quoteWindowsArg(targetPath), item.args),
        sensitiveValues: [],
        logOutput: true,
      };
    }

    case ITEM_TYPES.FOLDER: {
      const targetPath = item.path || '';
      if (!fs.existsSync(targetPath) || !fs.statSync(targetPath).isDirectory()) {
        throw new LaunchError(`資料夾不存在：${targetPath}`);
      }
      return {
        kind: 'shell-open-path',
        fileName: targetPath,
        arguments: [],
        rawArguments: null,
        workingDirectory: null,
        useShellExecute: true,
        runHidden: false,
        script: null,
        displayCommand: `explorer.exe ${quoteWindowsArg(targetPath)}`,
        sensitiveValues: [],
        logOutput: true,
      };
    }

    case ITEM_TYPES.URL: {
      const url = String(item.url || '').trim();
      const problem = checkUrl(url, settings.allowedUrlSchemes);
      if (problem) {
        throw new LaunchError(`無法開啟網址：${problem}`);
      }

      const browser = (item.browser || settings.browser || 'default').toLowerCase();
      if (browser === 'edge' && tools.edge) {
        const profile = item.profile || settings.edgeProfile;
        if (!isValidBrowserProfile(profile)) {
          throw new LaunchError(
            `Edge profile「${profile}」格式不正確（只能使用英數字、空白與 . _ -，且不能以 - 開頭）`
          );
        }
        const args = [];
        if (profile && String(profile).trim().length > 0) {
          args.push(`--profile-directory=${String(profile).trim()}`);
        }
        // 「--」之後一律視為網址，避免被當成選項注入
        args.push('--', url);
        return {
          kind: 'process',
          fileName: tools.edge,
          arguments: args,
          rawArguments: null,
          workingDirectory: null,
          useShellExecute: false,
          runHidden: false,
          script: null,
          displayCommand: `msedge ${quoteWindowsArgs(args)}`,
          sensitiveValues: [],
          logOutput: true,
        };
      }

      return {
        kind: 'shell-open-external',
        fileName: url,
        arguments: [],
        rawArguments: null,
        workingDirectory: null,
        useShellExecute: true,
        runHidden: false,
        script: null,
        displayCommand: url,
        sensitiveValues: [],
        logOutput: true,
      };
    }

    case ITEM_TYPES.VSCODE: {
      const targetPath = item.path || '';
      if (!fs.existsSync(targetPath)) {
        throw new LaunchError(`路徑不存在：${targetPath}`);
      }
      const codeExe = tools.vscode || 'code';
      return {
        kind: 'process',
        fileName: codeExe,
        arguments: [targetPath],
        rawArguments: item.args || null,
        workingDirectory: null,
        useShellExecute: !tools.vscode,
        runHidden: false,
        script: null,
        displayCommand: joinCommand(`code ${quoteWindowsArg(targetPath)}`, item.args),
        sensitiveValues: [],
        logOutput: true,
      };
    }

    case ITEM_TYPES.VS: {
      const targetPath = item.path || '';
      ensureFileExists(targetPath);
      return {
        kind: 'shell-open-path',
        fileName: targetPath,
        arguments: [],
        rawArguments: null,
        workingDirectory: null,
        useShellExecute: true,
        runHidden: false,
        script: null,
        displayCommand: targetPath,
        sensitiveValues: [],
        logOutput: true,
      };
    }

    case ITEM_TYPES.SCRIPT: {
      const scriptPath = item.path || '';
      ensureFileExists(scriptPath);
      const shell = resolveShell(item);
      const params = Array.isArray(item.params) ? item.params : [];
      const command = buildScriptCommand(
        scriptPath,
        shell,
        params,
        safeValues,
        item.args,
        settings.executionPolicy,
        false
      );
      const display = buildScriptCommand(
        scriptPath,
        shell,
        params,
        safeValues,
        item.args,
        settings.executionPolicy,
        true
      );
      const workingDir = item.workingDir || path.dirname(scriptPath);
      const sensitiveValues = params
        .filter((p) => p.sensitive && !isSwitch(p))
        .map((p) => valueOf(p, safeValues))
        .filter((v) => v.length > 0);

      const plan =
        item.terminal !== false
          ? buildInTerminal(item.name, workingDir, `${command}\n`, display, context)
          : buildHidden(workingDir, `${command}\n`, display, context);

      return { ...plan, sensitiveValues };
    }

    case ITEM_TYPES.TERMINAL: {
      const workingDir = item.workingDir || item.path || os.homedir();
      const lines = [];
      appendJdkLines(lines, item.jdk, context);
      if (typeof item.command === 'string' && item.command.trim().length > 0) {
        lines.push(item.command);
      }
      const display = item.command || (item.jdk ? `pwsh (JDK ${item.jdk})` : 'pwsh');
      return buildInTerminal(item.name, workingDir, `${lines.join('\n')}\n`, display, context);
    }

    case ITEM_TYPES.SPRINGBOOT: {
      const projectDir = item.path || '';
      if (!fs.existsSync(projectDir) || !fs.statSync(projectDir).isDirectory()) {
        throw new LaunchError(`專案資料夾不存在：${projectDir}`);
      }
      const profile =
        (safeValues[PROFILE_PARAM] && String(safeValues[PROFILE_PARAM]).trim()) ||
        item.defaultProfile ||
        null;
      const command = buildSpringBootCommand(projectDir, profile, item.args);
      const lines = [];
      appendJdkLines(lines, item.jdk, context);
      lines.push(command);
      return buildInTerminal(item.name, projectDir, `${lines.join('\n')}\n`, command, context);
    }

    case ITEM_TYPES.COMPOSE: {
      const { directory, file } = resolveCompose(item);
      const action =
        (safeValues[COMPOSE_ACTION_PARAM] && String(safeValues[COMPOSE_ACTION_PARAM]).trim()) ||
        'up -d';
      if (!COMPOSE_ACTIONS.includes(action)) {
        throw new LaunchError(`不支援的 compose 動作「${action}」`);
      }

      let command = 'docker compose';
      if (file) {
        command += ` -f ${quotePowerShell(file)}`;
      }
      command += ` ${action}`;
      const argsProblem = checkPowerShellArgs(item.args, 'pwsh');
      if (argsProblem) {
        throw new LaunchError(argsProblem);
      }
      command = joinCommand(command, item.args);

      const scriptLines = [
        '$tries = 0',
        'while ($true) {',
        '    docker info *> $null',
        '    if ($LASTEXITCODE -eq 0) { break }',
        "    if ($tries -eq 0) { Write-Host '等待 Docker Engine 啟動…' -ForegroundColor Yellow }",
        '    $tries++',
        "    if ($tries -gt 60) { Write-Host 'Docker Engine 等待逾時，請確認 Docker Desktop 狀態。' -ForegroundColor Red; break }",
        '    Start-Sleep -Seconds 3',
        '}',
        command,
      ];

      return buildInTerminal(item.name, directory, `${scriptLines.join('\n')}\n`, command, context);
    }

    case ITEM_TYPES.SSH: {
      const problem = checkSshItem(item);
      if (problem) {
        throw new LaunchError(`無法連線：${problem}`);
      }
      const isProd = Boolean(item.isProd || isProdEnv(item.env));
      const command = buildSshCommand(item);
      const lines = [];
      if (isProd) {
        lines.push(
          `Write-Host ${quotePowerShell(`⚠ 正式環境（${item.env || 'prod'}）：${item.name}`)} -ForegroundColor Red`
        );
      }
      lines.push(command);

      const home = os.homedir();
      return buildInTerminal(
        item.name,
        home,
        `${lines.join('\n')}\n`,
        command,
        context,
        isProd ? PROD_TAB_COLOR : null
      );
    }

    default:
      throw new LaunchError(`不支援的 type「${item.type}」`);
  }
}

module.exports = {
  LaunchError,
  getParameters,
  getPrecheck,
  validateParamValues,
  checkPowerShellArgs,
  buildScriptCommand,
  buildSpringBootCommand,
  buildSshCommand,
  buildLaunchPlan,
  maskSensitiveText,
  resolveShell,
  executionPolicyArgs,
};
