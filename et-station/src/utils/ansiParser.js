import { terminalColors } from '../theme/tokens/terminal';

/**
 * ANSI escape code parser for terminal output
 * Parses ANSI color codes and styles into structured segments
 */

// Standard ANSI colors (30-37)
export const ANSI_COLORS = terminalColors.ansi;

// Bright ANSI colors (90-97)
export const ANSI_BRIGHT_COLORS = terminalColors.ansiBright;

// Background colors (40-47)
export const ANSI_BG_COLORS = terminalColors.ansiBg;

// Regex to match ANSI escape sequences
// eslint-disable-next-line no-control-regex
const ANSI_REGEX = /\x1B\[([0-9;]+)m/g;

/**
 * Parse ANSI escape codes and return styled segments
 * @param {string} text - Text containing ANSI escape codes
 * @returns {Array<{text: string, style: Object}>} Array of styled segments
 */
export function parseAnsi(text) {
  if (!text) {return [];}

  const segments = [];
  let lastIndex = 0;
  let currentStyle = createDefaultStyle();

  let match;
  const regex = new RegExp(ANSI_REGEX.source, 'g');

  while ((match = regex.exec(text)) !== null) {
    // Add text before escape code
    if (match.index > lastIndex) {
      const textSegment = text.slice(lastIndex, match.index);
      if (textSegment) {
        segments.push({
          text: textSegment,
          style: { ...currentStyle },
        });
      }
    }

    // Parse escape codes
    const codes = match[1].split(';').map(Number);
    currentStyle = applyAnsiCodes(currentStyle, codes);

    lastIndex = match.index + match[0].length;
  }

  // Add remaining text
  if (lastIndex < text.length) {
    const remainingText = text.slice(lastIndex);
    if (remainingText) {
      segments.push({
        text: remainingText,
        style: { ...currentStyle },
      });
    }
  }

  // If no segments were created, return the original text
  if (segments.length === 0 && text) {
    segments.push({
      text,
      style: createDefaultStyle(),
    });
  }

  return segments;
}

/**
 * Create default style object
 * @returns {Object} Default style
 */
function createDefaultStyle() {
  return {
    color: null,
    backgroundColor: null,
    bold: false,
    italic: false,
    underline: false,
    dim: false,
    strikethrough: false,
  };
}

/**
 * Apply ANSI codes to style
 * @param {Object} style - Current style
 * @param {number[]} codes - ANSI codes to apply
 * @returns {Object} Updated style
 */
function applyAnsiCodes(style, codes) {
  const newStyle = { ...style };

  for (const code of codes) {
    if (code === 0) {
      // Reset all
      Object.assign(newStyle, createDefaultStyle());
    } else if (code === 1) {
      newStyle.bold = true;
    } else if (code === 2) {
      newStyle.dim = true;
    } else if (code === 3) {
      newStyle.italic = true;
    } else if (code === 4) {
      newStyle.underline = true;
    } else if (code === 9) {
      newStyle.strikethrough = true;
    } else if (code === 22) {
      newStyle.bold = false;
      newStyle.dim = false;
    } else if (code === 23) {
      newStyle.italic = false;
    } else if (code === 24) {
      newStyle.underline = false;
    } else if (code === 29) {
      newStyle.strikethrough = false;
    } else if (ANSI_COLORS[code]) {
      newStyle.color = ANSI_COLORS[code];
    } else if (ANSI_BRIGHT_COLORS[code]) {
      newStyle.color = ANSI_BRIGHT_COLORS[code];
    } else if (ANSI_BG_COLORS[code]) {
      newStyle.backgroundColor = ANSI_BG_COLORS[code];
    } else if (code === 39) {
      // Default foreground color
      newStyle.color = null;
    } else if (code === 49) {
      // Default background color
      newStyle.backgroundColor = null;
    }
  }

  return newStyle;
}

/**
 * Strip all ANSI escape codes from text
 * @param {string} text - Text containing ANSI escape codes
 * @returns {string} Plain text without ANSI codes
 */
export function stripAnsi(text) {
  if (!text) {return '';}
  return text.replace(ANSI_REGEX, '');
}

/**
 * Convert style object to CSS style object for React
 * @param {Object} style - Parsed style object
 * @returns {Object} CSS style object
 */
export function styleToCss(style) {
  const css = {};

  if (style.color) {
    css.color = style.color;
  }
  if (style.backgroundColor) {
    css.backgroundColor = style.backgroundColor;
  }
  if (style.bold) {
    css.fontWeight = 'bold';
  }
  if (style.italic) {
    css.fontStyle = 'italic';
  }
  if (style.underline) {
    css.textDecoration = style.strikethrough
      ? 'underline line-through'
      : 'underline';
  } else if (style.strikethrough) {
    css.textDecoration = 'line-through';
  }
  if (style.dim) {
    css.opacity = 0.7;
  }

  return css;
}

/**
 * Get color name from ANSI code
 * @param {number} code - ANSI color code
 * @returns {string|null} Color name or null
 */
export function getColorName(code) {
  const names = {
    30: 'black',
    31: 'red',
    32: 'green',
    33: 'yellow',
    34: 'blue',
    35: 'magenta',
    36: 'cyan',
    37: 'white',
    90: 'brightBlack',
    91: 'brightRed',
    92: 'brightGreen',
    93: 'brightYellow',
    94: 'brightBlue',
    95: 'brightMagenta',
    96: 'brightCyan',
    97: 'brightWhite',
  };
  return names[code] || null;
}

export default {
  parseAnsi,
  stripAnsi,
  styleToCss,
  getColorName,
  ANSI_COLORS,
  ANSI_BRIGHT_COLORS,
};
