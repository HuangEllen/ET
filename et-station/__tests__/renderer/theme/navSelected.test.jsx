/**
 * 任務 1.5:移除 `MuiListItemButton` 的 `borderLeft: 3px solid`
 *
 * 改版前 theme 的 `MuiListItemButton['&.Mui-selected']` light / dark 各塞一條
 * `borderLeft: '3px solid #0052FF'` / `'3px solid #5E6AD2'`。
 * `design-system.md` §5.17 與 `gap-analysis.md` §3 的對照表都寫明 v2 的導覽 active 是
 * 「底 `--accent-soft` + accent 字(**無左側色條**)」,而且 `ListItemButton` 是
 * `box-sizing: border-box`,那 3px 邊框在切頁時會把整列往右推、看起來抖一下。
 *
 * 左色條拿掉之後選中態就只剩底色,所以同時把規範的另一半補上(accent 前景色),
 * 並把兩處硬編色改成取自 palette —— 否則 1.11 的 `data-accent` 上線後選中態會鎖死在藍色。
 *
 * 本檔驗證:
 *   1. 覆寫(含 `&.Mui-selected` 巢狀層)不再有任何 borderLeft / border-left
 *   2. 覆寫掃不到那兩顆硬編色,且 soft 底 / 前景色都解析成 palette 的值
 *   3. `theme.vars` 存在時改吃 CSS 變數(§3.1 切 CssVarsProvider 後不必再改一次)
 *   4. 實際渲染:選中的列 `border-left-width` 為 0,且選中 / 未選中的底色與文字色不同
 *      —— 這條是「拿掉色條後選中態仍然辨識得出來」的證明
 */

import React from 'react';
import { render, screen } from '@testing-library/react';
import { ThemeProvider, alpha } from '@mui/material/styles';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import { createAppTheme } from '../../../src/theme';

const MODES = ['light', 'dark'];
/** 改版前寫在選中態左色條上的兩顆硬編色,任何地方都不該再出現 */
const HARDCODED_ACCENTS = ['#0052FF', '#5E6AD2'];

/** '#003ACC' -> 'rgb(0, 58, 204)',方便和 getComputedStyle 的回傳比對 */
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

/**
 * 把物件攤平成字串以便掃字。
 * 不能只用 `JSON.stringify` —— 覆寫已改成 callback,函式會被 JSON 丟掉,
 * 字串躲在函式體裡就掃不到。
 */
function flattenForScan(node, seen = new WeakSet()) {
  if (typeof node === 'function') {
    return node.toString();
  }
  if (node && typeof node === 'object') {
    if (seen.has(node)) {
      return '';
    }
    seen.add(node);
    return Object.entries(node)
      .map(([key, value]) => `${key}:${flattenForScan(value, seen)}`)
      .join('|');
  }
  return node === undefined || node === null ? '' : String(node);
}

/** 覆寫已是 callback,要拿值得先給它一個 theme */
function resolveRoot(mode) {
  const theme = createAppTheme(mode);
  const override = theme.components.MuiListItemButton.styleOverrides.root;

  expect(typeof override).toBe('function');

  return override({ theme });
}

/** 選中態的期待值:soft 底取 primary.main 的半透明、前景取 light=dark 停點 / dark=light 停點 */
function expectedSelected(mode) {
  const { palette } = createAppTheme(mode);
  const isLight = mode === 'light';

  return {
    backgroundColor: alpha(palette.primary.main, isLight ? 0.08 : 0.12),
    color: palette.primary[isLight ? 'dark' : 'light'],
  };
}

function renderNav(mode) {
  render(
    <ThemeProvider theme={createAppTheme(mode)}>
      <List>
        <ListItemButton selected>
          <ListItemText primary="首頁" />
        </ListItemButton>
        <ListItemButton>
          <ListItemText primary="設定" />
        </ListItemButton>
      </List>
    </ThemeProvider>
  );

  return {
    selected: screen.getByText('首頁').closest('.MuiListItemButton-root'),
    idle: screen.getByText('設定').closest('.MuiListItemButton-root'),
  };
}

describe('導覽選中態不再有左色條(任務 1.5)', () => {
  describe('theme 覆寫', () => {
    test.each(MODES)('%s:覆寫不含任何 borderLeft', (mode) => {
      const overrides = createAppTheme(mode).components.MuiListItemButton.styleOverrides;

      expect(flattenForScan(overrides)).not.toMatch(/border-?left/i);
    });

    test.each(MODES)('%s:解析後的選中態沒有 borderLeft 這個 key', (mode) => {
      const selected = resolveRoot(mode)['&.Mui-selected'];

      expect(selected).toBeDefined();
      expect(selected.borderLeft).toBeUndefined();
    });

    test.each(MODES)('%s:覆寫掃不到左色條的兩顆硬編色', (mode) => {
      const scanned = flattenForScan(
        createAppTheme(mode).components.MuiListItemButton.styleOverrides
      );

      HARDCODED_ACCENTS.forEach((hex) => {
        expect(scanned).not.toMatch(new RegExp(hex, 'i'));
      });
    });

    test.each(MODES)('%s:transition 收斂為實際會變的屬性,不是 all', (mode) => {
      const { transition } = resolveRoot(mode);

      expect(transition).toBeDefined();
      expect(transition).not.toMatch(/\ball\b/);
      expect(transition).toMatch(/background-color/);
      expect(transition).toMatch(/\bcolor\b/);
    });
  });

  describe('色條換成 soft 底 + accent 字', () => {
    test.each(MODES)('%s:選中態 soft 底與前景色都取自 palette', (mode) => {
      const selected = resolveRoot(mode)['&.Mui-selected'];

      expect(selected).toMatchObject(expectedSelected(mode));
    });

    test.each(MODES)('%s:選中態 hover 的底色仍在(比常態更明顯)', (mode) => {
      const selected = resolveRoot(mode)['&.Mui-selected'];

      expect(selected['&:hover'].backgroundColor).toBeTruthy();
      expect(selected['&:hover'].backgroundColor).not.toBe(selected.backgroundColor);
    });

    // §3.1 已定案禁用 `color="primary"`(那是 accent-500 填色):
    // 前景必須是另一個停點,不能等於 main
    test.each(MODES)('%s:前景色不等於 primary.main', (mode) => {
      const { palette } = createAppTheme(mode);

      expect(resolveRoot(mode)['&.Mui-selected'].color).not.toBe(palette.primary.main);
    });

    // §3.1 之後會換 experimental_extendTheme + CssVarsProvider,theme 會多出 `vars`。
    // 這條保證同一行會自動改吃 CSS 變數,不必再編輯 theme
    test('theme.vars 存在時改吃 CSS 變數', () => {
      const override = createAppTheme('dark').components.MuiListItemButton.styleOverrides.root;
      const varsTheme = {
        vars: {
          palette: {
            primary: {
              mainChannel: '94 106 210',
              light: 'var(--mui-palette-primary-light)',
              dark: 'var(--mui-palette-primary-dark)',
            },
          },
        },
        palette: { primary: { main: '#5E6AD2', light: '#6872D9', dark: '#4A55B5' } },
      };

      const selected = override({ theme: varsTheme })['&.Mui-selected'];

      expect(selected.backgroundColor).toBe('rgba(94 106 210 / 0.12)');
      expect(selected.color).toBe('var(--mui-palette-primary-light)');
    });
  });

  describe('渲染結果', () => {
    test.each(MODES)('%s:選中的列沒有左邊框', (mode) => {
      const { selected } = renderNav(mode);
      const style = window.getComputedStyle(selected);

      // 先確認樣式真的套上了,否則下面兩條會變成空跑
      expect(selected).toHaveClass('Mui-selected');
      expect(style.borderRadius).toBe('8px');
      expect(style.borderLeftWidth === '' || style.borderLeftWidth === '0px').toBe(true);
      expect(style.borderLeftStyle === '' || style.borderLeftStyle === 'none').toBe(true);
    });

    test.each(MODES)('%s:選中 / 未選中的底色與文字色不同(辨識度沒消失)', (mode) => {
      const { selected, idle } = renderNav(mode);
      const expected = expectedSelected(mode);

      const selectedStyle = window.getComputedStyle(selected);
      const idleStyle = window.getComputedStyle(idle);

      expect(selectedStyle.backgroundColor).toBe(expected.backgroundColor);
      expect(selectedStyle.color).toBe(hexToRgbString(expected.color));
      expect(selectedStyle.backgroundColor).not.toBe(idleStyle.backgroundColor);
      expect(selectedStyle.color).not.toBe(idleStyle.color);
    });
  });
});
