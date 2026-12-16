/**
 * 語意色 token(Stage 1 / Token 層)
 *
 * 全站**唯一**的語意色來源。`src/theme/tokens/` 以外的檔案(含 theme 自己的元件覆寫、
 * 各頁面的 `sx`)都不得再出現字面色碼 —— 任務 17.7 會 grep
 * `#[0-9A-Fa-f]{3,6}`,只允許本目錄命中。
 *
 * 對應規範:`design-system.md` §2.1 主題語意色表。
 *
 * ─── 目前只收兩級(任務 1.8)───
 * 本檔刻意**不是**一次搬完 §2.1 的 10 列。§2.1 其餘 8 列(`--bg` / `--surface` /
 * `--surface-2` / `--surface-hover` / `--border` / `--text` / `--text-secondary` /
 * `--grid-line`)在 v1 都已經有對應的 palette 欄位(`background.default` /
 * `background.paper` / `divider` / `text.primary` / `text.secondary`),
 * 它們要換的是**值**不是**結構**,屬 Stage 1「全站底色/文字/框線變為 v2 語意色」
 * 那條驗收,與本任務分開。
 *
 * 1.8 要補的是 v1 **結構上沒有的兩級**:
 *
 * | token             | light     | dark      | 用途                          |
 * |-------------------|-----------|-----------|-------------------------------|
 * | `--text-tertiary` | `#7E909B` | `#647782` | 表頭、時間戳、placeholder     |
 * | `--border-strong` | `#B9C5CC` | `#3A4F5C` | hover 框線、checkbox 未選框    |
 *
 * v1 的文字只有 primary / secondary 兩級、框線只有單一 `divider`,
 * 少的這兩級是 `gap-analysis.md` §3 對照表點名的缺口(「缺 tertiary 級」/「缺 strong 級」)。
 *
 * ⚠ `--text-tertiary` 的可及性限制(`design-system.md` §7 第 2 條):
 * light 模式下 `#7E909B` 疊在 `--surface` 上只有約 3.4:1,**只可用於 11~12px 的
 * 非必要輔助文字**(面板副標、時間戳、表頭、空狀態說明、kpi-delta 的「vs 昨日」後綴),
 * **不可承載關鍵資訊**。關鍵文字一律 `--text-secondary` 以上。
 */

/**
 * 兩級新 token 的實際色值,依主題模式分組。
 *
 * key 用 camelCase(JS 慣例、可直接餵給 palette),CSS 自訂屬性名稱另由
 * `semanticCssVarNames` 對照,兩邊不重複寫死色碼。
 */
export const semanticColors = {
  light: {
    textTertiary: '#7E909B',
    borderStrong: '#B9C5CC',
  },
  dark: {
    textTertiary: '#647782',
    borderStrong: '#3A4F5C',
  },
};

/**
 * camelCase key → `design-system.md` §2.1 的 CSS 自訂屬性名稱。
 *
 * Stage 3 的 primitives 與 §5.x 各節是直接寫 `var(--text-tertiary)` /
 * `var(--border-strong)` 的純 CSS 消費端,所以規範用名必須原樣出現在 `:root`。
 * 這張對照表是「JS 名 ↔ CSS 名」的單一真值,新增 token 時兩邊一起長。
 */
export const semanticCssVarNames = {
  textTertiary: '--text-tertiary',
  borderStrong: '--border-strong',
};

/**
 * 取某個模式的語意色。未知模式一律退回 light(與 `createAppTheme` 的
 * `mode === 'dark' ? dark : light` 判斷一致,不會有第三種結果)。
 *
 * @param {'light'|'dark'} mode
 * @returns {{ textTertiary: string, borderStrong: string }}
 */
export const getSemanticColors = (mode) => semanticColors[mode === 'dark' ? 'dark' : 'light'];

/**
 * 產生要塞進 `:root` 的 CSS 自訂屬性宣告。
 *
 * 回傳形狀直接吃得下 emotion / MUI 的 style 物件:
 *   `{ '--text-tertiary': '#7E909B', '--border-strong': '#B9C5CC' }`
 *
 * 掛載點見 `src/theme/index.js` 的 `MuiCssBaseline` 覆寫。等 §3.1 定案的
 * `experimental_extendTheme` + `CssVarsProvider` 上線、`cssVars.js` 建起來之後,
 * 這個函式的呼叫端會從 `MuiCssBaseline` 搬到 `cssVars.js`,並改為輸出
 * `:root` / `:root[data-theme="dark"]` 兩個區塊 —— 本函式本身與色值都不用改。
 *
 * @param {'light'|'dark'} mode
 * @returns {Record<string, string>}
 */
export const getSemanticCssVars = (mode) => {
  const colors = getSemanticColors(mode);

  return Object.entries(semanticCssVarNames).reduce((vars, [key, cssVarName]) => {
    vars[cssVarName] = colors[key];
    return vars;
  }, {});
};
