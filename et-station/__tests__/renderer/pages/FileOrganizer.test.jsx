import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import { MemoryRouter } from 'react-router-dom';
import { createAppTheme } from '../../../src/theme';
import { AppProvider } from '../../../src/context/AppContext';
import FileOrganizer from '../../../src/pages/FileOrganizer';

const renderFileOrganizer = (options = {}) => {
  const theme = createAppTheme('dark');
  return render(
    <MemoryRouter>
      <AppProvider>
        <ThemeProvider theme={theme}>
          <FileOrganizer {...options} />
        </ThemeProvider>
      </AppProvider>
    </MemoryRouter>
  );
};

describe('Stage 11 — 檔案自動分類器 (FileOrganizer) 改版驗收', () => {
  beforeEach(() => {
    window.electronAPI = {
      getHomePath: jest.fn().mockReturnValue('C:\\Users\\ellen'),
      loadConfig: jest.fn().mockResolvedValue({
        config: {
          monitorPaths: ['C:\\Users\\ellen\\Downloads'],
          basePath: 'C:\\Users\\ellen\\Downloads\\Organized',
          checkInterval: 2,
          namingStyle: 'counter',
          excludeExtensions: ['tmp', 'crdownload'],
          excludeFolders: ['Organized', 'Temp'],
        },
      }),
      saveConfig: jest.fn().mockResolvedValue(true),
      selectDirectory: jest.fn().mockResolvedValue('C:\\Users\\ellen\\Desktop'),
      readTextFile: jest.fn().mockResolvedValue(
        JSON.stringify({
          timestamp: '2026-10-20 14:00:00',
          fileName: 'report.pdf',
          source: 'C:\\Users\\ellen\\Downloads\\report.pdf',
          destination: 'C:\\Users\\ellen\\Downloads\\Organized\\2026-10\\report.pdf',
          status: 'success',
        })
      ),
      executePython: jest.fn().mockResolvedValue({ success: true, processId: 'proc-organizer-1' }),
      cancelPython: jest.fn().mockResolvedValue(true),
      onPythonOutput: jest.fn().mockReturnValue(jest.fn()),
      onPythonError: jest.fn().mockReturnValue(jest.fn()),
      onPythonExit: jest.fn().mockReturnValue(jest.fn()),
      addHistory: jest.fn().mockResolvedValue({ success: true }),
    };
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  test('11.3: 正確渲染 PageHeader、標題、副標題與監控狀態徽章', async () => {
    renderFileOrganizer();

    expect(screen.getByText('下載自動分類器')).toBeInTheDocument();
    expect(
      screen.getByText('監控指定資料夾，自動將新檔案依日期歸檔整理。')
    ).toBeInTheDocument();
    expect(screen.getByText('工具模組 · ellen-file-organizer')).toBeInTheDocument();

    // 初始狀態：已停止 (live-pill)
    expect(screen.getByText('已停止')).toBeInTheDocument();
  });

  test('11.2: 正確渲染監控路徑、輸出資料夾與 .cat-chip 排除標籤', async () => {
    renderFileOrganizer();

    await waitFor(() => {
      expect(screen.getByText('C:\\Users\\ellen\\Downloads')).toBeInTheDocument();
      expect(screen.getByDisplayValue('C:\\Users\\ellen\\Downloads\\Organized')).toBeInTheDocument();
    });

    // 排除副檔名 CatChip (.tmp, .crdownload)
    expect(screen.getByText('.tmp')).toBeInTheDocument();
    expect(screen.getByText('.crdownload')).toBeInTheDocument();

    // 排除資料夾 CatChip (Organized, Temp)
    expect(screen.getByText('Organized')).toBeInTheDocument();
    expect(screen.getByText('Temp')).toBeInTheDocument();
  });

  test('11.2: 支援新增與刪除排除副檔名', async () => {
    renderFileOrganizer();

    await waitFor(() => {
      expect(screen.getByText('.tmp')).toBeInTheDocument();
    });

    // 新增副檔名 .bak
    const extInput = screen.getByPlaceholderText('新增副檔名');
    fireEvent.change(extInput, { target: { value: 'bak' } });
    const addBtns = screen.getAllByRole('button', { name: '新增' });
    // 第一個是新增監控路徑，第二個是新增副檔名
    fireEvent.click(addBtns[1]);

    expect(screen.getByText('.bak')).toBeInTheDocument();

    // 刪除 .tmp
    const deleteTmpBtn = screen.getByRole('button', { name: '刪除 .tmp' });
    fireEvent.click(deleteTmpBtn);

    expect(screen.queryByText('.tmp')).not.toBeInTheDocument();
  });

  test('點擊開始監控呼叫 executePython 並切換為停止監控狀態', async () => {
    renderFileOrganizer();

    await waitFor(() => {
      expect(screen.getByText('C:\\Users\\ellen\\Downloads')).toBeInTheDocument();
    });

    const startBtn = screen.getByRole('button', { name: '開始監控' });
    fireEvent.click(startBtn);

    await waitFor(() => {
      expect(window.electronAPI.executePython).toHaveBeenCalledWith(
        'ellen-file-organizer',
        expect.objectContaining({
          MonitorPaths: ['C:\\Users\\ellen\\Downloads'],
          BasePath: 'C:\\Users\\ellen\\Downloads\\Organized',
        })
      );
    });

    // 狀態切換為停止監控
    expect(screen.getByRole('button', { name: '停止監控' })).toBeInTheDocument();
  });

  test('11.5: 正確載入異動紀錄並支援 ActivityList 與詳細表格檢視切換', async () => {
    renderFileOrganizer();

    // 等待設定初始載入完成
    await waitFor(() => {
      expect(screen.getByText('C:\\Users\\ellen\\Downloads')).toBeInTheDocument();
    });

    // 載入紀錄按鈕
    const refreshBtn = screen.getByRole('button', { name: /重新載入/ });
    fireEvent.click(refreshBtn);

    await waitFor(() => {
      expect(window.electronAPI.readTextFile).toHaveBeenCalled();
      expect(screen.getByText('report.pdf')).toBeInTheDocument();
      expect(screen.getByText('已自動歸檔')).toBeInTheDocument();
    });

    // 切換至詳細表格檢視
    const tableToggle = screen.getByText('詳細表格');
    fireEvent.click(tableToggle);

    // 11.4: 驗證表格標頭與內容
    expect(screen.getByText('時間')).toBeInTheDocument();
    expect(screen.getByText('來源')).toBeInTheDocument();
    expect(screen.getByText('目的地')).toBeInTheDocument();
    expect(screen.getByText('每頁筆數')).toBeInTheDocument();
  });

  test('11.1: 程式碼中不含自帶 TYPE_COLORS 硬編碼色票', () => {
    // 讀取當前 FileOrganizer 源碼確認無六位 hex 色碼殘留
    const fs = require('fs');
    const path = require('path');
    const source = fs.readFileSync(
      path.resolve(__dirname, '../../../src/pages/FileOrganizer.jsx'),
      'utf8'
    );

    expect(source).not.toContain('TYPE_COLORS');
    expect(source).not.toContain('#4caf50');
    expect(source).not.toContain('#2196f3');
    expect(source).not.toContain('#ff9800');
    expect(source).not.toContain('#f44336');
  });
});
