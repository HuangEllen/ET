/**
 * 任務 1.8:補 `--text-tertiary` 與 `--border-strong` 兩級新 token
 *
 * v1 的 palette 在**結構上**少了兩級 —— 文字只有 primary / secondary、
 * 框線只有單一 `divider`,正是 `gap-analysis.md` §3 對照表點名的
 * 「缺 tertiary 級」/「缺 strong 級」。1.8 把這兩級補上:
 *
 * | token             | light     | dark      | 用途                       |
 * |-------------------|-----------|-----------|----------------------------|
 * | `--text-tertiary` | `#7E909B` | `#647782` | 表頭、時間戳、placeholder  |
 * | `--border-strong` | `#B9C5CC` | `#3A4F5C` | hover 框線、checkbox 未選框 |
 *
 * 本檔驗證:
 *   1. 色值只住在 `tokens/semantic.js`,值與 `design-system.md` §2.1 一字不差
 *      (17.7 會 grep `#[0-9A-Fa-f]{3,6}`,只允許 `src/theme/tokens/` 命中)
 *   2. theme 側位置到位:`palette.text.tertiary` 與 `palette.dividerStrong`,
 *      且沒有壓掉 MUI 既有的 `text.disabled` / `text.icon` / `divider`
 *   3. 以規範用名落地成 CSS 自訂屬性(`MuiCssBaseline` 的 `:root`),
 *      light / dark 各自正確、切模式會換值
 *   4. 真的有消費端:輸入框 hover 框線改吃 `--border-strong`,
 *      且是 callback + `(theme.vars || theme)` 的前瞻寫法(§3.1)
 *   5. 原本手算的 hover 色字面值已從 theme 消失
 */

import React from 'react';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import TextField from '@mui/material/TextField';
import { createAppTheme } from '../../../src/theme';
import {
  getSemanticColors,
  getSemanticCssVars,
  semanticColors,
  semanticCssVarNames,
} from '../../../src/theme/tokens/semantic';

const MODES = ['light', 'dark'];

/** `design-system.md` §2.1 的權威值,測試裡獨立寫一份當對照,不從 source 反推 */
const SPEC = {
  light: { '--text-tertiary': '#7E909B', '--border-strong': '#B9C5CC' },
  dark: { '--text-tertiary': '#647782', '--border-strong': '#3A4F5C' },
};

/** 改版前手算的 hover 框線色,兩處都該被 token 取代 */
const RETIRED_HOVER_BORDERS = ['#CBD5E1', 'rgba(255,255,255,0.16)'];

const INPUT_OVERRIDES = ['MuiTextField', 'MuiOutlinedInput'];

/**
 * 把 components 攤平成字串以便掃字面值。
 * 覆寫有 callback 形式,`JSON.stringify` 會把函式整個丟掉,所以函式取 `toString()`。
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
function resolveRoot(mode, componentName) {
  const theme = createAppTheme(mode);
  const override = theme.components[componentName].styleOverrides.root;

  expect(typeof override).toBe('function');
  return override({ theme });
}

/** `MuiTextField` 的 hover 框線藏在巢狀的 `& .MuiOutlinedInput-root` 底下 */
function hoverBorderColor(mode, componentName) {
  const root = resolveRoot(mode, componentName);
  const scope = componentName === 'MuiTextField' ? root['& .MuiOutlinedInput-root'] : root;

  return scope['&:hover fieldset'].borderColor;
}

/** 掛 CssBaseline 才會產生 `:root` 區塊,這裡連同一個真實輸入框一起渲染 */
function renderWithBaseline(mode) {
  render(
    <ThemeProvider theme={createAppTheme(mode)}>
      <CssBaseline />
      <TextField label="來源資料夾" />
    </ThemeProvider>
  );
}

/**
 * 從 document 的樣式表裡撈出 `:root` 區塊的某個變數值。
 *
 * 走 `sheet.cssRules` 而不是 `style.textContent` —— emotion 的 `<Global>`
 * 是用 CSSOM 的 `insertRule()` 塞規則的,`<style>` 節點的 `textContent` 是空字串,
 * 只有 `sheet.cssRules` 拿得到內容。
 * 也不用 `getComputedStyle(document.documentElement)`:jsdom 不解析 CSS 自訂屬性的層疊。
 */
function readRootVar(cssVarName) {
  const css = Array.from(document.querySelectorAll('style'))
    .flatMap((node) => (node.sheet ? Array.from(node.sheet.cssRules) : []))
    .filter((rule) => rule.selectorText === ':root')
    .map((rule) => rule.cssText)
    .join('\n');
  const match = new RegExp(`${cssVarName}\\s*:\\s*([^;}]+)`).exec(css);

  return match ? match[1].trim() : undefined;
}

describe('語意色第三級文字 / 強框線 token(任務 1.8)', () => {
  describe('色值只住在 tokens/semantic.js', () => {
    test.each(MODES)('%s:值與 design-system.md §2.1 一致', (mode) => {
      const colors = getSemanticColors(mode);

      expect(colors.textTertiary).toBe(SPEC[mode]['--text-tertiary']);
      expect(colors.borderStrong).toBe(SPEC[mode]['--border-strong']);
    });

    test('兩個模式的值不同,不是複製貼上', () => {
      expect(semanticColors.light).not.toEqual(semanticColors.dark);
    });

    // 規範用名是純 CSS 消費端的唯一入口,拼錯就是靜默失效
    test('CSS 變數名稱用規範用名', () => {
      expect(semanticCssVarNames).toEqual({
        textTertiary: '--text-tertiary',
        borderStrong: '--border-strong',
      });
    });

    // 未知模式退回 light,和 createAppTheme 的 `mode === 'dark' ? dark : light` 一致
    test.each([undefined, 'system', ''])('未知模式 %p 退回 light', (mode) => {
      expect(getSemanticColors(mode)).toEqual(semanticColors.light);
    });
  });

  describe('theme.palette 位置', () => {
    test.each(MODES)('%s:文字色補上第三級 text.tertiary', (mode) => {
      const { palette } = createAppTheme(mode);

      expect(palette.text.tertiary).toBe(SPEC[mode]['--text-tertiary']);
    });

    test.each(MODES)('%s:框線色補上 dividerStrong', (mode) => {
      const { palette } = createAppTheme(mode);

      expect(palette.dividerStrong).toBe(SPEC[mode]['--border-strong']);
    });

    // 往 palette.text 塞新 key 是靠 createPalette 的 deepmerge,
    // 這條保證它沒把 MUI 自己的預設值擠掉。
    // `text.icon` 只有 dark 預設有(MUI 的 light 預設沒這一格),所以不列入通用檢查。
    test.each(MODES)('%s:既有文字級距與 divider 沒被動到', (mode) => {
      const { palette } = createAppTheme(mode);

      expect(palette.text.primary).toBeDefined();
      expect(palette.text.secondary).toBeDefined();
      expect(palette.text.disabled).toBeDefined();
      expect(palette.divider).toBeDefined();
      expect(palette.divider).not.toBe(palette.dividerStrong);
    });

    test('dark:MUI 預設的 text.icon 仍在', () => {
      expect(createAppTheme('dark').palette.text.icon).toBeDefined();
    });

    // strong 是「比 border 深一階」,不是另一種顏色 —— 兩級都存在才有層次
    test.each(MODES)('%s:三級文字色互不相同', (mode) => {
      const { text } = createAppTheme(mode).palette;

      expect(new Set([text.primary, text.secondary, text.tertiary]).size).toBe(3);
    });
  });

  describe('落地成 CSS 自訂屬性', () => {
    // `:root` 是共用區塊,任務 1.9 起同一個區塊還帶 §2.1 的 `--font-sans` /
    // `--font-mono`(見 typographyScale.test.jsx),所以這裡用 toMatchObject 而不是
    // toEqual —— 改成精確相等的話,每次有新 token 落地就會誤報成 1.8 的回歸。
    test.each(MODES)('%s:MuiCssBaseline 帶 :root 區塊', (mode) => {
      const { MuiCssBaseline } = createAppTheme(mode).components;

      expect(MuiCssBaseline.styleOverrides[':root']).toMatchObject(SPEC[mode]);
    });

    // 但「1.8 只該有這兩個語意色變數」這條原意要留住:限定在色彩類的變數名上做精確比對,
    // 免得日後有人偷偷多塞一顆沒進 tokens/semantic.js 的顏色
    test.each(MODES)('%s:色彩類變數就只有 1.8 的兩個', (mode) => {
      const root = createAppTheme(mode).components.MuiCssBaseline.styleOverrides[':root'];
      const colorVars = Object.fromEntries(
        Object.entries(root).filter(([name]) => !name.startsWith('--font-'))
      );

      expect(colorVars).toEqual(SPEC[mode]);
    });

    test.each(MODES)('%s:getSemanticCssVars 輸出可直接當 style 物件', (mode) => {
      expect(getSemanticCssVars(mode)).toEqual(SPEC[mode]);
    });

    test.each(MODES)('%s:渲染後 :root 解得到兩個變數', (mode) => {
      renderWithBaseline(mode);

      expect(readRootVar('--text-tertiary')).toBe(SPEC[mode]['--text-tertiary']);
      expect(readRootVar('--border-strong')).toBe(SPEC[mode]['--border-strong']);
    });
  });

  describe('hover 框線消費 --border-strong', () => {
    const cases = MODES.flatMap((mode) => INPUT_OVERRIDES.map((name) => [mode, name]));

    test.each(cases)('%s / %s:hover 框線取 palette.dividerStrong', (mode, componentName) => {
      expect(hoverBorderColor(mode, componentName)).toBe(SPEC[mode]['--border-strong']);
    });

    // §3.1 已定案選項 B:換 CssVarsProvider 後 theme 會多出 `vars`,
    // 這條保證同一行自動改吃 CSS 變數,不必再編輯 theme
    test.each(INPUT_OVERRIDES)('%s:theme.vars 存在時優先取 CSS 變數', (componentName) => {
      const override = createAppTheme('dark').components[componentName].styleOverrides.root;
      const varsTheme = {
        vars: { palette: { dividerStrong: 'var(--mui-palette-dividerStrong)' } },
        palette: { dividerStrong: '#3A4F5C' },
      };
      const root = override({ theme: varsTheme });
      const scope = componentName === 'MuiTextField' ? root['& .MuiOutlinedInput-root'] : root;

      expect(scope['&:hover fieldset'].borderColor).toBe('var(--mui-palette-dividerStrong)');
    });

    test.each(MODES)('%s:theme 已掃不到手算的 hover 框線色', (mode) => {
      const scanned = flattenForScan(createAppTheme(mode).components);

      RETIRED_HOVER_BORDERS.forEach((color) => {
        expect(scanned).not.toContain(color);
      });
    });

    // 覆寫改成 callback 之後最容易壞的是「整個 root 沒套上」,渲染一次確認還在
    test.each(MODES)('%s:TextField 仍渲染得出 outlined 框線', (mode) => {
      renderWithBaseline(mode);

      const input = screen.getByLabelText('來源資料夾');
      const outline = input.closest('.MuiOutlinedInput-root');

      expect(outline).toBeInTheDocument();
      expect(outline.querySelector('fieldset')).toBeInTheDocument();
    });
  });
});
