/**
 * 任務 1.9:字級階梯改為 `design-system.md` §3
 *
 * v1 的 `getTypography()` 是 MUI 預設風格的大字級(h1 48 / h2 36 / body1 16 /
 * body2 14),v2 是密集桌面型(§1 對照表:body 16px → 12.5px、頁標 22px)。
 * 1.9 把 §3 的 14 個角色搬進 `src/theme/tokens/typography.js`,並讓
 * `theme.typography` 消費它。
 *
 * 本檔驗證:
 *   1. 14 個角色的 size / weight / letter-spacing 與 §3 表格一字不差
 *      (小數點字級 13.5 / 12.5 / 11.5 / 14.5 / 10.5 不得被四捨五入)
 *   2. §3 備註欄的三個附加要求有落地:KPI 的 `tnum` + `cv11`、11px 的 uppercase、
 *      micro 標記的 mono + uppercase
 *   3. MUI 13 個內建 variant 全部改吃 §3 級距,**沒有一個留著 MUI 預設大字級**,
 *      也沒有一個漏掉 `letterSpacing`(漏寫會沿用 MUI 自己的字距)
 *   4. `createAppTheme(mode, fontSize)` / `terminalColors` 對外簽名沒變,但
 *      fontSize 三檔改成把 `--font-scale`(0.94 / 1 / 1.08)落到 `:root`;字級字串
 *      本身變成與設定無關的常數(縮放交給 CSS 變數 —— 任務 1.12 已完成)
 *   5. 任務 1.12 的接縫已接上:基準字級仍是集中在 `fontSizes` 的「px 數值」,
 *      字級字串只由 `fontSizeToCss()` 產生,只是輸出從 `'13.5px'` 變成
 *      `calc(13.5px * var(--font-scale))`(≤12px 再套 `max(11px, …)` 下限)
 *   6. `typography.monospace` 仍是物件 + mono 字體(不惡化 1.2 的 sx 陷阱)
 *   7. 字級 token 不含色碼(17.7 會 grep)
 */

import React from 'react';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import { createAppTheme, darkTheme, lightTheme, terminalColors } from '../../../src/theme';
import {
  fontFamilyCssVarNames,
  fontFamilyMono,
  fontFamilySans,
  fontScaleCssVarName,
  fontSizeToCss,
  fontSizes,
  fontWeights,
  getFontFamilyCssVars,
  getFontScaleCssVars,
  getTypeRoles,
  typeRoles,
} from '../../../src/theme/tokens/typography';

const MODES = ['light', 'dark'];

/**
 * `design-system.md` §2.1 的兩條字體堆疊,在測試裡獨立寫一份當對照(不從 source 反推)。
 * 逐字抄自規範的 `--font-sans` / `--font-mono`。
 */
const SPEC_FONT_SANS =
  '"Inter", -apple-system, BlinkMacSystemFont, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif';
const SPEC_FONT_MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

/** 字體堆疊比對前統一格式(引號樣式不是規範的一部分,字體順序才是) */
function fontStackList(value) {
  return String(value || '')
    .replace(/["']/g, '')
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * `design-system.md` §3 的權威表格,在測試裡獨立寫一份當對照(不從 source 反推)。
 * 順序與規範表格一致,由大到小。`ls` 為 `letterSpacing`,`—` 一律寫成 `'normal'`。
 */
const SPEC_ROLES = [
  ['kpiValue', 28, 600, '-0.03em'],
  ['pageTitle', 22, 600, '-0.02em'],
  ['dialogVersion', 18, 600, '-0.02em'],
  ['brandTitle', 16, 700, '-0.01em'],
  ['dialogTitle', 14.5, 600, '-0.01em'],
  ['toolName', 14, 600, '-0.01em'],
  ['panelTitle', 13.5, 600, '-0.01em'],
  ['pageSub', 13.5, 400, 'normal'],
  ['controlText', 13, 400, 'normal'],
  ['bodyText', 12.5, 400, 'normal'],
  ['fieldLabel', 12, 500, 'normal'],
  ['metaText', 11.5, 400, 'normal'],
  ['microLabel', 11, 500, '0.04em'],
  ['microTag', 10.5, 500, '0.04em'],
  ['microPill', 10, 600, '0.03em'],
];

/**
 * §3.3 的字級縮放契約,測試裡**獨立**寫一份(不從 `fontSizeToCss` 反推):
 * 每個字級都是 `calc(<base>px * var(--font-scale))`,**基準 ≤ 12px 再包一層
 * `max(11px, …)` 下限**(§3.3 問題 1 保底;`bodyText` 12.5 不套)。
 */
function expectedFontSize(base) {
  const scaled = `calc(${base}px * var(--font-scale))`;

  return base <= 12 ? `max(11px, ${scaled})` : scaled;
}

/** variant → §3 角色。改對照表就是改設計決策,所以測試把它釘住 */
const VARIANT_TO_ROLE = {
  h1: 'kpiValue',
  h2: 'pageTitle',
  h3: 'dialogVersion',
  h4: 'brandTitle',
  h5: 'dialogTitle',
  h6: 'panelTitle',
  subtitle1: 'pageSub',
  subtitle2: 'fieldLabel',
  body1: 'controlText',
  body2: 'bodyText',
  caption: 'metaText',
  overline: 'microLabel',
};

/** MUI v5 的預設字級(px),一個都不該留在 v2 的 theme 裡 */
const MUI_DEFAULT_SIZES = {
  h1: '6rem',
  h2: '3.75rem',
  h3: '3rem',
  h4: '2.125rem',
  h5: '1.5rem',
  h6: '1.25rem',
  subtitle1: '1rem',
  subtitle2: '0.875rem',
  body1: '1rem',
  body2: '0.875rem',
  caption: '0.75rem',
  overline: '0.75rem',
  button: '0.875rem',
};

/** MUI v5 每個變體自帶的字距 —— 只要有一個變體漏寫 letterSpacing 就會冒出來 */
const MUI_DEFAULT_LETTER_SPACINGS = [
  '-0.01562em',
  '-0.00833em',
  '0.00735em',
  '0.0075em',
  '0.00938em',
  '0.00714em',
  '0.01071em',
  '0.02857em',
  '0.03333em',
  '0.08333em',
];

const ALL_VARIANTS = [...Object.keys(VARIANT_TO_ROLE), 'button'];

/**
 * 從 document 的樣式表撈出 `:root` 區塊的某個變數值(與 `semanticTokens.test.jsx`
 * 同一招)。走 `sheet.cssRules` 而不是 `getComputedStyle`:jsdom / cssstyle **不會**
 * 計算 `calc()` / `max()` 裡的 CSS 變數(實測 `calc(22px * var(--font-scale))` 會回
 * `'1.5em'` 或空字串),所以字級一律不靠 `getComputedStyle` 驗;但 `--font-scale`
 * 本身是純數字字串,`cssRules` 讀得到。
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

describe('§3 字級階梯(任務 1.9)', () => {
  describe('token:字體堆疊與 §2.1 一致', () => {
    test('--font-sans 的字體與順序逐項對上 §2.1', () => {
      expect(fontStackList(fontFamilySans)).toEqual(fontStackList(SPEC_FONT_SANS));
    });

    test('--font-mono 的字體與順序逐項對上 §2.1', () => {
      expect(fontStackList(fontFamilyMono)).toEqual(fontStackList(SPEC_FONT_MONO));
    });

    // §2.1:「把中文字體排在 Inter 之後,讓拉丁字走 Inter、中文 fallback 到系統黑體。
    // 這是刻意的,不要為了『統一』把中文字體移到前面。」
    test.each(['pingfang tc', 'noto sans tc', 'microsoft jhenghei'])(
      'sans 有中文 fallback %s,且排在 Inter 之後',
      (family) => {
        const stack = fontStackList(fontFamilySans);

        expect(stack).toContain(family);
        expect(stack.indexOf(family)).toBeGreaterThan(stack.indexOf('inter'));
      }
    );

    // §2.1 的 --font-mono 沒有 Fira Code;它只屬 §5.16 Terminal 的獨立堆疊,
    // 混進通用 mono 會讓路徑 / 版號在缺字時掉到另一種字寬的等寬字
    test('mono 不含 Fira Code(那是 §5.16 Terminal 專屬)', () => {
      expect(fontStackList(fontFamilyMono)).not.toContain('fira code');
    });

    test('theme.typography.fontFamily 就是 sans token,沒有第二份字面堆疊', () => {
      MODES.forEach((mode) => {
        expect(createAppTheme(mode).typography.fontFamily).toBe(fontFamilySans);
      });
    });
  });

  describe(':root 落地 §2.1 的字體變數', () => {
    const rootVars = (mode) =>
      createAppTheme(mode).components.MuiCssBaseline.styleOverrides[':root'];

    test('對照表用的是規範用名', () => {
      expect(fontFamilyCssVarNames).toEqual({
        fontFamilySans: '--font-sans',
        fontFamilyMono: '--font-mono',
      });
    });

    test('getFontFamilyCssVars 的值就是 token,不是另抄一份', () => {
      expect(getFontFamilyCssVars()).toEqual({
        '--font-sans': fontFamilySans,
        '--font-mono': fontFamilyMono,
      });
    });

    // 純 CSS 的消費端(Stage 3 primitives 的 .ext-pill / .rule-path / .textarea…)
    // 是寫 `font-family: var(--font-mono)`,拿不到 theme.typography。
    // 這兩個變數沒落到 :root,那些節點會靜默 fallback(CSS 變數解不到值不報錯)
    test.each(MODES)('%s:--font-sans / --font-mono 都在 :root', (mode) => {
      expect(rootVars(mode)).toMatchObject({
        '--font-sans': fontFamilySans,
        '--font-mono': fontFamilyMono,
      });
    });

    // 1.9 是把字體變數合併進 1.8 那個 :root,不是取代它
    test.each(MODES)('%s:1.8 的語意色變數沒有被字體變數擠掉', (mode) => {
      expect(rootVars(mode)['--text-tertiary']).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(rootVars(mode)['--border-strong']).toMatch(/^#[0-9A-Fa-f]{6}$/);
    });

    // 字體堆疊與 light / dark 無關,兩個模式必須拿到同一份
    test('light 與 dark 的字體變數完全相同', () => {
      expect(rootVars('light')['--font-sans']).toBe(rootVars('dark')['--font-sans']);
      expect(rootVars('light')['--font-mono']).toBe(rootVars('dark')['--font-mono']);
    });
  });

  describe('token:14 個角色與 §3 表格一致', () => {
    // 任務 1.12:fontSize 不再是 `'28px'`,而是 `calc(28px * var(--font-scale))`
    // (≤12px 再套 `max(11px, …)`);weight / letterSpacing 不受縮放影響
    test.each(SPEC_ROLES)('%s:%spx / %s / %s', (role, size, weight, ls) => {
      expect(typeRoles[role]).toMatchObject({
        fontSize: expectedFontSize(size),
        fontWeight: weight,
        letterSpacing: ls,
      });
    });

    // §3 開頭:「小數點字級是刻意的(13.5 / 12.5 / 11.5),不要四捨五入」。
    // 1.12 之後基準值原樣寫進 calc()(根本沒被乘),小數點更不會被吃掉。
    test('小數點字級原樣保留,沒有被四捨五入', () => {
      expect([
        fontSizes.dialogTitle,
        fontSizes.panelTitle,
        fontSizes.pageSub,
        fontSizes.bodyText,
        fontSizes.metaText,
        fontSizes.microTag,
      ]).toEqual([14.5, 13.5, 13.5, 12.5, 11.5, 10.5]);
      expect(typeRoles.bodyText.fontSize).toBe('calc(12.5px * var(--font-scale))');
      expect(typeRoles.dialogTitle.fontSize).toContain('14.5px');
      expect(typeRoles.metaText.fontSize).toContain('11.5px');
      expect(typeRoles.microTag.fontSize).toContain('10.5px');
    });

    // 每個角色都要明寫 lineHeight / letterSpacing,否則 MUI 預設會滲進來
    test.each(SPEC_ROLES.map(([role]) => role))('%s:lineHeight 有明寫', (role) => {
      expect(typeRoles[role].lineHeight).toEqual(expect.any(Number));
    });

    test('角色數量就是 §3 的 14 列(第 14 列拆 brand-tag / ext-pill 兩端)', () => {
      expect(Object.keys(typeRoles).sort()).toEqual(SPEC_ROLES.map(([role]) => role).sort());
    });
  });

  describe('token:§3 備註欄的附加要求', () => {
    // 列 1 備註:`tnum` + `cv11`;§5.8 另訂 line-height 1
    test('KPI 數值帶 tnum + cv11,行高為 1', () => {
      expect(typeRoles.kpiValue.fontFeatureSettings).toBe('"tnum", "cv11"');
      expect(typeRoles.kpiValue.lineHeight).toBe(1);
    });

    // 列 13 備註:text-transform: uppercase
    test('11px 表頭 / micro label 是 uppercase', () => {
      expect(typeRoles.microLabel.textTransform).toBe('uppercase');
    });

    // 列 14 備註:mono + uppercase
    test.each(['microTag', 'microPill'])('%s:mono + uppercase', (role) => {
      expect(typeRoles[role].fontFamily).toBe(fontFamilyMono);
      expect(typeRoles[role].textTransform).toBe('uppercase');
    });

    // 只有列 14 該帶字體;其餘 13 個角色是字級不是字體
    test('mono 只出現在列 14 的兩個 micro 標記', () => {
      const withFamily = Object.entries(typeRoles)
        .filter(([, style]) => style.fontFamily)
        .map(([role]) => role);

      expect(withFamily.sort()).toEqual(['microPill', 'microTag']);
    });

    // 17.7 會 grep `#[0-9A-Fa-f]{3,6}`:字級 token 不該有任何色彩
    test('字級 token 不含色碼', () => {
      expect(JSON.stringify(typeRoles)).not.toMatch(/#[0-9A-Fa-f]{3,6}/);
    });
  });

  describe('theme.typography:13 個內建 variant 對映 §3', () => {
    const cases = MODES.flatMap((mode) =>
      Object.entries(VARIANT_TO_ROLE).map(([variant, role]) => [mode, variant, role])
    );

    test.each(cases)('%s / %s → %s', (mode, variant, role) => {
      const { typography } = createAppTheme(mode);
      const expected = typeRoles[role];

      expect(typography[variant]).toMatchObject({
        fontSize: expected.fontSize,
        fontWeight: expected.fontWeight,
        letterSpacing: expected.letterSpacing,
        lineHeight: expected.lineHeight,
      });
    });

    // §5.1:按鈕 12.5px/500,且 textTransform 必須是 none(MUI 預設 uppercase)
    test.each(MODES)('%s:button 走 §5.1 的 12.5px/500 + none', (mode) => {
      expect(createAppTheme(mode).typography.button).toMatchObject({
        fontSize: typeRoles.bodyText.fontSize,
        fontWeight: fontWeights.medium,
        textTransform: 'none',
      });
    });

    test.each(MODES)('%s:沒有任何 variant 留著 MUI 預設字級', (mode) => {
      const { typography } = createAppTheme(mode);

      ALL_VARIANTS.forEach((variant) => {
        expect(typography[variant].fontSize).not.toBe(MUI_DEFAULT_SIZES[variant]);
      });
    });

    test.each(MODES)('%s:沒有任何 variant 漏掉 letterSpacing', (mode) => {
      const { typography } = createAppTheme(mode);

      ALL_VARIANTS.forEach((variant) => {
        expect(MUI_DEFAULT_LETTER_SPACINGS).not.toContain(typography[variant].letterSpacing);
      });
    });

    // overline 的 MUI 預設 lineHeight 是 2.66,漏蓋會讓表頭列高多出一倍
    test.each(MODES)('%s:overline 的行高與字距都被蓋掉', (mode) => {
      const { overline } = createAppTheme(mode).typography;

      expect(overline.lineHeight).toBe(typeRoles.microLabel.lineHeight);
      expect(overline.textTransform).toBe('uppercase');
    });

    // 1.2 的 data-mono opt-in 靠「monospace 是物件」這個前提,不可惡化
    test.each(MODES)('%s:monospace 仍是物件 + mono 字體', (mode) => {
      const { monospace } = createAppTheme(mode).typography;

      expect(typeof monospace).toBe('object');
      expect(monospace.fontFamily).toBe(fontFamilyMono);
      expect(monospace.fontSize).toBe(typeRoles.bodyText.fontSize);
    });

    // 兩個 variant 共用同一個 role 物件參考會讓其中一方被改到時連坐
    test('h6 與 subtitle1 同字級但不是同一個物件', () => {
      const { typography } = createAppTheme('dark');

      expect(typography.h6.fontSize).toBe(typography.subtitle1.fontSize);
      expect(typography.h6).not.toBe(typography.subtitle1);
      expect(typography.h6.fontWeight).not.toBe(typography.subtitle1.fontWeight);
    });
  });

  // 任務 1.12 之後不能再用 getComputedStyle 驗字級:jsdom / cssstyle 不會計算
  // `calc()` / `max()` 裡的 CSS 變數(實測 h2 回 '1.5em'、body2 回 '')。所以這裡
  // 改驗兩件真正落地的事:(a) variant / Chip 的 fontSize 是 §3 的 calc 字串;
  // (b) 掛 CssBaseline 後 `--font-scale` 真的出現在 `:root`(那才是縮放的來源)。
  describe('渲染機制', () => {
    const variantCases = MODES.flatMap((mode) =>
      [
        ['h2', fontSizes.pageTitle],
        ['h6', fontSizes.panelTitle],
        ['body2', fontSizes.bodyText],
        ['caption', fontSizes.metaText],
      ].map(([variant, base]) => [mode, variant, base])
    );

    test.each(variantCases)('%s / %s:掛得起來,且 fontSize 是 §3 的 calc 字串', (mode, variant, base) => {
      const theme = createAppTheme(mode);
      render(
        <ThemeProvider theme={theme}>
          <Typography variant={variant}>版本原始碼擷取</Typography>
        </ThemeProvider>
      );

      expect(screen.getByText('版本原始碼擷取')).toBeInTheDocument();
      expect(theme.typography[variant].fontSize).toBe(expectedFontSize(base));
    });

    // 掛 CssBaseline 後 `--font-scale` 落到 `:root`(medium = 1)—— 這是 calc() 讀的乘數
    test('掛 CssBaseline 後 --font-scale 出現在 :root', () => {
      render(
        <ThemeProvider theme={createAppTheme('dark', 'medium')}>
          <CssBaseline />
        </ThemeProvider>
      );

      expect(readRootVar('--font-scale')).toBe('1');
    });

    // MuiChip 的字級讀 §3 列 11 的 token(12px,≤12 故帶 max 下限),值只有一個來源
    test.each(MODES)('%s:Chip 字級來自 §3 列 11 的 token', (mode) => {
      render(
        <ThemeProvider theme={createAppTheme(mode)}>
          <Chip label="示範模式" size="small" />
        </ThemeProvider>
      );

      expect(screen.getByText('示範模式')).toBeInTheDocument();
      expect(createAppTheme(mode).components.MuiChip.styleOverrides.root.fontSize).toBe(
        typeRoles.fieldLabel.fontSize
      );
      expect(typeRoles.fieldLabel.fontSize).toBe('max(11px, calc(12px * var(--font-scale)))');
    });
  });

  describe('對外簽名與 fontSize 設定', () => {
    const rootFontScale = (mode, setting) =>
      createAppTheme(mode, setting).components.MuiCssBaseline.styleOverrides[':root'][
        fontScaleCssVarName
      ];

    test('createAppTheme / terminalColors / lightTheme / darkTheme 都還在', () => {
      expect(typeof createAppTheme).toBe('function');
      expect(terminalColors.background).toBeDefined();
      expect(lightTheme.palette.mode).toBe('light');
      expect(darkTheme.palette.mode).toBe('dark');
    });

    // 任務 1.12:縮放不再乘進 body2 的 fontSize(它永遠是常數 calc 字串),而是
    // 落成 `:root { --font-scale }`,級距收窄為 0.94 / 1 / 1.08
    test.each([
      ['small', '0.94'],
      ['medium', '1'],
      ['large', '1.08'],
    ])('fontSize=%s:--font-scale 落成 %s,body2 維持常數 calc', (setting, scale) => {
      expect(rootFontScale('dark', setting)).toBe(scale);
      expect(createAppTheme('dark', setting).typography.body2.fontSize).toBe(
        expectedFontSize(fontSizes.bodyText)
      );
    });

    test('未知的 fontSize 設定:--font-scale 退回 1', () => {
      expect(rootFontScale('dark', 'huge')).toBe('1');
      expect(createAppTheme('dark', 'huge').typography.body2.fontSize).toBe(
        typeRoles.bodyText.fontSize
      );
    });

    test('預設參數(不傳 fontSize)等於 medium(--font-scale = 1)', () => {
      expect(rootFontScale('light')).toBe('1');
      expect(createAppTheme('light').typography.h2.fontSize).toBe(typeRoles.pageTitle.fontSize);
    });
  });

  describe('任務 1.12:--font-scale 縮放機制', () => {
    // 基準字級仍是純數字、字級字串只從 fontSizeToCss() 出來(單一真值來源不變)
    test('fontSizes 全部是不帶單位的數值', () => {
      Object.values(fontSizes).forEach((size) => {
        expect(typeof size).toBe('number');
      });
    });

    test('fontSizeToCss 是唯一產生字級字串的地方', () => {
      const roles = getTypeRoles();

      Object.entries(roles).forEach(([role, style]) => {
        expect(style.fontSize).toBe(fontSizeToCss(fontSizes[role]));
      });
    });

    // > 12px:直接 `calc(base px * var(--font-scale))`,不含下限。基準原樣進 calc,
    // 沒有被乘、沒有被四捨五入(§3 小數點字級)
    test('base > 12px 輸出 calc(),不含下限,小數點原樣保留', () => {
      expect(fontSizeToCss(28)).toBe('calc(28px * var(--font-scale))');
      expect(fontSizeToCss(13.5)).toBe('calc(13.5px * var(--font-scale))');
      expect(fontSizeToCss(12.5)).toBe('calc(12.5px * var(--font-scale))');
    });

    // ≤12px:多包一層 `max(11px, …)` 下限(§3.3 問題 1 保底)
    test('base ≤ 12px 額外套 max(11px, …) 下限', () => {
      expect(fontSizeToCss(12)).toBe('max(11px, calc(12px * var(--font-scale)))');
      expect(fontSizeToCss(11.5)).toBe('max(11px, calc(11.5px * var(--font-scale)))');
      expect(fontSizeToCss(11)).toBe('max(11px, calc(11px * var(--font-scale)))');
      expect(fontSizeToCss(10.5)).toBe('max(11px, calc(10.5px * var(--font-scale)))');
      expect(fontSizeToCss(10)).toBe('max(11px, calc(10px * var(--font-scale)))');
    });

    // 下限的界線正好落在 12(有)與 12.5(無)之間 —— §3.3 的「≤12px」
    test('下限邊界:12 有、12.5 沒有', () => {
      expect(fontSizeToCss(12)).toContain('max(11px');
      expect(fontSizeToCss(12.5)).not.toContain('max(');
    });

    test('fontScaleCssVarName 就是 --font-scale', () => {
      expect(fontScaleCssVarName).toBe('--font-scale');
    });

    // getFontScaleCssVars 把數值乘數包成 :root 用的宣告物件
    test('getFontScaleCssVars 產生 { "--font-scale": String(scale) }', () => {
      expect(getFontScaleCssVars(0.94)).toEqual({ '--font-scale': '0.94' });
      expect(getFontScaleCssVars(1)).toEqual({ '--font-scale': '1' });
      expect(getFontScaleCssVars(1.08)).toEqual({ '--font-scale': '1.08' });
      expect(getFontScaleCssVars()).toEqual({ '--font-scale': '1' });
    });

    // --font-scale 與字體堆疊同組落在 :root(預設 medium = 1)
    test.each(MODES)('%s:--font-scale 落在 :root(預設 1)', (mode) => {
      const root = createAppTheme(mode).components.MuiCssBaseline.styleOverrides[':root'];

      expect(root[fontScaleCssVarName]).toBe('1');
    });

    // 全站字級只由 --font-scale 一個乘數縮放:theme.typography 與 typeRoles 引用同一個 var,
    // 且字級字串是常數(不隨「字體大小」設定改變)——「兩套來源脫鉤」被這條釘死
    test('theme.typography 與 typeRoles 引用同一個 var(--font-scale)', () => {
      const small = createAppTheme('dark', 'small').typography;
      const large = createAppTheme('dark', 'large').typography;

      expect(small.body2.fontSize).toBe(typeRoles.bodyText.fontSize);
      expect(large.body2.fontSize).toBe(typeRoles.bodyText.fontSize);
      expect(small.body2.fontSize).toContain('var(--font-scale)');
      expect(typeRoles.pageTitle.fontSize).toContain('var(--font-scale)');
    });

    // 每個角色字級都引用 --font-scale(沒有一格漏掉縮放)
    test('14 個角色的 fontSize 全都引用 var(--font-scale)', () => {
      Object.values(typeRoles).forEach((style) => {
        expect(style.fontSize).toContain('var(--font-scale)');
      });
    });

    test('typeRoles 等於 getTypeRoles() 的預設輸出', () => {
      expect(typeRoles).toEqual(getTypeRoles());
    });
  });
});
