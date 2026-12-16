/**
 * Integration Tests for PythonProcessManager - ellen-source-extract
 *
 * 驗證需求：6.2、6.3；屬性 9
 * - 白名單過濾與參數組裝
 * - 密碼不出現在 log（敏感遮蔽）
 */

const path = require('path');
const fs = require('fs');

// Mock uuid
jest.mock('uuid', () => ({
  v4: jest.fn(() => 'test-uuid-integration'),
}));

// Mock child_process for version detection in initialize()
jest.mock('child_process', () => ({
  spawn: jest.fn((cmd, args) => {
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
    // Default mock for execute calls
    return {
      stdout: { on: jest.fn() },
      stderr: { on: jest.fn() },
      on: jest.fn(),
      kill: jest.fn(),
    };
  }),
}));

// Mock fs.existsSync to allow script path checks to pass
const originalExistsSync = fs.existsSync;
jest.spyOn(fs, 'existsSync').mockImplementation((filePath) => {
  // Allow script paths to pass validation
  if (filePath && (filePath.includes('cli_source_extract.py') || filePath.includes('ellen-source-extract'))) {
    return true;
  }
  return originalExistsSync(filePath);
});

// Mock electron app for logger
jest.mock('electron', () => {
  const mockPath = require('path');
  return {
    app: {
      getPath: jest.fn(() => mockPath.join(__dirname, '../../temp-test-logs')),
    },
  };
}, { virtual: true });

describe('PythonProcessManager - ellen-source-extract Integration', () => {
  let PythonProcessManager;
  let manager;

  beforeEach(async () => {
    jest.clearAllMocks();
    jest.resetModules();
    PythonProcessManager = require('../../public/pythonProcessManager');
    manager = new PythonProcessManager();
    await manager.initialize();
  });

  afterEach(() => {
    if (manager) {
      manager.cleanup();
    }
  });

  describe('Tool Registration', () => {
    test('ellen-source-extract exists in _getToolConfigs()', () => {
      const configs = manager._getToolConfigs();
      expect(configs['ellen-source-extract']).toBeDefined();
    });

    test('ellen-source-extract has correct dir, script, and allowedArgs', () => {
      const configs = manager._getToolConfigs();
      const config = configs['ellen-source-extract'];

      expect(config.dir).toBe('ellen-source-extract');
      expect(config.script).toBe('cli_source_extract.py');
      expect(config.allowedArgs).toEqual(
        expect.arrayContaining(['list', 'list_file', 'ref', 'projects', 'username', 'password', 'target', 'host'])
      );
      expect(config.allowedArgs).toHaveLength(8);
    });
  });

  describe('buildCommandArgs - Whitelist Filtering', () => {
    test('should include all allowed args when passed', () => {
      const args = {
        list: 'file1.java\nfile2.java',
        ref: 'v1.0.0',
        projects: 'projA=group/projA,projB=group/projB',
        username: 'testuser',
        password: 'dGVzdHBhc3M=',  // Base64 for "testpass"
        target: 'D:\\output\\target',
      };

      const { cmdArgs, envSecrets } = manager.buildCommandArgs('ellen-source-extract', args);

      expect(cmdArgs).toContain('--list');
      expect(cmdArgs).toContain('file1.java\nfile2.java');
      expect(cmdArgs).toContain('--ref');
      expect(cmdArgs).toContain('v1.0.0');
      expect(cmdArgs).toContain('--projects');
      expect(cmdArgs).toContain('projA=group/projA,projB=group/projB');
      expect(cmdArgs).toContain('--username');
      expect(cmdArgs).toContain('testuser');
      expect(cmdArgs).not.toContain('--password');
      expect(cmdArgs).not.toContain('dGVzdHBhc3M=');
      expect(envSecrets).toEqual({ ET_GITLAB_TOKEN_B64: 'dGVzdHBhc3M=' });
      expect(cmdArgs).toContain('--target');
      expect(cmdArgs).toContain('D:\\output\\target');
    });

    test('should include list_file arg when passed', () => {
      const args = {
        list_file: 'C:\\temp\\filelist.txt',
        ref: 'main',
        projects: 'proj=group/proj',
        username: 'user',
        password: 'cGFzcw==',
        target: 'D:\\out',
      };

      const { cmdArgs } = manager.buildCommandArgs('ellen-source-extract', args);

      expect(cmdArgs).toContain('--list_file');
      expect(cmdArgs).toContain('C:\\temp\\filelist.txt');
    });

    test('should SKIP args not in allowedArgs (whitelist filtering)', () => {
      const args = {
        list: 'file1.java',
        ref: 'v1.0',
        projects: 'p=g/p',
        username: 'u',
        password: 'cA==',
        target: 'D:\\out',
        malicious: 'hack',        // NOT in allowedArgs
        inject: '--evil',         // NOT in allowedArgs
        extra_param: 'something', // NOT in allowedArgs
      };

      const { cmdArgs, envSecrets } = manager.buildCommandArgs('ellen-source-extract', args);

      // Allowed args should be present (password is moved to one-time envSecrets)
      expect(cmdArgs).toContain('--list');
      expect(cmdArgs).toContain('--ref');
      expect(cmdArgs).toContain('--projects');
      expect(cmdArgs).toContain('--username');
      expect(cmdArgs).not.toContain('--password');
      expect(cmdArgs).not.toContain('cA==');
      expect(envSecrets).toEqual({ ET_GITLAB_TOKEN_B64: 'cA==' });
      expect(cmdArgs).toContain('--target');

      // Non-whitelisted args must NOT be present
      expect(cmdArgs).not.toContain('--malicious');
      expect(cmdArgs).not.toContain('hack');
      expect(cmdArgs).not.toContain('--inject');
      expect(cmdArgs).not.toContain('--evil');
      expect(cmdArgs).not.toContain('--extra_param');
      expect(cmdArgs).not.toContain('something');
    });
  });

  describe('buildCommandArgs - Argument Construction Format', () => {
    test('named args produce --key value format', () => {
      const args = {
        list: 'file1.java\nfile2.java',
        ref: 'v1.0',
        projects: 'projA=group/projA',
        target: 'D:\\output',
        username: 'user1',
        password: 'cGFzcw==',
      };

      const { cmdArgs } = manager.buildCommandArgs('ellen-source-extract', args);

      // Each key-value pair should be --key followed by value
      const listIdx = cmdArgs.indexOf('--list');
      expect(listIdx).toBeGreaterThan(-1);
      expect(cmdArgs[listIdx + 1]).toBe('file1.java\nfile2.java');

      const refIdx = cmdArgs.indexOf('--ref');
      expect(refIdx).toBeGreaterThan(-1);
      expect(cmdArgs[refIdx + 1]).toBe('v1.0');

      const targetIdx = cmdArgs.indexOf('--target');
      expect(targetIdx).toBeGreaterThan(-1);
      expect(cmdArgs[targetIdx + 1]).toBe('D:\\output');
    });

    test('boolean true produces just --key (flag mode)', () => {
      // Use a tool that supports boolean flags to test format
      // ellen-source-extract doesn't naturally use boolean,
      // but the buildCommandArgs logic handles true as flag
      const args = {
        list: true, // Simulating a flag-mode arg
        ref: 'v1.0',
        projects: 'p=g/p',
        username: 'u',
        password: 'cA==',
        target: 'D:\\out',
      };

      const { cmdArgs } = manager.buildCommandArgs('ellen-source-extract', args);

      // true value should produce just --list without a following value
      const listIdx = cmdArgs.indexOf('--list');
      expect(listIdx).toBeGreaterThan(-1);
      // The next element should NOT be "true" but rather another --key or end
      expect(cmdArgs[listIdx + 1]).not.toBe('true');
    });

    test('false/null/undefined values are excluded from cmdArgs', () => {
      const args = {
        list: 'file.java',
        list_file: null,      // Should be excluded
        ref: 'v1.0',
        projects: 'p=g/p',
        username: undefined,  // Should be excluded
        password: false,      // Should be excluded
        target: 'D:\\out',
      };

      const { cmdArgs } = manager.buildCommandArgs('ellen-source-extract', args);

      expect(cmdArgs).toContain('--list');
      expect(cmdArgs).toContain('--ref');
      expect(cmdArgs).toContain('--projects');
      expect(cmdArgs).toContain('--target');

      // null, undefined, false should not produce args
      expect(cmdArgs).not.toContain('--list_file');
      expect(cmdArgs).not.toContain('--username');
      expect(cmdArgs).not.toContain('--password');
    });

    test('first element of cmdArgs is the script path', () => {
      const args = {
        list: 'file.java',
        ref: 'main',
        projects: 'p=g/p',
        username: 'u',
        password: 'cA==',
        target: 'D:\\out',
      };

      const { cmdArgs } = manager.buildCommandArgs('ellen-source-extract', args);

      // First arg should be the path to cli_source_extract.py
      expect(cmdArgs[0]).toContain('cli_source_extract.py');
    });
  });

  describe('Password Sensitive Data Masking', () => {
    test('logger sanitizeData redacts password field', () => {
      // Import the sanitizeData function from logger
      const { sanitizeData } = require('../../public/logger');

      const logData = {
        tool: 'ellen-source-extract',
        args: {
          username: 'testuser',
          password: 'dGVzdHBhc3M=',
          ref: 'v1.0',
        },
      };

      const sanitized = sanitizeData(logData);

      expect(sanitized.args.password).toBe('[REDACTED]');
      expect(sanitized.args.username).toBe('testuser');
      expect(sanitized.args.ref).toBe('v1.0');
      expect(sanitized.tool).toBe('ellen-source-extract');
    });

    test('password is correctly passed as Base64 in envSecrets (not in cmdArgs or decoded)', () => {
      const base64Password = 'dGVzdHBhc3M='; // "testpass" in Base64
      const args = {
        list: 'file.java',
        ref: 'v1.0',
        projects: 'p=g/p',
        username: 'user',
        password: base64Password,
        target: 'D:\\out',
      };

      const { cmdArgs, envSecrets } = manager.buildCommandArgs('ellen-source-extract', args);

      // Password should be passed via envSecrets (Base64 encoded), not CLI args
      expect(cmdArgs).not.toContain('--password');
      expect(cmdArgs).not.toContain(base64Password);
      expect(envSecrets).toEqual({ ET_GITLAB_TOKEN_B64: base64Password });
      // It should NOT contain the decoded plain text
      expect(cmdArgs).not.toContain('testpass');
    });

    test('sanitizeData handles nested password fields', () => {
      const { sanitizeData } = require('../../public/logger');

      const nestedData = {
        execution: {
          tool: 'ellen-source-extract',
          config: {
            password: 'secret123',
            token: 'tok-abc',
          },
        },
      };

      const sanitized = sanitizeData(nestedData);

      expect(sanitized.execution.config.password).toBe('[REDACTED]');
      expect(sanitized.execution.config.token).toBe('[REDACTED]');
    });
  });
});
