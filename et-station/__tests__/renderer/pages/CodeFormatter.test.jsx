import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import { MemoryRouter } from 'react-router-dom';
import { createAppTheme } from '../../../src/theme';
import { AppProvider } from '../../../src/context/AppContext';
import CodeFormatter from '../../../src/pages/CodeFormatter';

const renderCodeFormatter = () => {
  const theme = createAppTheme('dark');
  return render(
    <MemoryRouter>
      <AppProvider>
        <ThemeProvider theme={theme}>
          <CodeFormatter />
        </ThemeProvider>
      </AppProvider>
    </MemoryRouter>
  );
};

describe('CodeFormatter — 程式碼排版工具 UI 單元測試', () => {
  beforeEach(() => {
    Object.assign(navigator, {
      clipboard: {
        writeText: jest.fn().mockResolvedValue(undefined),
        readText: jest.fn().mockResolvedValue('{"clipboard": true}'),
      },
    });
    window.URL.createObjectURL = jest.fn(() => 'blob:mock-url');
    window.URL.revokeObjectURL = jest.fn();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  test('1. 正常渲染頁面標題與離線資安狀態標籤', () => {
    renderCodeFormatter();
    expect(screen.getByText('程式碼排版工具')).toBeInTheDocument();
    expect(screen.getByText(/本地純離線模式/i)).toBeInTheDocument();
    expect(screen.getByText(/資安與隱私保證/i)).toBeInTheDocument();
    expect(screen.getByText('100% 離線')).toBeInTheDocument();
  });

  test('2. 點擊「載入範例」並自動完成格式化排版', async () => {
    renderCodeFormatter();
    const sampleBtn = screen.getByText('載入範例');
    fireEvent.click(sampleBtn);

    await waitFor(() => {
      // 輸出區應該包含排版後的 JSON 關鍵字
      const textareas = screen.getAllByRole('textbox');
      expect(textareas.length).toBe(2);
      expect(textareas[1].value).toContain('"appName": "ET Station"');
    });
  });

  test('3. 輸入自訂 JSON 並點擊「格式化排版」', async () => {
    renderCodeFormatter();
    const textareas = screen.getAllByRole('textbox');
    const inputArea = textareas[0];
    const outputArea = textareas[1];

    fireEvent.change(inputArea, {
      target: { value: '{"id":1,"name":"test","active":true}' },
    });

    const formatBtn = screen.getByText('格式化排版');
    fireEvent.click(formatBtn);

    await waitFor(() => {
      expect(outputArea.value).toContain('  "id": 1');
      expect(outputArea.value).toContain('  "name": "test"');
    });
  });

  test('4. 點擊「單行壓縮」將多行程式碼壓縮為單行', async () => {
    renderCodeFormatter();
    const textareas = screen.getAllByRole('textbox');
    const inputArea = textareas[0];
    const outputArea = textareas[1];

    fireEvent.change(inputArea, {
      target: { value: '{\n  "a": 1,\n  "b": 2\n}' },
    });

    const minifyBtn = screen.getByText('單行壓縮');
    fireEvent.click(minifyBtn);

    await waitFor(() => {
      expect(outputArea.value).toBe('{"a":1,"b":2}');
    });
  });

  test('5. 切換至 SQL 語言並測試「萃取日誌 SQL」', async () => {
    renderCodeFormatter();
    // 點擊切換為 SQL
    const sqlOption = screen.getByText('SQL (支援日誌)');
    fireEvent.click(sqlOption);

    const textareas = screen.getAllByRole('textbox');
    const inputArea = textareas[0];
    const outputArea = textareas[1];

    const logSql = [
      '==>  Preparing: SELECT id, name FROM users WHERE id = ?',
      '==> Parameters: 999(Integer)',
    ].join('\n');

    fireEvent.change(inputArea, {
      target: { value: logSql },
    });

    const extractBtn = screen.getByText('萃取日誌 SQL');
    fireEvent.click(extractBtn);

    await waitFor(() => {
      expect(inputArea.value).toBe('SELECT id, name FROM users WHERE id = 999');
      expect(outputArea.value).toContain('SELECT id, \n  name');
      expect(outputArea.value).toContain('FROM users');
      expect(outputArea.value).toContain('WHERE id = 999');
    });
  });

  test('6. 點擊「複製結果」觸發剪貼簿寫入', async () => {
    renderCodeFormatter();
    const sampleBtn = screen.getByText('載入範例');
    fireEvent.click(sampleBtn);

    await waitFor(() => {
      const copyBtns = screen.getAllByText('複製結果');
      expect(copyBtns.length).toBeGreaterThan(0);
      fireEvent.click(copyBtns[0]);
      expect(navigator.clipboard.writeText).toHaveBeenCalled();
    });
  });

  test('7. 點擊「清空全部」清除輸入與輸出區', async () => {
    renderCodeFormatter();
    const sampleBtn = screen.getByText('載入範例');
    fireEvent.click(sampleBtn);

    await waitFor(() => {
      const textareas = screen.getAllByRole('textbox');
      expect(textareas[0].value).toBeTruthy();
    });

    const clearBtn = screen.getByText('清空全部');
    fireEvent.click(clearBtn);

    const textareas = screen.getAllByRole('textbox');
    expect(textareas[0].value).toBe('');
    expect(textareas[1].value).toBe('');
  });
});
