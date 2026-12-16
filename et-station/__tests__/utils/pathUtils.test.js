/**
 * Tests for Path Utilities
 */

const {
  toPosixPath,
  toWindowsPath,
  isAbsolutePath,
  isUncPath,
  validateUncPath,
  getFileName,
  getExtension,
  getDirectory,
  validatePathCharacters,
} = require('../../src/utils/pathUtils');

describe('pathUtils', () => {
  describe('toPosixPath', () => {
    test('should return empty string for empty input', () => {
      expect(toPosixPath('')).toBe('');
      expect(toPosixPath(null)).toBe('');
      expect(toPosixPath(undefined)).toBe('');
    });

    test('should convert backslashes to forward slashes', () => {
      expect(toPosixPath('C:\\Users\\test')).toBe('C:/Users/test');
    });

    test('should keep forward slashes unchanged', () => {
      expect(toPosixPath('/home/user/test')).toBe('/home/user/test');
    });

    test('should handle mixed separators', () => {
      expect(toPosixPath('C:\\Users/test\\file.txt')).toBe('C:/Users/test/file.txt');
    });
  });

  describe('toWindowsPath', () => {
    test('should return empty string for empty input', () => {
      expect(toWindowsPath('')).toBe('');
      expect(toWindowsPath(null)).toBe('');
      expect(toWindowsPath(undefined)).toBe('');
    });

    test('should convert forward slashes to backslashes', () => {
      expect(toWindowsPath('/home/user/test')).toBe('\\home\\user\\test');
    });

    test('should keep backslashes unchanged', () => {
      expect(toWindowsPath('C:\\Users\\test')).toBe('C:\\Users\\test');
    });

    test('should handle mixed separators', () => {
      expect(toWindowsPath('C:/Users\\test/file.txt')).toBe('C:\\Users\\test\\file.txt');
    });
  });

  describe('isAbsolutePath', () => {
    test('should return false for empty input', () => {
      expect(isAbsolutePath('')).toBe(false);
      expect(isAbsolutePath(null)).toBe(false);
      expect(isAbsolutePath(undefined)).toBe(false);
    });

    test('should recognize Windows drive paths', () => {
      expect(isAbsolutePath('C:\\')).toBe(true);
      expect(isAbsolutePath('D:\\Users\\test')).toBe(true);
      expect(isAbsolutePath('C:/')).toBe(true);
    });

    test('should recognize Unix absolute paths', () => {
      expect(isAbsolutePath('/')).toBe(true);
      expect(isAbsolutePath('/home/user')).toBe(true);
      expect(isAbsolutePath('/var/log/test.log')).toBe(true);
    });

    test('should recognize UNC paths', () => {
      expect(isAbsolutePath('\\\\server\\share')).toBe(true);
      expect(isAbsolutePath('\\\\192.168.1.1\\folder')).toBe(true);
    });

    test('should return false for relative paths', () => {
      expect(isAbsolutePath('relative/path')).toBe(false);
      expect(isAbsolutePath('./local')).toBe(false);
      expect(isAbsolutePath('../parent')).toBe(false);
      expect(isAbsolutePath('file.txt')).toBe(false);
    });
  });

  describe('isUncPath', () => {
    test('should return false for empty input', () => {
      expect(isUncPath('')).toBe(false);
      expect(isUncPath(null)).toBe(false);
      expect(isUncPath(undefined)).toBe(false);
    });

    test('should recognize valid UNC paths', () => {
      expect(isUncPath('\\\\server\\share')).toBe(true);
      expect(isUncPath('\\\\server\\share\\folder')).toBe(true);
      expect(isUncPath('\\\\192.168.1.1\\data')).toBe(true);
    });

    test('should return false for non-UNC paths', () => {
      expect(isUncPath('C:\\Users\\test')).toBe(false);
      expect(isUncPath('/home/user')).toBe(false);
      expect(isUncPath('\\server\\share')).toBe(false); // Only one backslash
    });
  });

  describe('validateUncPath', () => {
    test('should return invalid for empty path', () => {
      const result = validateUncPath('');
      expect(result.valid).toBe(false);
      expect(result.message).toBe('Path is empty');
    });

    test('should return invalid for non-UNC path', () => {
      const result = validateUncPath('C:\\Users\\test');
      expect(result.valid).toBe(false);
      expect(result.message).toBe('UNC path must start with \\\\');
    });

    test('should return invalid for incomplete UNC path', () => {
      const result = validateUncPath('\\\\server');
      expect(result.valid).toBe(false);
      expect(result.message).toContain('must include server and share');
    });

    test('should return valid for correct UNC path', () => {
      const result = validateUncPath('\\\\server\\share');
      expect(result.valid).toBe(true);
    });

    test('should return valid for UNC path with subfolders', () => {
      const result = validateUncPath('\\\\server\\share\\folder\\file.txt');
      expect(result.valid).toBe(true);
    });

    test('should return invalid for server name with invalid characters', () => {
      const result = validateUncPath('\\\\server@name\\share');
      expect(result.valid).toBe(false);
      expect(result.message).toContain('Invalid server name');
    });
  });

  describe('getFileName', () => {
    test('should return empty string for empty input', () => {
      expect(getFileName('')).toBe('');
      expect(getFileName(null)).toBe('');
      expect(getFileName(undefined)).toBe('');
    });

    test('should extract filename from Windows path', () => {
      expect(getFileName('C:\\Users\\test\\file.txt')).toBe('file.txt');
    });

    test('should extract filename from Unix path', () => {
      expect(getFileName('/home/user/document.pdf')).toBe('document.pdf');
    });

    test('should return filename for simple filename', () => {
      expect(getFileName('file.txt')).toBe('file.txt');
    });

    test('should handle filename without extension', () => {
      expect(getFileName('/path/to/README')).toBe('README');
    });
  });

  describe('getExtension', () => {
    test('should return empty string for empty input', () => {
      expect(getExtension('')).toBe('');
    });

    test('should extract extension with dot', () => {
      expect(getExtension('file.txt')).toBe('.txt');
      expect(getExtension('document.pdf')).toBe('.pdf');
      expect(getExtension('script.js')).toBe('.js');
    });

    test('should extract extension from full path', () => {
      expect(getExtension('C:\\Users\\test\\file.txt')).toBe('.txt');
      expect(getExtension('/home/user/file.txt')).toBe('.txt');
    });

    test('should return empty string for files without extension', () => {
      expect(getExtension('README')).toBe('');
      expect(getExtension('/path/to/Makefile')).toBe('');
    });

    test('should handle hidden files', () => {
      expect(getExtension('.gitignore')).toBe('');
      expect(getExtension('.env.local')).toBe('.local');
    });

    test('should handle multiple dots', () => {
      expect(getExtension('file.test.js')).toBe('.js');
      expect(getExtension('archive.tar.gz')).toBe('.gz');
    });
  });

  describe('getDirectory', () => {
    test('should return empty string for empty input', () => {
      expect(getDirectory('')).toBe('');
    });

    test('should extract directory from Windows path', () => {
      const result = getDirectory('C:\\Users\\test\\file.txt');
      expect(result).toMatch(/C:[/\\]Users[/\\]test/);
    });

    test('should extract directory from Unix path', () => {
      const result = getDirectory('/home/user/file.txt');
      expect(result).toMatch(/[/\\]home[/\\]user/);
    });

    test('should return empty for simple filename', () => {
      expect(getDirectory('file.txt')).toBe('');
    });
  });

  describe('validatePathCharacters', () => {
    test('should return valid for empty input', () => {
      expect(validatePathCharacters('')).toEqual({ valid: true });
    });

    test('should return valid for normal paths', () => {
      expect(validatePathCharacters('C:\\Users\\test\\file.txt')).toEqual({ valid: true });
      expect(validatePathCharacters('/home/user/file.txt')).toEqual({ valid: true });
    });

    test('should detect invalid characters', () => {
      const result = validatePathCharacters('file<name>.txt');
      expect(result.valid).toBe(false);
      expect(result.invalidChars).toContain('<');
      expect(result.invalidChars).toContain('>');
    });

    test('should detect all invalid Windows characters', () => {
      const result = validatePathCharacters('file|name?.txt');
      expect(result.valid).toBe(false);
      expect(result.invalidChars).toContain('|');
      expect(result.invalidChars).toContain('?');
    });
  });
});
