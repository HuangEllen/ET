import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import { MemoryRouter } from 'react-router-dom';
import { createAppTheme } from '../../../src/theme';
import { AppProvider } from '../../../src/context/AppContext';
import FilesList from '../../../src/pages/FilesList';

const renderFilesList = (options = {}) => {
  const theme = createAppTheme('dark');
  return render(
    <MemoryRouter>
      <AppProvider>
        <ThemeProvider theme={theme}>
          <FilesList {...options} />
        </ThemeProvider>
      </AppProvider>
    </MemoryRouter>
  );
};

describe('Stage 6 — 檔案清單產生器 (FilesList) 改版驗收', () => {
  beforeEach(() => {
    window.electronAPI = {
      selectDirectory: jest.fn().mockResolvedValue('D:\\TargetFolder'),
      checkFileExists: jest.fn().mockResolvedValue(false),
      executePython: jest.fn().mockResolvedValue({ success: true, processId: 'pid-1' }),
      onPythonOutput: jest.fn().mockReturnValue(jest.fn()),
      onPythonError: jest.fn().mockReturnValue(jest.fn()),
      onPythonExit: jest.fn().mockReturnValue(jest.fn()),
      addHistory: jest.fn().mockResolvedValue({ success: true }),
      openPath: jest.fn().mockResolvedValue(true),
    };
  });

  test('正確渲染 PageHeader 與工具標題及副標題', () => {
    renderFilesList();
    expect(screen.getByText('檔案清單產生器')).toBeInTheDocument();
    expect(
      screen.getByText('掃描指定資料夾，列出所有檔案資訊並輸出成 Excel 報告。')
    ).toBeInTheDocument();
    expect(screen.getByText('工具模組 · ellen-files-list')).toBeInTheDocument();
  });

  test('正確渲染雙欄 flow-grid 結構與掃描設定面板', () => {
    renderFilesList();
    expect(screen.getByText('掃描設定')).toBeInTheDocument();
    expect(screen.getByText('來源資料夾')).toBeInTheDocument();
    expect(screen.getByText('檔名篩選 (功能尚未實作)')).toBeInTheDocument();
    expect(screen.getByText('輸出資料夾路徑 (可選)')).toBeInTheDocument();
    expect(screen.getByText('輸出檔案名稱 (可選)')).toBeInTheDocument();
    expect(screen.getByText('開始掃描')).toBeInTheDocument();
  });

  test('正確渲染掃描結果面板與空狀態', () => {
    renderFilesList();
    expect(screen.getByText('掃描結果')).toBeInTheDocument();
    expect(screen.getByText('尚未掃描')).toBeInTheDocument();
    expect(
      screen.getByText('在左側設定「來源資料夾」後，點擊「開始掃描」以列出檔案。')
    ).toBeInTheDocument();
  });

  test('點選瀏覽按鈕能觸發資料夾選擇', async () => {
    renderFilesList();
    const browseButtons = screen.getAllByText('瀏覽...');
    expect(browseButtons.length).toBeGreaterThanOrEqual(1);

    fireEvent.click(browseButtons[0]);
    await waitFor(() => {
      expect(window.electronAPI.selectDirectory).toHaveBeenCalled();
    });
  });

  test('正確渲染底部 Terminal 面板與控制動作', () => {
    renderFilesList();
    expect(screen.getByText('執行終端 (Terminal)')).toBeInTheDocument();
    expect(screen.getByText('即時指令輸出與掃描日誌')).toBeInTheDocument();
  });

  test('在未設定來源目錄時點擊「開始掃描」按鈕處於禁用狀態', () => {
    renderFilesList();
    const runBtn = screen.getByText('開始掃描');
    expect(runBtn.closest('button')).toBeDisabled();
    expect(window.electronAPI.executePython).not.toHaveBeenCalled();
  });

  test('自動載入參數維護（tool-parameters）中的預設來源與輸出路徑', async () => {
    window.electronAPI.loadConfig = jest.fn((key) => {
      if (key === 'tool-parameters') {
        return Promise.resolve({
          otherToolParams: {
            filesList: {
              defaultSourcePath: 'D:\\DefaultSource',
              defaultOutputPath: 'D:\\DefaultOutput',
              defaultRecursive: false,
            },
          },
        });
      }
      return Promise.resolve(null);
    });

    renderFilesList();

    await waitFor(() => {
      expect(screen.getByDisplayValue('D:\\DefaultSource')).toBeInTheDocument();
      expect(screen.getByDisplayValue('D:\\DefaultOutput')).toBeInTheDocument();
    });
  });
});
