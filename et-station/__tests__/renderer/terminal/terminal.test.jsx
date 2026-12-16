import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import { createAppTheme } from '../../../src/theme';
import { terminalColors } from '../../../src/theme/tokens/terminal';
import TerminalOutput from '../../../src/components/Terminal/TerminalOutput';
import TerminalLine from '../../../src/components/Terminal/TerminalLine';
import TerminalToolbar from '../../../src/components/Terminal/TerminalToolbar';
import { parseAnsi, stripAnsi } from '../../../src/utils/ansiParser';

const renderWithTheme = (ui, mode = 'dark') => {
  const theme = createAppTheme(mode);
  return render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);
};

describe('Stage 4 — Terminal 元件與 ANSI 解析器測試', () => {
  describe('terminalColors 單一色彩真值 (design-system.md §5.16)', () => {
    test('色彩定義與規範一致', () => {
      expect(terminalColors.background).toBe('#1E1E1E');
      expect(terminalColors.foreground).toBe('#D4D4D4');
      expect(terminalColors.toolbarBackground).toBe('#252526');
      expect(terminalColors.lineTypes.stdout).toBe('#D4D4D4');
      expect(terminalColors.lineTypes.stderr).toBe('#F48771');
      expect(terminalColors.lineTypes.info).toBe('#4FC1FF');
    });
  });

  describe('TerminalLine 渲染', () => {
    test('stdout 渲染預設前景色', () => {
      renderWithTheme(
        <TerminalLine
          line={{ id: 1, type: 'stdout', content: '標準輸出訊息' }}
          style={{}}
        />
      );
      expect(screen.getByText('標準輸出訊息')).toBeInTheDocument();
    });

    test('stderr 渲染紅色文字', () => {
      renderWithTheme(
        <TerminalLine
          line={{ id: 2, type: 'stderr', content: '錯誤訊息提示' }}
          style={{}}
        />
      );
      expect(screen.getByText('錯誤訊息提示')).toBeInTheDocument();
    });

    test('info 渲染資訊色文字', () => {
      renderWithTheme(
        <TerminalLine
          line={{ id: 3, type: 'info', content: '資訊提示' }}
          style={{}}
        />
      );
      expect(screen.getByText('資訊提示')).toBeInTheDocument();
    });
  });

  describe('TerminalToolbar 工具列互動', () => {
    test('渲染篩選器與行數資訊', () => {
      const handleFilter = jest.fn();
      renderWithTheme(
        <TerminalToolbar
          lineCount={42}
          filterTypes={['stdout', 'stderr', 'info']}
          onFilterChange={handleFilter}
          onCopy={() => {}}
          onClear={() => {}}
          onScrollToBottom={() => {}}
        />
      );
      expect(screen.getByText('42 行')).toBeInTheDocument();
      expect(screen.getByLabelText('一般輸出')).toBeInTheDocument();
      expect(screen.getByLabelText('錯誤輸出')).toBeInTheDocument();
      expect(screen.getByLabelText('資訊輸出')).toBeInTheDocument();
    });

    test('觸發清空與複製按鈕', () => {
      const handleClear = jest.fn();
      const handleCopy = jest.fn();
      renderWithTheme(
        <TerminalToolbar
          lineCount={10}
          filterTypes={['stdout']}
          onFilterChange={() => {}}
          onCopy={handleCopy}
          onClear={handleClear}
        />
      );
      const clearBtn = screen.getByLabelText('清空終端輸出');
      fireEvent.click(clearBtn);
      expect(handleClear).toHaveBeenCalledTimes(1);

      const copyBtn = screen.getByLabelText('複製所有終端內容');
      fireEvent.click(copyBtn);
      expect(handleCopy).toHaveBeenCalledTimes(1);
    });
  });

  describe('ANSI 解析與過濾器 (ansiParser.js)', () => {
    test('stripAnsi 能正確過濾所有 ANSI 控制碼', () => {
      const raw = '\x1B[31mError:\x1B[0m something went wrong';
      expect(stripAnsi(raw)).toBe('Error: something went wrong');
    });

    test('parseAnsi 能正確解析色彩段落', () => {
      const raw = '\x1B[31mRed Text\x1B[0m Normal Text';
      const segments = parseAnsi(raw);
      expect(segments.length).toBe(2);
      expect(segments[0].text).toBe('Red Text');
      expect(segments[0].style.color).toBe('#F48771');
      expect(segments[1].text).toBe(' Normal Text');
    });
  });

  describe('TerminalOutput 整合渲染', () => {
    test('無輸出時顯示空狀態提示', () => {
      renderWithTheme(<TerminalOutput lines={[]} />);
      expect(
        screen.getByText('尚無輸出紀錄，執行命令後將於此處顯示結果。')
      ).toBeInTheDocument();
    });
  });
});
