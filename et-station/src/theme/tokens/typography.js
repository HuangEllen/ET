/**
 * 字體 token(Stage 1 / Token 層)
 *
 * 全站**唯一**的 font-family 來源。`src/theme/tokens/` 以外的檔案(含 theme 自己的
 * 元件覆寫、各頁面的 `sx`)都不得再出現字面的字體名稱字串,一律從這裡引入。
 *
 * 兩個字體堆疊同時以 §2.1 的規範用名(`--font-sans` / `--font-mono`)落地成 CSS
 * 自訂屬性,見下方 `getFontFamilyCssVars()` —— 純 CSS 的消費端(Stage 3 primitives、
 * `globalStyles.js`)才不必再抄一份字體字串。
 *
 * 對應規範:
 * - `design-system.md` §2.1 全域常數(`--font-sans` / `--font-mono` 的堆疊順序)
 * - `design-system.md` §2.1 字體來源(self-host,不走 CDN)
 * - `design-system.md` §3 字級階梯(任務 1.9,見本檔下半)
 * - `design-system.md` §5.10 「chip 用 sans,只有 ext-pill / brand-tag / rule-path
 *   這類技術標記才用 mono」
 *
 * 註:字級階梯(fontSize / fontWeight / letterSpacing / lineHeight)由**任務 1.9**
 * 補進本檔下半;字級的**縮放機制**由**任務 1.12**補上(`gap-analysis.md` §3.3 已定案):
 * 單一 `--font-scale` CSS 變數、級距收窄為 `0.94 / 1 / 1.08`、≤12px 套 `max(11px, …)`
 * 下限、density 不動字級。落點見下方 `fontScaleCssVarName` / `getFontScaleCssVars()`
 * 與 `fontSizeToCss()`。
 */

/**
 * UI 主字體 = §2.1 的 `--font-sans`,**與規範一字不差**。
 * 導覽、內文、表格、按鈕、**以及 Chip 的預設值**都吃這一組。
 * MUI 的 `Chip` 自己就是 `fontFamily: theme.typography.fontFamily`,
 * 所以 theme 不需要(也不應該)再替 Chip 指定字體。
 *
 * ⚠ 中文 fallback 的順序是**刻意的**(§2.1 明文「不要為了統一把中文字體移到前面」):
 * 拉丁字走 Inter,中文因為 Inter 沒有對應字符而逐字掉到
 * PingFang TC(macOS)→ Noto Sans TC → Microsoft JhengHei(Windows 目標平台)。
 * 把中文字體移到 Inter 前面會讓英數也一起換成中文字體的拉丁部分,
 * §3 那些照 Inter x-height 調的負字距(-0.01~-0.03em)全部走鐘。
 *
 * 任務 1.9 換掉舊值 `Inter, …, "Segoe UI", Roboto, sans-serif`:
 * 舊值沒有任何中文字體(`gap-analysis.md` §2.1「中文字體:未指定 → 需補」),
 * 中文完全靠瀏覽器預設字體,在 Windows 上會拿到新細明體之類的襯線字。
 */
export const fontFamilySans =
  '"Inter", -apple-system, BlinkMacSystemFont, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif';

/**
 * 技術標記字體 = §2.1 的 `--font-mono`,**與規範一字不差**。
 * 使用時機(`design-system.md` §3 字級表末段):
 * 路徑、檔名、副檔名、版號、時間戳、git ref、快捷鍵。
 *
 * **不是**所有 Chip 都該用它 —— 中文標籤(狀態、工具名、示範模式)一律留在 sans。
 * Chip 要 mono 請在呼叫端加 `data-mono="true"`,見 `src/theme/index.js` 的 `MuiChip`。
 *
 * 任務 1.9 從舊值移除 `"Fira Code"`:§2.1 的 `--font-mono` 沒有它,
 * Fira Code 只有 §5.16 Terminal 用(`.terminal-body` 是
 * `"Fira Code","JetBrains Mono",Monaco,Consolas,monospace`,另一條獨立的堆疊)。
 * 留在通用 mono 裡會讓路徑 / 版號 / 快捷鍵在 JetBrains Mono 缺字時掉進 Fira Code,
 * 兩套等寬字的字寬不同,同一列的 grid 對不齊。
 *
 * **Terminal 現在不受影響**:`TerminalOutput.jsx` / `TerminalLine.jsx` 各自寫著
 * 自己的 Fira Code 堆疊(硬編),Stage 4 才會收斂到 `tokens/terminal.js`。
 * 也就是本次移除不會讓 Terminal 掉字體 —— 它根本沒在吃這個 token。
 */
export const fontFamilyMono = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

/**
 * 展示字體(light 模式的 h1 / h2)。
 *
 * `gap-analysis.md` §3.2 已定案「移除 Calistoga」—— 這個 token 只是搬家過程中的
 * 落腳處,等該任務把 `public/fonts/Calistoga-Regular.ttf` 與 `@font-face` 一併刪掉時,
 * 連這一條也要移除。
 */
export const fontFamilyDisplay = '"Calistoga", Georgia, serif';

/**
 * JS 名 → `design-system.md` §2.1 的 CSS 自訂屬性名稱。
 *
 * 與 `tokens/semantic.js` 的 `semanticCssVarNames` 同一個模式:對照表是
 * 「JS 名 ↔ CSS 名」的單一真值,新增字體 token 時兩邊一起長。
 *
 * `fontFamilyDisplay` **刻意不列入** —— §2.1 沒有這個變數(規範沒有襯線字體),
 * §3.2 已定案移除 Calistoga,替它開一個 CSS 變數只會讓死碼多一個消費入口。
 */
export const fontFamilyCssVarNames = {
  fontFamilySans: '--font-sans',
  fontFamilyMono: '--font-mono',
};

/**
 * 產生要塞進 `:root` 的字體 CSS 自訂屬性宣告(任務 1.9)。
 *
 * **為什麼字體堆疊非得落地成 CSS 變數:** §5 幾乎每一節的 mono 都是寫
 * `font-family: var(--font-mono)`(原型 `styles.css` 有 12 處),`.ext-pill` /
 * `.brand-tag` / `.rule-path` / `.filename` / `.textarea` / `.kbd` / `.cat-ext`…
 * 都是純 CSS 消費端,拿不到 `theme.typography`。只把堆疊放在 JS token 裡,
 * Stage 3 的 primitives 就只剩兩條路:自己再抄一份字體字串(= 又一個真值來源),
 * 或是解不到變數而靜默 fallback 到瀏覽器預設等寬字(CSS 變數解不到值不報錯)。
 *
 * 回傳形狀直接吃得下 emotion / MUI 的 style 物件:
 *   `{ '--font-sans': '"Inter", …', '--font-mono': '"JetBrains Mono", …' }`
 *
 * 不分 light / dark:字體堆疊與主題模式無關(色彩才需要分組),所以簽名沒有
 * `mode` 參數。掛載點見 `src/theme/index.js` 的 `MuiCssBaseline` 覆寫,
 * 與 1.8 的語意色變數合併進同一個 `:root` 區塊。
 *
 * @returns {Record<string, string>}
 */
export const getFontFamilyCssVars = () => ({
  [fontFamilyCssVarNames.fontFamilySans]: fontFamilySans,
  [fontFamilyCssVarNames.fontFamilyMono]: fontFamilyMono,
});

/**
 * §3.3 的字級縮放變數名(任務 1.12)。
 *
 * 全站字級都寫成 `calc(<base>px * var(--font-scale))`(見 `fontSizeToCss()`),
 * 這個變數是那個乘數的**單一來源**。名稱刻意以 `--font-` 開頭:與字體堆疊同組,
 * 也讓 `semanticTokens.test.jsx`「色彩類變數只有 1.8 那兩個」的斷言(它排除
 * `--font-*`)不會因為多了這顆變數而誤報。
 */
export const fontScaleCssVarName = '--font-scale';

/**
 * 產生要塞進 `:root` 的 `--font-scale` 宣告(任務 1.12)。
 *
 * `--font-scale` 是全站字級縮放的**單一乘數**:`fontSizeToCss()` 產生的每個
 * `calc(<base>px * var(--font-scale))` 都讀它,所以 `theme.typography`(MUI 的
 * variant)與寫在純 CSS 裡的 primitives 必定同步縮放 —— 這正是
 * `gap-analysis.md` §3.3 問題 2(兩套字級來源脫鉤)的解法。
 *
 * 值由 `src/theme/index.js` 的 `fontSizeScale`(0.94 / 1 / 1.08)算出後傳進來,
 * 掛載點與 `getFontFamilyCssVars()` 同一個 `:root`(見 `index.js` 的 `MuiCssBaseline`)。
 *
 * ⚠ **只有「字體大小」設定會寫這個變數。** `data-density` 一律不碰 `--font-scale`
 * (§3.3 已定案:density 只管內距 / gap,不動字級),兩個設定因此不會複合乘算。
 *
 * @param {number} [scale] 字體大小設定的乘數
 * @returns {Record<string, string>}
 */
export const getFontScaleCssVars = (scale = 1) => ({
  [fontScaleCssVarName]: String(scale),
});

// ═══════════════════════════════════════════════════════════════════════════
// 任務 1.9:字級階梯(`design-system.md` §3)
// ═══════════════════════════════════════════════════════════════════════════
//
// 為什麼要整批換掉:v1 的 `getTypography()` 是 MUI 預設風格的大字級
// (h1 48 / h2 36 / h3 28 / body1 16 / body2 14),而 v2 是**密集桌面型**
// (§1 對照表:body 16px → 12.5px、頁標 22px)。這不是微調而是兩套語彙,
// 所以 14 個角色一次搬完,不留「一半新一半舊」的中間狀態。
//
// 三個不可動的規範細節:
//   1. **小數點字級是刻意的**(13.5 / 12.5 / 11.5 / 14.5 / 10.5),§3 開頭明文
//      「不要四捨五入」。下面的基準值一律原樣保留為**數字**,縮放交給
//      `calc(<base>px * var(--font-scale))`,基準值本身永遠不被乘、不被四捨五入
//      (任務 1.12;乘法改在瀏覽器算)。
//   2. KPI 數值要 `tnum` + `cv11`(§5.8 另定 `line-height: 1`)。
//   3. 11px 的表頭 / micro label 要 `0.04em` + `uppercase`;10~10.5px 的
//      micro 標記另外加 mono(§5.10 的 `.brand-tag` / `.ext-pill`)。
//
// §3 表格「備註」欄的 `compact 降 24px` / `compact 降 19px` 兩條**不實作**:
// `gap-analysis.md` §3.3 已定案「density 只管內距,字級全交給 fontSize」,
// 且明文以 §3.3 為準、由任務 1.12 把 `design-system.md` §4.3 那兩列標記為不適用。

/**
 * 字重。§3 只用到這四級,`fontWeightLight` 之類的 MUI 預設不引入。
 *
 * §3 有三列標「400/500」兩種字重(13px 的導覽項/設定標籤、11.5px 的次要說明、
 * 10~10.5px 的 micro 標記)。角色 token 一律取**該列的主用途**那一種,
 * 另一種由呼叫端覆寫,例如 §5.13 的設定列標籤:
 *
 *   sx={{ ...typeRoles.controlText, fontWeight: fontWeights.medium }}
 *
 * 這樣字級只有一處定義,字重差異留在真正需要它的元件裡,不必為同一個字級
 * 生出兩個近乎重複的 token。
 */
export const fontWeights = {
  regular: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
};

/**
 * **基準字級(px 數值,不帶單位)—— 全站唯一來源。**
 *
 * 這裡刻意存「數字」而不是「`'13.5px'` 字串」:任務 1.12 讓所有字級改吃
 * `calc(<base>px * var(--font-scale))`(≤12px 再套 `max(11px, …)` 下限),
 * 縮放全部由 `fontSizeToCss()` 一個函式產生 —— 這張表與下面 14 個角色的定義
 * 因此一行都不用動,基準 px 值維持「純數字」這個單一真值來源。
 *
 * key 用「角色語意名」而不是「t1 / t2 / lg / sm」這種級距名:§3 是以角色命名的,
 * 用同一套名字才能一眼對回規範表格,也避免日後有人以為 `sm` 可以隨便挪用。
 */
export const fontSizes = {
  /** §3 列 1 —— KPI 數值(`.kpi-value`) */
  kpiValue: 28,
  /** §3 列 2 —— 頁面標題(`.page-title`) */
  pageTitle: 22,
  /** §3 列 3 —— Dialog 版號(`.dialog-version`) */
  dialogVersion: 18,
  /** §3 列 4 —— 品牌標題(`.brand-title`) */
  brandTitle: 16,
  /** §3 列 5 —— 對話框標題(`.dialog-title`) */
  dialogTitle: 14.5,
  /** §3 列 6 —— 工具卡名稱(`.tool-name`) */
  toolName: 14,
  /** §3 列 7 —— 面板標題(`.panel-title`) */
  panelTitle: 13.5,
  /** §3 列 8 —— 頁面副標(`.page-sub`) */
  pageSub: 13.5,
  /** §3 列 9 —— 導覽項 / 輸入值 / 設定標籤 */
  controlText: 13,
  /** §3 列 10 —— 內文 / 表格 / 說明。全站最常用字級 */
  bodyText: 12.5,
  /** §3 列 11 —— 欄位標籤 / 面板副標 / chip */
  fieldLabel: 12,
  /** §3 列 12 —— 次要說明 / 狀態列 / 時間 */
  metaText: 11.5,
  /** §3 列 13 —— 表頭 / micro label(`.nav-label`、表頭) */
  microLabel: 11,
  /** §3 列 14 上端 —— `.brand-tag`(10.5px,§5.10) */
  microTag: 10.5,
  /** §3 列 14 下端 —— `.ext-pill`(10px,§5.10) */
  microPill: 10,
};

/**
 * 行高。
 *
 * ⚠ **§3 沒有 line-height 欄位**,這組值是從 §5 各節寫明的數字反推的,
 * 不是自由發明:
 * - `flat: 1` —— §5.8 `.kpi-value` 明文 `line-height 1`
 * - `body: 1.55` —— §5.9 `.tool-desc`、§5.16 `.terminal-body`、§5.19 `.alert` 三處都是 1.55
 * - `prose: 1.6` —— §5.3 `.textarea`、§5.20 `.empty-desc`(會換行的長說明)
 * - `meta: 1.5` —— §5.13 `.settings-row` 的 desc
 * - `title: 1.3` / `label: 1.4` —— §5 未明訂。標題類是單行、密集版面不需要 1.5 以上的
 *   行距;uppercase 的 micro label 帶字距,1.4 讓它在 28px 高的狀態列裡垂直居中不擠。
 *   這兩個是本任務唯一「規範沒說、由實作決定」的數值,見任務回報的裁決項。
 */
export const lineHeights = {
  flat: 1,
  title: 1.3,
  label: 1.4,
  meta: 1.5,
  body: 1.55,
  prose: 1.6,
};

/**
 * 基準 px 數值 → CSS 字級值(任務 1.12 完成)。
 *
 * 輸出 `calc(<base>px * var(--font-scale))` —— 縮放**不在 JS 算**,而是交給單一
 * `--font-scale` CSS 變數(由 `getFontScaleCssVars()` 落到 `:root`)。這樣
 * `theme.typography` 與寫在純 CSS 裡的 primitives 吃到的是**同一個**乘數,
 * 不會再出現「MUI Typography 縮了、自訂 primitives 沒縮」的錯位
 * (`gap-analysis.md` §3.3 問題 2)。因為乘數是 runtime 的 CSS 變數,本函式的輸出
 * 是**與設定無關的常數字串**,`getTypeRoles()` / `typeRoles` / `theme.typography`
 * 三者因此可以共用同一份快照,不必再依 `fontSize` 設定各算一次(`scale` 參數移除)。
 *
 * **≤12px 的級距多包一層 `max(11px, …)` 下限**(§3.3 問題 1 的保底):v2 最小字級
 * 到 10px(`ext-pill`),`10 × 0.94 = 9.4px` 的中文在 Windows 100% 縮放下不可讀,
 * 用 `max(11px, …)` 兜底,任何設定下都不會低於 11px。基準 > 12px 不套下限
 * (`bodyText` 12.5 不受影響)。
 *
 * ⚠ 副作用(刻意、已定案):基準 10 / 10.5px 的 `microPill` / `microTag` 在
 * scale ≤ 1 時會被下限抬到 11px,也就是 §3 標的 10 / 10.5px 在 small / medium 下
 * 實際渲染為 11px。這是 §3.3 用可讀性換來的結果,不是 bug。
 *
 * 不再需要 JS 端防浮點雜訊的 `Math.round(… * 100) / 100`:乘法在瀏覽器算,
 * 基準值根本沒被乘,§3 的 13.5 / 12.5 / 11.5 永遠不會被四捨五入。
 *
 * @param {number} size 基準字級(px 數值)
 * @returns {string} 可直接放進 `fontSize` 的 CSS 值
 */
export const fontSizeToCss = (size) => {
  const scaled = `calc(${size}px * var(${fontScaleCssVarName}))`;

  // ≤12px 套 `max(11px, …)` 下限(§3.3 問題 1 保底);> 12px 直接縮放
  return size <= 12 ? `max(11px, ${scaled})` : scaled;
};

/**
 * §3 的 14 個角色,每個都是**可直接展開進 `sx` 的樣式物件**。
 *
 * 為什麼做成「完整樣式物件」而不是只給字級:§3 的每一列是 size + weight +
 * letter-spacing(+ 少數的 feature-settings / transform / mono)綁在一起的一個角色,
 * 拆開賣會讓呼叫端自己拼,拼漏就跑掉。Stage 3 的 primitives 依 §10 直接消費 token:
 *
 *   sx={{ ...typeRoles.kpiValue }}          // `.kpi-value`
 *   sx={{ ...typeRoles.panelTitle }}        // `.panel-title`
 *
 * **每個角色都明寫 `letterSpacing`(包含 §3 標「—」的那幾列填 `'normal'`)。**
 * 這不是囉嗦:MUI 的 `createTypography` 是把輸入 deepmerge 到自己的預設變體上,
 * 沒寫的欄位會沿用 MUI 預設 —— 而 MUI 每個變體都自帶字距
 * (body1 `0.00938em`、caption `0.03333em`、overline `0.08333em`…)。
 * 漏寫就會混進 v1 的字距,而且看不出來是哪裡來的。同理 `lineHeight` 也全部明寫。
 *
 * 任務 1.12 之後不再吃 `scale` 參數 —— 每個角色的 `fontSize` 都是與設定無關的
 * `calc()` / `max()` 常數字串,縮放由 `--font-scale` 在 runtime 決定。
 */
export const getTypeRoles = () => {
  const size = fontSizeToCss;

  return {
    // ─── 列 1:KPI 數值 28/600/-0.03em ───
    // `tnum` 讓數字等寬(§1 原則 3、§9.5:會即時更新的數值不可跳動),
    // `cv11` 是 Inter 的單層 a/g(§2.1 全域也開,這裡明寫是因為 KPI 常被單獨測)。
    kpiValue: {
      fontSize: size(fontSizes.kpiValue),
      fontWeight: fontWeights.semibold,
      letterSpacing: '-0.03em',
      lineHeight: lineHeights.flat,
      fontFeatureSettings: '"tnum", "cv11"',
    },

    // ─── 列 2:頁面標題 22/600/-0.02em ───
    pageTitle: {
      fontSize: size(fontSizes.pageTitle),
      fontWeight: fontWeights.semibold,
      letterSpacing: '-0.02em',
      lineHeight: lineHeights.title,
    },

    // ─── 列 3:Dialog 版號 18/600/-0.02em ───
    // 備註欄的「accent 色」是**色彩**不是字級,由 §5.14 的元件覆寫上色,
    // token 層不碰顏色(17.7 會 grep 色碼)。
    dialogVersion: {
      fontSize: size(fontSizes.dialogVersion),
      fontWeight: fontWeights.semibold,
      letterSpacing: '-0.02em',
      lineHeight: lineHeights.title,
    },

    // ─── 列 4:品牌標題 16/700/-0.01em ───
    // 備註欄的「accent 漸層文字」同上,屬 §5.18 + §9.6(漸層要保留可選取的文字節點)。
    brandTitle: {
      fontSize: size(fontSizes.brandTitle),
      fontWeight: fontWeights.bold,
      letterSpacing: '-0.01em',
      lineHeight: lineHeights.title,
    },

    // ─── 列 5:對話框標題 14.5/600/-0.01em ───
    dialogTitle: {
      fontSize: size(fontSizes.dialogTitle),
      fontWeight: fontWeights.semibold,
      letterSpacing: '-0.01em',
      lineHeight: lineHeights.title,
    },

    // ─── 列 6:工具卡名稱 14/600/-0.01em ───
    toolName: {
      fontSize: size(fontSizes.toolName),
      fontWeight: fontWeights.semibold,
      letterSpacing: '-0.01em',
      lineHeight: lineHeights.title,
    },

    // ─── 列 7:面板標題 13.5/600/-0.01em ───
    panelTitle: {
      fontSize: size(fontSizes.panelTitle),
      fontWeight: fontWeights.semibold,
      letterSpacing: '-0.01em',
      lineHeight: lineHeights.title,
    },

    // ─── 列 8:頁面副標 13.5/400 ───
    // 與列 7 同字級、只差字重(600 → 400)。備註欄的 `--text-secondary` 是色彩,
    // 由呼叫端 `color="text.secondary"` 給,不寫進字級 token。
    pageSub: {
      fontSize: size(fontSizes.pageSub),
      fontWeight: fontWeights.regular,
      letterSpacing: 'normal',
      lineHeight: lineHeights.meta,
    },

    // ─── 列 9:導覽項 / 輸入值 / 設定標籤 13/400~500 ───
    // 取 400(§5.17 `.nav-item` 的靜態態、§5.3 輸入值)。
    // 需要 500 的兩處是 §5.17 選中態與 §5.13 設定列標籤,呼叫端加
    // `fontWeight: fontWeights.medium` 即可。
    controlText: {
      fontSize: size(fontSizes.controlText),
      fontWeight: fontWeights.regular,
      letterSpacing: 'normal',
      lineHeight: lineHeights.meta,
    },

    // ─── 列 10:內文 / 表格 / 說明 12.5/400 ───
    // 全站最常用字級,也是 R1 風險(12.5px 中文可讀性)的觀察對象 ——
    // Stage 1 驗收要在實機 100% / 125% 縮放下實測,不合格就回來調這一格。
    bodyText: {
      fontSize: size(fontSizes.bodyText),
      fontWeight: fontWeights.regular,
      letterSpacing: 'normal',
      lineHeight: lineHeights.body,
    },

    // ─── 列 11:欄位標籤 / 面板副標 / chip 12/500 ───
    fieldLabel: {
      fontSize: size(fontSizes.fieldLabel),
      fontWeight: fontWeights.medium,
      letterSpacing: 'normal',
      lineHeight: lineHeights.meta,
    },

    // ─── 列 12:次要說明 / 狀態列 / 時間 11.5/400~500 ───
    // 取 400(§5.13 的 desc、§5.4 checkbox 說明)。§5.8 `.kpi-delta` 與
    // §5.10 `.rule-badge` 要 500,呼叫端覆寫。
    metaText: {
      fontSize: size(fontSizes.metaText),
      fontWeight: fontWeights.regular,
      letterSpacing: 'normal',
      lineHeight: lineHeights.meta,
    },

    // ─── 列 13:表頭 / micro label 11/500/0.04em + uppercase ───
    // uppercase 寫在 token 裡:§3 與 §5.11 / §5.17 都把它當成這個角色的一部分,
    // 不是呼叫端的裝飾。中文不受 `text-transform` 影響,混排安全。
    microLabel: {
      fontSize: size(fontSizes.microLabel),
      fontWeight: fontWeights.medium,
      letterSpacing: '0.04em',
      lineHeight: lineHeights.label,
      textTransform: 'uppercase',
    },

    // ─── 列 14:微標記 10~10.5px / 500~600 / 0.03~0.06em + mono + uppercase ───
    // §3 把它寫成一列的區間,但 §5.10 給了兩個具名端點,值不同、用途也不同,
    // 所以拆成兩個 token(仍屬同一列):
    //   `.brand-tag` 10.5/500/0.04em —— 側邊欄與頁首的品牌標記
    //   `.ext-pill`  10  /600/0.03em —— 副檔名膠囊(檔案清單、自動分類)
    // 這是 §3 唯一需要「攤開區間」的一列,其餘 13 列都是單一值。
    microTag: {
      fontSize: size(fontSizes.microTag),
      fontWeight: fontWeights.medium,
      letterSpacing: '0.04em',
      lineHeight: lineHeights.label,
      textTransform: 'uppercase',
      fontFamily: fontFamilyMono,
    },
    microPill: {
      fontSize: size(fontSizes.microPill),
      fontWeight: fontWeights.semibold,
      letterSpacing: '0.03em',
      lineHeight: lineHeights.label,
      textTransform: 'uppercase',
      fontFamily: fontFamilyMono,
    },
  };
};

/**
 * §3 角色表,給**不吃 MUI theme 的消費端**用(Stage 3 primitives 的 `sx`、純 CSS)。
 *
 * 任務 1.12 之後每個角色的 `fontSize` 都是 `calc(<base>px * var(--font-scale))`
 * (≤12px 再套 `max(11px, …)`)這種**與設定無關的常數字串**,縮放全靠 runtime 的
 * `--font-scale` CSS 變數。所以本快照與 `theme.typography` 讀的是同一個乘數、
 * 必定同步縮放(`gap-analysis.md` §3.3 問題 2 已解),也不必再為不同「字體大小」
 * 設定各算一份 —— `getTypeRoles()` 因此不再需要 `scale` 參數。
 */
export const typeRoles = getTypeRoles();
