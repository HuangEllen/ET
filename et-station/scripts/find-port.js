/**
 * 檢查指定 port 是否可用，若被佔用則自動尋找下一個可用 port
 * 結果透過設定 PORT 環境變數傳給 react-scripts
 */
const net = require('net');

const DEFAULT_PORT = parseInt(process.env.PORT, 10) || 3388;
const MAX_ATTEMPTS = 10;

function checkPort(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => {
      server.close(() => resolve(true));
    });
    server.listen(port, '127.0.0.1');
  });
}

async function findAvailablePort() {
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    const port = DEFAULT_PORT + i;
    const available = await checkPort(port);
    if (available) {
      return port;
    }
    console.log(`Port ${port} is occupied, trying ${port + 1}...`);
  }
  throw new Error(`No available port found in range ${DEFAULT_PORT}-${DEFAULT_PORT + MAX_ATTEMPTS - 1}`);
}

findAvailablePort()
  .then((port) => {
    // Output the port for the calling script to use
    process.stdout.write(String(port));
  })
  .catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
