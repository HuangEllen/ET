import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import { MemoryRouter } from 'react-router-dom';
import { createAppTheme } from '../../../src/theme';
import { AppProvider } from '../../../src/context/AppContext';
import GitLabDiff from '../../../src/pages/GitLabDiff';

const renderGitLabDiff = (options = {}) => {
  const theme = createAppTheme('dark');
  return render(
    <MemoryRouter>
      <AppProvider>
        <ThemeProvider theme={theme}>
          <GitLabDiff {...options} />
        </ThemeProvider>
      </AppProvider>
    </MemoryRouter>
  );
};

describe('Stage 9 — GitLab 異動抓取 (GitLabDiff) 改版驗收', () => {
  beforeEach(() => {
    window.electronAPI = {
      loadCredential: jest.fn().mockResolvedValue({
        username: 'ellen.lin',
        token: 'glpat-test-token-12345',
      }),
      saveCredential: jest.fn().mockResolvedValue(true),
      clearCredential: jest.fn().mockResolvedValue(true),
      executePython: jest.fn().mockResolvedValue({
        success: true,
        processId: 'diff-process-101',
      }),
      onPythonOutput: jest.fn().mockReturnValue(jest.fn()),
      onPythonError: jest.fn().mockReturnValue(jest.fn()),
      onPythonExit: jest.fn().mockReturnValue(jest.fn()),
      addHistory: jest.fn().mockResolvedValue({ success: true }),
    };

    // Mock clipboard
    Object.assign(navigator, {
      clipboard: {
        writeText: jest.fn().mockResolvedValue(undefined),
      },
    });

    // Mock URL.createObjectURL and URL.revokeObjectURL
    window.URL.createObjectURL = jest.fn(() => 'blob:mock-url');
    window.URL.revokeObjectURL = jest.fn();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  test('9.1 & 9.4: 正確渲染 PageHeader、URL 輸入列、36px 抓取按鈕與帳密欄位', async () => {
    renderGitLabDiff();

    // 標題與副標題
    expect(screen.getByText('GitLab 異動抓取')).toBeInTheDocument();
    expect(
      screen.getByText('貼上 GitLab 的 Commit 或 Compare 頁面 URL，抓取異動檔案清單。')
    ).toBeInTheDocument();
    expect(screen.getByText('工具模組 · ellen-gitlab-diff')).toBeInTheDocument();

    // 9.1: URL 輸入列 (Field) 與抓取按鈕
    expect(screen.getByPlaceholderText('例: https://gitlab.example.com/group/project/commit/abc123')).toBeInTheDocument();
    const fetchBtn = screen.getByRole('button', { name: /抓取/ });
    expect(fetchBtn).toBeInTheDocument();

    // 9.4: 帳號與 Access Token 欄位
    expect(screen.getByPlaceholderText('GitLab 登入帳號')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('glpat-...')).toBeInTheDocument();

    // 自動加載已儲存憑證
    await waitFor(() => {
      expect(window.electronAPI.loadCredential).toHaveBeenCalledWith('gitlab');
      expect(screen.getByPlaceholderText('GitLab 登入帳號')).toHaveValue('ellen.lin');
    });
  });

  test('9.4: 密碼欄位支援顯示與隱藏切換', async () => {
    renderGitLabDiff();

    const tokenInput = screen.getByPlaceholderText('glpat-...');
    expect(tokenInput).toHaveAttribute('type', 'password');

    const toggleBtn = screen.getByRole('button', { name: '顯示密碼' });
    fireEvent.click(toggleBtn);
    expect(tokenInput).toHaveAttribute('type', 'text');

    const hideBtn = screen.getByRole('button', { name: '隱藏密碼' });
    fireEvent.click(hideBtn);
    expect(tokenInput).toHaveAttribute('type', 'password');
  });

  test('9.4: 記住憑證開關切換與清除本機儲存憑證', async () => {
    renderGitLabDiff();

    await waitFor(() => {
      expect(screen.getByRole('checkbox')).toHaveAttribute('aria-checked', 'true');
    });

    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);

    await waitFor(() => {
      expect(window.electronAPI.clearCredential).toHaveBeenCalledWith('gitlab');
    });
  });

  test('9.2: 正確渲染 4 格 KPI 卡片（變更檔案、新增、修改、刪除）', () => {
    renderGitLabDiff();

    expect(screen.getByText('變更檔案')).toBeInTheDocument();
    expect(screen.getByText('新增')).toBeInTheDocument();
    expect(screen.getByText('修改')).toBeInTheDocument();
    expect(screen.getByText('刪除')).toBeInTheDocument();
  });

  test('9.3: 尚未抓取時變更清單顯示 EmptyState 空狀態', () => {
    renderGitLabDiff();

    expect(screen.getByText('尚未抓取任何異動')).toBeInTheDocument();
    expect(
      screen.getByText('請輸入 GitLab 的 Commit 或 Compare 頁面網址並點擊「抓取」按鈕。')
    ).toBeInTheDocument();
  });

  test('9.3 & 9.5: 成功抓取後顯示 Grid 變更清單、語意圖示、總計 +N / −N 與複製/下載按鈕', async () => {
    let exitHandler = null;
    let outputHandler = null;

    window.electronAPI.onPythonOutput = jest.fn((cb) => {
      outputHandler = cb;
      return jest.fn();
    });
    window.electronAPI.onPythonExit = jest.fn((cb) => {
      exitHandler = cb;
      return jest.fn();
    });

    renderGitLabDiff();

    // 等待憑證自動載入完成
    await waitFor(() => {
      expect(screen.getByPlaceholderText('GitLab 登入帳號')).toHaveValue('ellen.lin');
    });

    // 填寫有效的 URL
    const urlInput = screen.getByPlaceholderText('例: https://gitlab.example.com/group/project/commit/abc123');
    fireEvent.change(urlInput, {
      target: { value: 'http://gitlab.example.com/team/repo/commit/1234567890abcdef' },
    });

    // 點擊抓取
    const fetchBtn = screen.getByRole('button', { name: /抓取/ });
    fireEvent.click(fetchBtn);

    await waitFor(() => {
      expect(window.electronAPI.onPythonExit).toHaveBeenCalled();
    });

    // 模擬 Python 輸出完整 JSON 結果
    const mockOutput = JSON.stringify({
      success: true,
      url_type: 'commit',
      total: 3,
      files: [
        { path: 'src/components/Added.jsx', type: 'added', additions: 15, deletions: 0 },
        { path: 'src/components/Modified.jsx', type: 'modified', additions: 20, deletions: 5 },
        { path: 'src/components/Deleted.jsx', type: 'deleted', additions: 0, deletions: 12 },
      ],
    });

    outputHandler({ processId: 'diff-process-101', data: mockOutput });
    await exitHandler({ processId: 'diff-process-101', exitCode: 0 });

    // 9.3: 驗證檔案路徑與行數異動渲染
    await waitFor(() => {
      expect(screen.getByText('src/components/Added.jsx')).toBeInTheDocument();
      expect(screen.getByText('src/components/Modified.jsx')).toBeInTheDocument();
      expect(screen.getByText('src/components/Deleted.jsx')).toBeInTheDocument();
    });

    // 驗證語意圖示 class
    const activityIcons = document.querySelectorAll('.activity-icon');
    expect(activityIcons.length).toBe(3);
    expect(activityIcons[0]).toHaveClass('success');
    expect(activityIcons[1]).toHaveClass('info');
    expect(activityIcons[2]).toHaveClass('error');

    // 9.5: 標頭總計行數 (+35 / −17)
    expect(screen.getByText('+35')).toBeInTheDocument();
    expect(screen.getByText('−17')).toBeInTheDocument();

    // 9.5: 複製清單功能
    const copyBtn = screen.getByRole('button', { name: /複製清單/ });
    fireEvent.click(copyBtn);
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
      'src/components/Added.jsx\nsrc/components/Modified.jsx\nsrc/components/Deleted.jsx'
    );

    // 9.5: 下載清單功能
    const downloadBtn = screen.getByRole('button', { name: /下載 \.txt/ });
    fireEvent.click(downloadBtn);
    expect(window.URL.createObjectURL).toHaveBeenCalled();
  });

  test('細分分類功能：支援切換分類篩選、分類分組檢視與專屬複製功能', async () => {
    let exitHandler = null;
    let outputHandler = null;

    window.electronAPI.onPythonOutput = jest.fn((cb) => {
      outputHandler = cb;
      return jest.fn();
    });
    window.electronAPI.onPythonExit = jest.fn((cb) => {
      exitHandler = cb;
      return jest.fn();
    });

    renderGitLabDiff();

    await waitFor(() => {
      expect(screen.getByPlaceholderText('GitLab 登入帳號')).toHaveValue('ellen.lin');
    });

    const urlInput = screen.getByPlaceholderText('例: https://gitlab.example.com/group/project/commit/abc123');
    fireEvent.change(urlInput, {
      target: { value: 'http://gitlab.example.com/team/repo/commit/1234567890abcdef' },
    });

    const fetchBtn = screen.getByRole('button', { name: /抓取/ });
    fireEvent.click(fetchBtn);

    await waitFor(() => {
      expect(window.electronAPI.onPythonExit).toHaveBeenCalled();
    });

    const mockOutput = JSON.stringify({
      success: true,
      url_type: 'commit',
      total: 3,
      files: [
        { path: 'src/components/Added.jsx', type: 'added', additions: 15, deletions: 0 },
        { path: 'src/components/Modified.jsx', type: 'modified', additions: 20, deletions: 5 },
        { path: 'src/components/Deleted.jsx', type: 'deleted', additions: 0, deletions: 12 },
      ],
    });

    outputHandler({ processId: 'diff-process-101', data: mockOutput });
    await exitHandler({ processId: 'diff-process-101', exitCode: 0 });

    await waitFor(() => {
      expect(screen.getByText('src/components/Added.jsx')).toBeInTheDocument();
    });

    // 1. 測試快速複製新增按鈕
    const copyAddedBtn = screen.getByRole('button', { name: /複製新增/ });
    fireEvent.click(copyAddedBtn);
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('src/components/Added.jsx');

    // 2. 測試快速複製異動按鈕
    const copyModifiedBtn = screen.getByRole('button', { name: /複製異動/ });
    fireEvent.click(copyModifiedBtn);
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('src/components/Modified.jsx');

    // 3. 測試快速複製刪除按鈕
    const copyDeletedBtn = screen.getByRole('button', { name: /複製刪除/ });
    fireEvent.click(copyDeletedBtn);
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('src/components/Deleted.jsx');

    // 4. 測試複製分類格式
    const copyCategorizedBtn = screen.getByRole('button', { name: /複製分類格式/ });
    fireEvent.click(copyCategorizedBtn);
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
      expect.stringContaining('【新增檔案】(1)\nsrc/components/Added.jsx')
    );
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
      expect.stringContaining('【異動檔案】(1)\nsrc/components/Modified.jsx')
    );
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
      expect.stringContaining('【刪除檔案】(1)\nsrc/components/Deleted.jsx')
    );

    // 5. 測試分類分組檢視切換 (Grouped View)
    const groupedViewTab = screen.getByText('分類分組');
    fireEvent.click(groupedViewTab);

    // 驗證各分組標題與其專屬複製按鈕存在
    expect(screen.getByText('新增檔案')).toBeInTheDocument();
    expect(screen.getByText('異動檔案')).toBeInTheDocument();
    expect(screen.getByText('刪除檔案')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /複製新增檔案清單/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /複製異動檔案清單/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /複製刪除檔案清單/ })).toBeInTheDocument();

    // 6. 測試單檔路徑複製按鈕
    const singleCopyBtns = screen.getAllByRole('button', { name: /複製 src\/components\/Added\.jsx/ });
    expect(singleCopyBtns.length).toBeGreaterThan(0);
    fireEvent.click(singleCopyBtns[0]);
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('src/components/Added.jsx');
  });

  test('URL 為非支援格式時顯示警告錯誤提示', async () => {
    renderGitLabDiff();

    // 等待憑證自動載入完成
    await waitFor(() => {
      expect(screen.getByPlaceholderText('GitLab 登入帳號')).toHaveValue('ellen.lin');
    });

    const urlInput = screen.getByPlaceholderText('例: https://gitlab.example.com/group/project/commit/abc123');
    fireEvent.change(urlInput, {
      target: { value: 'http://invalid-url.com/something' },
    });

    const fetchBtn = screen.getByRole('button', { name: /抓取/ });
    fireEvent.click(fetchBtn);

    await waitFor(() => {
      expect(
        screen.getByText('不支援的 URL 格式。請貼上 GitLab 的 commit、compare 或 commits 頁面 URL。')
      ).toBeInTheDocument();
    });
  });
});
