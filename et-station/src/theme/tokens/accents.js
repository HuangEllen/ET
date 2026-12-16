/**
 * accent(主色)token(Stage 1 / Token 層 / 任務 1.11)
 *
 * 全站**唯一**的 accent 色來源,10 組主色 × 6 個停點。`src/theme/tokens/` 以外的
 * 檔案(含 theme 自己的元件覆寫、各頁面的 `sx`)都不得再出現 accent 字面色碼 ——
 * 任務 17.7 會 grep `#[0-9A-Fa-f]{3,6}`,只允許本目錄命中。
 *
 * 對應規範:
 * - `design-system.md` §2.4 主色(10 組)+ 明暗取用規則
 * - `design-system.md` §2.5 `color-mix(in oklch, …)` 的瀏覽器門檻
 * - `gap-analysis.md` §3.1 已定案的四條 accent 實作約定(見下方「四條約定」)
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * 本檔存在的理由 = R11:選擇器特異性打架
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * `gap-analysis.md` §3.1 / R11 記錄的地雷:accent 覆寫如果寫成**裸的**
 * `[data-accent="flare"]`,它與 MUI 色彩模式產生的 `[data-theme="dark"]`
 * 特異性完全相同(兩者都只有一個屬性選擇器),而兩個屬性又掛在**同一個根節點**上 ——
 * 誰贏只能由樣式插入順序決定,但 MUI 的變數是 runtime 由 emotion 注入的,順序不保證。
 *
 * 症狀:**light 模式切 accent 正常,dark 模式切 accent 有時沒反應**,重整後行為
 * 可能又不同。沒有任何錯誤訊息,極難查。
 *
 * 解法就是選擇器前面那三個字:`:root`。`:root[data-accent="x"]` 多帶一個
 * pseudo-class,特異性穩定高於 `[data-theme="dark"]`,勝負與插入順序無關。
 * (§3.1 把它記成 0,1,1;按 CSS Selectors 4 的算法 `:root` 記在「class 欄」,
 * 精確值是 0,2,0 對 0,1,0。兩種算法的**排序結論一致**,accent 區塊必勝。)
 *
 * **所以本檔不讓任何呼叫端自己拼選擇器字串** —— 唯一的入口是
 * `accentSelector(id)`。10 個區塊全部由它產生,想寫出裸的 `[data-accent="x"]`
 * 得先改這個函式,而 `__tests__/renderer/theme/accentTokens.test.jsx` 的
 * 回歸守門會立刻紅。這是任務 1.11 的核心:讓 R11 這個 bug 沒有出現的餘地。
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * §3.1 的四條約定,在本檔的落點
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * | 約定 | 落點 |
 * |------|------|
 * | 一律 `:root[data-accent="x"]`,不可裸寫 | `accentSelector()` 單一入口 |
 * | 每組同時給 `main` + `mainChannel`(空格分隔 RGB) | `hexToRgbChannel()` 自動產生 |
 * | 另開 `--accent-fg`(light 600 / dark 300),**禁用 `color="primary"`** | `accentFgStops` |
 * | 全部收在 `src/theme/index.js` 一處掛載 | `getAccentCssBlocks()` 的唯一呼叫端 |
 *
 * ⚠ **`--mui-palette-primary-mainChannel` 不是可選的。** §3.1 實測:MUI v5 有 17 個
 * 元件走 `theme.vars ? rgba(${…mainChannel} / opacity) : alpha(…)` 的雙分支
 * (Switch / LinearProgress / Checkbox / Radio / Divider / Paper / TableCell…)。
 * 只覆寫 `main` 而漏了 `mainChannel`,這些元件的**半透明**狀態(Switch 軌道、
 * LinearProgress 底槽、hover ripple)會停在種子色,切 accent 只換一半。
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * 目前的掛載狀態(過渡期,不是最終形態)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * §3.1 已定案要換成 `experimental_extendTheme` + `CssVarsProvider`,但那是 Stage 1
 * 另一條獨立工作(要一併處理 `attribute: 'data-theme'`、`cssVars.js`、
 * `src/index.js` 掛根節點屬性)。1.11 只負責**把 accent 區塊生出來、且選擇器形狀
 * 一次寫對**,掛載沿用 1.8 / 1.9 已經建好的 `MuiCssBaseline.styleOverrides` 路徑。
 *
 * 換 `CssVarsProvider` 之後本檔**一行都不用改** —— 屆時 `getAccentCssBlocks()` 的
 * 呼叫端從 `src/theme/index.js` 的 `MuiCssBaseline` 搬到 `cssVars.js`,輸出形狀
 * (`{ 選擇器: { CSS 變數: 值 } }`)兩邊都吃得下。
 *
 * **還沒做、不在 1.11 範圍**:根節點掛 `data-accent` 屬性、`AppContext` 的 accent
 * 狀態與持久化、Settings 的 accent 選色 UI(Stage 1 其他項與 15.3)。也就是說本檔
 * 現在產生的 10 個區塊在 runtime 全部**不命中**(根節點沒有 `data-accent`),
 * 只有下面的預設區塊在生效 —— 這是預期狀態,不是壞的。
 */

/**
 * 6 個停點,**由淺到深**。
 *
 * §2.4 的表格欄位順序是 `500 / 600 / 700 / 300 / 100 / 50`(以主色 500 開頭,
 * 方便人眼對照),但輸出 CSS 時用由淺到深:`--accent-50` … `--accent-700` 排下來,
 * 讀 devtools 時階梯感一眼可見。**兩種順序只是呈現差異,值完全相同。**
 *
 * §2.4 開頭寫「每組提供 7 個停點」,實際表格只有 6 欄。以**表格為準**取 6 個 ——
 * 第 7 個(推測是 200 或 400)規範沒有給值,憑空插值會變成第二個真值來源。
 */
export const accentStops = [50, 100, 300, 500, 600, 700];

/**
 * 通用組的 5 個 id(§2.4 第一張表,soft 一律 14%)。
 * 對應 Tailwind 的同名色階,是「使用者可能已經習慣」的那一組。
 */
export const genericAccentIds = ['indigo', 'teal', 'emerald', 'rose', 'amber'];

/**
 * ET 專屬組的 5 個 id(§2.4 第二張表,soft 15%、`signal` 16%)。
 * `ufo` 是品牌預設色,見 `DEFAULT_ACCENT_ID`。
 */
export const etAccentIds = ['ufo', 'plasma', 'ion', 'signal', 'flare'];

/**
 * 10 組 accent 的 id,順序 = 通用組 5 個 → ET 組 5 個。
 *
 * 這個順序就是 Settings「外觀」區選色器的呈現順序(15.3),所以不要隨手重排。
 */
export const accentIds = [...genericAccentIds, ...etAccentIds];

/**
 * 品牌預設 accent。§2.1 的四個 `data-*` 開關表寫明 `data-accent` 預設 `ufo`,
 * §2.4 第二張表也標注「`ufo` 是品牌預設色」。
 *
 * 根節點**還沒有** `data-accent` 屬性(見檔頭「目前的掛載狀態」),所以預設值
 * 現在是靠 `defaultAccentSelector` 這個區塊生效的,不是靠屬性值。
 */
export const DEFAULT_ACCENT_ID = 'ufo';

/**
 * **§2.4 的權威色值,全站唯一一份。**
 *
 * 資料形狀刻意做成 `{ id: { 停點: hex } }` 而不是 `{ id: [hex, hex, …] }`:
 * 停點是 50/100/300/500/600/700 這種**跳號**,用陣列索引取值(`palette[3]` 是 500?)
 * 是純粹的自找麻煩。用停點數字當 key,`accentPalettes.flare[600]` 讀起來就是規範表格。
 *
 * key 用數字而非字串('500'):JS 物件 key 一律轉字串,`p[500]` 與 `p['500']` 等價,
 * 寫成數字只是為了和 `accentStops` 的數字陣列對得上,不必來回轉型。
 */
export const accentPalettes = {
  // ─── 通用組(§2.4 第一張表)───
  indigo: {
    50: '#EEF2FF',
    100: '#E0E7FF',
    300: '#A5B4FC',
    500: '#6366F1',
    600: '#4F46E5',
    700: '#4338CA',
  },
  teal: {
    50: '#ECFEFF',
    100: '#CFFAFE',
    300: '#67E8F9',
    500: '#06B6D4',
    600: '#0891B2',
    700: '#0E7490',
  },
  emerald: {
    50: '#ECFDF5',
    100: '#D1FAE5',
    300: '#6EE7B7',
    500: '#10B981',
    600: '#059669',
    700: '#047857',
  },
  rose: {
    50: '#FFF1F2',
    100: '#FFE4E6',
    300: '#FDA4AF',
    500: '#F43F5E',
    600: '#E11D48',
    700: '#BE123C',
  },
  amber: {
    50: '#FFFBEB',
    100: '#FEF3C7',
    300: '#FCD34D',
    500: '#F59E0B',
    600: '#D97706',
    700: '#B45309',
  },
  // ─── ET 專屬組(§2.4 第二張表)───
  ufo: {
    50: '#E6FAFE',
    100: '#C2F2FC',
    300: '#5FE0F4',
    500: '#1CC8E6',
    600: '#0FA6C6',
    700: '#0D7F99',
  },
  plasma: {
    50: '#E6FBF2',
    100: '#C2F4DF',
    300: '#5FE5AD',
    500: '#1FCB86',
    600: '#14A86C',
    700: '#108056',
  },
  ion: {
    50: '#EEF3FE',
    100: '#DAE4FD',
    300: '#9BB6F7',
    500: '#5279EC',
    600: '#3B61D4',
    700: '#2E4DAB',
  },
  signal: {
    50: '#FEF6E8',
    100: '#FCEABF',
    300: '#F7CE66',
    500: '#F0A91E',
    600: '#D08A0F',
    700: '#A2690C',
  },
  flare: {
    50: '#FEECEF',
    100: '#FCD1DA',
    300: '#F58BA0',
    500: '#EC3C5E',
    600: '#D32249',
    700: '#A91A3A',
  },
};

/**
 * 每組 accent 的 `--accent-soft` 混色百分比(§2.4:通用組 14%、ET 組 15%、
 * `signal` 16%)。
 *
 * **為什麼不是一個常數 14%:** ET 組的三顆亮色(`ufo` 青、`plasma` 綠、`signal` 黃)
 * 明度比通用組高,14% 疊在 `--surface` 上幾乎看不出底色。`signal`(#F0A91E,
 * 六顆裡最亮)再多 1% 才讀得出來。這是規範量出來的值,不是可以「統一一下」的雜訊。
 */
export const accentSoftPercents = {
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

/**
 * 停點 → `design-system.md` §2.4 的 CSS 自訂屬性名稱。
 *
 * 與 `tokens/semantic.js` 的 `semanticCssVarNames`、`tokens/typography.js` 的
 * `fontFamilyCssVarNames` 同一個模式:對照表是「JS 名 ↔ CSS 名」的單一真值。
 * §5.x 各節與 Stage 3 primitives 是直接寫 `var(--accent-500)` 的純 CSS 消費端,
 * 名稱拼錯就是靜默失效(CSS 變數解不到值不報錯)。
 */
export const accentStopCssVarNames = accentStops.reduce((names, stop) => {
  names[stop] = `--accent-${stop}`;
  return names;
}, {});

/**
 * 兩個**衍生**變數的名稱(不是停點,是從停點算出來的)。
 *
 * - `soft` —— §2.4 的 `color-mix` soft 底,面板/chip/選中態的底色
 * - `fg` —— §2.4「明暗取用規則」抽出來的前景色 token
 */
export const accentDerivedCssVarNames = {
  soft: '--accent-soft',
  fg: '--accent-fg',
};

/**
 * MUI 那兩個必須一起覆寫的變數名(§3.1 已定案)。
 *
 * 寫成對照表而不是散在字串裡:MUI v6/v7 轉正後變數命名若有調整(R9),
 * 只改這兩行。
 */
export const muiPrimaryCssVarNames = {
  main: '--mui-palette-primary-main',
  mainChannel: '--mui-palette-primary-mainChannel',
};

/**
 * `--accent-fg` 在兩個模式下各取哪一個停點(§2.4「明暗取用規則」)。
 *
 * light 取 600、dark 取 300 —— soft 底在 light 是淺色、在 dark 是深色,
 * 前景色必須跟著反向走才有對比。填色(按鈕底、進度條、dot、focus ring)
 * 兩個模式都用 500,那條規則不需要 token,直接用 `--accent-500`。
 *
 * §3.1 記的獨立陷阱:MUI 的 `color="primary"` 對文字/圖示取
 * `palette.primary.main`(= 500),**只會給填色那一級**。所以 §3.1 明文
 * **禁用 `color="primary"` 取前景色**,一律吃這裡產生的 `--accent-fg`。
 * 沒有這個 token,同一段 `mode === 'dark' ? … : …` 會在 20 個地方各抄一份。
 */
export const accentFgStops = {
  light: 600,
  dark: 300,
};

/**
 * hex → **空格分隔**的 RGB 通道字串,例:`'#EC3C5E'` → `'236 60 94'`。
 *
 * 這是 §3.1 定案的第二條約定「每組 accent 需同時提供 `mainChannel`,
 * 由 `accents.js` 自動產生」的實作。空格分隔是 MUI v5 的 channel 格式,
 * 供 `rgba(var(--mui-palette-primary-mainChannel) / 0.12)` 這種現代 `rgba()`
 * 語法做 alpha 合成 —— **逗號分隔在這個語法裡是無效的**,會整條宣告失效。
 *
 * 自動產生而不是在表格裡多開一欄手寫:10 組 × 3 個通道 = 30 個數字,
 * 手抄就是 30 個打錯的機會,而且錯了只會讓半透明狀態偏色,不會報錯。
 *
 * 支援 3 碼縮寫(`#ABC` → `#AABBCC`)是為了讓表格未來能收縮寫值;
 * §2.4 目前 60 個值全是 6 碼。
 *
 * 格式不合就 **throw**:表格打錯字時要在 import 階段就炸,不要讓
 * `'NaN NaN NaN'` 一路流進 CSS 變成靜默的透明色。
 *
 * @param {string} hex `#RGB` 或 `#RRGGBB`(`#` 可省略,大小寫皆可)
 * @returns {string} `'R G B'`,三個 0~255 十進位整數
 */
export const hexToRgbChannel = (hex) => {
  if (typeof hex !== 'string') {
    throw new TypeError(`hexToRgbChannel 需要字串,收到 ${typeof hex}`);
  }

  const raw = hex.trim().replace(/^#/, '');
  const full = raw.length === 3 ? raw.replace(/./g, (char) => char + char) : raw;

  if (!/^[0-9A-Fa-f]{6}$/.test(full)) {
    throw new RangeError(`不是合法的 hex 色碼:${hex}`);
  }

  return [0, 2, 4].map((offset) => parseInt(full.slice(offset, offset + 2), 16)).join(' ');
};

/**
 * **產生 accent 覆寫區塊選擇器的唯一入口。R11 的守門就是這一個函式。**
 *
 * 回傳 `:root[data-accent="<id>"]` —— 開頭的 `:root` 不是排版習慣,是**必要的**
 * (理由見檔頭)。所有 accent 區塊都必須經過這裡取得 key,絕不在別處拼字串:
 * 只要有一處手寫成裸的 `[data-accent="x"]`,dark 模式切 accent 就會變成
 * 靠 emotion 插入順序賭運氣。
 *
 * `id` 不做白名單檢查:呼叫端只有本檔的 `getAccentOverrides()`,它是照
 * `accentIds` 迭代的;測試也會傳未知 id 驗選擇器形狀。加檢查只會擋掉測試。
 *
 * @param {string} id accent id,見 `accentIds`
 * @returns {string} 例:`:root[data-accent="flare"]`
 */
export const accentSelector = (id) => `:root[data-accent="${id}"]`;

/**
 * 預設 accent 區塊的選擇器 —— **根節點還沒掛 `data-accent` 時**生效的那一段。
 *
 * 為什麼是 `:root:not([data-accent])` 而不是裸的 `:root`:
 *
 * 1. **不會和 1.8 / 1.9 的 `:root` 區塊打架。** 那個區塊住著 `--text-tertiary` /
 *    `--border-strong` / `--font-sans` / `--font-mono`,已經有測試在做「色彩類變數
 *    就只有 1.8 的兩個」的精確比對。accent 變數塞進同一個 `:root` 會把那些斷言
 *    全部弄紅,而它們紅的原因跟 accent 毫無關係。
 * 2. **與 10 個 accent 區塊互斥。** 有 `data-accent` 屬性時本區塊不命中、
 *    無屬性時 10 個區塊都不命中,永遠只有一邊在說話 —— 所以兩者誰特異性高
 *    根本不影響結果,不會重演 R11 的順序賭博。
 * 3. 等 `src/index.js` 把 `data-accent` 掛上根節點(Stage 1 另一項)之後,
 *    本區塊自然退場成純粹的 fallback,不需要回來改任何東西。
 */
export const defaultAccentSelector = ':root:not([data-accent])';

/**
 * 產生 `--accent-soft` 的值。
 *
 * `color-mix(in oklch, …)` 需要 Chromium 111+,**Electron 28 = Chromium 120,可用**
 * (§2.5 明文)。用 oklch 而不是 sRGB 混色:sRGB 對亮色系(ufo 青、signal 黃)
 * 混出來會發灰,oklch 在感知明度上等距,soft 底才保得住色相。
 *
 * 混的是 `var(--accent-500)` 而不是 hex 字面值 —— 同一個區塊裡 `--accent-500`
 * 已經宣告過,`var()` 在同一個元素上解得到。這樣 soft 永遠跟著 500 走,
 * 不會出現「500 換了、soft 還停在舊色」的裂縫。
 *
 * @param {number} percent 見 `accentSoftPercents`
 * @returns {string}
 */
export const accentSoftValue = (percent) =>
  `color-mix(in oklch, var(${accentStopCssVarNames[500]}) ${percent}%, transparent)`;

/**
 * 單一 accent 在某個模式下的**完整**變數組(10 個宣告)。
 *
 * 輸出順序刻意固定:6 個停點(由淺到深)→ 2 個衍生 → 2 個 MUI。
 * devtools 裡讀起來是階梯 + 衍生 + 橋接三段,不是亂序。
 *
 * 10 個宣告**一個都不能少**:
 * - 6 個停點 —— §5.x 的純 CSS 消費端(漸層、框線、圖表)直接吃
 * - `--accent-soft` —— 面板 / chip / 導覽選中態的底
 * - `--accent-fg` —— §3.1 禁用 `color="primary"` 之後的唯一前景色來源
 * - MUI 兩個 —— 17 個內建元件的 `theme.vars` 分支(漏 `mainChannel` 見檔頭 ⚠)
 *
 * @param {string} id accent id,見 `accentIds`
 * @param {'light'|'dark'} mode
 * @returns {Record<string, string>}
 */
export const getAccentCssVars = (id, mode) => {
  const palette = accentPalettes[id];

  if (!palette) {
    throw new RangeError(`未知的 accent id:${id}`);
  }

  // 未知模式退回 light,與 `getSemanticColors()` 的 `mode === 'dark' ? … : …`
  // 一致,不會有第三種結果
  const fgStop = accentFgStops[mode === 'dark' ? 'dark' : 'light'];
  const main = palette[500];

  return {
    ...accentStops.reduce((vars, stop) => {
      vars[accentStopCssVarNames[stop]] = palette[stop];
      return vars;
    }, {}),
    [accentDerivedCssVarNames.soft]: accentSoftValue(accentSoftPercents[id]),
    [accentDerivedCssVarNames.fg]: palette[fgStop],
    [muiPrimaryCssVarNames.main]: main,
    [muiPrimaryCssVarNames.mainChannel]: hexToRgbChannel(main),
  };
};

/**
 * 10 個 accent 覆寫區塊,key 全部經 `accentSelector()` 產生。
 *
 * 回傳形狀直接吃得下 emotion / MUI 的 style 物件:
 *   `{ ':root[data-accent="indigo"]': { '--accent-500': '#6366F1', … }, … }`
 *
 * **只有 10 個 accent 區塊**,不含預設區塊 —— 預設區塊的選擇器語意完全不同
 * (互斥的 fallback,見 `defaultAccentSelector`),混在同一個回傳值裡會讓
 * 「所有 key 都必須是 `:root[data-accent="…"]`」這條回歸守門沒辦法乾淨地寫。
 * 要一起掛請用 `getAccentCssBlocks()`。
 *
 * @param {'light'|'dark'} mode
 * @returns {Record<string, Record<string, string>>}
 */
export const getAccentOverrides = (mode) =>
  accentIds.reduce((blocks, id) => {
    blocks[accentSelector(id)] = getAccentCssVars(id, mode);
    return blocks;
  }, {});

/**
 * 預設(`ufo`)區塊,單獨一個函式。理由見 `defaultAccentSelector`。
 *
 * @param {'light'|'dark'} mode
 * @returns {Record<string, Record<string, string>>}
 */
export const getDefaultAccentOverride = (mode) => ({
  [defaultAccentSelector]: getAccentCssVars(DEFAULT_ACCENT_ID, mode),
});

/**
 * **掛載用的單一入口** —— 預設區塊 + 10 個 accent 區塊,共 11 個。
 *
 * 唯一呼叫端是 `src/theme/index.js` 的 `MuiCssBaseline.styleOverrides`
 * (§3.1 定案的「全域樣式收在 `src/theme/index.js` 一處」,R9)。
 *
 * 預設區塊放**前面**只是為了 devtools 的閱讀順序;兩邊互斥,順序不影響結果。
 *
 * @param {'light'|'dark'} mode
 * @returns {Record<string, Record<string, string>>}
 */
export const getAccentCssBlocks = (mode) => ({
  ...getDefaultAccentOverride(mode),
  ...getAccentOverrides(mode),
});
