/**
 * 任務 1.11:accent 覆寫區塊**一律**寫成 `:root[data-accent="x"]`
 *
 * ─── 這支測試在防什麼 ───
 *
 * `gap-analysis.md` R11:裸的 `[data-accent="flare"]` 與 MUI 色彩模式產生的
 * `[data-theme="dark"]` 特異性完全相同,兩個屬性又掛在同一個根節點上 ——
 * 誰贏只能由 emotion 的 runtime 插入順序決定,而順序不保證。
 *
 * 症狀是「**light 切 accent 正常、dark 有時沒反應**」,重整後行為還可能不同,
 * 沒有任何錯誤訊息。這種 bug 靠人工驗收抓不到(要恰好重整到壞的那次),
 * 所以 1.11 的做法是:選擇器只能從 `accentSelector()` 一個函式生出來,
 * 再由本檔的**回歸守門**確認沒有任何一條裸寫漏出去。
 *
 * ─── 驗證範圍 ───
 *   1. 10 個選擇器字面上就是 `:root[data-accent="<id>"]`
 *   2. **R11 守門**:任何帶 `[data-accent` 的選擇器都必須有 `:root` 錨點
 *      (API 產出與渲染後的 CSSOM 兩邊都掃)
 *   3. 每個區塊都帶 `--mui-palette-primary-main` / `-mainChannel` / `--accent-fg`
 *   4. `mainChannel` 是**空格分隔** RGB,且數值與自己的 `main` hex 相符
 *   5. `--accent-fg` light 取 600 / dark 取 300(§2.4 明暗取用規則)
 *   6. 60 個 hex 全部對得上 `design-system.md` §2.4
 *   7. `:root:not([data-accent])` 預設區塊存在且帶 `ufo` 的值
 *
 * ─── 兩個刻意的做法 ───
 *
 * **§2.4 的色表在本檔獨立再抄一份**(下方 `SPEC`),不從 `tokens/accents.js` import。
 * 與 1.8 的 `semanticTokens.test.jsx` 同一個約定:從 source 反推等於「拿它自己驗它自己」,
 * 表格抄錯時測試會跟著錯得一模一樣。
 *
 * **讀 CSS 走 `sheet.cssRules` 而不是 `style.textContent`**:emotion 的全域樣式是
 * 經 CSSOM 塞進去的,`<style>` 節點的 `textContent` 可能是空字串。也不用
 * `getComputedStyle()` —— jsdom 不解析 CSS 自訂屬性的層疊。同 1.8 的做法。
 */

import React from 'react';
import { render } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import { createAppTheme } from '../../../src/theme';
import {
  DEFAULT_ACCENT_ID,
  accentIds,
  accentSelector,
  defaultAccentSelector,
  getAccentCssBlocks,
  getAccentCssVars,
  getAccentOverrides,
  hexToRgbChannel,
} from '../../../src/theme/tokens/accents';

const MODES = ['light', 'dark'];

/**
 * `design-system.md` §2.4 的權威色表,**獨立轉錄**。
 * 欄位順序照規範表格(500 / 600 / 700 / 300 / 100 / 50)寫,方便逐欄對照原文。
 */
const SPEC = {
  // 通用組(soft 14%)
  indigo: {
    500: '#6366F1',
    600: '#4F46E5',
    700: '#4338CA',
    300: '#A5B4FC',
    100: '#E0E7FF',
    50: '#EEF2FF',
  },
  teal: {
    500: '#06B6D4',
    600: '#0891B2',
    700: '#0E7490',
    300: '#67E8F9',
    100: '#CFFAFE',
    50: '#ECFEFF',
  },
  emerald: {
    500: '#10B981',
    600: '#059669',
    700: '#047857',
    300: '#6EE7B7',
    100: '#D1FAE5',
    50: '#ECFDF5',
  },
  rose: {
    500: '#F43F5E',
    600: '#E11D48',
    700: '#BE123C',
    300: '#FDA4AF',
    100: '#FFE4E6',
    50: '#FFF1F2',
  },
  amber: {
    500: '#F59E0B',
    600: '#D97706',
    700: '#B45309',
    300: '#FCD34D',
    100: '#FEF3C7',
    50: '#FFFBEB',
  },
  // ET 專屬組(soft 15%,signal 16%)—— ufo 是品牌預設色
  ufo: {
    500: '#1CC8E6',
    600: '#0FA6C6',
    700: '#0D7F99',
    300: '#5FE0F4',
    100: '#C2F2FC',
    50: '#E6FAFE',
  },
  plasma: {
    500: '#1FCB86',
    600: '#14A86C',
    700: '#108056',
    300: '#5FE5AD',
    100: '#C2F4DF',
    50: '#E6FBF2',
  },
  ion: {
    500: '#5279EC',
    600: '#3B61D4',
    700: '#2E4DAB',
    300: '#9BB6F7',
    100: '#DAE4FD',
    50: '#EEF3FE',
  },
  signal: {
    500: '#F0A91E',
    600: '#D08A0F',
    700: '#A2690C',
    300: '#F7CE66',
    100: '#FCEABF',
    50: '#FEF6E8',
  },
  flare: {
    500: '#EC3C5E',
    600: '#D32249',
    700: '#A91A3A',
    300: '#F58BA0',
    100: '#FCD1DA',
    50: '#FEECEF',
  },
};

/** §2.4:通用組 14%、ET 組 15%、`signal` 16% */
const SPEC_SOFT_PERCENT = {
  indigo: 14,
  teal: 14,
  emerald: 14,
  rose: 14,
  amber: 14,
  ufo: 15,
  plasma: 15,
  ion: 15,
  signal: 16,
  flare: 15,
};

/** §2.4「明暗取用規則」:light 文字/圖示走 600、dark 走 300 */
const SPEC_FG_STOP = { light: 600, dark: 300 };

/** 一個 accent 區塊必須到齊的 10 個宣告 */
const REQUIRED_VARS = [
  '--accent-50',
  '--accent-100',
  '--accent-300',
  '--accent-500',
  '--accent-600',
  '--accent-700',
  '--accent-soft',
  '--accent-fg',
  '--mui-palette-primary-main',
  '--mui-palette-primary-mainChannel',
];

const SPEC_IDS = Object.keys(SPEC);

/**
 * **R11 守門的核心判斷。**
 *
 * 把兩種合法形狀從選擇器裡消掉,如果還剩 `[data-accent`,就是有人裸寫了。
 * 用「消去法」而不是「比對白名單」:白名單只擋得住 10 個已知 id,
 * 消去法連 `.foo[data-accent="x"]`、`[data-accent="x"] .bar` 這種複合寫法也擋得住。
 */
function hasBareAccentSelector(selector) {
  const stripped = selector
    .replace(/:root:not\(\[data-accent\]\)/g, '')
    .replace(/:root\[data-accent="[^"]*"\]/g, '');

  return stripped.includes('[data-accent');
}

/** hex → RGB 三元組,測試自己算一份,不借 source 的 `hexToRgbChannel` */
function hexToRgbTriple(hex) {
  const raw = hex.replace(/^#/, '');

  return [0, 2, 4].map((offset) => parseInt(raw.slice(offset, offset + 2), 16));
}

/** 掛 CssBaseline 才會產生全域區塊 */
function renderWithBaseline(mode) {
  render(
    <ThemeProvider theme={createAppTheme(mode)}>
      <CssBaseline />
    </ThemeProvider>
  );
}

/** document 內所有帶 `data-accent` 的 CSS 規則 */
function accentRules() {
  return Array.from(document.querySelectorAll('style'))
    .flatMap((node) => (node.sheet ? Array.from(node.sheet.cssRules) : []))
    .filter(
      (rule) => typeof rule.selectorText === 'string' && rule.selectorText.includes('data-accent')
    );
}

/**
 * 從 `cssText` 撈出所有 CSS 自訂屬性。
 *
 * 值用 `[^;}]+` 收尾而不是逗號:`--accent-soft` 的值是
 * `color-mix(in oklch, var(--accent-500) 15%, transparent)`,裡面本來就有逗號。
 */
function readVars(cssText) {
  const vars = {};
  const pattern = /(--[\w-]+)\s*:\s*([^;}]+)/g;
  let match = pattern.exec(cssText);

  while (match !== null) {
    vars[match[1]] = match[2].trim();
    match = pattern.exec(cssText);
  }

  return vars;
}

/** 渲染後的 accent 區塊,形狀與 `getAccentCssBlocks()` 相同 */
function renderedAccentBlocks() {
  return accentRules().reduce((blocks, rule) => {
    blocks[rule.selectorText] = readVars(rule.cssText);
    return blocks;
  }, {});
}

describe('accent token 與 :root[data-accent] 覆寫區塊(任務 1.11)', () => {
  describe('選擇器形狀 —— R11 回歸守門', () => {
    test.each(SPEC_IDS)('%s:accentSelector 產出 :root[data-accent="…"]', (id) => {
      expect(accentSelector(id)).toBe(`:root[data-accent="${id}"]`);
    });

    test('getAccentOverrides 的 key 就是 10 個 accent 選擇器,一個不多一個不少', () => {
      const expected = SPEC_IDS.map((id) => `:root[data-accent="${id}"]`);

      expect(Object.keys(getAccentOverrides('light')).sort()).toEqual(expected.sort());
    });

    // 這條是本任務的心臟:只要有人在任何地方漏寫 `:root`,這裡就紅
    test.each(MODES)('%s:API 產出的選擇器沒有一條是裸的 [data-accent]', (mode) => {
      const offenders = Object.keys(getAccentCssBlocks(mode)).filter(hasBareAccentSelector);

      expect(offenders).toEqual([]);
    });

    test.each(MODES)('%s:渲染後 document 裡也沒有裸的 [data-accent]', (mode) => {
      renderWithBaseline(mode);

      const offenders = accentRules()
        .map((rule) => rule.selectorText)
        .filter(hasBareAccentSelector);

      expect(offenders).toEqual([]);
    });

    // 守門函式自己也要驗,不然它永遠回 false 也會「全綠」
    test.each([
      '[data-accent="flare"]',
      'html [data-accent="ufo"]',
      '.app [data-accent="ion"] .nav-item',
    ])('守門函式抓得到裸寫:%s', (selector) => {
      expect(hasBareAccentSelector(selector)).toBe(true);
    });

    test.each([':root[data-accent="flare"]', ':root:not([data-accent])'])(
      '守門函式不誤判合法寫法:%s',
      (selector) => {
        expect(hasBareAccentSelector(selector)).toBe(false);
      }
    );

    // 未列入 accentIds 的 id 也必須帶前綴 —— 前綴是函式的一部分,不是資料的一部分
    test('任意 id 都會帶上 :root 前綴', () => {
      expect(accentSelector('未來新增的色')).toBe(':root[data-accent="未來新增的色"]');
    });

    test('10 組 id 與 §2.4 兩張表一致', () => {
      expect(accentIds).toEqual(SPEC_IDS);
    });
  });

  describe('每個區塊的宣告完整度', () => {
    const cases = MODES.flatMap((mode) => SPEC_IDS.map((id) => [mode, id]));

    test.each(cases)('%s / %s:10 個宣告到齊', (mode, id) => {
      const vars = getAccentCssVars(id, mode);

      expect(Object.keys(vars).sort()).toEqual([...REQUIRED_VARS].sort());
    });

    // §3.1 實測:17 個 MUI 元件走 `theme.vars ? rgba(mainChannel / a) : alpha(main)`,
    // 漏掉 mainChannel 會讓半透明狀態停在種子色,切 accent 只換一半
    test.each(cases)('%s / %s:MUI 橋接與前景色都在', (mode, id) => {
      const vars = getAccentCssVars(id, mode);

      expect(vars['--mui-palette-primary-main']).toBeDefined();
      expect(vars['--mui-palette-primary-mainChannel']).toBeDefined();
      expect(vars['--accent-fg']).toBeDefined();
    });
  });

  describe('色值與 §2.4 一致', () => {
    const cases = MODES.flatMap((mode) => SPEC_IDS.map((id) => [mode, id]));

    test.each(cases)('%s / %s:6 個停點對得上規範', (mode, id) => {
      const vars = getAccentCssVars(id, mode);

      Object.entries(SPEC[id]).forEach(([stop, hex]) => {
        expect(vars[`--accent-${stop}`]).toBe(hex);
      });
    });

    test.each(SPEC_IDS)('%s:primary.main 取 500 停點', (id) => {
      expect(getAccentCssVars(id, 'light')['--mui-palette-primary-main']).toBe(SPEC[id][500]);
    });

    test.each(SPEC_IDS)('%s:6 個停點互不相同,不是複製貼上', (id) => {
      expect(new Set(Object.values(SPEC[id])).size).toBe(6);
    });
  });

  describe('mainChannel 是空格分隔 RGB', () => {
    // 逗號分隔在 `rgba(var(--x) / a)` 這個現代語法裡無效,會整條宣告失效
    test.each(SPEC_IDS)('%s:格式為三個空格分隔的整數', (id) => {
      const channel = getAccentCssVars(id, 'light')['--mui-palette-primary-mainChannel'];

      expect(channel).toMatch(/^\d{1,3} \d{1,3} \d{1,3}$/);
      expect(channel).not.toContain(',');
    });

    test.each(SPEC_IDS)('%s:數值與自己的 main hex 相符', (id) => {
      const vars = getAccentCssVars(id, 'light');
      const channel = vars['--mui-palette-primary-mainChannel'].split(' ').map(Number);

      expect(channel).toEqual(hexToRgbTriple(vars['--mui-palette-primary-main']));
    });

    describe('hexToRgbChannel', () => {
      // §3.1 範例:flare 的 #EC3C5E → 236 60 94
      test('6 碼 hex', () => {
        expect(hexToRgbChannel('#EC3C5E')).toBe('236 60 94');
      });

      test('3 碼縮寫展開', () => {
        expect(hexToRgbChannel('#ABC')).toBe('170 187 204');
      });

      test('可省略 #、大小寫皆可', () => {
        expect(hexToRgbChannel('ec3c5e')).toBe('236 60 94');
      });

      test.each(['#12', '#GGGGGG', 'not-a-color'])('非法值 %p 直接 throw', (value) => {
        expect(() => hexToRgbChannel(value)).toThrow();
      });
    });
  });

  describe('--accent-fg 的明暗分工(§2.4)', () => {
    test.each(SPEC_IDS)('%s:light 取 600 停點', (id) => {
      expect(getAccentCssVars(id, 'light')['--accent-fg']).toBe(SPEC[id][SPEC_FG_STOP.light]);
    });

    test.each(SPEC_IDS)('%s:dark 取 300 停點', (id) => {
      expect(getAccentCssVars(id, 'dark')['--accent-fg']).toBe(SPEC[id][SPEC_FG_STOP.dark]);
    });

    // 填色(按鈕底 / 進度條 / focus ring)兩個模式都是 500,不隨模式走 ——
    // 前景與填色分家正是 §3.1 禁用 `color="primary"` 取前景色的理由
    test.each(SPEC_IDS)('%s:填色的 500 不隨模式改變', (id) => {
      expect(getAccentCssVars(id, 'light')['--accent-500']).toBe(
        getAccentCssVars(id, 'dark')['--accent-500']
      );
    });

    test.each(SPEC_IDS)('%s:前景色兩個模式不同值', (id) => {
      expect(getAccentCssVars(id, 'light')['--accent-fg']).not.toBe(
        getAccentCssVars(id, 'dark')['--accent-fg']
      );
    });

    test.each([undefined, 'system', ''])('未知模式 %p 退回 light', (mode) => {
      expect(getAccentCssVars('ufo', mode)['--accent-fg']).toBe(SPEC.ufo[SPEC_FG_STOP.light]);
    });
  });

  describe('--accent-soft 走 color-mix(in oklch)', () => {
    test.each(SPEC_IDS)('%s:百分比依 §2.4 分組(通用 14 / ET 15 / signal 16)', (id) => {
      expect(getAccentCssVars(id, 'light')['--accent-soft']).toBe(
        `color-mix(in oklch, var(--accent-500) ${SPEC_SOFT_PERCENT[id]}%, transparent)`
      );
    });

    // 混的是 var(--accent-500) 而不是 hex 字面值,soft 才會永遠跟著 500 走
    test.each(SPEC_IDS)('%s:混的是 var(--accent-500) 而非硬編色碼', (id) => {
      const soft = getAccentCssVars(id, 'light')['--accent-soft'];

      expect(soft).toContain('var(--accent-500)');
      expect(soft).not.toContain('#');
    });
  });

  describe('預設區塊 :root:not([data-accent])', () => {
    test('選擇器就是 :root:not([data-accent])', () => {
      expect(defaultAccentSelector).toBe(':root:not([data-accent])');
    });

    test('預設 accent 是 ufo', () => {
      expect(DEFAULT_ACCENT_ID).toBe('ufo');
    });

    test.each(MODES)('%s:getAccentCssBlocks 是預設區塊 + 10 組', (mode) => {
      const blocks = getAccentCssBlocks(mode);

      expect(Object.keys(blocks)).toHaveLength(SPEC_IDS.length + 1);
      expect(blocks[':root:not([data-accent])']).toBeDefined();
    });

    test.each(MODES)('%s:預設區塊帶的就是 ufo 的值', (mode) => {
      const defaultBlock = getAccentCssBlocks(mode)[':root:not([data-accent])'];

      expect(defaultBlock['--accent-500']).toBe(SPEC.ufo[500]);
      expect(defaultBlock['--accent-fg']).toBe(SPEC.ufo[SPEC_FG_STOP[mode]]);
      expect(defaultBlock).toEqual(getAccentCssVars('ufo', mode));
    });

    // 預設值刻意不放進裸的 `:root` —— 那個區塊住著 1.8 / 1.9 的 token,
    // 而 semanticTokens.test.jsx 對它有「色彩類變數就只有兩個」的精確斷言
    test.each(MODES)('%s:1.8 / 1.9 的 :root 區塊沒有被 accent 汙染', (mode) => {
      const root = createAppTheme(mode).components.MuiCssBaseline.styleOverrides[':root'];

      expect(Object.keys(root).filter((name) => name.startsWith('--accent-'))).toEqual([]);
      expect(Object.keys(root).filter((name) => name.startsWith('--mui-'))).toEqual([]);
    });
  });

  describe('掛載後真的落地成 CSS', () => {
    test.each(MODES)('%s:MuiCssBaseline 帶 11 個 accent 區塊', (mode) => {
      const { styleOverrides } = createAppTheme(mode).components.MuiCssBaseline;

      expect(styleOverrides).toMatchObject(getAccentCssBlocks(mode));
    });

    test.each(MODES)('%s:渲染後 10 個選擇器一字不差地出現在 document', (mode) => {
      renderWithBaseline(mode);

      const selectors = accentRules().map((rule) => rule.selectorText);

      SPEC_IDS.forEach((id) => {
        expect(selectors).toContain(`:root[data-accent="${id}"]`);
      });
    });

    test.each(MODES)('%s:渲染後預設區塊也在', (mode) => {
      renderWithBaseline(mode);

      const selectors = accentRules().map((rule) => rule.selectorText);

      expect(selectors).toContain(':root:not([data-accent])');
    });

    test.each(MODES)('%s:渲染後每個區塊的 10 個宣告都解得到值', (mode) => {
      renderWithBaseline(mode);

      const blocks = renderedAccentBlocks();

      SPEC_IDS.forEach((id) => {
        const vars = blocks[`:root[data-accent="${id}"]`];

        REQUIRED_VARS.forEach((name) => {
          expect(vars[name]).toBeDefined();
        });
      });
    });

    test.each(MODES)('%s:渲染後 flare 的值與 §2.4 + §3.1 範例一致', (mode) => {
      renderWithBaseline(mode);

      const vars = renderedAccentBlocks()[':root[data-accent="flare"]'];

      expect(vars['--accent-500']).toBe(SPEC.flare[500]);
      expect(vars['--mui-palette-primary-main']).toBe(SPEC.flare[500]);
      expect(vars['--mui-palette-primary-mainChannel']).toBe('236 60 94');
      expect(vars['--accent-fg']).toBe(SPEC.flare[SPEC_FG_STOP[mode]]);
    });

    test.each(MODES)('%s:渲染後 soft 的 color-mix 完整保留', (mode) => {
      renderWithBaseline(mode);

      const vars = renderedAccentBlocks()[':root[data-accent="signal"]'];

      expect(vars['--accent-soft']).toBe(
        'color-mix(in oklch, var(--accent-500) 16%, transparent)'
      );
    });
  });
});
