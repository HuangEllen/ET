/**
 * Tests for PythonProcessManager
 */

const path = require('path');

jest.mock('electron', () => ({
  app: {
    getPath: jest.fn(() => require('os').tmpdir()),
  },
}));

// Mock uuid - use a simple counter that resets each test
let mockUuidCounter = 0;
jest.mock('uuid', () => ({
  v4: jest.fn(() => `mock-uuid-${++mockUuidCounter}`),
}));

// Mock node-pty
const mockPtyProcess = {
  onData: jest.fn((callback) => {
    // Store callback for later use
    mockPtyProcess._dataCallback = callback;
  }),
  onExit: jest.fn((callback) => {
    // Store callback for later use
    mockPtyProcess._exitCallback = callback;
  }),
  write: jest.fn(),
  kill: jest.fn(),
  resize: jest.fn(),
};

jest.mock('node-pty', () => ({
  spawn: jest.fn(() => mockPtyProcess),
}));

// Mock child_process for fallback and execCommand
const mockSpawnProcess = {
  stdout: { on: jest.fn() },
  stderr: { on: jest.fn() },
  on: jest.fn(),
  kill: jest.fn(),
};

jest.mock('child_process', () => ({
  spawn: jest.fn((cmd, args) => {
    // For version check in detectPythonPath
    if (args && args.includes('--version')) {
      const proc = {
        stdout: { on: jest.fn((event, cb) => cb('Python 3.10.0')) },
        stderr: { on: jest.fn() },
        on: jest.fn((event, cb) => {
          if (event === 'close') {
            setTimeout(() => cb(0), 10);
          }
        }),
      };
      return proc;
    }
    return mockSpawnProcess;
  }),
}));

describe('PythonProcessManager', () => {
  let PythonProcessManager;
  let manager;

  beforeEach(() => {
    jest.clearAllMocks();
    // Reset uuid mock counter
    mockUuidCounter = 0;
    // Clear module cache to reset singleton
    jest.resetModules();
    PythonProcessManager = require('../../public/pythonProcessManager');
    manager = new PythonProcessManager();
  });

  afterEach(() => {
    if (manager) {
      manager.cleanup();
    }
  });

  describe('initialization', () => {
    test('should create instance successfully', () => {
      expect(manager).toBeDefined();
      expect(manager.processes).toBeDefined();
      expect(manager.processes).toBeInstanceOf(Map);
    });

    test('should initialize Python path detection', async () => {
      await manager.initialize();
      expect(manager.pythonPath).toBeDefined();
      expect(typeof manager.pythonPath).toBe('string');
    });

    test('should detect tools path', async () => {
      await manager.initialize();
      expect(manager.toolsPath).toBeDefined();
    });
  });

  describe('buildCommandArgs', () => {
    beforeEach(async () => {
      await manager.initialize();
    });

    test('should build command args for ellen-files-list', () => {
      const { cmdArgs, cwd } = manager.buildCommandArgs('ellen-files-list', ['/some/path']);
      expect(cmdArgs).toBeDefined();
      expect(cmdArgs[0]).toContain('file_inventory_tool.py');
      expect(cmdArgs[1]).toBe('/some/path');
    });

    test('should build command args for ellen-net-folder', () => {
      const { cmdArgs, cwd } = manager.buildCommandArgs('ellen-net-folder', []);
      expect(cmdArgs).toBeDefined();
      expect(cmdArgs[0]).toContain('path_mapper.py');
    });

    test('should handle named arguments (object)', () => {
      const { cmdArgs } = manager.buildCommandArgs('ellen-files-list', {
        path: '/test',
        verbose: true,
        count: 5,
      });
      expect(cmdArgs).toContain('--path');
      expect(cmdArgs).toContain('/test');
      expect(cmdArgs).toContain('--verbose');
      expect(cmdArgs).toContain('--count');
      expect(cmdArgs).toContain('5');
    });

    test('should handle positional arguments (array)', () => {
      const { cmdArgs } = manager.buildCommandArgs('ellen-files-list', ['/path', 'arg2']);
      expect(cmdArgs).toContain('/path');
      expect(cmdArgs).toContain('arg2');
    });

    test('should throw error for unknown tool', () => {
      expect(() => {
        manager.buildCommandArgs('unknown_tool', []);
      }).toThrow('Unknown tool: unknown_tool');
    });

    test('should skip null and undefined args', () => {
      const { cmdArgs } = manager.buildCommandArgs('ellen-files-list', ['/path', null, undefined, 'valid']);
      expect(cmdArgs).toContain('/path');
      expect(cmdArgs).toContain('valid');
      expect(cmdArgs).not.toContain(null);
      expect(cmdArgs).not.toContain(undefined);
    });

    test('should skip false values in named args', () => {
      const { cmdArgs } = manager.buildCommandArgs('ellen-files-list', {
        enabled: false,
        active: true,
      });
      expect(cmdArgs).not.toContain('--enabled');
      expect(cmdArgs).toContain('--active');
    });
  });

  describe('execute', () => {
    beforeEach(async () => {
      await manager.initialize();
    });

    test('should execute Python script and return process ID', async () => {
      const processId = await manager.execute('ellen-files-list', ['/test/path']);

      expect(processId).toBeDefined();
      expect(typeof processId).toBe('string');
    });

    test('should track running processes', async () => {
      const processId = await manager.execute('ellen-files-list', []);

      const processInfo = manager.processes.get(processId);
      expect(processInfo).toBeDefined();
      expect(processInfo.tool).toBe('ellen-files-list');
      expect(processInfo.status).toBe('running');
    });

    test('should store process with correct metadata', async () => {
      const processId = await manager.execute('ellen-net-folder', { config: 'test.json' });

      const processInfo = manager.processes.get(processId);
      expect(processInfo.args).toEqual({ config: 'test.json' });
      expect(processInfo.startTime).toBeDefined();
      expect(processInfo.output).toEqual([]);
    });
  });

  describe('handleOutput', () => {
    beforeEach(async () => {
      await manager.initialize();
    });

    test('should emit output event with data', async () => {
      const processId = await manager.execute('ellen-files-list', []);

      const outputPromise = new Promise((resolve) => {
        manager.on(`output:${processId}`, (data) => {
          resolve(data);
        });
      });

      manager.handleOutput(processId, 'test output');

      const output = await outputPromise;
      expect(output).toBe('test output');
    });

    test('should store output in process info', async () => {
      const processId = await manager.execute('ellen-files-list', []);

      manager.handleOutput(processId, 'line 1');
      manager.handleOutput(processId, 'line 2');

      const processInfo = manager.processes.get(processId);
      expect(processInfo.output).toEqual(['line 1', 'line 2']);
    });
  });

  describe('handleExit', () => {
    beforeEach(async () => {
      await manager.initialize();
    });

    test('should mark process as completed on exit code 0', async () => {
      const processId = await manager.execute('ellen-files-list', []);

      manager.handleExit(processId, 0);

      const processInfo = manager.processes.get(processId);
      expect(processInfo.status).toBe('completed');
      expect(processInfo.exitCode).toBe(0);
    });

    test('should mark process as failed on non-zero exit code', async () => {
      const processId = await manager.execute('ellen-files-list', []);

      manager.handleExit(processId, 1);

      const processInfo = manager.processes.get(processId);
      expect(processInfo.status).toBe('failed');
      expect(processInfo.exitCode).toBe(1);
    });

    test('should emit exit event', async () => {
      const processId = await manager.execute('ellen-files-list', []);

      const exitPromise = new Promise((resolve) => {
        manager.on(`exit:${processId}`, (exitCode) => {
          resolve(exitCode);
        });
      });

      manager.handleExit(processId, 0);

      const exitCode = await exitPromise;
      expect(exitCode).toBe(0);
    });
  });

  describe('cancel', () => {
    beforeEach(async () => {
      await manager.initialize();
    });

    test('should cancel running process', async () => {
      const processId = await manager.execute('ellen-files-list', []);

      manager.cancel(processId);

      const processInfo = manager.processes.get(processId);
      expect(processInfo.status).toBe('cancelled');
    });

    test('should not cancel non-running process', async () => {
      const processId = await manager.execute('ellen-files-list', []);
      manager.handleExit(processId, 0); // Mark as completed

      manager.cancel(processId);

      const processInfo = manager.processes.get(processId);
      expect(processInfo.status).toBe('completed'); // Still completed, not cancelled
    });

    test('should handle non-existent process gracefully', () => {
      // Should not throw
      expect(() => {
        manager.cancel('non-existent-id');
      }).not.toThrow();
    });
  });

  describe('getProcessInfo', () => {
    beforeEach(async () => {
      await manager.initialize();
    });

    test('should return process info for existing process', async () => {
      const processId = await manager.execute('ellen-files-list', []);

      const info = manager.getProcessInfo(processId);
      expect(info).toBeDefined();
      expect(info.tool).toBe('ellen-files-list');
    });

    test('should return undefined for non-existent process', () => {
      const info = manager.getProcessInfo('non-existent-id');
      expect(info).toBeUndefined();
    });
  });

  describe('getRunningProcesses', () => {
    beforeEach(async () => {
      await manager.initialize();
    });

    test('should return empty array when no processes running', () => {
      const running = manager.getRunningProcesses();
      expect(running).toEqual([]);
    });

    test('should return only running processes', async () => {
      const processId1 = await manager.execute('ellen-files-list', []);
      const processId2 = await manager.execute('ellen-net-folder', []);

      // Mark one as completed
      manager.handleExit(processId1, 0);

      const running = manager.getRunningProcesses();
      expect(running).toHaveLength(1);
      expect(running[0].id).toBe(processId2);
    });
  });

  describe('cleanup', () => {
    beforeEach(async () => {
      await manager.initialize();
    });

    test('should terminate all running processes', async () => {
      await manager.execute('ellen-files-list', []);
      await manager.execute('ellen-net-folder', []);

      manager.cleanup();

      expect(manager.processes.size).toBe(0);
    });

    test('should remove all event listeners', async () => {
      await manager.execute('ellen-files-list', []);
      manager.on('test', () => {});

      manager.cleanup();

      expect(manager.listenerCount('test')).toBe(0);
    });
  });

  describe('security: log redaction and one-time env secrets', () => {
    beforeEach(async () => {
      await manager.initialize();
    });

    test('validateArgValue should not log raw argument value when dangerous pattern is detected', () => {
      const { pythonLogger } = require('../../public/logger');
      const warnSpy = jest.spyOn(pythonLogger, 'warn');
      const secretPayload = 'glpat-secret;rm -rf /';

      const result = manager.validateArgValue(secretPayload);

      expect(result).toBe(false);
      expect(warnSpy).toHaveBeenCalled();
      expect(JSON.stringify(warnSpy.mock.calls)).not.toContain(secretPayload);
      warnSpy.mockRestore();
    });

    test('buildCommandArgs positional validation error should not log secret value', () => {
      const { pythonLogger } = require('../../public/logger');
      const warnSpy = jest.spyOn(pythonLogger, 'warn');
      const errorSpy = jest.spyOn(pythonLogger, 'error');
      const badToken = 'dG9rZW4=;evil';

      expect(() => {
        manager.buildCommandArgs('ellen-gitlab-diff', [
          'https://gitlab.example.com/g/p/-/commit/abc123',
          'ellen-huang',
          badToken,
        ]);
      }).toThrow('Invalid argument at position 2');

      expect(JSON.stringify(warnSpy.mock.calls)).not.toContain(badToken);
      expect(JSON.stringify(errorSpy.mock.calls)).not.toContain(badToken);
      expect(errorSpy).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ index: 2 })
      );

      warnSpy.mockRestore();
      errorSpy.mockRestore();
    });

    test('buildCommandArgs named validation error should not log secret value', () => {
      const { pythonLogger } = require('../../public/logger');
      const warnSpy = jest.spyOn(pythonLogger, 'warn');
      const errorSpy = jest.spyOn(pythonLogger, 'error');
      const badPassword = 'cGFzcw==|whoami';

      expect(() => {
        manager.buildCommandArgs('ellen-source-extract', {
          list: 'a.java',
          ref: 'main',
          projects: 'p=g/p',
          target: 'D:\\out',
          username: 'ellen-huang',
          password: badPassword,
        });
      }).toThrow("Invalid value for argument 'password'");

      expect(JSON.stringify(warnSpy.mock.calls)).not.toContain(badPassword);
      expect(JSON.stringify(errorSpy.mock.calls)).not.toContain(badPassword);
      expect(errorSpy).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ key: 'password' })
      );

      warnSpy.mockRestore();
      errorSpy.mockRestore();
    });

    test('ellen-gitlab-diff should pass token via one-time env var instead of CLI args and not pollute process.env', async () => {
      const { spawn } = require('child_process');
      const tokenB64 = 'Z2xwYXQtVGVzdFRva2VuMTIz';

      delete process.env.ET_GITLAB_TOKEN_B64;

      const { cmdArgs, envSecrets } = manager.buildCommandArgs('ellen-gitlab-diff', [
        'https://gitlab.example.com/g/p/-/commit/abc123',
        'ellen-huang',
        tokenB64,
      ]);

      expect(cmdArgs).not.toContain(tokenB64);
      expect(cmdArgs).toHaveLength(3);
      expect(envSecrets).toEqual({ ET_GITLAB_TOKEN_B64: tokenB64 });

      await manager.execute('ellen-gitlab-diff', [
        'https://gitlab.example.com/g/p/-/commit/abc123',
        'ellen-huang',
        tokenB64,
      ]);

      const spawnCall = spawn.mock.calls.find(
        (call) => Array.isArray(call[1]) && call[1][0].includes('cli_gitlab_diff.py')
      );
      expect(spawnCall).toBeDefined();
      expect(spawnCall[1]).not.toContain(tokenB64);
      expect(spawnCall[2].env.ET_GITLAB_TOKEN_B64).toBe(tokenB64);
      expect(process.env.ET_GITLAB_TOKEN_B64).toBeUndefined();
    });

    test('ellen-source-extract should pass password via one-time env var instead of CLI args and not pollute process.env', async () => {
      const { spawn } = require('child_process');
      const tokenB64 = 'Z2xwYXQtU291cmNlRXh0cmFjdFRva2Vu';

      delete process.env.ET_GITLAB_TOKEN_B64;

      const { cmdArgs, envSecrets } = manager.buildCommandArgs('ellen-source-extract', {
        list: 'a.java',
        ref: 'main',
        projects: 'p=g/p',
        target: 'D:\\out',
        username: 'ellen-huang',
        password: tokenB64,
      });

      expect(cmdArgs).not.toContain('--password');
      expect(cmdArgs).not.toContain(tokenB64);
      expect(envSecrets).toEqual({ ET_GITLAB_TOKEN_B64: tokenB64 });

      await manager.execute('ellen-source-extract', {
        list: 'a.java',
        ref: 'main',
        projects: 'p=g/p',
        target: 'D:\\out',
        username: 'ellen-huang',
        password: tokenB64,
      });

      const spawnCall = spawn.mock.calls.find(
        (call) => Array.isArray(call[1]) && call[1][0].includes('cli_source_extract.py')
      );
      expect(spawnCall).toBeDefined();
      expect(spawnCall[1]).not.toContain('--password');
      expect(spawnCall[1]).not.toContain(tokenB64);
      expect(spawnCall[2].env.ET_GITLAB_TOKEN_B64).toBe(tokenB64);
      expect(process.env.ET_GITLAB_TOKEN_B64).toBeUndefined();
    });
  });
});
