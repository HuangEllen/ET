/**
 * 開發模式啟動腳本
 * 自動偵測可用 port，啟動 React dev server 和 Electron
 */
const { execSync, spawn } = require('child_process');
const path = require('path');

const ROOT = path.join(__dirname, '..');

// 取得可用 port
const portScript = path.join(__dirname, 'find-port.js');
let port;
try {
  port = execSync(`node "${portScript}"`, { encoding: 'utf-8' }).trim();
} catch (err) {
  console.error('Failed to find available port:', err.message);
  process.exit(1);
}

console.log(`[dev] Using port ${port}`);

const env = { ...process.env, PORT: port, BROWSER: 'none' };

// 啟動 react-scripts start
const react = spawn('npx', ['react-scripts', 'start'], {
  cwd: ROOT,
  stdio: 'inherit',
  shell: true,
  env,
});

// 啟動 wait-on + electron
const electron = spawn(
  'npx',
  ['wait-on', `http://localhost:${port}`, '&&', 'electron', '.'],
  {
    cwd: ROOT,
    stdio: 'inherit',
    shell: true,
    env,
  }
);

// 任一進程退出時，結束另一個
react.on('exit', () => {
  electron.kill();
  process.exit();
});

electron.on('exit', () => {
  react.kill();
  process.exit();
});

process.on('SIGINT', () => {
  react.kill();
  electron.kill();
  process.exit();
});
