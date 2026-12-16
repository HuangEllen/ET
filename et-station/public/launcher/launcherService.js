'use strict';

const fs = require('fs');
const { spawn } = require('child_process');
const { writeScriptFile, deleteScriptFile } = require('./scriptStore');
const { maskSensitiveText, LaunchError } = require('./launchPlanner');
const { quoteWindowsArgs } = require('./quoting');

/**
 * 執行 LaunchPlan（對應 DevDock Launcher.cs）
 */

function splitRawArgs(rawArgs) {
  if (typeof rawArgs !== 'string' || rawArgs.trim().length === 0) {
    return [];
  }
  const result = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < rawArgs.length; i += 1) {
    const ch = rawArgs[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (!inQuotes && /\s/.test(ch)) {
      if (current.length > 0) {
        result.push(current);
        current = '';
      }
      continue;
    }
    current += ch;
  }
  if (current.length > 0) {
    result.push(current);
  }
  return result;
}

async function startPlan(plan, electronShell, logger) {
  if (plan.kind === 'shell-open-external') {
    if (logger) {
      logger.info('Launcher openExternal', { display: plan.displayCommand });
    }
    await electronShell.openExternal(plan.fileName);
    return { runHidden: false, displayCommand: plan.displayCommand };
  }

  if (plan.kind === 'shell-open-path') {
    if (logger) {
      logger.info('Launcher openPath', { display: plan.displayCommand });
    }
    const errMsg = await electronShell.openPath(plan.fileName);
    if (errMsg) {
      throw new LaunchError(`無法開啟 ${plan.fileName}：${errMsg}`);
    }
    return { runHidden: false, displayCommand: plan.displayCommand };
  }

  if (plan.runHidden) {
    return runHiddenPlan(plan, logger);
  }

  if (plan.script) {
    try {
      writeScriptFile(plan.script);
    } catch (err) {
      throw new LaunchError(`無法建立啟動腳本：${err.message}`);
    }
  }

  const allArgs = [...(plan.arguments || []), ...splitRawArgs(plan.rawArguments)];
  const spawnOptions = {
    detached: true,
    stdio: 'ignore',
    windowsHide: false,
  };

  if (plan.workingDirectory && fs.existsSync(plan.workingDirectory)) {
    spawnOptions.cwd = plan.workingDirectory;
  }

  // 當透過 PATH 上的 code 或 .cmd/.lnk 執行時才使用 shell，或先直接 spawn 遇到 EACCES/ENOENT 退回
  if (plan.useShellExecute && !fs.existsSync(plan.fileName)) {
    spawnOptions.shell = true;
  }

  if (logger) {
    logger.info('Launcher start', {
      fileName: plan.fileName,
      args: quoteWindowsArgs(allArgs),
      display: plan.displayCommand,
    });
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    try {
      const child = spawn(plan.fileName, allArgs, spawnOptions);
      child.on('error', async (err) => {
        if (settled) {
          return;
        }
        // 需要 UAC 提權或 .lnk 無法直接 spawn 時，改用 Electron shell.openPath
        if (
          (err.code === 'EACCES' || err.code === 'ENOEXEC' || err.code === 'UNKNOWN') &&
          !plan.script &&
          electronShell &&
          fs.existsSync(plan.fileName)
        ) {
          settled = true;
          const openErr = await electronShell.openPath(plan.fileName);
          if (openErr) {
            reject(new LaunchError(`無法啟動 ${plan.fileName}：${openErr}`));
          } else {
            resolve({ runHidden: false, displayCommand: plan.displayCommand });
          }
          return;
        }

        settled = true;
        deleteScriptFile(plan.script);
        reject(new LaunchError(`無法啟動 ${plan.fileName}：${err.message}`));
      });

      child.on('spawn', () => {
        if (!settled) {
          settled = true;
          child.unref();
          resolve({ runHidden: false, displayCommand: plan.displayCommand });
        }
      });
    } catch (err) {
      deleteScriptFile(plan.script);
      reject(new LaunchError(`無法啟動 ${plan.fileName}：${err.message}`));
    }
  });
}

function runHiddenPlan(plan, logger) {
  if (plan.script) {
    try {
      writeScriptFile(plan.script);
    } catch (err) {
      throw new LaunchError(`無法建立啟動腳本：${err.message}`);
    }
  }

  if (logger) {
    logger.info('Launcher runHidden', { display: plan.displayCommand });
  }

  const spawnOptions = {
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  };

  if (plan.workingDirectory && fs.existsSync(plan.workingDirectory)) {
    spawnOptions.cwd = plan.workingDirectory;
  }

  return new Promise((resolve, reject) => {
    const tail = [];
    const collect = (chunk) => {
      const lines = chunk.toString('utf8').split(/\r?\n/);
      for (const rawLine of lines) {
        if (rawLine.length === 0) {
          continue;
        }
        const masked = maskSensitiveText(rawLine, plan.sensitiveValues);
        if (plan.logOutput && logger) {
          logger.info(`  | ${masked}`);
        }
        tail.push(masked);
        while (tail.length > 5) {
          tail.shift();
        }
      }
    };

    const child = spawn(plan.fileName, plan.arguments || [], spawnOptions);
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);

    child.on('error', (err) => {
      deleteScriptFile(plan.script);
      reject(new LaunchError(`無法啟動 ${plan.fileName}：${err.message}`));
    });

    child.on('close', (code) => {
      const exitCode = typeof code === 'number' ? code : 1;
      if (logger) {
        logger.info('Launcher runHidden finished', {
          exitCode,
          display: plan.displayCommand,
        });
      }
      resolve({
        runHidden: true,
        exitCode,
        outputTail: tail.join('\n'),
        displayCommand: plan.displayCommand,
      });
    });
  });
}

module.exports = {
  startPlan,
  runHiddenPlan,
};
