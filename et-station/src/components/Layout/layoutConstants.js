// 版面外框的高度 / 寬度常數 —— 單一定義來源。
//
// design-system.md §4.1:app-header 48 / topbar 52 / status-bar 28,
// 「三個高度只能有一個定義來源」。改版前 64 / 32 分別硬編在 AppLayout.jsx 常數
// 與 Sidebar.jsx 的 top / calc() 兩處,已收斂到本檔。
// 需要調整外框高度時只改這裡,Header / Sidebar / StatusBar / AppLayout 會一起同步;
// 版面元件內不得再出現高度字面值。

/** app-header 固定高(px) */
export const HEADER_HEIGHT = 48;

/**
 * topbar sticky 高(px)。
 * Topbar 元件於任務 2.4 建立;此處先定義,讓單一來源涵蓋完整的三個高度。
 */
export const TOPBAR_HEIGHT = 52;

/** status-bar 固定高(px) */
export const STATUS_BAR_HEIGHT = 28;

/** 側邊欄展開寬度(px) */
export const DRAWER_WIDTH = 240;

/** 側邊欄收合 rail 寬度(px) —— 任務 2.2 */
export const DRAWER_COLLAPSED_WIDTH = 56;

