import React, { useState } from 'react';
import { Box, Typography, Button } from '@mui/material';
import {
  PageHeader,
  Panel,
  PanelHead,
  PanelBody,
  PanelFoot,
  KpiCard,
  ToolCard,
  Field,
  CheckRow,
  Toggle,
  SegControl,
  TabBar,
  StatusChip,
  ActivityList,
  SettingsRow,
  ExtPill,
  Alert,
  EmptyState,
  PanelLoading,
  ProgressBar,
} from '../components/primitives';
import {
  TrendChart,
  DonutChart,
  BarList,
  Heatmap,
} from '../components/charts';
import { TOOL_ACCENT } from '../components/icons';
import {
  LayoutDashboard,
  FileText,
  Search,
  CheckCircle2,
  FolderSync,
  Wrench,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

// Sample Chart Data
const sampleTrendData = [
  { date: '10/01', total: 12, success: 11 },
  { date: '10/02', total: 24, success: 22 },
  { date: '10/03', total: 18, success: 17 },
  { date: '10/04', total: 32, success: 30 },
  { date: '10/05', total: 28, success: 26 },
  { date: '10/06', total: 45, success: 42 },
  { date: '10/07', total: 38, success: 36 },
];

const sampleDonutData = [
  { label: '成功', value: 184, color: 'var(--success, #10B981)' },
  { label: '失敗', value: 8, color: 'var(--error, #EF4444)' },
  { label: '警告', value: 14, color: 'var(--warning, #F59E0B)' },
];

const sampleBarData = [
  { label: '檔案清單產生器', value: 142, color: TOOL_ACCENT['files-list'] },
  { label: '文采部署路徑', value: 88, color: TOOL_ACCENT['net-folder-mapper'] },
  { label: 'GitLab 異動抓取', value: 65, color: TOOL_ACCENT['gitlab-diff'] },
  { label: '檔案管理工具', value: 42, color: TOOL_ACCENT['file-tools'] },
  { label: '檔案自動分類器', value: 31, color: TOOL_ACCENT['file-organizer'] },
];

const sampleHeatmapData = Array.from({ length: 7 }, () =>
  Array.from({ length: 24 }, () => (Math.random() > 0.4 ? Math.floor(Math.random() * 10) : 0))
);

const sampleActivities = [
  {
    id: 1,
    type: 'success',
    toolName: '檔案清單產生器',
    action: '掃描完成，產出 1,248 筆紀錄',
    detail: 'D:/Projects/Deploy/output.xlsx',
    time: '2 分鐘前',
  },
  {
    id: 2,
    type: 'info',
    toolName: 'GitLab 異動抓取',
    action: '比對分支 master...release-v2.1',
    detail: '異動檔案 14 個 (+240 / -58)',
    time: '15 分鐘前',
  },
  {
    id: 3,
    type: 'error',
    toolName: '文采部署路徑',
    action: '網路磁碟連線逾時',
    detail: 'Z:/Finance/MonthlyReports',
    time: '1 小時前',
  },
  {
    id: 4,
    type: 'warn',
    toolName: '檔案自動分類器',
    action: '發現 3 個重複命名的目標檔案',
    detail: '自動重命名為 invoice_copy(1).pdf',
    time: '3 小時前',
  },
];

export function Gallery() {
  const { addNotification } = useApp();
  const [activeTab, setActiveTab] = useState('primitives');
  const [segValue, setSegValue] = useState('all');
  const [toggleState, setToggleState] = useState(true);
  const [checkState, setCheckState] = useState(true);
  const [fieldValue, setFieldValue] = useState('D:/Projects/Ellen_Tools');
  const progressVal = 68;

  const tabs = [
    { value: 'primitives', label: '基礎元件 (Primitives)', icon: <LayoutDashboard size={16} /> },
    { value: 'charts', label: 'SVG 圖表', icon: <FileText size={16} /> },
    { value: 'alerts', label: '提示與狀態', icon: <CheckCircle2 size={16} /> },
  ];

  return (
    <Box sx={{ pb: 6 }}>
      <PageHeader
        title="元件展示庫 (_gallery)"
        subtitle="展示與驗收 Stage 3 建置的 17 個核心 Primitives 與 5 個 SVG 圖表元件"
        live
        liveText="樣張模式啟用中"
        actions={
          <Button
            variant="contained"
            size="small"
            onClick={() =>
              addNotification({
                type: 'success',
                title: '測試快顯通知',
                message: 'SnackbarHost 成功接收到全域通知事件！',
              })
            }
          >
            觸發 Toast 通知
          </Button>
        }
      />

      <TabBar tabs={tabs} value={activeTab} onChange={setActiveTab} />

      {activeTab === 'primitives' && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {/* 1. KPI Cards */}
          <Typography variant="h6" sx={{ color: 'text.primary', fontWeight: 600 }}>
            KPI 卡片 (KpiCard)
          </Typography>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
              gap: 1.5,
            }}
          >
            <KpiCard
              label="總執行次數"
              value="1,428"
              delta={14.2}
              sparklineData={[10, 15, 12, 18, 24, 22, 28, 35]}
            />
            <KpiCard
              label="成功率"
              value="98.5%"
              delta={0.8}
              sparklineData={[92, 94, 96, 95, 97, 98, 98.5]}
              sparklineColor="var(--success, #10B981)"
            />
            <KpiCard
              label="失敗任務數"
              value="3"
              delta={-25.0}
              invertDelta
              sparklineData={[8, 6, 7, 5, 4, 3, 3]}
              sparklineColor="var(--error, #EF4444)"
            />
            <KpiCard
              label="今日排程任務"
              value="12"
              delta={0}
              deltaSuffix="持平"
              sparklineData={[12, 12, 12, 12, 12, 12, 12]}
            />
          </Box>

          {/* 2. Tool Cards */}
          <Typography variant="h6" sx={{ color: 'text.primary', fontWeight: 600, mt: 2 }}>
            工具卡片 (ToolCard)
          </Typography>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' },
              gap: 1.5,
            }}
          >
            <ToolCard
              icon={<FileText size={20} />}
              name="檔案清單產生器"
              description="快速遞迴掃描目錄檔案，依副檔名與屬性過濾並匯出結構化報表。"
              meta="支援 xlsx / csv / json"
              accent={TOOL_ACCENT['files-list']}
            />
            <ToolCard
              icon={<FolderSync size={20} />}
              name="文采部署路徑"
              description="自動將本地開發程式清單轉換為生產環境 ADM / ADMH 伺服器部署路徑。"
              meta="ADM / ADMH 模式"
              accent={TOOL_ACCENT['net-folder-mapper']}
            />
            <ToolCard
              icon={<Wrench size={20} />}
              name="檔案管理工具"
              description="提供目錄樹狀產生、批次檔案複製與快速資料夾模板建立工具組。"
              meta="3 個實用子功能"
              accent={TOOL_ACCENT['file-tools']}
            />
          </Box>

          {/* 3. Fields and Controls */}
          <Typography variant="h6" sx={{ color: 'text.primary', fontWeight: 600, mt: 2 }}>
            表單與輸入元件 (Field / CheckRow / Toggle / SegControl)
          </Typography>
          <Panel>
            <PanelHead title="表單控制項展示" subtitle="支援標籤綁定契約、a11y 屬性與焦點環" />
            <PanelBody>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 3 }}>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <Field
                    label="來源資料夾路徑 (Field 契約綁定)"
                    value={fieldValue}
                    onChange={(e) => setFieldValue(e.target.value)}
                    placeholder="請選擇資料夾..."
                    onBrowse={() => {}}
                    startIcon={<Search size={14} />}
                    helperText="支援等寬字體與 focus ring"
                  />

                  <Field
                    label="多行輸入備註 (Textarea)"
                    multiline
                    rows={3}
                    placeholder="請輸入程式清單或自訂規則..."
                  />
                </Box>

                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
                  <Box>
                    <Typography sx={{ fontSize: '12px', color: 'text.secondary', mb: 1, fontWeight: 500 }}>
                      分段篩選 (SegControl)
                    </Typography>
                    <SegControl
                      value={segValue}
                      onChange={setSegValue}
                      options={[
                        { value: 'all', label: '全部', count: 48 },
                        { value: 'active', label: '進行中', count: 6 },
                        { value: 'done', label: '已完成', count: 42 },
                      ]}
                    />
                  </Box>

                  <CheckRow
                    checked={checkState}
                    onChange={setCheckState}
                    label="包含所有子資料夾 (遞迴掃描)"
                    description="若勾選將一併展開所有巢狀目錄下的檔案"
                  />

                  <SettingsRow
                    label="深空層星雲動畫 (Glow)"
                    description="啟用 dark 模式下的深空氛圍層與呼吸動畫"
                    control={<Toggle checked={toggleState} onChange={setToggleState} />}
                  />
                </Box>
              </Box>
            </PanelBody>
            <PanelFoot>
              <span>表單狀態良好</span>
              <Button size="small" variant="contained">
                儲存設定
              </Button>
            </PanelFoot>
          </Panel>

          {/* 4. ExtPill & StatusChips */}
          <Typography variant="h6" sx={{ color: 'text.primary', fontWeight: 600, mt: 2 }}>
            副檔名色票與狀態標籤 (ExtPill / StatusChip)
          </Typography>
          <Panel>
            <PanelBody>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center', mb: 2 }}>
                <Typography sx={{ fontSize: '12px', color: 'text.secondary', mr: 1 }}>
                  ExtPill:
                </Typography>
                <ExtPill ext="pdf" />
                <ExtPill ext="xlsx" />
                <ExtPill ext="docx" />
                <ExtPill ext="png" />
                <ExtPill ext="zip" />
                <ExtPill ext="json" />
                <ExtPill ext="py" />
                <ExtPill ext="sql" />
                <ExtPill ext="unknown" />
              </Box>

              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
                <Typography sx={{ fontSize: '12px', color: 'text.secondary', mr: 1 }}>
                  StatusChip:
                </Typography>
                <StatusChip label="執行中" variant="accent" pulse />
                <StatusChip label="成功" variant="success" />
                <StatusChip label="警告" variant="warn" />
                <StatusChip label="失敗" variant="error" />
                <StatusChip label="資訊" variant="info" />
                <StatusChip label="一般" variant="default" />
              </Box>
            </PanelBody>
          </Panel>
        </Box>
      )}

      {activeTab === 'charts' && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {/* TrendChart & DonutChart */}
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: '1.6fr 1fr' },
              gap: 2,
            }}
          >
            <Panel>
              <PanelHead title="每日執行趨勢" subtitle="最近 7 天任務量與成功率" />
              <PanelBody>
                <TrendChart data={sampleTrendData} height={220} />
              </PanelBody>
            </Panel>

            <Panel>
              <PanelHead title="任務狀態分佈" subtitle="成功 / 失敗 / 警告佔比" />
              <PanelBody>
                <DonutChart
                  segments={sampleDonutData}
                  size={180}
                  center={
                    <Box>
                      <Typography sx={{ fontSize: '20px', fontWeight: 600, lineHeight: 1 }}>
                        206
                      </Typography>
                      <Typography sx={{ fontSize: '11px', color: 'text.tertiary', mt: 0.5 }}>
                        總執行次數
                      </Typography>
                    </Box>
                  }
                />
              </PanelBody>
            </Panel>
          </Box>

          {/* BarList & ActivityList */}
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: '1fr 1.2fr' },
              gap: 2,
            }}
          >
            <Panel>
              <PanelHead title="各工具使用佔比" subtitle="依執行次數排名" />
              <PanelBody>
                <BarList data={sampleBarData} />
              </PanelBody>
            </Panel>

            <Panel>
              <PanelHead title="最近活動紀錄 (ActivityList)" subtitle="即時任務狀態流" />
              <PanelBody sx={{ p: 0 }}>
                <ActivityList items={sampleActivities} />
              </PanelBody>
            </Panel>
          </Box>

          {/* Heatmap */}
          <Panel>
            <PanelHead title="7x24 活動熱力圖 (Heatmap)" subtitle="一週 24 小時熱點分佈" />
            <PanelBody>
              <Heatmap data={sampleHeatmapData} />
            </PanelBody>
          </Panel>
        </Box>
      )}

      {activeTab === 'alerts' && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {/* Alert Variants */}
          <Typography variant="h6" sx={{ color: 'text.primary', fontWeight: 600 }}>
            提示條四變體 (Alert)
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <Alert severity="success" title="操作成功">
              檔案已順利匯出至 <code>D:/Deploy/output.xlsx</code>。
            </Alert>
            <Alert severity="info" title="系統提示">
              目前正在以示範模式運行，資料皆為本地模擬資料。
            </Alert>
            <Alert severity="warning" title="設定未儲存">
              偵測到 2 項修改尚未保存，切換分頁可能遺失變更。
            </Alert>
            <Alert severity="error" title="連線失敗" onClose={() => {}}>
              無法連線至 GitLab 伺服器，請檢查網路連線或 API Token。
            </Alert>
          </Box>

          {/* Empty States */}
          <Typography variant="h6" sx={{ color: 'text.primary', fontWeight: 600, mt: 2 }}>
            空狀態 (EmptyState)
          </Typography>
          <Panel>
            <EmptyState
              title="尚未建立任何專案"
              description="您需要先在參數維護中新增專案與 Git 倉庫設定，才能開始執行版本原始碼擷取。"
              action={
                <Button variant="contained" size="small">
                  前往參數維護
                </Button>
              }
            />
          </Panel>

          {/* Loading States */}
          <Typography variant="h6" sx={{ color: 'text.primary', fontWeight: 600, mt: 2 }}>
            載入中狀態 (Loading / ProgressBar)
          </Typography>
          <Panel>
            <PanelBody>
              <Box sx={{ mb: 3 }}>
                <Typography sx={{ fontSize: '12px', color: 'text.secondary', mb: 1 }}>
                  漸層進度條 ({progressVal}%):
                </Typography>
                <ProgressBar value={progressVal} />
              </Box>
              <PanelLoading message="正在從 GitLab 擷取分支提交紀錄..." minHeight={120} />
            </PanelBody>
          </Panel>
        </Box>
      )}
    </Box>
  );
}

export default Gallery;
