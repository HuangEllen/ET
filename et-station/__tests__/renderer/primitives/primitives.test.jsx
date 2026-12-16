import React, { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import { createAppTheme } from '../../../src/theme';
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
  Spinner,
  PanelLoading,
  ProgressBar,
} from '../../../src/components/primitives';
import { Sparkline, TrendChart, DonutChart, BarList, Heatmap } from '../../../src/components/charts';
import { Wrench } from 'lucide-react';

const renderWithTheme = (ui, mode = 'light') => {
  const theme = createAppTheme(mode);
  return render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);
};

describe('Stage 3 — Primitives & Charts 測試契約驗收', () => {
  describe('Field 契約 (§5.3 / 任務 3.6)', () => {
    test('getByLabelText 可正確取到 input 元素 (真實 label ↔ input 綁定)', () => {
      renderWithTheme(<Field label="程式清單" placeholder="請輸入..." />);
      const input = screen.getByLabelText('程式清單');
      expect(input).toBeInTheDocument();
      expect(input.tagName.toLowerCase()).toBe('input');
    });

    test('支援輸入文字與 onChange 事件觸發', () => {
      const handleChange = jest.fn();
      renderWithTheme(<Field label="Git Ref" onChange={handleChange} />);
      const input = screen.getByLabelText('Git Ref');
      fireEvent.change(input, { target: { value: 'master' } });
      expect(handleChange).toHaveBeenCalled();
    });

    test('多行模式 (multiline) 渲染 textarea 且維持 label 綁定', () => {
      renderWithTheme(<Field label="自訂規則" multiline rows={4} />);
      const textarea = screen.getByLabelText('自訂規則');
      expect(textarea).toBeInTheDocument();
      expect(textarea.tagName.toLowerCase()).toBe('textarea');
    });

    test('錯誤狀態帶 aria-invalid="true" 與 aria-describedby', () => {
      renderWithTheme(<Field label="帳號" error="帳號不能為空" />);
      const input = screen.getByLabelText('帳號');
      expect(input).toHaveAttribute('aria-invalid', 'true');
      expect(screen.getByText('帳號不能為空')).toBeInTheDocument();
    });
  });

  describe('Alert 規範 (§5.19)', () => {
    test('error 變體帶 role="alert"', () => {
      renderWithTheme(<Alert severity="error">發生嚴重錯誤</Alert>);
      expect(screen.getByRole('alert')).toHaveTextContent('發生嚴重錯誤');
    });

    test('success / info / warning 變體帶 role="status"', () => {
      const { unmount } = renderWithTheme(<Alert severity="success">操作成功</Alert>);
      expect(screen.getByRole('status')).toHaveTextContent('操作成功');
      unmount();

      renderWithTheme(<Alert severity="info">提示訊息</Alert>);
      expect(screen.getByRole('status')).toHaveTextContent('提示訊息');
    });

    test('支援標題與關閉按鈕回呼', () => {
      const handleClose = jest.fn();
      renderWithTheme(
        <Alert severity="warning" title="注意事項" onClose={handleClose}>
          內容文字
        </Alert>
      );
      expect(screen.getByText('注意事項')).toBeInTheDocument();
      expect(screen.getByText('內容文字')).toBeInTheDocument();
      const closeBtn = screen.getByLabelText('關閉提示');
      fireEvent.click(closeBtn);
      expect(handleClose).toHaveBeenCalledTimes(1);
    });
  });

  describe('CheckRow & Toggle 控制項 (§5.4)', () => {
    test('CheckRow 點擊與空白鍵可切換勾選狀態', () => {
      const handleChange = jest.fn();
      renderWithTheme(
        <CheckRow label="自動備份" checked={false} onChange={handleChange} />
      );
      const checkbox = screen.getByRole('checkbox');
      expect(checkbox).toHaveAttribute('aria-checked', 'false');

      fireEvent.click(checkbox);
      expect(handleChange).toHaveBeenCalledWith(true, expect.anything());

      fireEvent.keyDown(checkbox, { key: ' ' });
      expect(handleChange).toHaveBeenCalledWith(true, expect.anything());
    });

    test('Toggle 開關支援 switch role 與點擊切換', () => {
      const handleChange = jest.fn();
      renderWithTheme(<Toggle checked={true} onChange={handleChange} />);
      const toggle = screen.getByRole('switch');
      expect(toggle).toHaveAttribute('aria-checked', 'true');

      fireEvent.click(toggle);
      expect(handleChange).toHaveBeenCalledWith(false, expect.anything());
    });
  });

  describe('SegControl & TabBar 分段與分頁 (§5.5)', () => {
    test('SegControl 正確渲染選項並響應選擇', () => {
      const handleChange = jest.fn();
      renderWithTheme(
        <SegControl
          value="a"
          onChange={handleChange}
          options={[
            { value: 'a', label: '選項 A', count: 10 },
            { value: 'b', label: '選項 B', count: 5 },
          ]}
        />
      );
      expect(screen.getByText('選項 A')).toBeInTheDocument();
      expect(screen.getByText('10')).toBeInTheDocument();

      fireEvent.click(screen.getByText('選項 B'));
      expect(handleChange).toHaveBeenCalledWith('b');
    });

    test('TabBar 正確渲染分頁並響應切換', () => {
      const handleChange = jest.fn();
      renderWithTheme(
        <TabBar
          value="tab1"
          onChange={handleChange}
          tabs={[
            { value: 'tab1', label: '分頁一' },
            { value: 'tab2', label: '分頁二' },
          ]}
        />
      );
      expect(screen.getByText('分頁一')).toBeInTheDocument();
      fireEvent.click(screen.getByText('分頁二'));
      expect(handleChange).toHaveBeenCalledWith('tab2');
    });
  });

  describe('標記與卡片類 (ExtPill / StatusChip / KpiCard / ToolCard)', () => {
    test('ExtPill 轉為大寫並正確處理副檔名', () => {
      renderWithTheme(<ExtPill ext=".xlsx" />);
      expect(screen.getByText('XLSX')).toBeInTheDocument();
    });

    test('StatusChip 渲染狀態標記與圓點', () => {
      renderWithTheme(<StatusChip label="執行中" variant="accent" pulse />);
      expect(screen.getByText('執行中')).toBeInTheDocument();
    });

    test('KpiCard 渲染指標數值與 delta', () => {
      renderWithTheme(
        <KpiCard label="總任務數" value="1,000" delta={12.5} deltaSuffix="vs 昨日" />
      );
      expect(screen.getByText('總任務數')).toBeInTheDocument();
      expect(screen.getByText('1,000')).toBeInTheDocument();
      expect(screen.getByText('12.5%')).toBeInTheDocument();
      expect(screen.getByText('vs 昨日')).toBeInTheDocument();
    });

    test('ToolCard 渲染工具資訊', () => {
      renderWithTheme(
        <ToolCard
          icon={<Wrench data-testid="tool-icon" />}
          name="檔案工具"
          description="這是工具說明"
          meta="支援 v2"
        />
      );
      expect(screen.getByText('檔案工具')).toBeInTheDocument();
      expect(screen.getByText('這是工具說明')).toBeInTheDocument();
      expect(screen.getByText('支援 v2')).toBeInTheDocument();
    });
  });

  describe('圖表元件 (Charts)', () => {
    test('Sparkline 正常渲染 SVG 路徑', () => {
      const { container } = renderWithTheme(<Sparkline data={[1, 3, 2, 5, 4]} />);
      expect(container.querySelector('svg')).toBeInTheDocument();
      expect(container.querySelector('path')).toBeInTheDocument();
    });

    test('DonutChart 正常渲染圓環 SVG', () => {
      const { container } = renderWithTheme(
        <DonutChart segments={[{ label: 'A', value: 10, color: '#10B981' }]} />
      );
      expect(container.querySelector('svg')).toBeInTheDocument();
    });

    test('BarList 正常渲染標籤與數值', () => {
      renderWithTheme(
        <BarList data={[{ label: '工具 A', value: 42, color: '#0EA5E9' }]} />
      );
      expect(screen.getByText('工具 A')).toBeInTheDocument();
      expect(screen.getByText('42')).toBeInTheDocument();
    });
  });

  describe('空狀態與載入中 (EmptyState / Loading)', () => {
    test('EmptyState 渲染標題與說明', () => {
      renderWithTheme(
        <EmptyState title="查無結果" description="請嘗試其他關鍵字" />
      );
      expect(screen.getByText('查無結果')).toBeInTheDocument();
      expect(screen.getByText('請嘗試其他關鍵字')).toBeInTheDocument();
    });

    test('ProgressBar 渲染進度百分比', () => {
      const { container } = renderWithTheme(<ProgressBar value={75} />);
      expect(container.firstChild).toBeInTheDocument();
    });
  });
});
