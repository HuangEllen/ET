/**
 * Component Map Configuration
 * Maps routes to their component structure for the developer inspector
 *
 * 用於開發者檢查器的組件映射配置
 */

export const COMPONENT_MAP = {
  '/': {
    page: 'Dashboard',
    file: 'src/pages/Dashboard.jsx',
    description: '儀表板 - 顯示工具概覽和執行統計',
    components: [
      { name: 'AppLayout', file: 'src/components/Layout/AppLayout.jsx', description: '主佈局容器' },
      { name: 'Header', file: 'src/components/Layout/Header.jsx', description: '頂部導航列' },
      { name: 'Sidebar', file: 'src/components/Layout/Sidebar.jsx', description: '側邊導航欄' },
      { name: 'StatusBar', file: 'src/components/Layout/StatusBar.jsx', description: '底部狀態列' },
    ],
    muiComponents: ['Box', 'Card', 'CardContent', 'Grid', 'Typography', 'Chip', 'LinearProgress', 'Paper', 'Avatar'],
    hooks: ['useState', 'useEffect', 'useApp'],
  },

  '/files-list': {
    page: 'FilesList',
    file: 'src/pages/FilesList.jsx',
    description: '檔案清單工具 - 生成目錄檔案清單',
    components: [
      { name: 'AppLayout', file: 'src/components/Layout/AppLayout.jsx', description: '主佈局容器' },
      { name: 'Header', file: 'src/components/Layout/Header.jsx', description: '頂部導航列' },
      { name: 'Sidebar', file: 'src/components/Layout/Sidebar.jsx', description: '側邊導航欄' },
      { name: 'StatusBar', file: 'src/components/Layout/StatusBar.jsx', description: '底部狀態列' },
      { name: 'TerminalOutput', file: 'src/components/Terminal/TerminalOutput.jsx', description: '終端輸出顯示' },
      { name: 'TerminalLine', file: 'src/components/Terminal/TerminalLine.jsx', description: '終端單行渲染' },
      { name: 'TerminalToolbar', file: 'src/components/Terminal/TerminalToolbar.jsx', description: '終端工具列' },
      { name: 'ConfigEditor', file: 'src/components/Config/ConfigEditor.jsx', description: '配置編輯器' },
      { name: 'PathSelector', file: 'src/components/Config/PathSelector.jsx', description: '路徑選擇器' },
      { name: 'ExecuteButton', file: 'src/components/Execution/ExecuteButton.jsx', description: '執行按鈕' },
      { name: 'ProgressBar', file: 'src/components/Execution/ProgressBar.jsx', description: '進度條' },
    ],
    muiComponents: ['Box', 'Card', 'TextField', 'Select', 'MenuItem', 'Button', 'Checkbox', 'FormControlLabel', 'Typography', 'Paper'],
    hooks: ['useState', 'useEffect', 'useApp', 'usePython', 'useConfig', 'useTerminalOutput'],
  },

  '/net-folder-mapper': {
    page: 'NetFolderMapper',
    file: 'src/pages/NetFolderMapper.jsx',
    description: '文采部署路徑 - 專案路徑映射與檔案複製',
    components: [
      { name: 'AppLayout', file: 'src/components/Layout/AppLayout.jsx', description: '主佈局容器' },
      { name: 'Header', file: 'src/components/Layout/Header.jsx', description: '頂部導航列' },
      { name: 'Sidebar', file: 'src/components/Layout/Sidebar.jsx', description: '側邊導航欄' },
      { name: 'StatusBar', file: 'src/components/Layout/StatusBar.jsx', description: '底部狀態列' },
      { name: 'TerminalOutput', file: 'src/components/Terminal/TerminalOutput.jsx', description: '終端輸出顯示' },
    ],
    muiComponents: ['Box', 'Typography', 'ButtonBase', 'Tabs', 'Tab'],
    hooks: ['useState', 'useEffect', 'useCallback', 'useRef', 'useApp', 'useTerminalOutput'],
  },

  '/gitlab-diff': {
    page: 'GitLabDiff',
    file: 'src/pages/GitLabDiff.jsx',
    description: 'GitLab 異動抓取 - 抓取 Commit/Compare 異動檔案清單',
    components: [
      { name: 'AppLayout', file: 'src/components/Layout/AppLayout.jsx', description: '主佈局容器' },
      { name: 'Header', file: 'src/components/Layout/Header.jsx', description: '頂部導航列' },
      { name: 'Sidebar', file: 'src/components/Layout/Sidebar.jsx', description: '側邊導航欄' },
      { name: 'StatusBar', file: 'src/components/Layout/StatusBar.jsx', description: '底部狀態列' },
    ],
    muiComponents: ['Box', 'Paper', 'TextField', 'Button', 'List', 'ListItem', 'ListItemText', 'Alert', 'Chip', 'Typography', 'IconButton', 'CircularProgress'],
    hooks: ['useState', 'useEffect', 'useCallback', 'useRef', 'useApp'],
  },

  '/history': {
    page: 'History',
    file: 'src/pages/History.jsx',
    description: '歷史記錄 - 執行紀錄查詢',
    components: [
      { name: 'AppLayout', file: 'src/components/Layout/AppLayout.jsx', description: '主佈局容器' },
      { name: 'Header', file: 'src/components/Layout/Header.jsx', description: '頂部導航列' },
      { name: 'Sidebar', file: 'src/components/Layout/Sidebar.jsx', description: '側邊導航欄' },
      { name: 'StatusBar', file: 'src/components/Layout/StatusBar.jsx', description: '底部狀態列' },
    ],
    muiComponents: ['Box', 'Card', 'Table', 'TableHead', 'TableBody', 'TableRow', 'TableCell', 'Dialog', 'DialogTitle', 'DialogContent', 'DialogActions', 'Button', 'TextField', 'IconButton', 'Chip', 'Typography', 'Select', 'MenuItem'],
    hooks: ['useState', 'useEffect', 'useApp'],
    dialogs: [
      { name: 'DetailDialog', description: '執行詳情檢視' },
      { name: 'DeleteConfirmDialog', description: '刪除確認' },
    ],
  },

  '/settings': {
    page: 'Settings',
    file: 'src/pages/Settings.jsx',
    description: '設定頁面 - 應用程式配置',
    components: [
      { name: 'AppLayout', file: 'src/components/Layout/AppLayout.jsx', description: '主佈局容器' },
      { name: 'Header', file: 'src/components/Layout/Header.jsx', description: '頂部導航列' },
      { name: 'Sidebar', file: 'src/components/Layout/Sidebar.jsx', description: '側邊導航欄' },
      { name: 'StatusBar', file: 'src/components/Layout/StatusBar.jsx', description: '底部狀態列' },
    ],
    muiComponents: ['Box', 'Card', 'Accordion', 'AccordionSummary', 'AccordionDetails', 'TextField', 'Select', 'MenuItem', 'Switch', 'FormControlLabel', 'Button', 'Typography', 'Chip', 'Divider'],
    hooks: ['useState', 'useEffect', 'useApp', 'useConfig'],
    sections: [
      { name: '一般設定', description: '語言、自動儲存' },
      { name: '外觀設定', description: '主題、字型大小' },
      { name: 'Python 設定', description: 'Python 路徑、虛擬環境' },
      { name: '工具設定', description: 'ellen-files-list、ellen-net-folder 路徑' },
      { name: '進階設定', description: '日誌級別、開發者模式' },
    ],
  },

  '/text-diff': {
    page: 'TextDiff',
    file: 'src/pages/TextDiff.jsx',
    description: '文字內容比對 - 比對兩段內容資訊差異，以第二段為基準標記多了（紅）與缺了（綠）',
    components: [
      { name: 'AppLayout', file: 'src/components/Layout/AppLayout.jsx', description: '主佈局容器' },
      { name: 'Header', file: 'src/components/Layout/Header.jsx', description: '頂部導航列' },
      { name: 'Sidebar', file: 'src/components/Layout/Sidebar.jsx', description: '側邊導航欄' },
      { name: 'StatusBar', file: 'src/components/Layout/StatusBar.jsx', description: '底部狀態列' },
      { name: 'PageHeader', file: 'src/components/primitives/PageHeader.jsx', description: '頁面標題' },
      { name: 'Panel', file: 'src/components/primitives/Panel.jsx', description: '內容面板' },
      { name: 'KpiCard', file: 'src/components/primitives/KpiCard.jsx', description: 'KPI 卡片' },
    ],
    muiComponents: ['Box', 'Typography', 'ButtonBase', 'InputBase', 'Chip', 'Tooltip'],
    hooks: ['useState', 'useMemo', 'useCallback', 'useApp'],
  },

  '/code-formatter': {
    page: 'CodeFormatter',
    file: 'src/pages/CodeFormatter.jsx',
    description: '程式碼排版工具 - 100% 本機離線排版與壓縮 JSON、SQL (日誌萃取)、JavaScript、CSS，資料零上傳',
    components: [
      { name: 'AppLayout', file: 'src/components/Layout/AppLayout.jsx', description: '主佈局容器' },
      { name: 'Header', file: 'src/components/Layout/Header.jsx', description: '頂部導航列' },
      { name: 'Sidebar', file: 'src/components/Layout/Sidebar.jsx', description: '側邊導航欄' },
      { name: 'StatusBar', file: 'src/components/Layout/StatusBar.jsx', description: '底部狀態列' },
      { name: 'PageHeader', file: 'src/components/primitives/PageHeader.jsx', description: '頁面標題' },
      { name: 'Panel', file: 'src/components/primitives/Panel.jsx', description: '內容面板' },
      { name: 'KpiCard', file: 'src/components/primitives/KpiCard.jsx', description: 'KPI 卡片' },
      { name: 'SegControl', file: 'src/components/primitives/SegControl.jsx', description: '分段控制器' },
    ],
    muiComponents: ['Box', 'Typography', 'ButtonBase', 'Chip', 'Tooltip'],
    hooks: ['useState', 'useMemo', 'useCallback', 'useApp'],
  },
};

/**
 * Get component info for current route
 * @param {string} pathname - Current route pathname
 * @returns {Object|null} Component mapping info
 */
export function getComponentInfo(pathname) {
  return COMPONENT_MAP[pathname] || null;
}

/**
 * Get all available routes
 * @returns {string[]} List of route paths
 */
export function getAllRoutes() {
  return Object.keys(COMPONENT_MAP);
}

export default COMPONENT_MAP;
