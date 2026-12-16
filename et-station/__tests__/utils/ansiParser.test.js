/**
 * Tests for ANSI Parser utility
 */

const { parseAnsi, stripAnsi, styleToCss, getColorName } = require('../../src/utils/ansiParser');

describe('ansiParser', () => {
  describe('parseAnsi', () => {
    test('should return empty array for empty input', () => {
      expect(parseAnsi('')).toEqual([]);
      expect(parseAnsi(null)).toEqual([]);
      expect(parseAnsi(undefined)).toEqual([]);
    });

    test('should parse plain text without ANSI codes', () => {
      const result = parseAnsi('Hello World');
      expect(result).toHaveLength(1);
      expect(result[0].text).toBe('Hello World');
      expect(result[0].style.color).toBeNull();
    });

    test('should parse red color code', () => {
      const result = parseAnsi('\x1B[31mError\x1B[0m');
      expect(result).toHaveLength(1);
      expect(result[0].text).toBe('Error');
      expect(result[0].style.color).toBe('#E53935');
    });

    test('should parse green color code', () => {
      const result = parseAnsi('\x1B[32mSuccess\x1B[0m');
      expect(result[0].text).toBe('Success');
      expect(result[0].style.color).toBe('#43A047');
    });

    test('should parse yellow color code', () => {
      const result = parseAnsi('\x1B[33mWarning\x1B[0m');
      expect(result[0].text).toBe('Warning');
      expect(result[0].style.color).toBe('#FFB300');
    });

    test('should parse blue color code', () => {
      const result = parseAnsi('\x1B[34mInfo\x1B[0m');
      expect(result[0].text).toBe('Info');
      expect(result[0].style.color).toBe('#1E88E5');
    });

    test('should parse bold style', () => {
      const result = parseAnsi('\x1B[1mBold\x1B[0m');
      expect(result[0].text).toBe('Bold');
      expect(result[0].style.bold).toBe(true);
    });

    test('should parse italic style', () => {
      const result = parseAnsi('\x1B[3mItalic\x1B[0m');
      expect(result[0].text).toBe('Italic');
      expect(result[0].style.italic).toBe(true);
    });

    test('should parse underline style', () => {
      const result = parseAnsi('\x1B[4mUnderline\x1B[0m');
      expect(result[0].text).toBe('Underline');
      expect(result[0].style.underline).toBe(true);
    });

    test('should parse combined styles', () => {
      const result = parseAnsi('\x1B[1;31mBold Red\x1B[0m');
      expect(result[0].text).toBe('Bold Red');
      expect(result[0].style.bold).toBe(true);
      expect(result[0].style.color).toBe('#E53935');
    });

    test('should parse bright colors', () => {
      const result = parseAnsi('\x1B[91mBright Red\x1B[0m');
      expect(result[0].text).toBe('Bright Red');
      expect(result[0].style.color).toBe('#FF5252');
    });

    test('should handle multiple segments', () => {
      const result = parseAnsi('Normal \x1B[31mRed\x1B[0m Normal');
      expect(result).toHaveLength(3);
      expect(result[0].text).toBe('Normal ');
      expect(result[1].text).toBe('Red');
      expect(result[1].style.color).toBe('#E53935');
      expect(result[2].text).toBe(' Normal');
    });

    test('should reset styles with code 0', () => {
      const result = parseAnsi('\x1B[31mRed\x1B[0mNormal');
      expect(result).toHaveLength(2);
      expect(result[1].style.color).toBeNull();
    });
  });

  describe('stripAnsi', () => {
    test('should return empty string for empty input', () => {
      expect(stripAnsi('')).toBe('');
      expect(stripAnsi(null)).toBe('');
      expect(stripAnsi(undefined)).toBe('');
    });

    test('should return plain text unchanged', () => {
      expect(stripAnsi('Hello World')).toBe('Hello World');
    });

    test('should strip color codes', () => {
      expect(stripAnsi('\x1B[31mError\x1B[0m')).toBe('Error');
    });

    test('should strip multiple codes', () => {
      expect(stripAnsi('\x1B[1;31mBold Red\x1B[0m Normal')).toBe('Bold Red Normal');
    });

    test('should strip all ANSI codes from complex string', () => {
      const input = '\x1B[32m[INFO]\x1B[0m Processing \x1B[33mfile.txt\x1B[0m...';
      expect(stripAnsi(input)).toBe('[INFO] Processing file.txt...');
    });
  });

  describe('styleToCss', () => {
    test('should return empty object for default style', () => {
      const css = styleToCss({
        color: null,
        backgroundColor: null,
        bold: false,
        italic: false,
        underline: false,
        dim: false,
        strikethrough: false,
      });
      expect(css).toEqual({});
    });

    test('should convert color to CSS', () => {
      const css = styleToCss({ color: '#E53935' });
      expect(css.color).toBe('#E53935');
    });

    test('should convert backgroundColor to CSS', () => {
      const css = styleToCss({ backgroundColor: '#1E88E5' });
      expect(css.backgroundColor).toBe('#1E88E5');
    });

    test('should convert bold to fontWeight', () => {
      const css = styleToCss({ bold: true });
      expect(css.fontWeight).toBe('bold');
    });

    test('should convert italic to fontStyle', () => {
      const css = styleToCss({ italic: true });
      expect(css.fontStyle).toBe('italic');
    });

    test('should convert underline to textDecoration', () => {
      const css = styleToCss({ underline: true });
      expect(css.textDecoration).toBe('underline');
    });

    test('should convert strikethrough to textDecoration', () => {
      const css = styleToCss({ strikethrough: true });
      expect(css.textDecoration).toBe('line-through');
    });

    test('should combine underline and strikethrough', () => {
      const css = styleToCss({ underline: true, strikethrough: true });
      expect(css.textDecoration).toBe('underline line-through');
    });

    test('should convert dim to opacity', () => {
      const css = styleToCss({ dim: true });
      expect(css.opacity).toBe(0.7);
    });
  });

  describe('getColorName', () => {
    test('should return color name for standard colors', () => {
      expect(getColorName(31)).toBe('red');
      expect(getColorName(32)).toBe('green');
      expect(getColorName(33)).toBe('yellow');
      expect(getColorName(34)).toBe('blue');
    });

    test('should return color name for bright colors', () => {
      expect(getColorName(91)).toBe('brightRed');
      expect(getColorName(92)).toBe('brightGreen');
      expect(getColorName(93)).toBe('brightYellow');
      expect(getColorName(94)).toBe('brightBlue');
    });

    test('should return null for unknown codes', () => {
      expect(getColorName(0)).toBeNull();
      expect(getColorName(100)).toBeNull();
      expect(getColorName(999)).toBeNull();
    });
  });
});
