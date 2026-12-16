/**
 * Utils barrel export
 * Re-exports all utility functions
 */

// ANSI Parser
export {
  parseAnsi,
  stripAnsi,
  styleToCss,
  getColorName,
  ANSI_COLORS,
  ANSI_BRIGHT_COLORS,
} from './ansiParser';

// Path Utilities
export {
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
} from './pathUtils';

// Validators
export {
  required,
  path,
  absolutePath,
  uncPath,
  filePattern,
  minLength,
  maxLength,
  min,
  max,
  pattern,
  email,
  url,
  integer,
  positive,
  compose,
  when,
  validateForm,
  hasErrors,
  validators,
} from './validators';

// Code Formatters (100% Local Offline)
export {
  sanitizeLenientJson,
  formatJson,
  minifyJson,
  extractLogSql,
  formatSql,
  minifySql,
  formatJs,
  minifyJs,
  formatCss,
  minifyCss,
} from './codeFormatters';

// External documentation & project links
export { USER_GUIDE_URL, openExternalUrl } from './links';

// Default exports as namespaced objects
import ansiParser from './ansiParser';
import pathUtils from './pathUtils';
import * as codeFormatters from './codeFormatters';

export { ansiParser, pathUtils, codeFormatters };
