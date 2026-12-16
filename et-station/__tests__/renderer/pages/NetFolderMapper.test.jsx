import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import { MemoryRouter } from 'react-router-dom';
import { createAppTheme } from '../../../src/theme';
import { AppProvider } from '../../../src/context/AppContext';
import NetFolderMapper from '../../../src/pages/NetFolderMapper';

const renderNetFolderMapper = (options = {}) => {
  const theme = createAppTheme('dark');
  return render(
    <MemoryRouter>
      <AppProvider>
        <ThemeProvider theme={theme}>
          <NetFolderMapper {...options} />
        </ThemeProvider>
      </AppProvider>
    </MemoryRouter>
  );
};

describe('Stage 8 — 文采部署路徑 (NetFolderMapper) 改版驗收', () => {
  beforeEach(() => {
    window.electronAPI = {
      selectDirectory: jest.fn().mockResolvedValue('D:\\TargetDir'),
      selectFile: jest.fn().mockResolvedValue('D:\\checklist.txt'),
      checkFileExists: jest.fn().mockResolvedValue(false),
      executePython: jest.fn().mockResolvedValue({ success: true, processId: 'pid-1' }),
      loadNetFolderConfig: jest.fn().mockResolvedValue({
        success: true,
        config: {
          source_paths: {
            adm: { base: 'D:\\adm\\base', resources: 'D:\\adm\\res', dll: 'D:\\adm\\dll', proxy: 'D:\\adm\\proxy' },
            admh: { base: 'D:\\admh\\base', resources: 'D:\\admh\\res', dll: 'D:\\admh\\dll', proxy: 'D:\\admh\\proxy' },
          },
          paths: {
            'plugin/config.js': 'fs-adm/plugin/config.js',
            'core.dll': 'fs-adm/bin/core.dll',
          },
          version_paths: ['fs-project/config/.version'],
        },
        configPath: 'D:\\regular.json',
      }),
      saveNetFolderConfig: jest.fn().mockResolvedValue({ success: true }),
      loadConfig: jest.fn().mockResolvedValue({ logPath: 'D:\\logs' }),
      onPythonOutput: jest.fn().mockReturnValue(jest.fn()),
      onPythonError: jest.fn().mockReturnValue(jest.fn()),
      onPythonExit: jest.fn().mockReturnValue(jest.fn()),
      addHistory: jest.fn().mockResolvedValue({ success: true }),
      openPath: jest.fn().mockResolvedValue(true),
    };
  });

  test('正確渲染 PageHeader 與工具標題及副標題', () => {
    renderNetFolderMapper();
    expect(screen.getByText('文采部署路徑')).toBeInTheDocument();
    expect(
      screen.getByText('根據預定義的路徑映射規則，自動轉換來源路徑並複製檔案到目標部署位置。')
    ).toBeInTheDocument();
    expect(screen.getByText('工具模組 · ellen-net-folder')).toBeInTheDocument();
  });

  test('正確渲染主功能 TabBar 分頁籤', () => {
    renderNetFolderMapper();
    expect(screen.getByText('部署轉換執行')).toBeInTheDocument();
    expect(screen.getByText('路徑規則維護')).toBeInTheDocument();
  });

  test('預設部署分頁渲染專案 SegControl、目標資料夾與執行按鈕', () => {
    renderNetFolderMapper();
    expect(screen.getByText('ADM (高行專案)')).toBeInTheDocument();
    expect(screen.getByText('ADMH (最高行專案)')).toBeInTheDocument();
    expect(screen.getByText('目標資料夾')).toBeInTheDocument();
    expect(screen.getByText('開始路徑轉換與部署')).toBeInTheDocument();
  });

  test('未設定目標資料夾與清單時，執行按鈕為禁用狀態', () => {
    renderNetFolderMapper();
    const executeBtn = screen.getByText('開始路徑轉換與部署');
    expect(executeBtn.closest('button')).toBeDisabled();
  });

  test('切換至路徑規則維護分頁，能呈現來源路徑與規則切換', async () => {
    renderNetFolderMapper();
    const rulesTab = screen.getByText('路徑規則維護');
    fireEvent.click(rulesTab);

    expect(screen.getByText('路徑規則維護 (regular.json)')).toBeInTheDocument();
    expect(screen.getByText('來源路徑 (source_paths)')).toBeInTheDocument();
    expect(screen.getByText('對應規則 (paths)')).toBeInTheDocument();
  });

  test('在路徑規則維護中切換至對應規則，能以 .rule-row 樣式呈現映射規則', async () => {
    renderNetFolderMapper();
    fireEvent.click(screen.getByText('路徑規則維護'));

    const pathsSeg = screen.getByText('對應規則 (paths)');
    fireEvent.click(pathsSeg);

    await waitFor(() => {
      expect(screen.getByText(/定義來源路徑對應到目標部署位置的映射規則/)).toBeInTheDocument();
    });
  });

  test('正確渲染底部 Terminal 面板與操作動作', () => {
    renderNetFolderMapper();
    expect(screen.getByText('執行終端 (Terminal)')).toBeInTheDocument();
    expect(screen.getByText('即時指令輸出與操作日誌')).toBeInTheDocument();
  });
});
