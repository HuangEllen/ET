/**
 * Cross-platform path utilities
 * Handles path operations for Windows, macOS, and Linux
 */

/**
 * Get the current platform
 * @returns {string} Platform identifier ('win32', 'darwin', 'linux')
 */
export function getPlatform() {
  if (typeof window !== 'undefined' && window.electronAPI?.getPlatform) {
    return window.electronAPI.getPlatform();
  }
  // Fallback for non-Electron environment
  if (typeof process !== 'undefined') {
    return process.platform;
  }
  // Default to Windows for browser environment
  return 'win32';
}

/**
 * Check if current platform is Windows
 * @returns {boolean}
 */
export function isWindows() {
  return getPlatform() === 'win32';
}

/**
 * Get path separator for current platform
 * @returns {string} Path separator ('\\' for Windows, '/' for others)
 */
export function getPathSeparator() {
  return isWindows() ? '\\' : '/';
}

/**
 * Normalize path separators for current platform
 * @param {string} inputPath - Path to normalize
 * @returns {string} Normalized path
 */
export function normalizePath(inputPath) {
  if (!inputPath) {return '';}

  const separator = getPathSeparator();
  // Replace both forward and back slashes with platform-specific separator
  return inputPath.replace(/[/\\]/g, separator);
}

/**
 * Convert path to POSIX style (forward slashes)
 * @param {string} inputPath - Path to convert
 * @returns {string} POSIX-style path
 */
export function toPosixPath(inputPath) {
  if (!inputPath) {return '';}
  return inputPath.replace(/\\/g, '/');
}

/**
 * Convert path to Windows style (backslashes)
 * @param {string} inputPath - Path to convert
 * @returns {string} Windows-style path
 */
export function toWindowsPath(inputPath) {
  if (!inputPath) {return '';}
  return inputPath.replace(/\//g, '\\');
}

/**
 * Check if path is absolute
 * @param {string} inputPath - Path to check
 * @returns {boolean} True if path is absolute
 */
export function isAbsolutePath(inputPath) {
  if (!inputPath) {return false;}

  // Windows absolute paths: C:\, D:\, \\server\share, //?/, //./
  // Unix absolute paths: /
  return /^([A-Za-z]:[/\\]|\\\\|\/\/[?.]\/|\/)/i.test(inputPath);
}

/**
 * Check if path is a UNC path
 * @param {string} inputPath - Path to check
 * @returns {boolean} True if path is UNC
 */
export function isUncPath(inputPath) {
  if (!inputPath) {return false;}
  return /^\\\\[^\\]+\\[^\\]+/.test(inputPath);
}

/**
 * Validate UNC path format
 * @param {string} inputPath - Path to validate
 * @returns {{valid: boolean, message?: string}} Validation result
 */
export function validateUncPath(inputPath) {
  if (!inputPath) {
    return { valid: false, message: 'Path is empty' };
  }

  if (!inputPath.startsWith('\\\\')) {
    return { valid: false, message: 'UNC path must start with \\\\' };
  }

  const parts = inputPath.slice(2).split('\\').filter(Boolean);
  if (parts.length < 2) {
    return {
      valid: false,
      message: 'UNC path must include server and share (e.g., \\\\server\\share)',
    };
  }

  const serverName = parts[0];
  const shareName = parts[1];

  // Validate server name
  if (!/^[a-zA-Z0-9._-]+$/.test(serverName)) {
    return {
      valid: false,
      message: 'Invalid server name in UNC path',
    };
  }

  // Validate share name
  if (!/^[a-zA-Z0-9._\- $]+$/.test(shareName)) {
    return {
      valid: false,
      message: 'Invalid share name in UNC path',
    };
  }

  return { valid: true };
}

/**
 * Extract filename from path
 * @param {string} inputPath - Full path
 * @returns {string} Filename
 */
export function getFileName(inputPath) {
  if (!inputPath) {return '';}
  const parts = inputPath.split(/[/\\]/);
  return parts[parts.length - 1] || '';
}

/**
 * Extract file extension from path
 * @param {string} inputPath - Full path or filename
 * @returns {string} Extension including dot (e.g., '.txt')
 */
export function getExtension(inputPath) {
  const fileName = getFileName(inputPath);
  const lastDot = fileName.lastIndexOf('.');
  if (lastDot === -1 || lastDot === 0) {return '';}
  return fileName.slice(lastDot);
}

/**
 * Extract directory from path
 * @param {string} inputPath - Full path
 * @returns {string} Directory path
 */
export function getDirectory(inputPath) {
  if (!inputPath) {return '';}
  const parts = inputPath.split(/[/\\]/);
  parts.pop();
  return parts.join(getPathSeparator()) || (isAbsolutePath(inputPath) ? getPathSeparator() : '');
}

/**
 * Join path segments
 * @param {...string} segments - Path segments to join
 * @returns {string} Joined path
 */
export function joinPath(...segments) {
  const separator = getPathSeparator();
  const filtered = segments.filter(Boolean);

  if (filtered.length === 0) {return '';}

  // Preserve leading separator for absolute paths
  const firstSegment = filtered[0];
  const isAbsolute = isAbsolutePath(firstSegment);

  // Normalize and join
  const normalized = filtered.map((segment, index) => {
    let s = segment;
    // Remove leading separator except for first segment
    if (index > 0) {
      s = s.replace(/^[/\\]+/, '');
    }
    // Remove trailing separator except for last segment
    if (index < filtered.length - 1) {
      s = s.replace(/[/\\]+$/, '');
    }
    return s;
  });

  let result = normalized.join(separator);

  // Ensure UNC paths keep their prefix
  if (isAbsolute && firstSegment.startsWith('\\\\')) {
    result = result.replace(/^\\+/, '\\\\');
  }

  return result;
}

/**
 * Get relative path from base to target
 * @param {string} basePath - Base path
 * @param {string} targetPath - Target path
 * @returns {string} Relative path
 */
export function getRelativePath(basePath, targetPath) {
  if (!basePath || !targetPath) {return targetPath || '';}

  const separator = getPathSeparator();
  const baseParts = normalizePath(basePath).split(separator).filter(Boolean);
  const targetParts = normalizePath(targetPath).split(separator).filter(Boolean);

  // Find common prefix
  let commonLength = 0;
  for (let i = 0; i < Math.min(baseParts.length, targetParts.length); i++) {
    if (baseParts[i].toLowerCase() === targetParts[i].toLowerCase()) {
      commonLength++;
    } else {
      break;
    }
  }

  // Build relative path
  const upCount = baseParts.length - commonLength;
  const relativeParts = [];

  for (let i = 0; i < upCount; i++) {
    relativeParts.push('..');
  }

  for (let i = commonLength; i < targetParts.length; i++) {
    relativeParts.push(targetParts[i]);
  }

  return relativeParts.join(separator) || '.';
}

/**
 * Check if path contains invalid characters
 * @param {string} inputPath - Path to check
 * @returns {{valid: boolean, invalidChars?: string[]}} Validation result
 */
export function validatePathCharacters(inputPath) {
  if (!inputPath) {
    return { valid: true };
  }

  // Remove drive letter for Windows paths before checking
  let pathToCheck = inputPath;
  if (isWindows() && /^[A-Za-z]:/.test(inputPath)) {
    pathToCheck = inputPath.slice(2);
  }

  // Invalid characters in Windows file paths
  const invalidChars = ['<', '>', '"', '|', '?', '*'];
  const found = invalidChars.filter((char) => pathToCheck.includes(char));

  if (found.length > 0) {
    return { valid: false, invalidChars: found };
  }

  return { valid: true };
}

export default {
  getPlatform,
  isWindows,
  getPathSeparator,
  normalizePath,
  toPosixPath,
  toWindowsPath,
  isAbsolutePath,
  isUncPath,
  validateUncPath,
  getFileName,
  getExtension,
  getDirectory,
  joinPath,
  getRelativePath,
  validatePathCharacters,
};
