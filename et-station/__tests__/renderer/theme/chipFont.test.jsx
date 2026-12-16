/**
 * 任務 1.2:移除 `MuiChip` 的強制 monospace
 *
 * 改版前 theme 在 `MuiChip.styleOverrides.root` 寫死
 * `fontFamily: '"JetBrains Mono", "Fira Code", monospace'`,所有 Chip(含中文的
 * 「成功」「示範模式」「Files List」)都被推進等寬字。`design-system.md` §5.10 要求
 * chip 用 sans,只有 ext-pill / brand-tag / rule-path 這類技術標記才用 mono。
 *
 * 本檔驗證:
 *   1. theme 的 MuiChip root 覆寫不再指定 fontFamily
 *   2. Chip 預設渲染出來就是 sans(靠 MUI 自己的 `theme.typography.fontFamily`)
 *   3. 呼叫端加 `data-mono="true"` 才拿到 mono,且字體字串來自 token
 *   4. 字體字串只留在 `src/theme/tokens/typography.js`,theme 覆寫不再硬編
 */

import React from 'react';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import Chip from '@mui/material/Chip';
import { createAppTheme } from '../../../src/theme';
import { fontFamilyMono, fontFamilySans } from '../../../src/theme/tokens/typography';

const MODES = ['light', 'dark'];
const MONO_SELECTOR = '&[data-mono="true"]';

/** jsdom / cssstyle 會重排引號與空白,比對前統一格式 */
function normalizeFontStack(value) {
  return String(value || '')
    .replace(/["']/g, '')
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean)
    .join(', ');
}

function renderChip(mode, { label = '標籤', ...props } = {}) {
  render(
    <ThemeProvider theme={createAppTheme(mode)}>
      <Chip label={label} {...props} />
    </ThemeProvider>
  );
  // Chip 的 label 在子 span,font-family 由 root 繼承 → 取 root 比對
  return screen.getByText(label).closest('.MuiChip-root');
}

function chipRootOverride(mode) {
  return createAppTheme(mode).components.MuiChip.styleOverrides.root;
}

describe('MuiChip 不再強制 monospace(任務 1.2)', () => {
  describe('theme 覆寫', () => {
    test.each(MODES)('%s:root 覆寫沒有自己的 fontFamily', (mode) => {
      const root = chipRootOverride(mode);

      expect(root).toBeDefined();
      expect(root.fontFamily).toBeUndefined();
    });

    test.each(MODES)('%s:root 覆寫不含硬編字體名稱', (mode) => {
      const root = chipRootOverride(mode);
      // 唯一允許出現字體字串的地方是 data-mono opt-in,且值必須是 token 本身
      const withoutOptIn = { ...root };
      delete withoutOptIn[MONO_SELECTOR];

      expect(JSON.stringify(withoutOptIn)).not.toMatch(/JetBrains|Fira|monospace/i);
    });

    test.each(MODES)('%s:data-mono opt-in 的字體來自 token', (mode) => {
      expect(chipRootOverride(mode)[MONO_SELECTOR]).toEqual({ fontFamily: fontFamilyMono });
    });

    test.each(MODES)('%s:filled / outlined 變體也沒有塞字體', (mode) => {
      const { filled, outlined } = createAppTheme(mode).components.MuiChip.styleOverrides;

      expect(JSON.stringify({ filled, outlined })).not.toMatch(/fontFamily/);
    });
  });

  describe('渲染結果', () => {
    test.each(MODES)('%s:預設 Chip 用 sans', (mode) => {
      const chip = renderChip(mode);

      expect(normalizeFontStack(window.getComputedStyle(chip).fontFamily)).toBe(
        normalizeFontStack(fontFamilySans)
      );
    });

    // 中文標籤是這次改版真正要救的對象:JetBrains Mono 沒有中文字符
    test.each(MODES)('%s:中文標籤的 Chip 不會落到 mono', (mode) => {
      const chip = renderChip(mode, { label: '示範模式', size: 'small' });

      expect(chip).toBeInTheDocument();
      expect(normalizeFontStack(window.getComputedStyle(chip).fontFamily)).not.toMatch(
        /jetbrains|fira/
      );
    });

    const variantCases = MODES.flatMap((mode) =>
      ['filled', 'outlined'].map((variant) => [mode, variant])
    );

    test.each(variantCases)('%s / %s:data-mono="true" 才拿到 mono', (mode, variant) => {
      const chip = renderChip(mode, { variant, size: 'small', 'data-mono': 'true' });

      expect(normalizeFontStack(window.getComputedStyle(chip).fontFamily)).toBe(
        normalizeFontStack(fontFamilyMono)
      );
    });
  });

  describe('sx fontFamily 字串不是可用的 opt-in(選 data 屬性的理由)', () => {
    // MUI 的 sx `fontFamily` 會先查 theme.typography[值];本 theme 的
    // typography.monospace 是物件,所以 sx={{ fontFamily: 'monospace' }} 會解析成
    // 物件而靜默失效 —— 改版前那幾處「看起來有效」其實是靠 theme 的強制 mono。
    test.each(MODES)('%s:theme.typography.monospace 是物件,不是字體字串', (mode) => {
      const { typography } = createAppTheme(mode);

      expect(typeof typography.monospace).toBe('object');
      expect(typography.monospace.fontFamily).toBe(fontFamilyMono);
    });
  });
});
