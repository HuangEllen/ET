/**
 * 任務 1.3:移除 `MuiPaper` 的 `.MuiDialog-paper` 硬編特例
 *
 * 改版前 `MuiPaper.styleOverrides.root`(dark)裡塞了一條
 * `'&.MuiDialog-paper': { backgroundColor: '#1a1a2e' }`。這顆色碼不在任何 token 內、
 * 也和 palette 的任何一格都不吻合,而且是用「拉高特異性蓋掉自己上一行」的寫法。
 * 同一顆色碼在 `MuiMenu.styleOverrides.paper` 又出現第二次。
 *
 * 收斂方式不是單純刪掉 —— dark 的 `MuiPaper.root` 會給**每一個** Paper 套
 * `rgba(255,255,255,0.04)`,只刪特例會讓 Dialog 變成透光的(視覺回歸)。
 * 所以改成獨立的 `MuiDialog.paper` / `MuiMenu.paper` 覆寫,直接取
 * `palette.background.paper`,並用 `(theme.vars || theme)` 讓它在 §3.1
 * 切到 `CssVarsProvider` 之後不必再改一次。
 *
 * 本檔驗證:
 *   1. `MuiPaper.styleOverrides.root` 不再帶任何 Dialog 特例選擇器
 *   2. 整個 `theme.components`(含 callback 函式內容)掃不到那顆硬編色
 *   3. `MuiDialog.paper` / `MuiMenu.paper` 解析出 `palette.background.paper`,
 *      且 `theme.vars` 存在時優先取 vars(CSS 變數前瞻)
 *   4. 實際渲染的 `.MuiDialog-paper` / `.MuiMenu-paper` 計算背景 = `background.paper`,
 *      light / dark 都要對
 */

import React from 'react';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import { createAppTheme } from '../../../src/theme';

const MODES = ['light', 'dark'];
const DIALOG_SELECTOR = '&.MuiDialog-paper';
/** 改版前散在 MuiPaper / MuiMenu 兩處的硬編色,任何地方都不該再出現 */
const HARDCODED_SURFACE = '#1a1a2e';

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

/**
 * 把 components 攤平成字串以便掃色碼。
 * 不能用 `JSON.stringify` —— 覆寫已改成 callback,函式會被 JSON 直接丟掉,
 * 色碼躲在函式體裡就掃不到。這裡對函式取 `toString()` 一併納入。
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
function resolveSlot(mode, componentName, slot) {
  const theme = createAppTheme(mode);
  const override = theme.components[componentName].styleOverrides[slot];

  expect(typeof override).toBe('function');
  return override({ theme });
}

function renderDialog(mode) {
  render(
    <ThemeProvider theme={createAppTheme(mode)}>
      <Dialog open transitionDuration={0}>
        <DialogTitle>確認刪除</DialogTitle>
      </Dialog>
    </ThemeProvider>
  );
  return screen.getByText('確認刪除').closest('.MuiDialog-paper');
}

function renderMenu(mode) {
  render(
    <ThemeProvider theme={createAppTheme(mode)}>
      <Menu open anchorEl={document.body} transitionDuration={0}>
        <MenuItem>複製路徑</MenuItem>
      </Menu>
    </ThemeProvider>
  );
  return screen.getByText('複製路徑').closest('.MuiMenu-paper');
}

describe('Dialog / Menu 表面色改讀 palette token(任務 1.3)', () => {
  describe('MuiPaper 不再自帶 Dialog 特例', () => {
    test.each(MODES)('%s:root 覆寫沒有 .MuiDialog-paper 這個 key', (mode) => {
      const root = createAppTheme(mode).components.MuiPaper.styleOverrides.root;

      expect(root).toBeDefined();
      expect(root[DIALOG_SELECTOR]).toBeUndefined();
    });

    test.each(MODES)('%s:root 覆寫沒有任何 MuiDialog 相關選擇器', (mode) => {
      const root = createAppTheme(mode).components.MuiPaper.styleOverrides.root;

      expect(Object.keys(root).filter((key) => key.includes('MuiDialog'))).toEqual([]);
    });

    // 特例是拿掉了,但通用表面設定要留著,確認不是整塊被誤刪
    test.each(MODES)('%s:root 覆寫仍保留通用表面設定', (mode) => {
      const root = createAppTheme(mode).components.MuiPaper.styleOverrides.root;

      expect(root.borderRadius).toBe(12);
    });
  });

  describe('theme.components 掃不到硬編色', () => {
    test.each(MODES)('%s:整份 components(含 callback 函式體)都沒有那顆色碼', (mode) => {
      const scanned = flattenForScan(createAppTheme(mode).components);

      expect(scanned).not.toMatch(new RegExp(HARDCODED_SURFACE, 'i'));
    });

    // callback 形式本身就是「值來自 theme 而不是字面值」的證據
    test.each(MODES)('%s:MuiDialog / MuiMenu 的 paper 覆寫都是 callback', (mode) => {
      const { MuiDialog, MuiMenu } = createAppTheme(mode).components;

      expect(typeof MuiDialog.styleOverrides.paper).toBe('function');
      expect(typeof MuiMenu.styleOverrides.paper).toBe('function');
    });
  });

  describe('覆寫解析結果取 palette token', () => {
    const slotCases = MODES.flatMap((mode) =>
      ['MuiDialog', 'MuiMenu'].map((componentName) => [mode, componentName])
    );

    test.each(slotCases)('%s / %s:paper 背景取 palette.background.paper', (mode, componentName) => {
      const { palette } = createAppTheme(mode);

      expect(resolveSlot(mode, componentName, 'paper')).toEqual({
        backgroundColor: palette.background.paper,
        backgroundImage: 'none',
      });
    });

    // §3.1 已定案選項 B:之後換 experimental_extendTheme + CssVarsProvider 時
    // theme 會多出 `vars`,這條保證同一行會自動改吃 CSS 變數,不必再編輯 theme
    test.each(['MuiDialog', 'MuiMenu'])('%s:theme.vars 存在時優先取 CSS 變數', (componentName) => {
      const override = createAppTheme('dark').components[componentName].styleOverrides.paper;
      const varsTheme = {
        vars: { palette: { background: { paper: 'var(--mui-palette-background-paper)' } } },
        palette: { background: { paper: '#0a0a0c' } },
      };

      expect(override({ theme: varsTheme }).backgroundColor).toBe(
        'var(--mui-palette-background-paper)'
      );
    });
  });

  describe('渲染結果', () => {
    test.each(MODES)('%s:Dialog 的 paper 計算背景 = background.paper', (mode) => {
      const theme = createAppTheme(mode);
      const paper = renderDialog(mode);

      expect(paper).toBeInTheDocument();
      expect(window.getComputedStyle(paper).backgroundColor).toBe(
        hexToRgbString(theme.palette.background.paper)
      );
    });

    // 「只刪特例不補 MuiDialog」的回歸就長這樣:dark 的 MuiPaper.root 會讓
    // Dialog 吃到 rgba(255,255,255,0.04),半透明底疊在 backdrop 上會透光
    test('dark:Dialog 的 paper 不吃 MuiPaper 的半透明底', () => {
      const paper = renderDialog('dark');

      expect(window.getComputedStyle(paper).backgroundColor).not.toMatch(/rgba/);
    });

    test.each(MODES)('%s:Menu 的 paper 計算背景 = background.paper', (mode) => {
      const theme = createAppTheme(mode);
      const paper = renderMenu(mode);

      expect(paper).toBeInTheDocument();
      expect(window.getComputedStyle(paper).backgroundColor).toBe(
        hexToRgbString(theme.palette.background.paper)
      );
    });
  });
});
