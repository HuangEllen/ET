/**
 * Terminal 色彩 Token (Stage 4 / design-system.md §5.16)
 *
 * Terminal 是全站唯一不隨 light / dark 主題切換的區塊，
 * 刻意維持 VS Code 深色風格。
 */

export const terminalColors = {
  // 基礎表面
  background: '#1E1E1E',
  foreground: '#D4D4D4',
  toolbarBackground: '#252526',
  toolbarBorder: 'rgba(255, 255, 255, 0.06)',

  // 行類型色彩 (單一真值)
  lineTypes: {
    stdout: '#D4D4D4',
    stderr: '#F48771',
    info: '#4FC1FF',
  },

  // 輔助元素
  time: 'rgba(255, 255, 255, 0.35)',
  empty: 'rgba(255, 255, 255, 0.3)',
  btnHover: 'rgba(255, 255, 255, 0.08)',
  lineHover: 'rgba(255, 255, 255, 0.04)',

  // ANSI 標準色 (30-37)
  ansi: {
    30: '#000000', // Black
    31: '#F48771', // Red
    32: '#4EC9B0', // Green
    33: '#CE9178', // Yellow
    34: '#4FC1FF', // Blue
    35: '#C586C0', // Magenta
    36: '#9CDCFE', // Cyan
    37: '#D4D4D4', // White
  },

  // ANSI 高亮色 (90-97)
  ansiBright: {
    90: '#808080', // Bright Black (Gray)
    91: '#F48771', // Bright Red
    92: '#4EC9B0', // Bright Green
    93: '#DCDCAA', // Bright Yellow
    94: '#4FC1FF', // Bright Blue
    95: '#C586C0', // Bright Magenta
    96: '#9CDCFE', // Bright Cyan
    97: '#FFFFFF', // Bright White
  },

  // ANSI 背景色 (40-47)
  ansiBg: {
    40: '#000000',
    41: '#F48771',
    42: '#4EC9B0',
    43: '#CE9178',
    44: '#4FC1FF',
    45: '#C586C0',
    46: '#9CDCFE',
    47: '#D4D4D4',
  },
};

export default terminalColors;
