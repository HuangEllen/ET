/**
 * R3 回歸點:contained 按鈕前景色
 *
 * Stage 1 / 任務 1.1 移除了 `MuiButton.contained` 的 `color: '#FFFFFF !important'`。
 * 前景色改由 palette[color].contrastText 提供,本檔驗證:
 *   1. theme 的 contained 覆寫不再自帶 color(也不再有硬編白色 / !important)
 *   2. 六個語意色在 light / dark 都有 contrastText token
 *   3. 實際渲染出來的 contained 按鈕文字色 = 該色的 contrastText
 *   4. disabled 態拿掉 `!important` 之後,覆寫仍然勝出(灰階文字色不變)
 */

import React from 'react';
import { render, screen } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import Button from '@mui/material/Button';
import { createAppTheme } from '../../../src/theme';

const MODES = ['light', 'dark'];
const BUTTON_COLORS = ['primary', 'secondary', 'success', 'error', 'warning', 'info'];

/** '#FFFFFF' -> 'rgb(255, 255, 255)',方便和 getComputedStyle 的回傳比對 */
function hexToRgbString(hex) {
  const value = hex.replace('#', '');
  const full =
    value.length === 3
      ? value
          .split('')
          .map((c) => c + c)
          .join('')
      : value;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgb(${r}, ${g}, ${b})`;
}

describe('MuiButton contained 前景色(R3)', () => {
  describe('theme 覆寫不再硬編前景色', () => {
    test.each(MODES)('%s:contained 覆寫沒有自己的 color', (mode) => {
      const contained = createAppTheme(mode).components.MuiButton.styleOverrides.contained;

      expect(contained).toBeDefined();
      expect(contained.color).toBeUndefined();
    });

    test.each(MODES)('%s:contained 覆寫不含硬編白色', (mode) => {
      const contained = createAppTheme(mode).components.MuiButton.styleOverrides.contained;

      expect(JSON.stringify(contained)).not.toMatch(/#FFFFFF/i);
    });

    test.each(MODES)('%s:contained 覆寫不含 !important', (mode) => {
      const contained = createAppTheme(mode).components.MuiButton.styleOverrides.contained;

      expect(JSON.stringify(contained)).not.toMatch(/!important/);
    });
  });

  describe('palette 提供 contrastText token', () => {
    test.each(MODES)('%s:六個語意色都有 contrastText', (mode) => {
      const { palette } = createAppTheme(mode);

      BUTTON_COLORS.forEach((color) => {
        expect(palette[color].contrastText).toBeTruthy();
      });
    });
  });

  describe('渲染結果', () => {
    const cases = MODES.flatMap((mode) => BUTTON_COLORS.map((color) => [mode, color]));

    test.each(cases)('%s / color=%s:文字色取自 contrastText', (mode, color) => {
      const theme = createAppTheme(mode);

      render(
        <ThemeProvider theme={theme}>
          <Button variant="contained" color={color}>
            執行
          </Button>
        </ThemeProvider>
      );

      const button = screen.getByRole('button', { name: '執行' });
      const expected = hexToRgbString(theme.palette[color].contrastText);

      expect(window.getComputedStyle(button).color).toBe(expected);
    });

    // disabled 的 `!important` 拿掉後,覆寫靠插入順序仍要蓋過 MUI 的 action.disabled
    test.each([
      ['light', 'rgba(0, 0, 0, 0.38)'],
      ['dark', 'rgba(255, 255, 255, 0.3)'],
    ])('%s:disabled 的灰階文字色維持覆寫值', (mode, expected) => {
      const theme = createAppTheme(mode);

      render(
        <ThemeProvider theme={theme}>
          <Button variant="contained" disabled>
            執行
          </Button>
        </ThemeProvider>
      );

      const button = screen.getByRole('button', { name: '執行' });

      expect(window.getComputedStyle(button).color).toBe(expected);
    });

    // 這支在移除 `!important` 前必紅:非白色的 contrastText 會被硬編白色壓掉
    test.each(MODES)('%s:換掉 contrastText,按鈕文字色跟著換', (mode) => {
      const theme = createTheme({
        palette: {
          mode,
          primary: { main: '#0052FF', contrastText: '#101010' },
        },
        components: createAppTheme(mode).components,
      });

      render(
        <ThemeProvider theme={theme}>
          <Button variant="contained" color="primary">
            執行
          </Button>
        </ThemeProvider>
      );

      const button = screen.getByRole('button', { name: '執行' });

      expect(window.getComputedStyle(button).color).toBe('rgb(16, 16, 16)');
    });
  });
});
