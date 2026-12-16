/**
 * 任務 1.4:MuiButton 的 hover 不做位移
 *
 * `design-system.md` §5.1 明確要求「按鈕不做 translateY(-1px) hover」,
 * v2 的 hover 一律靠底色 / 框線變化表達。本檔驗證:
 *   1. theme 的 MuiButton 覆寫裡不再有 transform / translateY
 *   2. root 的 transition 不再是 `all` —— 留著 `all`,任何一處補上 transform 就會再度位移,
 *      等於這次移除只是拿掉一行、沒有把決策固定住
 *   3. 三個變體渲染後,實際插進 document 的樣式文字裡沒有 translateY
 *   4. 位移拿掉後 hover 仍看得出來:contained 六個語意色的 hover 底色都還在,
 *      outlined / text 則靠 MUI 預設的 hover 底色(root 不覆寫 `&:hover` 就不會被取消)
 */

import React from 'react';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import Button from '@mui/material/Button';
import { createAppTheme } from '../../../src/theme';

const MODES = ['light', 'dark'];
const VARIANTS = ['contained', 'outlined', 'text'];
const BUTTON_COLORS = ['Primary', 'Secondary', 'Success', 'Error', 'Warning', 'Info'];

/**
 * 取目前插進 document 的所有樣式文字。
 *
 * emotion 在非 production 下是把規則以文字節點塞進 <style>(一個 tag 一條規則),
 * speedy 模式才走 `insertRule`(規則只存在 CSSOM、textContent 是空的)。
 * 兩邊都收,測試才不會因為執行環境切換而變成空跑。
 */
function getInsertedCss() {
  const fromText = Array.from(document.querySelectorAll('style'))
    .map((tag) => tag.textContent || '')
    .join('\n');

  const fromCssom = Array.from(document.styleSheets)
    .flatMap((sheet) => {
      try {
        return Array.from(sheet.cssRules || []);
      } catch {
        return [];
      }
    })
    .map((rule) => rule.cssText || '')
    .join('\n');

  return `${fromText}\n${fromCssom}`;
}

function renderButton(mode, variant) {
  render(
    <ThemeProvider theme={createAppTheme(mode)}>
      <Button variant={variant}>執行</Button>
    </ThemeProvider>
  );

  return screen.getByRole('button', { name: '執行' });
}

describe('MuiButton hover 不做位移(任務 1.4)', () => {
  describe('theme 覆寫', () => {
    test.each(MODES)('%s:MuiButton 覆寫不含 translateY', (mode) => {
      const overrides = createAppTheme(mode).components.MuiButton.styleOverrides;

      expect(JSON.stringify(overrides)).not.toMatch(/translateY/i);
    });

    test.each(MODES)('%s:MuiButton 覆寫不含任何 transform', (mode) => {
      const overrides = createAppTheme(mode).components.MuiButton.styleOverrides;

      // textTransform 是字形設定不是位移,先排掉再檢查
      const serialized = JSON.stringify(overrides).replace(/textTransform/g, '');

      expect(serialized).not.toMatch(/transform/i);
    });

    test.each(MODES)('%s:root 沒有留下空的 hover 覆寫', (mode) => {
      const { root } = createAppTheme(mode).components.MuiButton.styleOverrides;

      expect(root['&:hover']).toBeUndefined();
    });

    test.each(MODES)('%s:transition 收斂為實際會變的屬性,不是 all', (mode) => {
      const { root } = createAppTheme(mode).components.MuiButton.styleOverrides;

      expect(root.transition).toBeDefined();
      expect(root.transition).not.toMatch(/\ball\b/);
      expect(root.transition).not.toMatch(/transform/);
      expect(root.transition).toMatch(/background-color/);
      expect(root.transition).toMatch(/border-color/);
    });
  });

  describe('hover 改由底色承擔', () => {
    const cases = MODES.flatMap((mode) => BUTTON_COLORS.map((color) => [mode, color]));

    test.each(cases)('%s / contained%s:hover 仍有底色變化', (mode, color) => {
      const overrides = createAppTheme(mode).components.MuiButton.styleOverrides;
      const hover = overrides[`contained${color}`]['&:hover'];

      expect(hover).toBeDefined();
      // 底色或漸層任一種都算(light 的 primary 目前是漸層)
      expect(hover.backgroundColor || hover.background).toBeTruthy();
    });
  });

  describe('渲染結果', () => {
    const cases = MODES.flatMap((mode) => VARIANTS.map((variant) => [mode, variant]));

    test.each(cases)('%s / %s:插入的樣式沒有 translateY', (mode, variant) => {
      renderButton(mode, variant);
      const css = getInsertedCss();

      // 先確認真的抓到樣式,否則下面那條會變成空跑
      expect(css).toMatch(/min-width|padding/);
      expect(css).not.toMatch(/translateY/i);
    });
  });
});
