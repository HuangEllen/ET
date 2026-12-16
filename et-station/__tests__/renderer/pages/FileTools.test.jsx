import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import { MemoryRouter } from 'react-router-dom';
import { createAppTheme } from '../../../src/theme';
import { AppProvider } from '../../../src/context/AppContext';
import FileTools from '../../../src/pages/FileTools';

const renderFileTools = (options = {}) => {
  const theme = createAppTheme('dark');
  return render(
    <MemoryRouter>
      <AppProvider>
        <ThemeProvider theme={theme}>
          <FileTools {...options} />
        </ThemeProvider>
      </AppProvider>
    </MemoryRouter>
  );
};

describe('Stage 7 — 檔案管理工具 (FileTools) 改版驗收', () => {
  beforeEach(() => {
    window.electronAPI = {
      selectDirectory: jest.fn().mockResolvedValue('D:\\TargetFolder'),
      selectFile: jest.fn().mockResolvedValue('D:\\file_list.txt'),
      checkFileExists: jest.fn().mockResolvedValue(false),
      executePython: jest.fn().mockResolvedValue({ success: true, processId: 'pid-1' }),
      onPythonOutput: jest.fn().mockReturnValue(jest.fn()),
      onPythonError: jest.fn().mockReturnValue(jest.fn()),
      onPythonExit: jest.fn().mockReturnValue(jest.fn()),
      addHistory: jest.fn().mockResolvedValue({ success: true }),
      openPath: jest.fn().mockResolvedValue(true),
    };
  });

  test('正確渲染 PageHeader 與三合一工具標題', () => {
    renderFileTools();
    expect(screen.getByText('檔案管理工具')).toBeInTheDocument();
    expect(
      screen.getByText('樹狀結構產生器、檔案複製、資料夾建立 — 三合一工具集。')
    ).toBeInTheDocument();
    expect(screen.getByText('工具模組 · ellen-file-tools')).toBeInTheDocument();
  });

  test('正確渲染 TabBar 三個頁面級分頁籤', () => {
    renderFileTools();
    expect(screen.getByText('樹狀結構')).toBeInTheDocument();
    expect(screen.getByText('檔案複製')).toBeInTheDocument();
    expect(screen.getByText('建立資料夾')).toBeInTheDocument();
  });

  test('預設樹狀結構分頁渲染來源資料夾、深度上限與執行按鈕', () => {
    renderFileTools();
    expect(screen.getByText('產生設定')).toBeInTheDocument();
    expect(screen.getAllByText('來源資料夾')[0]).toBeInTheDocument();
    expect(screen.getByText('深度上限')).toBeInTheDocument();
    expect(screen.getByText('產生樹狀結構')).toBeInTheDocument();
  });

  test('切換至檔案複製分頁，能正確呈現複製設定欄位', () => {
    renderFileTools();
    const copyTab = screen.getByText('檔案複製');
    fireEvent.click(copyTab);

    expect(screen.getByText('複製設定')).toBeInTheDocument();
    expect(screen.getByText('檔案清單 (.txt)')).toBeInTheDocument();
    expect(screen.getByText('目標資料夾')).toBeInTheDocument();
    expect(screen.getByText('開始檔案複製')).toBeInTheDocument();
  });

  test('切換至建立資料夾分頁，能正確呈現單一與多行批次建立清單', () => {
    renderFileTools();
    const createTab = screen.getByText('建立資料夾');
    fireEvent.click(createTab);

    expect(screen.getByText('建立設定')).toBeInTheDocument();
    expect(screen.getByText('單一路徑建立')).toBeInTheDocument();
    expect(screen.getByText('批次建立目錄')).toBeInTheDocument();
    expect(screen.getByText('建立完成後自動開啟資料夾')).toBeInTheDocument();
  });

  test('分頁切換時能保留輸入狀態', async () => {
    renderFileTools();
    // In Tree tab, input source folder
    const inputFolder = screen.getByPlaceholderText('選擇要掃描的目錄路徑...');
    fireEvent.change(inputFolder, { target: { value: 'D:\\MyFolder' } });
    expect(inputFolder.value).toBe('D:\\MyFolder');

    // Switch to copy tab
    fireEvent.click(screen.getByText('檔案複製'));
    expect(screen.getByText('複製設定')).toBeInTheDocument();

    // Switch back to tree tab
    fireEvent.click(screen.getByText('樹狀結構'));
    const restoredInput = screen.getByPlaceholderText('選擇要掃描的目錄路徑...');
    expect(restoredInput.value).toBe('D:\\MyFolder');
  });

  test('正確渲染底部共用 Terminal 終端面板', () => {
    renderFileTools();
    expect(screen.getByText('執行終端 (Terminal)')).toBeInTheDocument();
    expect(screen.getByText('即時指令輸出與操作日誌')).toBeInTheDocument();
  });
});
