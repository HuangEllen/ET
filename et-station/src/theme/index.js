import { alpha, createTheme } from '@mui/material/styles';
import { getAccentCssBlocks } from './tokens/accents';
import { getSemanticColors, getSemanticCssVars } from './tokens/semantic';
import {
  fontFamilyMono,
  fontFamilySans,
  fontWeights,
  getFontFamilyCssVars,
  getFontScaleCssVars,
  getTypeRoles,
  typeRoles,
} from './tokens/typography';

// 字體大小設定 → `--font-scale` 乘數(任務 1.12,§3.3 已定案)
//
// 級距由舊的 `0.875 / 1 / 1.125` **收窄為 `0.94 / 1 / 1.08`**:v2 最小字級到 10px,
// 舊的 `10 × 0.875 = 8.75px` 中文在 Windows 100% 縮放下不可讀(§3.3 問題 1)。
// 這個乘數**不再於 JS 端乘進字級**,而是由 `createAppTheme` 依設定查出後,經
// `getFontScaleCssVars()` 落成 `:root { --font-scale }`;`fontSizeToCss()` 產生的
// `calc()` 在 runtime 讀它 —— 於是 `theme.typography` 與寫在純 CSS 裡的 primitives
// 吃到同一個乘數,不再脫鉤(§3.3 問題 2)。≤12px 的 `max(11px, …)` 下限保底
// 由 `fontSizeToCss()` 內部處理。未知設定退回 1(見 `createAppTheme`)。
const fontSizeScale = {
  small: 0.94,
  medium: 1,
  large: 1.08,
};

/**
 * MUI `theme.typography` —— 消費 `tokens/typography.js` 的 §3 角色表,
 * **本函式不再出現任何字面 px 數值**(任務 1.9)。
 *
 * ─── §3 的 14 個角色 → MUI 內建 variant 對照表 ───
 *
 * | variant     | §3 角色                    | 級距              | 選這一格的理由 |
 * |-------------|----------------------------|-------------------|----------------|
 * | `h1`        | 列 1 KPI 數值              | 28 / 600 / -0.03em | §3 最大的一級配最大的標題槽,h1 才不會留著 48px |
 * | `h2`        | 列 2 頁面標題              | 22 / 600 / -0.02em | v2 版面實際的最大標題(`.page-title`) |
 * | `h3`        | 列 3 Dialog 版號           | 18 / 600 / -0.02em | 18px 在 v2 只有這一個用途,當區段大標也是同一級 |
 * | `h4`        | 列 4 品牌標題              | 16 / 700 / -0.01em | §3 的 16px 只有這一列(唯一的 700) |
 * | `h5`        | 列 5 對話框標題            | 14.5 / 600 / -0.01em | §5.14 `.dialog-title` |
 * | `h6`        | 列 7 面板標題              | 13.5 / 600 / -0.01em | 現行 11 頁的 `variant="h6"` 就是面板/區塊標題,語意對得上 |
 * | `subtitle1` | 列 8 頁面副標              | 13.5 / 400        | 與 h6 同字級、只差字重,正好是 MUI「subtitle」的定位 |
 * | `subtitle2` | 列 11 欄位標籤 / 面板副標  | 12 / 500          | 現行用它標小節標籤,尺寸階梯一致 |
 * | `body1`     | 列 9 導覽項 / 輸入值 / 設定標籤 | 13 / 400     | 控制項文字是「主要內文的放大版」,body1 > body2 的關係成立 |
 * | `body2`     | 列 10 內文 / 表格 / 說明   | 12.5 / 400        | §3 註明「全站最常用字級」,現行 body2 也正是最常用的那個 |
 * | `caption`   | 列 12 次要說明 / 狀態列 / 時間 | 11.5 / 400    | MUI caption 的語意就是輔助說明 |
 * | `overline`  | 列 13 表頭 / micro label   | 11 / 500 / 0.04em + uppercase | MUI overline 預設就是 uppercase + 帶字距,語意完全吻合 |
 * | `button`    | (§5.1 按鈕)               | 12.5 / 500        | §3 沒有按鈕列,§5.1 明訂 12.5px/500 = 列 10 的字級 + 500 |
 *
 * **刻意不進 `theme.typography` 的 2 個角色**(留在 token 層,由元件直接消費):
 * - 列 6 工具卡名稱 14/600 → `.tool-name`,只有 §5.9 的 `ToolCard` 用
 * - 列 14 微標記 10.5/10 mono → `.brand-tag` / `.ext-pill`,只有 §5.10 的標記類用
 *
 * 兩者都是「單一 primitive 專屬」而不是通用文字級距,塞成自訂 variant 只會讓
 * `theme.typography` 多兩個沒人用 `variant=` 去取的 key(而且會複製 `monospace`
 * 那個「typography 底下放非字級物件」的陷阱,見下方 `monospace` 的註解)。
 * Stage 3 依 §10 的約定直接 `sx={{ ...typeRoles.toolName }}` 取用。
 *
 * ─── 兩個沒有動的 MUI 欄位,以及為什麼 ───
 * 1. **沒有設 `typography.fontSize`。** 它不是字級角色,而是 MUI `pxToRem()` 的係數
 *    (預設 14)。改它會連帶縮放所有**用 pxToRem 算內距/字級的 MUI 內建元件**
 *    (Chip label、InputBase、TableCell…),那屬 §5.x 的元件覆寫,不在 1.9 範圍。
 * 2. **h1 / h2 在 light 仍套 `fontFamilyDisplay`。** `gap-analysis.md` §3.2 已定案
 *    移除 Calistoga,但那是獨立工作(要一併刪 `public/fonts/` 與 `@font-face`),
 *    §3.2 的任務會從這兩行下手。順帶記錄一個新增的矛盾:h1 現在帶 `tnum` / `cv11`
 *    兩個 **Inter 專屬** feature,被 Calistoga 換掉字體後這兩個 feature 直接失效 ——
 *    又一條該移除的理由。實務上無影響:全 `src/` 沒有任何 `variant="h1"` / `"h2"`。
 *
 * 字級的縮放不再是本函式的參數 —— 任務 1.12 之後所有字級都是
 * `calc(<base>px * var(--font-scale))` 的常數字串,縮放交給 `:root` 的
 * `--font-scale`(見 `getFontScaleCssVars()`)。本函式只剩 `mode` 一個參數,
 * 用來決定 light 的 h1 / h2 是否套展示字體(§3.2 移除 Calistoga 前的過渡)。
 *
 * @param {'light'|'dark'} [mode]
 */
const getTypography = () => {
  const roles = getTypeRoles();

  return {
    fontFamily: fontFamilySans,
    // 淺色與深色模式統一使用 fontFamilySans（移除舊的 light 模式 Calistoga 襯線字特例）
    h1: { ...roles.kpiValue },
    h2: { ...roles.pageTitle },
    h3: { ...roles.dialogVersion },
    h4: { ...roles.brandTitle },
    h5: { ...roles.dialogTitle },
    h6: { ...roles.panelTitle },
    subtitle1: { ...roles.pageSub },
    subtitle2: { ...roles.fieldLabel },
    body1: { ...roles.controlText },
    body2: { ...roles.bodyText },
    caption: { ...roles.metaText },
    // MUI 的 overline 預設是 `letterSpacing: 0.08333em` + `lineHeight: 2.66`,
    // 兩者都被 role 明寫的值蓋掉(§3 列 13 是 0.04em);uppercase 由 role 自帶。
    overline: { ...roles.microLabel },
    // §5.1:按鈕 12.5px/500。`textTransform: 'none'` 必須留 —— MUI 的 button 變體
    // 預設是 `uppercase`,v2 的按鈕文字是中文,大寫化對中文無效但會影響混排的英數。
    button: { ...roles.bodyText, fontWeight: fontWeights.medium, textTransform: 'none' },
    // ⚠ 這是**自訂 variant**,不是字體字串。`sx={{ fontFamily: 'monospace' }}` 會被
    // MUI 解析成 `theme.typography.monospace`(物件)而靜默失效 —— 詳見下方 MuiChip
    // 的註解,mono 的正確 opt-in 是 `data-mono="true"`。
    // 1.9 只把它的字級從舊的 13px 接到 §3 列 10:mono 內文在規範裡就是 12.5px
    // (§5.16 `.terminal-body`、§5.3 `.textarea` 都是 12.5)。
    // 型別維持「物件」不改成字串:改成字串會讓全站 20 幾處 `sx={{ fontFamily:
    // 'monospace' }}` 從「靜默失效」變成「突然生效」,包含一堆中文標籤 ——
    // 那正是任務 1.2 要擋掉的回歸。這些 sx 的清理屬 Stage 3~15 各頁面的工作。
    monospace: { ...roles.bodyText, fontFamily: fontFamilyMono },
  };
};

const baseTheme = {
  spacing: 8,
  shape: {
    borderRadius: 12,
  },
};

// ─── 任務 1.8:`--text-tertiary` 與 `--border-strong` 兩級新 token ───
//
// 色值全部來自 `tokens/semantic.js`(唯一色碼來源,17.7 會 grep 驗這件事),
// 這裡只決定它們在 MUI theme 裡的**位置**。
//
// 位置選擇與理由:
//
// 1. `palette.text.tertiary`
//    MUI 的 `palette.text` 只有 `primary` / `secondary` / `disabled` / `icon`,
//    沒有 `tertiary` 這一格。但 `createPalette` 對 `palette.text` 是
//    **deepmerge 使用者輸入**、不做 key 白名單檢查,所以多塞一個 `tertiary`
//    會原樣留在 `theme.palette.text.tertiary`,`disabled` / `icon` 的預設值也不受影響。
//    放在 `text` 底下(而不是另開 `palette.textTertiary`)是因為它就是文字色的第三級,
//    和既有兩級同層才讀得出「primary → secondary → tertiary」的階梯關係,
//    `sx={{ color: 'text.tertiary' }}` 也能直接用 MUI 的 palette 路徑語法取到。
//
// 2. `palette.dividerStrong`
//    MUI 的 `palette.divider` 是**單一字串**,沒有 strong 變體,也沒有可放的巢狀結構
//    (把 `divider` 改成物件會直接打爛所有讀 `palette.divider` 的內建元件)。
//    所以另開一個同層的姊妹 key `dividerStrong`:MUI 對框線/分隔線的語意詞是
//    `divider`,沿用它比自創 `border*` 命名更貼近既有 palette,而且兩者同層、
//    命名相鄰,一眼看得出是同一組的強弱兩級。
//    規範側的名字仍是 `--border-strong`(見下方 CSS 變數區塊),兩邊由
//    `tokens/semantic.js` 的 `semanticCssVarNames` 對照。
//
// 兩處都通過 §3.1 的前瞻檢查:`experimental_extendTheme` 會把 palette 底下所有
// 字串葉節點自動變成 MUI 的 CSS 變數,實測會產生
// `var(--mui-palette-text-tertiary)` 與 `var(--mui-palette-dividerStrong)`,
// 也就是 `(theme.vars || theme).palette.…` 的寫法**現在取 hex、之後自動取變數**,
// 遷移時這兩格不用重做。
const lightSemantic = getSemanticColors('light');
const darkSemantic = getSemanticColors('dark');

// ─── Light Theme ───
const lightPalette = {
  mode: 'light',
  primary: {
    main: '#0052FF',
    light: '#4D7CFF',
    dark: '#003ACC',
    contrastText: '#FFFFFF',
  },
  secondary: {
    main: '#6366F1',
    light: '#818CF8',
    dark: '#4F46E5',
    contrastText: '#FFFFFF',
  },
  success: { main: '#22C55E', contrastText: '#FFFFFF' },
  warning: { main: '#F59E0B', contrastText: '#FFFFFF' },
  error: { main: '#EF4444', contrastText: '#FFFFFF' },
  info: { main: '#3B82F6', contrastText: '#FFFFFF' },
  background: {
    default: '#FAFAFA',
    paper: '#FFFFFF',
  },
  text: {
    primary: '#0F172A',
    secondary: '#64748B',
    // 任務 1.8 —— `--text-tertiary`。⚠ §7 第 2 條:light 下對比僅約 3.4:1,
    // 只能給 11~12px 的非必要輔助文字(表頭 / 時間戳 / placeholder / 面板副標)。
    tertiary: lightSemantic.textTertiary,
  },
  divider: '#E2E8F0',
  // 任務 1.8 —— `--border-strong`。用途:hover 框線、checkbox 未選框。
  dividerStrong: lightSemantic.borderStrong,
};

// ─── Dark Theme ───
const darkPalette = {
  mode: 'dark',
  primary: {
    main: '#5E6AD2',
    light: '#6872D9',
    dark: '#4A55B5',
    contrastText: '#FFFFFF',
  },
  secondary: {
    main: '#818CF8',
    light: '#A5B4FC',
    dark: '#6366F1',
    contrastText: '#FFFFFF',
  },
  success: { main: '#34D399', contrastText: '#FFFFFF' },
  warning: { main: '#FBBF24', contrastText: '#FFFFFF' },
  error: { main: '#F87171', contrastText: '#FFFFFF' },
  info: { main: '#60A5FA', contrastText: '#FFFFFF' },
  background: {
    default: '#0F1722',
    paper: '#162230',
  },
  text: {
    primary: '#EDEDEF',
    secondary: '#9BB0C1',
    // 任務 1.8 —— `--text-tertiary`(dark)。同樣受 §7 第 2 條的用途限制。
    tertiary: darkSemantic.textTertiary,
  },
  divider: 'rgba(255,255,255,0.12)',
  // 任務 1.8 —— `--border-strong`(dark)。
  dividerStrong: darkSemantic.borderStrong,
};

// ─── accent 衍生色(`--accent-soft` / `--accent-fg` 的前身)───
// 兩個 helper 都是「值取自 palette,不寫死色碼」,`data-accent` 在 1.11 上線後
// 選中態 / soft 底會自動跟著換色。1.11 建好 `accents.js` + `cssVars.js` 之後,
// 這兩個函式的實作換成直接回傳 `var(--accent-soft)` / `var(--accent-fg)` 即可,
// 呼叫端(元件覆寫)一行都不用改。

/**
 * accent soft 底色。
 *
 * `theme.vars` 存在時(§3.1 已定案要換的 `experimental_extendTheme` + `CssVarsProvider`)
 * 走 MUI 的 channel 寫法,透明度才能疊在 CSS 變數上;現在的 `createTheme` 沒有 `vars`,
 * 退回 `alpha()` 直接算。兩條路的結果都是同一顆 accent 的半透明版本。
 */
const accentSoft = (theme, opacity) =>
  theme.vars
    ? `rgba(${theme.vars.palette.primary.mainChannel} / ${opacity})`
    : alpha(theme.palette.primary.main, opacity);

/**
 * accent 前景色(文字 / 圖示)。
 *
 * 規範 §2.4:填色用 `--accent-500`,但**文字**light 要走 600、dark 要走 300,
 * 否則在 soft 底上對比不足。MUI 的 `color="primary"` 只會給 500,
 * 所以 §3.1 明文禁用它取前景色 —— 這裡改取 palette 既有的 `dark` / `light` 兩個停點。
 */
const accentFg = (theme, isLight) =>
  (theme.vars || theme).palette.primary[isLight ? 'dark' : 'light'];

/**
 * 強框線(任務 1.8 的 `--border-strong`)。
 *
 * 和上面兩個 helper 同一個模式:值取自 palette、不寫死色碼,並用
 * `(theme.vars || theme)` 讓它在 §3.1 換成 `CssVarsProvider` 之後自動改吃
 * `var(--mui-palette-dividerStrong)`,呼叫端一行都不用改。
 *
 * 用途限規範 §2.1 寫的兩項:**hover 框線**與 **checkbox 未選框**。
 * 標準框線 / 分隔線仍用 `palette.divider`,不要拿 strong 級當預設框線用,
 * 不然強弱兩級的層次就沒了。
 */
const borderStrong = (theme) => (theme.vars || theme).palette.dividerStrong;

// ─── Component Overrides ───
//
// `scale` 是任務 1.12 的字級縮放乘數(0.94 / 1 / 1.08),只用來把 `--font-scale`
// 落進下方的 `:root`。預設 1 讓 `lightTheme` / `darkTheme`(medium)不必顯式帶值。
const getComponents = (mode, scale = 1) => {
  const isLight = mode === 'light';

  return {
    // ─── 全域 CSS 自訂屬性:把 token 以規範用名送進 `:root`(任務 1.8)───
    //
    // 為什麼非做不可:1.8 的兩個 token 在規範裡是以 `--text-tertiary` /
    // `--border-strong` 的身分被消費的。Stage 3 的 primitives 與
    // `design-system.md` §5.1 / §5.3 / §5.4 / §5.7 / §5.8 / §5.20 / §5.21 / §5.22
    // 都是直接寫 `var(--border-strong)`、`var(--text-tertiary)` 的**純 CSS**,
    // 拿不到 `theme.palette`。只塞進 palette 而不落地成 CSS 變數,
    // 那些章節到 Stage 3 會集體解析失敗(CSS 變數解不到值不會報錯,只會靜默失效)。
    //
    // 掛在 `MuiCssBaseline.styleOverrides` 而不是另外散一個 `<GlobalStyles>`:
    // MUI v5 的 `CssBaseline` 會把 `theme.components.MuiCssBaseline.styleOverrides`
    // 直接接在自己的全域樣式後面(`CssBaseline.js` 的 `styles()`),
    // 所以本檔一處設定就等於全站生效,不必動 `src/index.js`
    // ——「Provider / 全域樣式收在 `src/theme/index.js` 一處」是 §3.1 的定案約定(R9)。
    // 前提是 `<CssBaseline />` 有掛,`src/index.js` 已經掛在 `ThemeProvider` 內。
    //
    // light / dark 如何切換:`getComponents(mode)` 是 `createAppTheme(mode)` 的一部分,
    // 切模式會重建整個 theme → `CssBaseline` 的 `GlobalStyles` 重新求值 →
    // `:root` 換成另一組值。所以現階段用**單一 `:root` 區塊**就夠,
    // 不需要(也還不能)寫 `[data-theme="dark"]` —— 那個屬性要等 §3.1 的
    // `CssVarsProvider` 上線才會掛到根節點。
    //
    // 之後的搬遷路徑:`cssVars.js` 建起來時,把這裡改成引入 `cssVars.js` 的輸出即可,
    // 屆時 `getSemanticCssVars(mode)` 會被同一個函式的雙區塊版本取代,色值不動。
    //
    // ─── 任務 1.9:字體堆疊也走同一個 `:root`(§2.1 的 `--font-sans` / `--font-mono`)───
    //
    // 合併而不是另開區塊:兩者的掛載點、生命週期、搬遷去向(`cssVars.js`)都相同,
    // 分成兩個 `:root` 只會讓 emotion 多插一段規則,還多一個「哪個先寫」的順序問題。
    //
    // 字體變數**不吃 `mode`**(字體堆疊與 light / dark 無關),所以 `getFontFamilyCssVars()`
    // 沒有參數;色彩才需要按模式分組。放在展開的後面沒有覆寫風險 ——
    // 兩邊的 key 完全不重疊(`--text-*` / `--border-*` vs `--font-*`)。
    //
    // ─── 任務 1.11:accent 覆寫區塊(`:root[data-accent="x"]` × 10 + 預設)───
    //
    // 色值與選擇器全部來自 `tokens/accents.js`(唯一來源,17.7 會 grep 色碼),
    // 這裡只負責**掛載**,一行選擇器字串都不在本檔出現 —— R11 的守門在
    // `accents.js` 的 `accentSelector()` 單一入口,不是靠人在這裡記得加 `:root`。
    //
    // 為什麼 accent 不併進上面那個 `:root` 區塊:
    // 1. accent 區塊天生是**多個**選擇器(10 組 + 一個 fallback),不是單一 `:root`
    // 2. 併進去會把 1.8 的「色彩類變數就只有兩個」精確斷言弄紅,而紅的原因與 accent 無關
    // 3. 預設區塊寫成 `:root:not([data-accent])`,與 10 個 accent 區塊**互斥** ——
    //    永遠只有一邊命中,不會重演 R11 的插入順序賭博(詳見 `accents.js` 的
    //    `defaultAccentSelector` 註解)
    //
    // 展開在 `':root'` 之後:key 完全不重疊(`:root` vs `:root[data-accent="…"]` /
    // `:root:not([data-accent])`),沒有覆寫風險。
    //
    // ─── 任務 1.12:`--font-scale` 也併進同一個 `:root`(§3.3)───
    //
    // `getFontScaleCssVars(scale)` 產生單一乘數 `--font-scale`,`fontSizeToCss()`
    // 的每個 `calc(<base>px * var(--font-scale))` 都讀它 —— 這是 `theme.typography`
    // 與純 CSS primitives 共用同一個字級乘數的關鍵(§3.3 問題 2)。`scale` 由
    // `createAppTheme(mode, fontSize)` 依 `fontSizeScale` 查出後一路傳進本函式。
    // 變數名以 `--font-` 開頭,和字體堆疊同組,也讓 semanticTokens 的「色彩類變數
    // 只有 1.8 那兩個」精確斷言(它排除 `--font-*`)維持綠燈。
    // ⚠ **`data-density` 不會寫 `--font-scale`**(§3.3:density 只管內距 / gap,
    // 不動字級),密度與字體大小兩個設定因此不會複合乘算。
    MuiCssBaseline: {
      styleOverrides: {
        ':root': {
          ...getSemanticCssVars(mode),
          ...getFontFamilyCssVars(),
          ...getFontScaleCssVars(scale),
        },
        ...getAccentCssBlocks(mode),
        html: {
          colorScheme: isLight ? 'light' : 'dark',
        },
        '*::-webkit-scrollbar': {
          width: '8px',
          height: '8px',
        },
        '*::-webkit-scrollbar-track': {
          backgroundColor: 'transparent',
        },
        '*::-webkit-scrollbar-thumb': {
          backgroundColor: isLight
            ? 'rgba(100, 116, 139, 0.28)'
            : 'rgba(148, 163, 184, 0.24)',
          borderRadius: '999px',
          border: '2px solid transparent',
          backgroundClip: 'padding-box',
        },
        '*::-webkit-scrollbar-thumb:hover': {
          backgroundColor: isLight
            ? 'rgba(100, 116, 139, 0.48)'
            : 'rgba(148, 163, 184, 0.45)',
          border: '2px solid transparent',
          backgroundClip: 'padding-box',
        },
        '*::-webkit-scrollbar-thumb:active': {
          backgroundColor: isLight
            ? 'rgba(0, 82, 255, 0.55)'
            : 'rgba(94, 106, 210, 0.65)',
          border: '2px solid transparent',
          backgroundClip: 'padding-box',
        },
        '*::-webkit-scrollbar-corner': {
          backgroundColor: 'transparent',
        },
      },
    },
    MuiButton: {
      defaultProps: {
        disableElevation: true,
      },
      styleOverrides: {
        root: {
          borderRadius: 8,
          cursor: 'pointer',
          // ─── 任務 1.9:移除 root 的 `textTransform` / `fontWeight` ───
          // 這兩行與 `typography.button`(§5.1:12.5px/500 + `none`)完全重複。
          // MUI 的 `ButtonRoot` 本身就展開 `theme.typography.button`,所以刪掉後
          // 計算結果一模一樣,但字級 / 字重 / 大小寫規則只剩**一個**來源。
          // 留著的話,之後改 §5.1 的按鈕字級會有一處改不到、且看不出誰勝出。
          // ─── 任務 1.4:移除 hover 的 `transform: translateY(-1px)` ───
          // design-system.md §5.1 明確寫「按鈕不做 translateY(-1px) hover」,
          // v2 的 hover 一律以底色 / 框線變化表達(§5.1 三變體:primary 底與框轉
          // accent-600、outline 框轉 border-strong + 底轉 surface-hover、
          // ghost 底轉 surface-hover)。
          //
          // 移除後不需補任何 hover 樣式,也不需引入新色碼:
          // contained 六個語意色在下方各自有 `&:hover` 的 backgroundColor;
          // outlined / text 走 MUI v5 預設,而預設的 hover 本來就只動
          // background-color 與 border-color(`Button.js` 取
          // `alpha(palette[color].main, action.hoverOpacity)`),已符合規範。
          //
          // transition 一併由 `all` 收斂為實際會變的四個屬性:留著 `all`,
          // 任何一處在頁面 sx 補上 transform 都會再度位移起來,
          // 等於這次只拿掉一行、沒有把決策固定住。
          // 時長維持 200ms —— §6 的動效時長表(hover 0.12s / 過場 0.15s)
          // 屬全域動效收斂,不在 1.4 範圍。
          transition:
            'background-color 200ms ease-out, border-color 200ms ease-out, color 200ms ease-out, box-shadow 200ms ease-out',
        },
        sizeSmall: {
          height: 32,
          padding: '4px 12px',
          fontSize: '12.5px',
        },
        sizeMedium: {
          height: 38,
          padding: '8px 16px',
          fontSize: '13.5px',
        },
        sizeLarge: {
          height: 44,
          padding: '10px 20px',
          fontSize: '14.5px',
        },
        outlined: ({ theme }) => ({
          borderColor: isLight ? '#D2DBE0' : 'rgba(255,255,255,0.22)',
          backgroundColor: isLight ? '#FFFFFF' : 'rgba(255,255,255,0.06)',
          color: (theme.vars || theme).palette.text.primary,
          boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
          cursor: 'pointer',
          '&:hover': {
            borderColor: isLight ? '#94A3B8' : 'rgba(255,255,255,0.38)',
            backgroundColor: isLight ? '#F1F5F9' : 'rgba(255,255,255,0.14)',
          },
        }),
        outlinedInherit: ({ theme }) => ({
          borderColor: isLight ? '#D2DBE0' : 'rgba(255,255,255,0.22)',
          backgroundColor: isLight ? '#FFFFFF' : 'rgba(255,255,255,0.06)',
          color: (theme.vars || theme).palette.text.primary,
          boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
          cursor: 'pointer',
          '&:hover': {
            borderColor: isLight ? '#94A3B8' : 'rgba(255,255,255,0.38)',
            backgroundColor: isLight ? '#F1F5F9' : 'rgba(255,255,255,0.14)',
          },
        }),
        text: ({ theme }) => ({
          color: (theme.vars || theme).palette.text.primary,
          cursor: 'pointer',
          '&:hover': {
            backgroundColor: isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.08)',
          },
        }),
        // ─── Contained 按鈕：前景色交給 palette[color].contrastText，disabled 灰階 ───
        // R3：移除原本的 `color: '#FFFFFF !important'`。MUI 的 contained 預設樣式已套用
        // `palette[color].contrastText`，六個語意色（primary / secondary / success /
        // error / warning / info）各自取自己的 token，light / dark 都不會再被白色壓掉。
        // disabled 的 `!important` 一併移除 —— 它原本只是為了蓋掉上面那條硬編白色；
        // styleOverrides 插在 MUI 預設樣式之後，同特異性下本來就會勝出。
        contained: {
          '&.Mui-disabled': {
            color: isLight ? 'rgba(0,0,0,0.38)' : 'rgba(255,255,255,0.3)',
            background: isLight ? '#D1D5DB' : 'rgba(255,255,255,0.12)',
            boxShadow: 'none',
          },
        },
        containedPrimary: isLight
          ? {
              background: 'linear-gradient(135deg, #0052FF 0%, #4D7CFF 100%)',
              boxShadow: '0 2px 8px rgba(0,82,255,0.25)',
              '&:hover': {
                background: 'linear-gradient(135deg, #003ACC 0%, #0052FF 100%)',
                boxShadow: '0 4px 16px rgba(0,82,255,0.35)',
              },
            }
          : {
              backgroundColor: '#5E6AD2',
              boxShadow: '0 2px 8px rgba(94,106,210,0.3)',
              '&:hover': {
                backgroundColor: '#6872D9',
                boxShadow: '0 4px 16px rgba(94,106,210,0.4)',
              },
            },
        containedError: isLight
          ? {
              backgroundColor: '#EF4444',
              '&:hover': { backgroundColor: '#DC2626' },
            }
          : {
              backgroundColor: '#F87171',
              '&:hover': { backgroundColor: '#EF4444' },
            },
        containedSecondary: isLight
          ? {
              backgroundColor: '#6366F1',
              '&:hover': { backgroundColor: '#4F46E5' },
            }
          : {
              backgroundColor: '#818CF8',
              '&:hover': { backgroundColor: '#6366F1' },
            },
        containedSuccess: isLight
          ? {
              backgroundColor: '#22C55E',
              '&:hover': { backgroundColor: '#16A34A' },
            }
          : {
              backgroundColor: '#34D399',
              '&:hover': { backgroundColor: '#22C55E' },
            },
        containedWarning: isLight
          ? {
              backgroundColor: '#F59E0B',
              '&:hover': { backgroundColor: '#D97706' },
            }
          : {
              backgroundColor: '#FBBF24',
              '&:hover': { backgroundColor: '#F59E0B' },
            },
        containedInfo: isLight
          ? {
              backgroundColor: '#3B82F6',
              '&:hover': { backgroundColor: '#2563EB' },
            }
          : {
              backgroundColor: '#60A5FA',
              '&:hover': { backgroundColor: '#3B82F6' },
            },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: isLight
          ? {
              borderRadius: 16,
              border: '1px solid #E2E8F0',
              boxShadow: '0 1px 3px rgba(0,0,0,0.08), 0 1px 2px rgba(0,0,0,0.06)',
              transition: 'all 200ms ease-out',
              '&:hover': {
                boxShadow: '0 4px 12px rgba(0,0,0,0.1), 0 2px 4px rgba(0,0,0,0.06)',
              },
            }
          : {
              borderRadius: 16,
              backgroundColor: '#162230',
              border: '1px solid rgba(255,255,255,0.12)',
              boxShadow: '0 2px 8px rgba(0,0,0,0.25)',
              transition: 'all 200ms ease-out',
              '&:hover': {
                backgroundColor: '#1A2838',
                border: '1px solid rgba(255,255,255,0.18)',
              },
            },
      },
    },
    MuiPaper: {
      styleOverrides: {
        // ─── Paper 只管通用表面,Dialog 的表面交給 MuiDialog ───
        // 任務 1.3:移除原本寫在這裡的 `&.MuiDialog-paper` 特例(一顆硬編的深藍紫色碼,
        // 既不在 token 內、也和 palette 的任何一格都不吻合),
        // 而且它用 `&.MuiDialog-paper` 拉高特異性(0,2,0)來蓋自己上一行的半透明底,
        // 屬於「同一個覆寫互相打架」的結構。
        //
        // 但不能只刪不補:下面那行 `rgba(255,255,255,0.04)` 會套到**每一個** Paper,
        // 包含 Dialog 的 paper —— 半透明底疊在 backdrop 上會讓對話框變成透光的,
        // 這是視覺回歸。所以特例改寫成下方獨立的 `MuiDialog.paper` 覆寫,
        // 直接取 `palette.background.paper`(不透明、且是語意 token)。
        root: isLight
          ? {
              borderRadius: 12,
              boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
            }
          : {
              borderRadius: 12,
              backgroundColor: '#162230',
              backgroundImage: 'none',
              boxShadow: 'none',
            },
        outlined: isLight
          ? {
              border: '1px solid #E2E8F0',
              boxShadow: 'none',
            }
          : {
              border: '1px solid rgba(255,255,255,0.12)',
              backgroundColor: '#162230',
              boxShadow: 'none',
            },
      },
    },
    // ─── Dialog 表面:接手原本硬編在 MuiPaper 的 .MuiDialog-paper 特例(任務 1.3)───
    // 為什麼這條蓋得過 MuiPaper.root 的 `rgba(255,255,255,0.04)`:
    // MUI 的 DialogPaper 是 `styled(Paper, { name: 'MuiDialog', slot: 'Paper' })`,
    // emotion 會把兩層的樣式**攤平進同一個 class**,順序是
    // Paper 基底 → MuiPaper.styleOverrides → Dialog 基底 → MuiDialog.styleOverrides。
    // 同一個宣告區塊裡後寫的贏,所以這裡用平的選擇器(特異性 0,1,0)就夠,
    // 不必再靠 `&.MuiDialog-paper` 這種提權寫法。
    //
    // 寫成 callback + `(theme.vars || theme)` 是 MUI 的 CSS 變數安全寫法:
    // 現在是 `createTheme`(無 `theme.vars`)→ 取 `theme.palette`;
    // Stage 1 依 gap-analysis §3.1(已定案選項 B)換成 `experimental_extendTheme`
    // + `CssVarsProvider` 之後,同一行會自動變成 `var(--mui-palette-background-paper)`,
    // 這裡不用改第二次。
    //
    // `backgroundImage: 'none'` 要留:dark 模式下 MUI Paper 會依 elevation
    // 疊一層白色 overlay 漸層(Dialog 預設 elevation=24),不關掉會把語意底色沖淡。
    MuiDialog: {
      styleOverrides: {
        paper: ({ theme }) => ({
          backgroundColor: (theme.vars || theme).palette.background.paper,
          backgroundImage: 'none',
        }),
      },
    },
    // ─── 輸入框 hover 框線改吃 `--border-strong`(任務 1.8)───
    //
    // 規範 §2.1 給 `--border-strong` 的兩個用途,第一個就是「hover 框線」,
    // 而全站現有的 hover 框線就只有這兩處(`MuiTextField` 與 `MuiOutlinedInput`
    // 各寫了一份同樣的 `&:hover fieldset`)。所以新 token 一上線就有真實消費端,
    // 不是先擺著的死 token。
    //
    // 順手清掉原本 light `#CBD5E1` / dark `rgba(255,255,255,0.16)` 兩組字面色 ——
    // 它們本來就是「比 border 深一階」的手算值,現在由 token 供應(17.7 的減項)。
    //
    // `root` 由物件改成 callback 是為了拿到 `theme`,好走
    // `(theme.vars || theme)` 這條前瞻寫法(同 1.3 / 1.5 的處理)。
    // 其餘幾行(標準框線、focus 框線、圓角)不在 1.8 範圍內,原樣保留:
    // 標準框線屬 v2 語意色換值那條驗收、focus 色屬 accent 機制(1.11)。
    MuiTextField: {
      styleOverrides: {
        root: ({ theme }) => ({
          '& .MuiOutlinedInput-root': {
            borderRadius: 8,
            backgroundColor: isLight ? '#FFFFFF' : 'rgba(11, 18, 27, 0.75)',
            transition: 'all 200ms ease-out',
            '& fieldset': {
              borderColor: isLight ? '#E2E8F0' : 'rgba(255,255,255,0.18)',
              transition: 'border-color 200ms ease-out',
            },
            '&:hover fieldset': {
              borderColor: borderStrong(theme),
            },
            '&.Mui-focused fieldset': {
              borderColor: isLight ? '#0052FF' : '#5E6AD2',
              borderWidth: 2,
            },
          },
        }),
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: ({ theme }) => ({
          borderRadius: 8,
          backgroundColor: isLight ? '#FFFFFF' : 'rgba(11, 18, 27, 0.75)',
          '& fieldset': {
            borderColor: isLight ? '#E2E8F0' : 'rgba(255,255,255,0.18)',
          },
          '&:hover fieldset': {
            borderColor: borderStrong(theme),
          },
          '&.Mui-focused fieldset': {
            borderColor: isLight ? '#0052FF' : '#5E6AD2',
          },
        }),
      },
    },
    MuiAccordion: {
      styleOverrides: {
        root: {
          backgroundColor: isLight ? '#FFFFFF' : '#162230',
          border: isLight ? '1px solid #E2E8F0' : '1px solid rgba(255,255,255,0.12)',
          boxShadow: 'none',
          '&:before': {
            display: 'none',
          },
          '&.Mui-expanded': {
            margin: 'auto',
          },
        },
      },
    },
    MuiAccordionSummary: {
      styleOverrides: {
        root: {
          cursor: 'pointer',
          borderRadius: '8px 8px 0 0',
          transition: 'background-color 150ms ease-out',
          '&:hover': {
            backgroundColor: isLight ? 'rgba(0, 0, 0, 0.02)' : 'rgba(255, 255, 255, 0.04)',
          },
        },
      },
    },
    MuiDrawer: {
      styleOverrides: {
        paper: {
          borderRight: 'none',
          ...(isLight
            ? {
                backgroundColor: '#FFFFFF',
                borderRight: '1px solid #E2E8F0',
              }
            : {
                backgroundColor: '#0D141F',
                borderRight: '1px solid rgba(255,255,255,0.10)',
              }),
        },
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: {
          boxShadow: 'none',
          ...(isLight
            ? {
                backgroundColor: '#FFFFFF',
                borderBottom: '1px solid #E2E8F0',
              }
            : {
                backgroundColor: '#0B121B',
                borderBottom: '1px solid rgba(255,255,255,0.10)',
              }),
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        // ─── Chip 預設吃 sans,mono 改為呼叫端 opt-in ───
        // 任務 1.2:移除原本寫在 root 的 `fontFamily: mono`。它讓「成功 / 失敗 /
        // 示範模式 / 工具名」這類中文標籤也被推進等寬字,中文在 JetBrains Mono 裡
        // 沒有字符、會逐字掉到系統 fallback,字重與字寬都對不上。
        //
        // 這裡不再指定 fontFamily —— MUI 的 ChipRoot 本身就是
        // `fontFamily: theme.typography.fontFamily`,拿掉覆寫後自然回到 Inter。
        //
        // 真正需要等寬的是路徑 / 檔名 / 副檔名 / 版號 / 時間戳 / git ref / 快捷鍵
        // (`design-system.md` §3 字級表末段)。這類 Chip 在呼叫端加
        // `data-mono="true"` 明確 opt-in,例如:
        //
        //   <Chip label={`.${ext}`} size="small" data-mono="true" />
        //
        // 用 data 屬性而不是 `sx={{ fontFamily: ... }}`,是因為 MUI 的 sx `fontFamily`
        // 會先去查 `theme.typography[值]`;本 theme 有一個 `typography.monospace`
        // **物件**,所以 `sx={{ fontFamily: 'monospace' }}` 會解析成物件而靜默失效。
        // data 屬性繞過這個陷阱,而且字體字串只留在 tokens 一處。
        root: {
          borderRadius: 8,
          // ─── 任務 1.9:chip 字級接上 §3 列 11(欄位標籤 / 面板副標 / chip 12px/500)───
          // 原本是字面的 `0.75rem` + `500`,值雖然剛好等於 12px/500,但來源在 theme
          // 自己身上,§3 那一列改動時這裡改不到。改讀 token 之後只剩一個來源。
          //
          // 為什麼取 `typeRoles` 而不是自己拼 12px:值的來源要留在 token 一處。
          // 任務 1.12 已把 `typeRoles.fieldLabel.fontSize` 變成
          // `max(11px, calc(12px * var(--font-scale)))`,所以 chip 現在會自動跟著
          // 「字體大小」設定縮放(§3.3 要的結果),且 ≤12px 有 11px 保底 ——
          // 本檔這兩行一字未動就吃到了,因為它讀的是 token 不是字面值。
          // (scale = 1 時 `max(11px, calc(12px * 1))` = 12px,與改版前等價。)
          //
          // 只搬 fontSize / fontWeight,不整份展開 role:role 帶的 `lineHeight`
          // 會動到 Chip 固定高度內的文字垂直對齊,而 §5.10 的 chip 完整規格
          // (radius / padding / soft 底 / 兩種變體)是 Stage 3 的工作。
          fontSize: typeRoles.fieldLabel.fontSize,
          fontWeight: typeRoles.fieldLabel.fontWeight,
          transition: 'all 200ms ease-out',
          '&[data-mono="true"]': {
            fontFamily: fontFamilyMono,
          },
        },
        filled: isLight
          ? {
              backgroundColor: 'rgba(0,82,255,0.08)',
              color: '#0052FF',
            }
          : {
              backgroundColor: 'rgba(94,106,210,0.15)',
              color: '#818CF8',
            },
        outlined: isLight
          ? {
              borderColor: '#E2E8F0',
              color: '#64748B',
            }
          : {
              borderColor: 'rgba(255,255,255,0.10)',
              color: '#8A8F98',
            },
      },
    },
    // ─── 導覽選中態:soft accent 底 + accent 字,取消左側色條(任務 1.5)───
    // `design-system.md` §5.17 與 `gap-analysis.md` §3 的對照表都寫明 v2 的 `.nav-item`
    // active 是「底 --accent-soft + accent 字 + weight 500(無左側粗邊)」,
    // 所以 `borderLeft: '3px solid …'` 兩條(light / dark 各一)整條移除。
    //
    // 順帶解掉的問題:`ListItemButton` 是 `box-sizing: border-box`,選中時多出的 3px
    // 左邊框會把 icon 與文字往右推 3px,切頁時整列看起來會抖一下。
    //
    // 左色條拿掉之後,選中態的辨識就只剩底色,所以這裡把規範的另一半補上 ——
    // 加 accent 前景色(`&.Mui-selected` 內的 `color`,會由 `ListItemText` 的
    // Typography 繼承)。`ListItemButton` 全專案只有 `Layout/Sidebar.jsx` 在用,
    // 這條覆寫的作用範圍就是導覽本身,不會外溢到其他頁面。
    //
    // 色值不再硬編:
    //   底  = `alpha(palette.primary.main, …)`,等價於規範的 `--accent-soft`
    //   前景 = light 取 `primary.dark`(≈ accent-600)、dark 取 `primary.light`
    //          (≈ accent-300),即規範 §2.4 的 `--accent-fg` 分工。
    //          §3.1 已定案**禁用 `color="primary"`**(那是 accent-500 填色用的)。
    // 兩者都改吃 palette,`data-accent` 在 1.11 上線後會自動跟著換色;
    // 留著原本的 `rgba(0,82,255,0.08)` / `rgba(94,106,210,0.12)` 則會鎖死在藍色。
    //
    // transition 一併由 `all` 收斂為實際會變的兩個屬性(與任務 1.4 同理):
    // 留著 `all`,之後任何一處再補回邊框都會連著寬度一起動畫,決策就沒鎖住。
    MuiListItemButton: {
      styleOverrides: {
        root: ({ theme }) => ({
          borderRadius: 8,
          margin: '2px 8px',
          transition: 'background-color 200ms ease-out, color 200ms ease-out',
          '&.Mui-selected': {
            backgroundColor: accentSoft(theme, isLight ? 0.08 : 0.12),
            color: accentFg(theme, isLight),
            '&:hover': {
              backgroundColor: accentSoft(theme, isLight ? 0.12 : 0.18),
            },
          },
          '&:hover': isLight
            ? { backgroundColor: 'rgba(0,0,0,0.04)' }
            : { backgroundColor: 'rgba(255,255,255,0.04)' },
        }),
      },
    },
    // ─── Menu 表面:同一顆深藍紫硬編色的第二處(任務 1.3)───
    // 和 MuiDialog 一樣的處理:改讀 `palette.background.paper`,並用
    // `(theme.vars || theme)` 讓它在 §3.1 切到 CSS 變數後不必再改。
    // 順手拿掉 light / dark 分支 —— 兩邊要的都是「不透明的 paper 表面」,
    // 差異已經寫在 palette 裡了,theme 覆寫不需要再自己分一次。
    MuiMenu: {
      styleOverrides: {
        paper: ({ theme }) => ({
          backgroundColor: (theme.vars || theme).palette.background.paper,
          backgroundImage: 'none',
        }),
      },
    },
    MuiDivider: {
      styleOverrides: {
        root: {
          borderColor: isLight ? '#E2E8F0' : 'rgba(255,255,255,0.12)',
        },
      },
    },
    MuiLinearProgress: {
      styleOverrides: {
        root: {
          borderRadius: 4,
          backgroundColor: isLight ? '#E2E8F0' : 'rgba(255,255,255,0.08)',
        },
      },
    },
  };
};

export const lightTheme = createTheme({
  ...baseTheme,
  typography: getTypography('light'),
  palette: lightPalette,
  // 預設 scale = 1(medium):`getComponents` 會把 `--font-scale: 1` 落進 `:root`
  components: getComponents('light'),
});

export const darkTheme = createTheme({
  ...baseTheme,
  typography: getTypography('dark'),
  palette: darkPalette,
  components: getComponents('dark'),
});

/**
 * 根據字體大小建立主題
 * @param {'light'|'dark'} mode - 主題模式
 * @param {'small'|'medium'|'large'} fontSize - 字體大小
 */
export const createAppTheme = (mode, fontSize = 'medium') => {
  // 未知設定退回 scale 1(與 §3.3 一致);縮放不再乘進 typography,而是經
  // `getComponents` 落成 `:root { --font-scale }`,由 `calc()` 在 runtime 讀取。
  const scale = fontSizeScale[fontSize] || 1;
  const palette = mode === 'dark' ? darkPalette : lightPalette;
  return createTheme({
    ...baseTheme,
    typography: getTypography(mode),
    palette,
    components: getComponents(mode, scale),
  });
};

// Terminal colors —— 任務 Stage 4：收斂至 tokens/terminal.js 單一真值來源
export { terminalColors } from './tokens/terminal';

