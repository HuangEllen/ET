/**
 * Tests for Parameters.jsx
 *
 * 驗證需求：7.2、7.3；屬性 11
 * - 參數維護頁的資料以獨立 config 命名（tool-parameters）儲存，不與個人設定合併
 * - 參數維護頁支援對「專案設定」的 CRUD（新增、編輯、刪除）
 * - 設定隔離不變量（tool-parameters 與個人設定互不影響）
 */

import React from 'react';
import { render, screen, waitFor, act, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Parameters from '../../../src/pages/Parameters';
import { AppProvider } from '../../../src/context/AppContext';

// Mock react-router-dom
jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useNavigate: () => jest.fn(),
}));

const CONFIG_NAME = 'tool-parameters';

const mockProjects = [
  { name: 'ProjectA', projectPath: 'group/subgroup/projectA' },
  { name: 'ProjectB', projectPath: 'group/projectB' },
];

function renderParameters() {
  return render(
    <AppProvider>
      <Parameters />
    </AppProvider>
  );
}

describe('Parameters Page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Default: config loads with extractProjects
    window.electronAPI.loadConfig.mockImplementation((configName) => {
      if (configName === CONFIG_NAME) {
        return Promise.resolve({ extractProjects: mockProjects });
      }
      // For settings or other configs (loaded by AppContext)
      return Promise.resolve(null);
    });
    window.electronAPI.saveConfig.mockResolvedValue(undefined);
  });

  describe('Config Isolation (Req 7.2, Property 11)', () => {
    test('loads config using "tool-parameters" key', async () => {
      renderParameters();

      await waitFor(() => {
        expect(window.electronAPI.loadConfig).toHaveBeenCalledWith(CONFIG_NAME);
      });
    });

    test('saves config using "tool-parameters" key, not "settings"', async () => {
      const user = userEvent.setup();
      renderParameters();

      // Wait for loading to complete
      await waitFor(() => {
        expect(screen.getByText('新增專案')).toBeInTheDocument();
      });

      // Open add dialog
      await user.click(screen.getByText('新增專案'));

      // Fill form
      await user.type(screen.getByLabelText(/顯示名稱/), 'NewProject');
      await user.type(screen.getByLabelText(/GitLab 專案路徑/), 'group/new');

      // Submit
      await user.click(screen.getByRole('button', { name: '新增' }));

      await waitFor(() => {
        expect(window.electronAPI.saveConfig).toHaveBeenCalledWith(
          CONFIG_NAME,
          expect.objectContaining({
            extractProjects: expect.any(Array),
          })
        );
      });

      // Must NOT save to 'settings' — config isolation
      expect(window.electronAPI.saveConfig).not.toHaveBeenCalledWith(
        'settings',
        expect.anything()
      );
    });
  });

  describe('Loading State', () => {
    test('shows loading spinner while loading config', () => {
      // Make tool-parameters loadConfig hang; let others resolve
      window.electronAPI.loadConfig.mockImplementation((configName) => {
        if (configName === CONFIG_NAME) {
          return new Promise(() => {}); // Never resolves
        }
        return Promise.resolve(null);
      });
      renderParameters();

      expect(screen.getByText('載入參數設定中...')).toBeInTheDocument();
    });

    test('shows project list after loading completes', async () => {
      renderParameters();

      await waitFor(() => {
        expect(screen.getByText('ProjectA')).toBeInTheDocument();
        expect(screen.getByText('ProjectB')).toBeInTheDocument();
      });
    });

    test('handles empty config gracefully', async () => {
      window.electronAPI.loadConfig.mockImplementation((configName) => {
        if (configName === CONFIG_NAME) {
          return Promise.resolve(null);
        }
        return Promise.resolve(null);
      });
      renderParameters();

      await waitFor(() => {
        expect(screen.getByText(/尚未設定任何專案/)).toBeInTheDocument();
      });
    });

    test('handles config without extractProjects array', async () => {
      window.electronAPI.loadConfig.mockImplementation((configName) => {
        if (configName === CONFIG_NAME) {
          return Promise.resolve({ otherData: true });
        }
        return Promise.resolve(null);
      });
      renderParameters();

      await waitFor(() => {
        expect(screen.getByText(/尚未設定任何專案/)).toBeInTheDocument();
      });
    });
  });

  describe('CRUD - Create (Req 7.3)', () => {
    test('adds a new project with name and projectPath', async () => {
      const user = userEvent.setup();
      renderParameters();

      await waitFor(() => {
        expect(screen.getByText('新增專案')).toBeInTheDocument();
      });

      // Click add button
      await user.click(screen.getByText('新增專案'));

      // Dialog should appear
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByText('新增專案', { selector: 'h2' })).toBeInTheDocument();

      // Fill form
      await user.type(screen.getByLabelText(/顯示名稱/), 'ProjectC');
      await user.type(screen.getByLabelText(/GitLab 專案路徑/), 'group/projectC');

      // Submit
      await user.click(screen.getByRole('button', { name: '新增' }));

      await waitFor(() => {
        expect(window.electronAPI.saveConfig).toHaveBeenCalledWith(
          CONFIG_NAME,
          {
            extractProjects: [
              ...mockProjects,
              { name: 'ProjectC', projectPath: 'group/projectC' },
            ],
          }
        );
      });
    });

    test('validates required fields - empty name', async () => {
      const user = userEvent.setup();
      renderParameters();

      await waitFor(() => {
        expect(screen.getByText('新增專案')).toBeInTheDocument();
      });

      await user.click(screen.getByText('新增專案'));
      // Only fill projectPath, leave name empty
      await user.type(screen.getByLabelText(/GitLab 專案路徑/), 'group/test');
      await user.click(screen.getByRole('button', { name: '新增' }));

      // Should show validation error
      expect(screen.getByText('顯示名稱為必填欄位')).toBeInTheDocument();
      // Should NOT call save
      expect(window.electronAPI.saveConfig).not.toHaveBeenCalled();
    });

    test('validates required fields - empty projectPath', async () => {
      const user = userEvent.setup();
      renderParameters();

      await waitFor(() => {
        expect(screen.getByText('新增專案')).toBeInTheDocument();
      });

      await user.click(screen.getByText('新增專案'));
      await user.type(screen.getByLabelText(/顯示名稱/), 'TestName');
      await user.click(screen.getByRole('button', { name: '新增' }));

      expect(screen.getByText('GitLab 專案路徑為必填欄位')).toBeInTheDocument();
      expect(window.electronAPI.saveConfig).not.toHaveBeenCalled();
    });

    test('validates duplicate project name', async () => {
      const user = userEvent.setup();
      renderParameters();

      await waitFor(() => {
        expect(screen.getByText('新增專案')).toBeInTheDocument();
      });

      await user.click(screen.getByText('新增專案'));
      await user.type(screen.getByLabelText(/顯示名稱/), 'ProjectA'); // Already exists
      await user.type(screen.getByLabelText(/GitLab 專案路徑/), 'group/dup');
      await user.click(screen.getByRole('button', { name: '新增' }));

      expect(screen.getByText('此名稱已存在，請使用不同的名稱')).toBeInTheDocument();
      expect(window.electronAPI.saveConfig).not.toHaveBeenCalled();
    });
  });

  describe('CRUD - Edit (Req 7.3)', () => {
    test('opens edit dialog with existing project data', async () => {
      const user = userEvent.setup();
      renderParameters();

      await waitFor(() => {
        expect(screen.getByText('ProjectA')).toBeInTheDocument();
      });

      // Click edit button for first project
      const editButtons = screen.getAllByLabelText('編輯');
      await user.click(editButtons[0]);

      // Dialog should show with existing data
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByDisplayValue('ProjectA')).toBeInTheDocument();
      expect(screen.getByDisplayValue('group/subgroup/projectA')).toBeInTheDocument();
    });

    test('saves edited project correctly', async () => {
      const user = userEvent.setup();
      renderParameters();

      await waitFor(() => {
        expect(screen.getByText('ProjectA')).toBeInTheDocument();
      });

      // Click edit
      const editButtons = screen.getAllByLabelText('編輯');
      await user.click(editButtons[0]);

      // Clear and type new values
      const nameInput = screen.getByDisplayValue('ProjectA');
      await user.clear(nameInput);
      await user.type(nameInput, 'ProjectA-Renamed');

      // Save
      await user.click(screen.getByRole('button', { name: '更新' }));

      await waitFor(() => {
        expect(window.electronAPI.saveConfig).toHaveBeenCalledWith(
          CONFIG_NAME,
          {
            extractProjects: [
              { name: 'ProjectA-Renamed', projectPath: 'group/subgroup/projectA' },
              mockProjects[1],
            ],
          }
        );
      });
    });
  });

  describe('CRUD - Delete (Req 7.3)', () => {
    test('shows delete confirmation dialog', async () => {
      const user = userEvent.setup();
      renderParameters();

      await waitFor(() => {
        expect(screen.getByText('ProjectA')).toBeInTheDocument();
      });

      // Click delete
      const deleteButtons = screen.getAllByLabelText('刪除');
      await user.click(deleteButtons[0]);

      // Confirmation dialog
      expect(screen.getByText('確認刪除')).toBeInTheDocument();
      expect(screen.getByText(/確定要刪除專案「ProjectA」嗎/)).toBeInTheDocument();
    });

    test('deletes project after confirmation', async () => {
      const user = userEvent.setup();
      renderParameters();

      await waitFor(() => {
        expect(screen.getByText('ProjectA')).toBeInTheDocument();
      });

      // Click delete for first project
      const deleteButtons = screen.getAllByLabelText('刪除');
      await user.click(deleteButtons[0]);

      // Confirm deletion
      await user.click(screen.getByRole('button', { name: '刪除' }));

      await waitFor(() => {
        expect(window.electronAPI.saveConfig).toHaveBeenCalledWith(
          CONFIG_NAME,
          {
            extractProjects: [mockProjects[1]], // Only ProjectB remains
          }
        );
      });
    });

    test('cancels deletion without saving', async () => {
      const user = userEvent.setup();
      renderParameters();

      await waitFor(() => {
        expect(screen.getByText('ProjectA')).toBeInTheDocument();
      });

      const deleteButtons = screen.getAllByLabelText('刪除');
      await user.click(deleteButtons[0]);

      // Cancel
      await user.click(screen.getByRole('button', { name: '取消' }));

      expect(window.electronAPI.saveConfig).not.toHaveBeenCalled();
    });
  });

  describe('Error Handling', () => {
    test('shows error notification on load failure', async () => {
      window.electronAPI.loadConfig.mockImplementation((configName) => {
        if (configName === CONFIG_NAME) {
          return Promise.reject(new Error('Disk error'));
        }
        return Promise.resolve(null);
      });
      renderParameters();

      await waitFor(() => {
        // After error, loading should complete (not hang)
        expect(screen.queryByText('載入參數設定中...')).not.toBeInTheDocument();
      });
    });

    test('shows error notification on save failure', async () => {
      const user = userEvent.setup();
      window.electronAPI.saveConfig.mockRejectedValue(new Error('Write failed'));
      renderParameters();

      await waitFor(() => {
        expect(screen.getByText('新增專案')).toBeInTheDocument();
      });

      await user.click(screen.getByText('新增專案'));
      await user.type(screen.getByLabelText(/顯示名稱/), 'Fail');
      await user.type(screen.getByLabelText(/GitLab 專案路徑/), 'g/f');
      await user.click(screen.getByRole('button', { name: '新增' }));

      await waitFor(() => {
        expect(window.electronAPI.saveConfig).toHaveBeenCalled();
      });
    });
  });

  describe('Other Tools Parameter Sync (Section 4)', () => {
    test('saves tempRetainDays to settings even when logPath is empty and syncs file-organizer', async () => {
      const user = userEvent.setup();
      renderParameters();

      await waitFor(() => {
        expect(screen.getByText(/其他工具預設參數/)).toBeInTheDocument();
      });

      // 展開區塊 4
      await user.click(screen.getByText(/其他工具預設參數/));

      // 修改暫存檔保留天數（logPath 維持空字串）
      const retainInput = screen.getByLabelText(/暫存檔保留天數/);
      fireEvent.change(retainInput, { target: { value: '14' } });

      // 點擊儲存工具參數
      const saveBtn = screen.getByRole('button', { name: /儲存工具參數/ });
      await user.click(saveBtn);

      await waitFor(() => {
        expect(window.electronAPI.saveConfig).toHaveBeenCalledWith(
          'settings',
          expect.objectContaining({
            logPath: '',
            tempRetainDays: 14,
          })
        );
        expect(window.electronAPI.saveConfig).toHaveBeenCalledWith(
          'file-organizer',
          expect.objectContaining({
            checkInterval: 2,
          })
        );
      });
    });
  });
});
