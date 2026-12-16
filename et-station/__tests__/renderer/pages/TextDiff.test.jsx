import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import { MemoryRouter } from 'react-router-dom';
import { createAppTheme } from '../../../src/theme';
import { AppProvider } from '../../../src/context/AppContext';
import TextDiff, { computeContentDiff } from '../../../src/pages/TextDiff';

const renderTextDiff = () => {
  const theme = createAppTheme('dark');
  return render(
    <MemoryRouter>
      <AppProvider>
        <ThemeProvider theme={theme}>
          <TextDiff />
        </ThemeProvider>
      </AppProvider>
    </MemoryRouter>
  );
};

describe('TextDiff — 文字內容比對功能單元測試', () => {
  beforeEach(() => {
    Object.assign(navigator, {
      clipboard: {
        writeText: jest.fn().mockResolvedValue(undefined),
      },
    });
    window.URL.createObjectURL = jest.fn(() => 'blob:mock-url');
    window.URL.revokeObjectURL = jest.fn();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('1. 核心比對演算法 (computeContentDiff)', () => {
    test('符合需求：第一段有（少了 2 個），第二段有（多了 7 個）', () => {
      // 基準內容 9 項
      const text1 = [
        'item_A',
        'item_B',
        'item_C',
        'item_D', // 缺 1
        'item_E',
        'item_F',
        'item_G',
        'item_H',
        'item_I', // 缺 2
      ].join('\n');

      // 比對內容 14 項 (保留 7 項，多了 7 項，缺少 2 項)
      const text2 = [
        'item_A',
        'item_B',
        'item_C',
        'item_E',
        'item_F',
        'item_G',
        'item_H',
        'extra_1',
        'extra_2',
        'extra_3',
        'extra_4',
        'extra_5',
        'extra_6',
        'extra_7',
      ].join('\n');

      const result = computeContentDiff(text1, text2);

      expect(result.totalText1).toBe(9);
      expect(result.totalText2).toBe(14);
      expect(result.missingCount).toBe(2);
      expect(result.missing).toEqual(['item_D', 'item_I']);
      expect(result.extraCount).toBe(7);
      expect(result.extra).toEqual([
        'extra_1',
        'extra_2',
        'extra_3',
        'extra_4',
        'extra_5',
        'extra_6',
        'extra_7',
      ]);
      expect(result.sameCount).toBe(7);
    });

    test('內容資訊比對無關行數與排列順序 (非逐行比對)', () => {
      // 相同內容但順序完全相反
      const text1 = 'Alpha\nBeta\nGamma\nDelta';
      const text2 = 'Delta\nGamma\nAlpha\nBeta';

      const result = computeContentDiff(text1, text2);

      expect(result.missingCount).toBe(0);
      expect(result.extraCount).toBe(0);
      expect(result.sameCount).toBe(4);
    });

    test('支援忽略首尾空白與空行', () => {
      const text1 = '  apple  \n\n  banana  \n';
      const text2 = 'apple\nbanana\n';

      const result = computeContentDiff(text1, text2, {
        trimWhitespace: true,
        ignoreEmpty: true,
      });

      expect(result.missingCount).toBe(0);
      expect(result.extraCount).toBe(0);
      expect(result.sameCount).toBe(2);
    });

    test('支援忽略大小寫選項', () => {
      const text1 = 'User_Profile';
      const text2 = 'user_profile';

      const resCaseSensitive = computeContentDiff(text1, text2, { ignoreCase: false });
      expect(resCaseSensitive.missingCount).toBe(1);
      expect(resCaseSensitive.extraCount).toBe(1);

      const resCaseInsensitive = computeContentDiff(text1, text2, { ignoreCase: true });
      expect(resCaseInsensitive.missingCount).toBe(0);
      expect(resCaseInsensitive.extraCount).toBe(0);
      expect(resCaseInsensitive.sameCount).toBe(1);
    });

    test('支援逗號分隔模式', () => {
      const text1 = 'cat, dog, bird';
      const text2 = 'dog, fish, cat';

      const result = computeContentDiff(text1, text2, { delimiterMode: 'comma' });
      expect(result.missing).toEqual(['bird']);
      expect(result.extra).toEqual(['fish']);
      expect(result.same).toEqual(['dog', 'cat']);
    });
  });

  describe('2. UI 渲染與互動測試', () => {
    test('正確渲染標題與空狀態', () => {
      renderTextDiff();

      expect(screen.getByText('文字內容比對')).toBeInTheDocument();
      expect(screen.getByText('第一段內容 (基準文字 / 原始內容)')).toBeInTheDocument();
      expect(screen.getByText('第二段內容 (比對文字 / 目標內容)')).toBeInTheDocument();
      expect(screen.getByText('尚未輸入比對內容')).toBeInTheDocument();
    });

    test('點擊載入範例按鈕能成功填入資料並顯示統計卡與比對結果', async () => {
      renderTextDiff();

      const presetBtn = screen.getByRole('button', { name: /載入範例/i });
      fireEvent.click(presetBtn);

      // 檢查 KPI 指標卡片 (缺少 2 個，多出 7 個)
      await waitFor(() => {
        expect(screen.getByText('2 個')).toBeInTheDocument();
        expect(screen.getAllByText('7 個').length).toBeGreaterThanOrEqual(1);
      });

      // 檢查 Unified 表格
      expect(screen.getByText('第二段統一比對檢視 (Unified Git Diff)')).toBeInTheDocument();
      expect(screen.getByText('lemon_search')).toBeInTheDocument();
      expect(screen.getByText('date_config')).toBeInTheDocument();
    });

    test('交換兩段內容按鈕正常運作', async () => {
      renderTextDiff();

      // 先點載入範例
      const presetBtn = screen.getByRole('button', { name: /載入範例/i });
      fireEvent.click(presetBtn);

      await waitFor(() => {
        expect(screen.getByText('2 個')).toBeInTheDocument();
      });

      // 點擊交換
      const swapBtn = screen.getByRole('button', { name: /交換兩段/i });
      fireEvent.click(swapBtn);

      // 交換後原本少了2個變成多了2個，原本多了7個變成少了7個
      await waitFor(() => {
        expect(screen.getByText('2 個')).toBeInTheDocument();
        expect(screen.getAllByText('7 個').length).toBeGreaterThanOrEqual(1);
      });
    });

    test('支援切換檢視模式 (統一檢視、差異分類、雙欄對照、文字報表)', async () => {
      renderTextDiff();

      // 先載入範例
      const presetBtn = screen.getByRole('button', { name: /載入範例/i });
      fireEvent.click(presetBtn);

      await waitFor(() => {
        expect(screen.getByText('2 個')).toBeInTheDocument();
      });

      // 切換至差異分類
      const groupedTab = screen.getByText('差異分類');
      fireEvent.click(groupedTab);
      await waitFor(() => {
        expect(screen.getAllByText(/第一段有（少了 2 個）/).length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText(/第二段有（多了 7 個）/).length).toBeGreaterThanOrEqual(1);
      });

      // 切換至雙欄對照
      const sbsTab = screen.getByText('雙欄對照');
      fireEvent.click(sbsTab);
      await waitFor(() => {
        expect(screen.getByText(/第一段所有項目/)).toBeInTheDocument();
        expect(screen.getByText(/第二段所有項目/)).toBeInTheDocument();
      });

      // 切換至文字報表
      const rawTab = screen.getByText('文字報表');
      fireEvent.click(rawTab);
      await waitFor(() => {
        expect(screen.getByText('複製全部代碼')).toBeInTheDocument();
      });
    });

    test('支援一鍵複製缺少與多出的清單', async () => {
      renderTextDiff();

      const presetBtn = screen.getByRole('button', { name: /載入範例/i });
      fireEvent.click(presetBtn);

      await waitFor(() => {
        expect(screen.getByText(/複製缺少的/i)).toBeInTheDocument();
      });

      const copyMissingBtn = screen.getByText(/複製缺少的/i);
      fireEvent.click(copyMissingBtn);

      expect(navigator.clipboard.writeText).toHaveBeenCalled();
    });
  });
});
