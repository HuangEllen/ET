import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import { MemoryRouter } from 'react-router-dom';
import { createAppTheme } from '../../../src/theme';
import { AppProvider } from '../../../src/context/AppContext';
import Dashboard from '../../../src/pages/Dashboard';

const renderDashboard = (options = {}) => {
  const theme = createAppTheme('dark');
  return render(
    <MemoryRouter>
      <AppProvider>
        <ThemeProvider theme={theme}>
          <Dashboard {...options} />
        </ThemeProvider>
      </AppProvider>
    </MemoryRouter>
  );
};

describe('Stage 5 — 儀表板 (Dashboard) 改版驗收', () => {
  beforeEach(() => {
    // Reset electronAPI mock if needed
    window.electronAPI = {
      getHistory: jest.fn().mockResolvedValue({
        history: [
          {
            id: 'h1',
            tool: '檔案清單產生器',
            action: '產出 Excel 報表',
            detail: 'D:/test.xlsx',
            status: 'success',
            timestamp: Date.now(),
          },
          {
            id: 'h2',
            tool: '文采部署路徑',
            action: '路徑轉換失敗',
            detail: 'Z:/error',
            status: 'error',
            timestamp: Date.now() - 3600000,
          },
        ],
      }),
      loadConfig: jest.fn().mockResolvedValue({
        pinned: ['files-list', 'file-tools', 'net-folder-mapper'],
      }),
      saveConfig: jest.fn().mockResolvedValue({ success: true }),
    };
  });

  test('正確渲染 PageHeader 與儀表板標題', async () => {
    renderDashboard();
    expect(screen.getByText('儀表板')).toBeInTheDocument();
    expect(screen.getByText('本機代理運行中')).toBeInTheDocument();
  });

  test('正確渲染 4 格 KPI 卡片', async () => {
    renderDashboard();
    expect(screen.getByText('總執行次數')).toBeInTheDocument();
    expect(screen.getAllByText('成功率')[0]).toBeInTheDocument();
    expect(screen.getByText('今日任務')).toBeInTheDocument();
    expect(screen.getByText('失敗任務')).toBeInTheDocument();
  });

  test('正確渲染執行趨勢圖與 7 天 / 30 天切換', async () => {
    renderDashboard();
    expect(screen.getByText('執行趨勢')).toBeInTheDocument();
    expect(screen.getByText('7 天')).toBeInTheDocument();
    expect(screen.getByText('30 天')).toBeInTheDocument();

    fireEvent.click(screen.getByText('30 天'));
    expect(screen.getByText('總計 vs 成功 · 近 30 天')).toBeInTheDocument();
  });

  test('正確渲染成功率環圈圖面板', async () => {
    renderDashboard();
    expect(screen.getByText('成功率分佈')).toBeInTheDocument();
  });

  test('正確渲染已釘選工具卡片與佔比', async () => {
    renderDashboard();
    await waitFor(() => {
      expect(screen.getByText('已釘選的工具')).toBeInTheDocument();
    });
  });

  test('正確渲染各工具使用佔比與最近活動列表', async () => {
    renderDashboard();
    expect(screen.getByText('各工具使用佔比')).toBeInTheDocument();
    expect(screen.getByText('最近活動')).toBeInTheDocument();
    expect(screen.getByText('查看全部')).toBeInTheDocument();
  });
});
