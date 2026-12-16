/**
 * Feedback.jsx 單元測試（GAS 中繼模式）
 *
 * 驗證：
 * 1. 載入時直接透過 githubGetLabels 取得標籤，無須使用者設定 GitHub Token
 * 2. 不顯示 GitHub Token 設定區塊
 * 3. 可填寫標題、選擇標籤並透過 githubCreateIssue 建立 Issue
 */

import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import Feedback from '../../../src/pages/Feedback';
import { AppProvider } from '../../../src/context/AppContext';

function renderFeedback() {
  return render(
    <AppProvider>
      <Feedback />
    </AppProvider>
  );
}

describe('Feedback Page - GAS 中繼模式', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.electronAPI.loadConfig.mockResolvedValue(null);
    window.electronAPI.githubGetLabels = jest.fn().mockResolvedValue({
      success: true,
      labels: [{ id: 1, name: 'bug', color: 'd73a4a' }],
    });
    window.electronAPI.githubCreateIssue = jest.fn().mockResolvedValue({
      success: true,
      issue: { number: 88, url: 'https://github.com/HuangEllen/ellen-tools/issues/88', title: '測試問題' },
    });
  });

  test('載入時自動取得標籤且不顯示 GitHub Token 設定欄位', async () => {
    renderFeedback();

    await waitFor(() => {
      expect(window.electronAPI.githubGetLabels).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByLabelText(/GitHub Token/i)).not.toBeInTheDocument();
    expect(screen.getByText(/錯誤回報/)).toBeInTheDocument();
  });

  test('填寫標題並送出後呼叫 githubCreateIssue 並顯示成功結果', async () => {
    renderFeedback();

    await waitFor(() => {
      expect(window.electronAPI.githubGetLabels).toHaveBeenCalled();
    });

    const titleInput = screen.getByPlaceholderText(/簡短描述問題或建議/i);
    fireEvent.change(titleInput, { target: { value: '測試問題' } });

    const submitBtn = screen.getByRole('button', { name: /送出 Issue/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(window.electronAPI.githubCreateIssue).toHaveBeenCalledWith(
        expect.objectContaining({
          title: '測試問題',
          labels: [],
        })
      );
    });

    await waitFor(() => {
      expect(screen.getByText(/Issue #88 已建立/i)).toBeInTheDocument();
    });
  });
});
