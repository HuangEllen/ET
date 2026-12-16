import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Box, Typography, Button, Chip } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import {
  List as ListIcon,
  Wrench as ToolsIcon,
  ArrowLeftRight as MapperIcon,
  GitCompare as CompareIcon,
  Code2 as CodeIcon,
  FileDiff as FileDiffIcon,
  AlignLeft as FormatIcon,
  Rocket as RocketIcon,
  Bug as BugIcon,
  History,
  Check,
  Play,
  AlertTriangle,
  ChevronRight,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  PageHeader,
  Panel,
  PanelHead,
  PanelBody,
  KpiCard,
  ToolCard,
  SegControl,
  EmptyState,
  ActivityList,
} from '../components/primitives';
import { TrendChart, DonutChart, BarList } from '../components/charts';
import { TOOL_ACCENT } from '../components/icons';
import packageJson from '../../package.json';

const allToolDefinitions = [
  {
    id: 'files-list',
    name: '檔案清單產生器',
    description: '遞迴掃描指定資料夾，列出所有檔案資訊並輸出 Excel 報表',
    icon: <ListIcon size={20} />,
    path: '/files-list',
    accent: TOOL_ACCENT['files-list'],
  },
  {
    id: 'file-tools',
    name: '檔案管理工具',
    description: '樹狀結構產生、批次檔案複製與快速資料夾模板建立',
    icon: <ToolsIcon size={20} />,
    path: '/file-tools',
    accent: TOOL_ACCENT['file-tools'],
  },
  {
    id: 'net-folder-mapper',
    name: '文采部署路徑',
    description: '將本地檔案路徑轉換為伺服器 UNC 部署路徑，支援批次轉換',
    icon: <MapperIcon size={20} />,
    path: '/net-folder-mapper',
    accent: TOOL_ACCENT['net-folder-mapper'],
  },
  {
    id: 'gitlab-diff',
    name: 'GitLab 異動抓取',
    description: '貼上 GitLab Commit / MR 連結，自動抓取異動檔案清單',
    icon: <CompareIcon size={20} />,
    path: '/gitlab-diff',
    accent: TOOL_ACCENT['gitlab-diff'],
  },
  {
    id: 'source-extract',
    name: '版本原始碼擷取',
    description: '貼上程式清單，自動自 Git 倉庫指定版本批次擷取檔案',
    icon: <CodeIcon size={20} />,
    path: '/source-extract',
    accent: TOOL_ACCENT['source-extract'],
  },
  {
    id: 'text-diff',
    name: '文字內容比對',
    description: '比對兩欄位內容資訊是否有異，統一以第二段為基準標記多了（紅色）與缺了（綠色）',
    icon: <FileDiffIcon size={20} />,
    path: '/text-diff',
    accent: TOOL_ACCENT['text-diff'],
  },
  {
    id: 'code-formatter',
    name: '程式碼排版工具',
    description: '本機離線排版 JSON、SQL (日誌萃取)、JavaScript、CSS，資料零上傳、保障資安',
    icon: <FormatIcon size={20} />,
    path: '/code-formatter',
    accent: TOOL_ACCENT['code-formatter'],
  },
  {
    id: 'launcher',
    name: '快速啟動台 & SSH',
    description: '分類管理本機程式、專案、腳本與 ~/.ssh/config 主機連線，支援拖放偵測與 PROD 防呆',
    icon: <RocketIcon size={20} />,
    path: '/launcher',
    accent: TOOL_ACCENT['launcher'],
  },
  {
    id: 'feedback',
    name: '回報問題',
    description: '將系統運行錯誤日誌與回饋意見打包回報',
    icon: <BugIcon size={20} />,
    path: '/feedback',
    accent: TOOL_ACCENT['feedback'],
  },
];

// 預設模擬趨勢資料 (示範模式 fallback)
const generateDemoTrendData = () => {
  const arr = [];
  let base = 10;
  for (let i = 29; i >= 0; i--) {
    const day = new Date();
    day.setDate(day.getDate() - i);
    const total = Math.max(2, Math.round(base + Math.sin(i / 2.5) * 6 + (Math.random() - 0.5) * 4));
    const success = Math.max(1, total - Math.round(Math.random() * (total * 0.15)));
    base = base * 0.9 + total * 0.1;
    arr.push({
      date: `${day.getMonth() + 1}/${day.getDate()}`,
      total,
      success,
    });
  }
  return arr;
};

const DEMO_TREND_DATA_30 = generateDemoTrendData();

const DEMO_ACTIVITIES = [
  {
    id: 'act-1',
    type: 'success',
    toolName: '檔案清單產生器',
    action: '產出檔案清單報表',
    detail: 'D:/Projects/Deploy/FilesList_20261006.xlsx',
    time: '2 分鐘前',
  },
  {
    id: 'act-2',
    type: 'info',
    toolName: 'GitLab 異動抓取',
    action: '比對分支 master...v2.1',
    detail: '擷取 18 個異動檔案 (+184 / -42)',
    time: '15 分鐘前',
  },
  {
    id: 'act-3',
    type: 'success',
    toolName: '文采部署路徑',
    action: '轉換 12 條伺服器部署路徑',
    detail: '\\\\adm-server\\release\\20261006',
    time: '1 小時前',
  },
  {
    id: 'act-4',
    type: 'error',
    toolName: '版本原始碼擷取',
    action: 'Git 倉庫連線逾時',
    detail: 'repository not found or network error',
    time: '2 小時前',
  },
  {
    id: 'act-5',
    type: 'warn',
    toolName: '檔案自動分類器',
    action: '發現 2 個衝突檔名並自動附加編號',
    detail: 'target/invoice_copy(1).pdf',
    time: '3 小時前',
  },
];

export function Dashboard() {
  const navigate = useNavigate();
  const { pinnedTools = [] } = useApp();

  const [range, setRange] = useState('7');
  const [stats, setStats] = useState({
    total: 246,
    success: 232,
    error: 9,
    cancelled: 5,
    todayCount: 18,
    yesterdayCount: 15,
    successRate: 94,
  });
  const [isDemoMode, setIsDemoMode] = useState(false);
  const trendData = DEMO_TREND_DATA_30;
  const [recentActivities, setRecentActivities] = useState(DEMO_ACTIVITIES);

  // 釘選工具過濾
  const visibleTools = useMemo(() => {
    return allToolDefinitions.filter((t) => pinnedTools.includes(t.id));
  }, [pinnedTools]);

  // 載入統計數據
  const loadStats = useCallback(async () => {
    try {
      if (window.electronAPI?.getHistory) {
        const result = await window.electronAPI.getHistory();
        const history = result?.history || [];

        if (history.length > 0) {
          const now = new Date();
          const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
          const yesterday = today - 86400000;

          const successCount = history.filter((h) => h.status === 'success').length;
          const errorCount = history.filter((h) => h.status === 'error').length;
          const cancelCount = history.filter((h) => h.status === 'cancelled').length;
          const todayTasks = history.filter((h) => (h.timestamp || 0) >= today).length;
          const yesterdayTasks = history.filter(
            (h) => (h.timestamp || 0) >= yesterday && (h.timestamp || 0) < today
          ).length;

          setStats({
            total: history.length,
            success: successCount,
            error: errorCount,
            cancelled: cancelCount,
            todayCount: todayTasks,
            yesterdayCount: yesterdayTasks || 1,
            successRate: Math.round((successCount / history.length) * 100),
          });

          // 轉化為最近活動
          const activities = history.slice(0, 8).map((h, idx) => ({
            id: h.id || `hist-${idx}`,
            type: h.status === 'success' ? 'success' : h.status === 'error' ? 'error' : 'warn',
            toolName: h.toolName || h.tool || '工具任務',
            action: h.action || (h.status === 'success' ? '執行完成' : '執行失敗'),
            detail: h.detail || h.target || h.message || '',
            time: h.timestamp ? new Date(h.timestamp).toLocaleTimeString('zh-TW') : '剛剛',
          }));
          setRecentActivities(activities);
          setIsDemoMode(false);
          return;
        }
      }
      // 查無真實資料或無 electronAPI → 啟用示範模式
      setIsDemoMode(true);
    } catch (err) {
      setIsDemoMode(true);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  // 計算 7 天與 30 天切換資料
  const currentTrendData = useMemo(() => {
    return range === '7' ? trendData.slice(-7) : trendData;
  }, [range, trendData]);

  // 今日 vs 昨日 Delta 百分比
  const todayDelta = useMemo(() => {
    if (!stats.yesterdayCount) {
      return 0;
    }
    return Math.round(((stats.todayCount - stats.yesterdayCount) / stats.yesterdayCount) * 100);
  }, [stats.todayCount, stats.yesterdayCount]);

  // Donut 環圈圖資料
  const donutSegments = useMemo(() => {
    return [
      { label: '成功', value: stats.success, color: 'var(--success, #10B981)' },
      { label: '失敗', value: stats.error, color: 'var(--error, #EF4444)' },
      { label: '取消', value: stats.cancelled, color: 'var(--warning, #F59E0B)' },
    ];
  }, [stats]);

  // 工具使用佔比資料
  const barData = useMemo(() => {
    return [
      { label: '檔案清單產生器', value: Math.round(stats.total * 0.38), color: TOOL_ACCENT['files-list'] },
      { label: '文采部署路徑', value: Math.round(stats.total * 0.24), color: TOOL_ACCENT['net-folder-mapper'] },
      { label: 'GitLab 異動抓取', value: Math.round(stats.total * 0.18), color: TOOL_ACCENT['gitlab-diff'] },
      { label: '檔案管理工具', value: Math.round(stats.total * 0.12), color: TOOL_ACCENT['file-tools'] },
      { label: '檔案自動分類器', value: Math.round(stats.total * 0.08), color: TOOL_ACCENT['file-organizer'] },
    ];
  }, [stats.total]);

  return (
    <Box sx={{ pb: 4 }}>
      {/* 1. PageHeader */}
      <PageHeader
        title="儀表板"
        subtitle="歡迎回來，以下是 ET Station 近期執行概況與快速入口。"
        live
        liveText="本機代理運行中"
        meta={
          <>
            <Chip label={`v${packageJson.version}`} size="small" data-mono="true" />
            <Typography sx={{ fontSize: '11.5px', color: 'text.tertiary' }}>
              最後同步 · 剛剛
            </Typography>
            {isDemoMode && (
              <Chip
                label="示範模式"
                size="small"
                color="info"
                sx={{ height: 20, fontSize: '10.5px' }}
              />
            )}
          </>
        }
      />

      {/* 2. KPI Row (4 格) */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
          gap: 1.5,
          mb: 3,
        }}
      >
        <KpiCard
          label="總執行次數"
          value={stats.total.toLocaleString()}
          delta={todayDelta}
          deltaSuffix="vs 昨日"
          icon={<History size={14} />}
          sparklineData={trendData.map((d) => d.total)}
        />
        <KpiCard
          label="成功率"
          value={`${stats.successRate}%`}
          delta={1.2}
          deltaSuffix="vs 上週"
          icon={<Check size={14} />}
          sparklineData={trendData.map((d) => Math.round((d.success / (d.total || 1)) * 100))}
          sparklineColor="var(--success, #10B981)"
        />
        <KpiCard
          label="今日任務"
          value={stats.todayCount}
          delta={todayDelta}
          deltaSuffix="vs 昨日"
          icon={<Play size={14} />}
          sparklineData={trendData.slice(-7).map((d) => d.total)}
        />
        <KpiCard
          label="失敗任務"
          value={stats.error}
          delta={stats.error > 0 ? stats.error : 0}
          deltaSuffix="總計"
          invertDelta
          icon={<AlertTriangle size={14} />}
          sparklineData={trendData.map((d) => Math.max(0, d.total - d.success))}
          sparklineColor="var(--error, #EF4444)"
        />
      </Box>

      {/* 3. Charts Row (TrendChart 1.6fr + DonutChart 1fr) */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: '1.6fr 1fr' },
          gap: 2,
          mb: 3,
        }}
      >
        {/* 左: 趨勢圖 */}
        <Panel>
          <PanelHead
            title="執行趨勢"
            subtitle={`總計 vs 成功 · 近 ${range} 天`}
            actions={
              <SegControl
                size="small"
                value={range}
                onChange={setRange}
                options={[
                  { value: '7', label: '7 天' },
                  { value: '30', label: '30 天' },
                ]}
              />
            }
          />
          <PanelBody>
            <TrendChart data={currentTrendData} height={220} />
          </PanelBody>
        </Panel>

        {/* 右: 成功率環圈圖 */}
        <Panel>
          <PanelHead title="成功率分佈" subtitle="累積執行比例" />
          <PanelBody sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <DonutChart
              segments={donutSegments}
              size={170}
              thickness={20}
              center={
                <Box>
                  <Typography
                    sx={{
                      fontSize: '26px',
                      fontWeight: 700,
                      fontVariantNumeric: 'tabular-nums',
                      lineHeight: 1,
                      color: 'text.primary',
                    }}
                  >
                    {stats.successRate}%
                  </Typography>
                  <Typography sx={{ fontSize: '11px', color: 'text.secondary', mt: 0.5 }}>
                    成功率
                  </Typography>
                </Box>
              }
            />

            {/* 圖例說明 */}
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'center',
                gap: 3,
                mt: 2,
                width: '100%',
              }}
            >
              {donutSegments.map((s) => (
                <Box
                  key={s.label}
                  sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 0.25,
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                    <Box sx={{ width: 8, height: 8, borderRadius: '2px', bgcolor: s.color }} />
                    <Typography sx={{ fontSize: '11.5px', color: 'text.secondary' }}>
                      {s.label}
                    </Typography>
                  </Box>
                  <Typography
                    sx={{
                      fontSize: '13px',
                      fontWeight: 600,
                      fontVariantNumeric: 'tabular-nums',
                      color: 'text.primary',
                    }}
                  >
                    {s.value}
                  </Typography>
                </Box>
              ))}
            </Box>
          </PanelBody>
        </Panel>
      </Box>

      {/* 4. Tools Grid (已釘選工具) */}
      <Panel sx={{ mb: 3 }}>
        <PanelHead
          title="已釘選的工具"
          subtitle="點擊任一卡片即可快速開啟工具"
          actions={
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Chip label={`${visibleTools.length} 個已釘選`} size="small" />
            </Box>
          }
        />
        <PanelBody>
          {visibleTools.length === 0 ? (
            <EmptyState
              title="尚未釘選任何工具"
              description="您可以在側邊欄為常用工具點擊圖釘圖示，將其捷徑展示於首頁。"
            />
          ) : (
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: {
                  xs: '1fr',
                  sm: 'repeat(2, 1fr)',
                  md: 'repeat(3, 1fr)',
                },
                gap: 1.5,
              }}
            >
              {visibleTools.map((t) => (
                <ToolCard
                  key={t.id}
                  icon={t.icon}
                  name={t.name}
                  description={t.description}
                  accent={t.accent}
                  meta="點擊開啟工具"
                  onClick={() => navigate(t.path)}
                />
              ))}
            </Box>
          )}
        </PanelBody>
      </Panel>

      {/* 5. Tool Usage & Recent Activities (1fr 1.2fr) */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: '1fr 1.2fr' },
          gap: 2,
        }}
      >
        {/* 左: 各工具使用佔比 */}
        <Panel>
          <PanelHead title="各工具使用佔比" subtitle="依執行次數排名" />
          <PanelBody>
            <BarList data={barData} />
          </PanelBody>
        </Panel>

        {/* 右: 最近活動紀錄 */}
        <Panel>
          <PanelHead
            title="最近活動"
            subtitle={`${recentActivities.length} 筆最新紀錄`}
            actions={
              <Button
                size="small"
                variant="text"
                onClick={() => navigate('/history')}
                endIcon={<ChevronRight size={14} />}
                sx={{ fontSize: '11.5px', color: 'text.secondary' }}
              >
                查看全部
              </Button>
            }
          />
          <PanelBody sx={{ p: 0 }}>
            <ActivityList items={recentActivities.slice(0, 6)} />
          </PanelBody>
        </Panel>
      </Box>
    </Box>
  );
}

export default Dashboard;
