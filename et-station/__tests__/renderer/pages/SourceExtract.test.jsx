/**
 * Tests for SourceExtract.jsx
 *
 * 驗證需求：3.2、3.3、5.1；屬性 2、11
 * - 使用者能勾選一個或多個專案作為本次擷取的目標
 * - 系統僅在被勾選的專案中尋找檔案
 * - 系統允許使用者指定「目標目錄」
 * - 只在勾選專案中搜尋（Property 2）
 * - 設定隔離不變量（Property 11）
 */

import React from 'react';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SourceExtract from '../../../src/pages/SourceExtract';
import { AppProvider } from '../../../src/context/AppContext';

// Mock react-router-dom
const mockNavigate = jest.fn();
jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useNavigate: () => mockNavigate,
}));

const mockProjects = [
  { name: 'FrontEnd', projectPath: 'group/frontend' },
  { name: 'BackEnd', projectPath: 'team/backend-api' },
  { name: 'Common', projectPath: 'shared/common-lib' },
];

function renderSourceExtract() {
  return render(
    <AppProvider>
      <SourceExtract />
    </AppProvider>
  );
}

/**
 * Helper: get checkbox for a project by finding the project name text
 * and locating the associated checkbox input.
 */
function getProjectCheckbox(projectName) {
  const label = screen.getByText(projectName);
  const formControlLabel = label.closest('label');
  return formControlLabel.querySelector('input[type="checkbox"]');
}

async function clickProject(user, projectName) {
  const checkbox = getProjectCheckbox(projectName);
  await user.click(checkbox);
}

/**
 * Helper: fill all required fields to prepare for execution
 */
async function fillAllRequired(user) {
  await user.type(screen.getByLabelText(/程式清單/), 'src/App.java');
  await user.type(screen.getByLabelText(/Git Ref/), 'v1.0.0');
  await clickProject(user, 'FrontEnd');
  await user.click(screen.getByRole('button', { name: /選擇目標目錄/ }));
  await waitFor(() => {
    expect(screen.getByDisplayValue('D:\\output\\target')).toBeInTheDocument();
  });
  await user.type(screen.getByLabelText(/^帳號$/), 'testuser');
  await user.type(screen.getByLabelText(/Access Token/), 'glpat-secret123');
}

describe('SourceExtract Page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Default: no saved credential
    window.electronAPI.loadCredential.mockResolvedValue(null);
    window.electronAPI.saveCredential.mockResolvedValue({ success: true });
    window.electronAPI.clearCredential.mockResolvedValue({ success: true });
    // Default: load tool-parameters with projects
    window.electronAPI.loadConfig.mockImplementation((configName) => {
      if (configName === 'tool-parameters') {
        return Promise.resolve({ extractProjects: mockProjects });
      }
      // For settings (loaded by AppContext)
      return Promise.resolve(null);
    });
    window.electronAPI.executePython.mockResolvedValue({
      success: true,
      processId: 'proc-123',
    });
    window.electronAPI.selectDirectory.mockResolvedValue('D:\\output\\target');
  });

  describe('Config Isolation (Req 7.2, Property 11)', () => {
    test('loads project list from "tool-parameters" config', async () => {
      renderSourceExtract();

      await waitFor(() => {
        expect(window.electronAPI.loadConfig).toHaveBeenCalledWith('tool-parameters');
      });
    });

    test('displays projects loaded from tool-parameters', async () => {
      renderSourceExtract();

      await waitFor(() => {
        expect(screen.getByText('FrontEnd')).toBeInTheDocument();
        expect(screen.getByText('BackEnd')).toBeInTheDocument();
        expect(screen.getByText('Common')).toBeInTheDocument();
      });
    });
  });

  describe('Required Field Validation (Req 1.2)', () => {
    test('blocks execution when file list is empty', async () => {
      const user = userEvent.setup();
      renderSourceExtract();

      await waitFor(() => {
        expect(screen.getByText('FrontEnd')).toBeInTheDocument();
      });

      await user.click(screen.getByRole('button', { name: /執行擷取/ }));

      expect(window.electronAPI.executePython).not.toHaveBeenCalled();
    });

    test('blocks execution when ref is empty', async () => {
      const user = userEvent.setup();
      renderSourceExtract();

      await waitFor(() => {
        expect(screen.getByText('FrontEnd')).toBeInTheDocument();
      });

      await user.type(screen.getByLabelText(/程式清單/), 'src/App.java');
      await user.click(screen.getByRole('button', { name: /執行擷取/ }));

      expect(window.electronAPI.executePython).not.toHaveBeenCalled();
    });

    test('blocks execution when no project is selected', async () => {
      const user = userEvent.setup();
      renderSourceExtract();

      await waitFor(() => {
        expect(screen.getByText('FrontEnd')).toBeInTheDocument();
      });

      await user.type(screen.getByLabelText(/程式清單/), 'src/App.java');
      await user.type(screen.getByLabelText(/Git Ref/), 'v1.0.0');
      await user.click(screen.getByRole('button', { name: /執行擷取/ }));

      expect(window.electronAPI.executePython).not.toHaveBeenCalled();
    });

    test('blocks execution when target directory is empty', async () => {
      const user = userEvent.setup();
      renderSourceExtract();

      await waitFor(() => {
        expect(screen.getByText('FrontEnd')).toBeInTheDocument();
      });

      await user.type(screen.getByLabelText(/程式清單/), 'src/App.java');
      await user.type(screen.getByLabelText(/Git Ref/), 'v1.0.0');
      await clickProject(user, 'FrontEnd');
      await user.click(screen.getByRole('button', { name: /執行擷取/ }));

      expect(window.electronAPI.executePython).not.toHaveBeenCalled();
    });

    test('blocks execution when username is empty', async () => {
      const user = userEvent.setup();
      renderSourceExtract();

      await waitFor(() => {
        expect(screen.getByText('FrontEnd')).toBeInTheDocument();
      });

      await user.type(screen.getByLabelText(/程式清單/), 'src/App.java');
      await user.type(screen.getByLabelText(/Git Ref/), 'v1.0.0');
      await clickProject(user, 'FrontEnd');
      await user.click(screen.getByRole('button', { name: /選擇目標目錄/ }));
      await waitFor(() => {
        expect(window.electronAPI.selectDirectory).toHaveBeenCalled();
      });
      await user.click(screen.getByRole('button', { name: /執行擷取/ }));

      expect(window.electronAPI.executePython).not.toHaveBeenCalled();
    });

    test('blocks execution when password is empty', async () => {
      const user = userEvent.setup();
      renderSourceExtract();

      await waitFor(() => {
        expect(screen.getByText('FrontEnd')).toBeInTheDocument();
      });

      await user.type(screen.getByLabelText(/程式清單/), 'src/App.java');
      await user.type(screen.getByLabelText(/Git Ref/), 'v1.0.0');
      await clickProject(user, 'FrontEnd');
      await user.click(screen.getByRole('button', { name: /選擇目標目錄/ }));
      await waitFor(() => {
        expect(window.electronAPI.selectDirectory).toHaveBeenCalled();
      });
      await user.type(screen.getByLabelText(/^帳號$/), 'testuser');
      await user.click(screen.getByRole('button', { name: /執行擷取/ }));

      expect(window.electronAPI.executePython).not.toHaveBeenCalled();
    });
  });

  describe('File Upload (Req 2.1, 2.2)', () => {
    test('reads .txt file content into textarea', async () => {
      renderSourceExtract();

      await waitFor(() => {
        expect(screen.getByText('FrontEnd')).toBeInTheDocument();
      });

      const fileContent = 'src/main/App.java\nsrc/utils/Helper.java';
      const file = new File([fileContent], 'filelist.txt', { type: 'text/plain' });

      // Get the hidden file input
      const fileInput = document.querySelector('input[type="file"]');
      expect(fileInput).toBeTruthy();

      // Mock FileReader
      const originalFileReader = global.FileReader;
      const mockFileReader = {
        readAsText: jest.fn(),
        onload: null,
        onerror: null,
        result: fileContent,
      };
      global.FileReader = jest.fn(() => mockFileReader);

      fireEvent.change(fileInput, { target: { files: [file] } });

      // Trigger onload callback
      await act(async () => {
        mockFileReader.onload({ target: { result: fileContent } });
      });

      // Textarea should now have the file content
      const textarea = screen.getByLabelText(/程式清單/);
      expect(textarea.value).toBe(fileContent);

      // Restore
      global.FileReader = originalFileReader;
    });
  });

  describe('Project Selection (Req 3.2, Property 2)', () => {
    test('displays projects as checkboxes', async () => {
      renderSourceExtract();

      await waitFor(() => {
        expect(screen.getByText('FrontEnd')).toBeInTheDocument();
        expect(screen.getByText('BackEnd')).toBeInTheDocument();
        expect(screen.getByText('Common')).toBeInTheDocument();
      });

      expect(getProjectCheckbox('FrontEnd')).toBeInTheDocument();
      expect(getProjectCheckbox('BackEnd')).toBeInTheDocument();
      expect(getProjectCheckbox('Common')).toBeInTheDocument();
    });

    test('allows selecting multiple projects', async () => {
      const user = userEvent.setup();
      renderSourceExtract();

      await waitFor(() => {
        expect(screen.getByText('FrontEnd')).toBeInTheDocument();
      });

      await clickProject(user, 'FrontEnd');
      await clickProject(user, 'BackEnd');

      expect(getProjectCheckbox('FrontEnd')).toBeChecked();
      expect(getProjectCheckbox('BackEnd')).toBeChecked();
      expect(getProjectCheckbox('Common')).not.toBeChecked();
    });

    test('allows deselecting a project', async () => {
      const user = userEvent.setup();
      renderSourceExtract();

      await waitFor(() => {
        expect(screen.getByText('FrontEnd')).toBeInTheDocument();
      });

      await clickProject(user, 'FrontEnd');
      expect(getProjectCheckbox('FrontEnd')).toBeChecked();

      await clickProject(user, 'FrontEnd');
      expect(getProjectCheckbox('FrontEnd')).not.toBeChecked();
    });

    test('shows info alert when no projects are configured', async () => {
      window.electronAPI.loadConfig.mockImplementation((configName) => {
        if (configName === 'tool-parameters') {
          return Promise.resolve({ extractProjects: [] });
        }
        return Promise.resolve(null);
      });

      renderSourceExtract();

      await waitFor(() => {
        expect(screen.getByText(/尚未設定任何專案/)).toBeInTheDocument();
      });

      expect(screen.getByText('前往參數維護')).toBeInTheDocument();
    });

    test('navigates to parameters page when clicking the link', async () => {
      const user = userEvent.setup();
      window.electronAPI.loadConfig.mockImplementation((configName) => {
        if (configName === 'tool-parameters') {
          return Promise.resolve({ extractProjects: [] });
        }
        return Promise.resolve(null);
      });

      renderSourceExtract();

      await waitFor(() => {
        expect(screen.getByText('前往參數維護')).toBeInTheDocument();
      });

      await user.click(screen.getByText('前往參數維護'));
      expect(mockNavigate).toHaveBeenCalledWith('/parameters');
    });

    test('only selected projects are passed to executePython (Property 2)', async () => {
      const user = userEvent.setup();
      renderSourceExtract();

      await waitFor(() => {
        expect(screen.getByText('FrontEnd')).toBeInTheDocument();
      });

      // Fill all required fields
      await user.type(screen.getByLabelText(/程式清單/), 'src/App.java');
      await user.type(screen.getByLabelText(/Git Ref/), 'v1.0.0');
      await clickProject(user, 'FrontEnd');
      await clickProject(user, 'Common');
      await user.click(screen.getByRole('button', { name: /選擇目標目錄/ }));
      await waitFor(() => {
        expect(screen.getByDisplayValue('D:\\output\\target')).toBeInTheDocument();
      });
      await user.type(screen.getByLabelText(/^帳號$/), 'testuser');
      await user.type(screen.getByLabelText(/Access Token/), 'secret123');

      // Execute
      await user.click(screen.getByRole('button', { name: /執行擷取/ }));

      await waitFor(() => {
        expect(window.electronAPI.executePython).toHaveBeenCalledWith(
          'ellen-source-extract',
          expect.objectContaining({
            projects: 'FrontEnd=group/frontend,Common=shared/common-lib',
          })
        );
      });

      // Verify BackEnd (not selected) is NOT in the projects string
      const callArgs = window.electronAPI.executePython.mock.calls[0][1];
      expect(callArgs.projects).not.toContain('BackEnd');
      expect(callArgs.projects).not.toContain('team/backend-api');
    });
  });

  describe('Target Directory (Req 5.1)', () => {
    test('opens directory selector via selectDirectory', async () => {
      const user = userEvent.setup();
      renderSourceExtract();

      await waitFor(() => {
        expect(screen.getByText('FrontEnd')).toBeInTheDocument();
      });

      await user.click(screen.getByRole('button', { name: /選擇目標目錄/ }));

      expect(window.electronAPI.selectDirectory).toHaveBeenCalled();
    });

    test('displays selected target directory in text field', async () => {
      const user = userEvent.setup();
      renderSourceExtract();

      await waitFor(() => {
        expect(screen.getByText('FrontEnd')).toBeInTheDocument();
      });

      await user.click(screen.getByRole('button', { name: /選擇目標目錄/ }));

      await waitFor(() => {
        expect(screen.getByDisplayValue('D:\\output\\target')).toBeInTheDocument();
      });
    });

    test('passes target directory to executePython', async () => {
      const user = userEvent.setup();
      renderSourceExtract();

      await waitFor(() => {
        expect(screen.getByText('FrontEnd')).toBeInTheDocument();
      });

      await fillAllRequired(user);

      await user.click(screen.getByRole('button', { name: /執行擷取/ }));

      await waitFor(() => {
        expect(window.electronAPI.executePython).toHaveBeenCalledWith(
          'ellen-source-extract',
          expect.objectContaining({
            target: 'D:\\output\\target',
          })
        );
      });
    });
  });

  describe('Submit Parameter Construction', () => {
    test('encodes password as Base64', async () => {
      const user = userEvent.setup();
      renderSourceExtract();

      await waitFor(() => {
        expect(screen.getByText('FrontEnd')).toBeInTheDocument();
      });

      await user.type(screen.getByLabelText(/程式清單/), 'file.java');
      await user.type(screen.getByLabelText(/Git Ref/), 'main');
      await clickProject(user, 'FrontEnd');
      await user.click(screen.getByRole('button', { name: /選擇目標目錄/ }));
      await waitFor(() => {
        expect(screen.getByDisplayValue('D:\\output\\target')).toBeInTheDocument();
      });
      await user.type(screen.getByLabelText(/^帳號$/), 'admin');
      await user.type(screen.getByLabelText(/Access Token/), 'testpass');

      await user.click(screen.getByRole('button', { name: /執行擷取/ }));

      await waitFor(() => {
        expect(window.electronAPI.executePython).toHaveBeenCalled();
      });

      const callArgs = window.electronAPI.executePython.mock.calls[0][1];
      // btoa(unescape(encodeURIComponent('testpass'))) = 'dGVzdHBhc3M='
      expect(callArgs.password).toBe(btoa(unescape(encodeURIComponent('testpass'))));
      expect(callArgs.password).not.toBe('testpass');
    });

    test('constructs projects as name=path format', async () => {
      const user = userEvent.setup();
      renderSourceExtract();

      await waitFor(() => {
        expect(screen.getByText('FrontEnd')).toBeInTheDocument();
      });

      await user.type(screen.getByLabelText(/程式清單/), 'file.java');
      await user.type(screen.getByLabelText(/Git Ref/), 'main');
      await clickProject(user, 'FrontEnd');
      await clickProject(user, 'BackEnd');
      await user.click(screen.getByRole('button', { name: /選擇目標目錄/ }));
      await waitFor(() => {
        expect(screen.getByDisplayValue('D:\\output\\target')).toBeInTheDocument();
      });
      await user.type(screen.getByLabelText(/^帳號$/), 'u');
      await user.type(screen.getByLabelText(/Access Token/), 'p');

      await user.click(screen.getByRole('button', { name: /執行擷取/ }));

      await waitFor(() => {
        expect(window.electronAPI.executePython).toHaveBeenCalledWith(
          'ellen-source-extract',
          expect.objectContaining({
            projects: 'FrontEnd=group/frontend,BackEnd=team/backend-api',
          })
        );
      });
    });

    test('trims file list and ref before sending', async () => {
      const user = userEvent.setup();
      renderSourceExtract();

      await waitFor(() => {
        expect(screen.getByText('FrontEnd')).toBeInTheDocument();
      });

      await user.type(screen.getByLabelText(/程式清單/), '  src/App.java  ');
      await user.type(screen.getByLabelText(/Git Ref/), '  v1.0.0  ');
      await clickProject(user, 'FrontEnd');
      await user.click(screen.getByRole('button', { name: /選擇目標目錄/ }));
      await waitFor(() => {
        expect(screen.getByDisplayValue('D:\\output\\target')).toBeInTheDocument();
      });
      await user.type(screen.getByLabelText(/^帳號$/), 'u');
      await user.type(screen.getByLabelText(/Access Token/), 'p');

      await user.click(screen.getByRole('button', { name: /執行擷取/ }));

      await waitFor(() => {
        expect(window.electronAPI.executePython).toHaveBeenCalledWith(
          'ellen-source-extract',
          expect.objectContaining({
            list: 'src/App.java',
            ref: 'v1.0.0',
          })
        );
      });
    });
  });

  describe('Rendering', () => {
    test('renders page title', () => {
      renderSourceExtract();
      expect(screen.getByText('版本原始碼擷取')).toBeInTheDocument();
    });

    test('renders all form fields', async () => {
      renderSourceExtract();

      await waitFor(() => {
        expect(screen.getByLabelText(/程式清單/)).toBeInTheDocument();
      });
      expect(screen.getByLabelText(/Git Ref/)).toBeInTheDocument();
      expect(screen.getByLabelText(/^帳號$/)).toBeInTheDocument();
      expect(screen.getByLabelText(/Access Token/)).toBeInTheDocument();
      expect(screen.getByPlaceholderText('glpat-...')).toBeInTheDocument();
    });

    test('renders upload button', () => {
      renderSourceExtract();
      expect(screen.getByText(/上傳 .txt/)).toBeInTheDocument();
    });

    test('renders target directory section', () => {
      renderSourceExtract();
      expect(screen.getByText('目標目錄')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /選擇目標目錄/ })).toBeInTheDocument();
    });
  });

  describe('Shared GitLab Credentials', () => {
    test('loads shared gitlab credential on mount and checks remember switch', async () => {
      window.electronAPI.loadCredential.mockResolvedValue({
        username: 'ellen.lin',
        token: 'glpat-shared-token',
      });

      renderSourceExtract();

      await waitFor(() => {
        expect(window.electronAPI.loadCredential).toHaveBeenCalledWith('gitlab');
        expect(screen.getByPlaceholderText('GitLab 登入帳號')).toHaveValue('ellen.lin');
        expect(screen.getByPlaceholderText('glpat-...')).toHaveValue('glpat-shared-token');
      });

      const rememberLabel = screen.getByText(/記住帳號與 Token/);
      const rememberCheckbox = rememberLabel.closest('label').querySelector('input[type="checkbox"]');
      expect(rememberCheckbox).toBeChecked();
    });

    test('saves shared gitlab credential when remember is checked and executed', async () => {
      const user = userEvent.setup();
      renderSourceExtract();

      await waitFor(() => {
        expect(screen.getByText('FrontEnd')).toBeInTheDocument();
      });

      await fillAllRequired(user);

      const rememberLabel = screen.getByText(/記住帳號與 Token/);
      const rememberCheckbox = rememberLabel.closest('label').querySelector('input[type="checkbox"]');
      await user.click(rememberCheckbox);
      expect(rememberCheckbox).toBeChecked();

      await user.click(screen.getByRole('button', { name: /執行擷取/ }));

      await waitFor(() => {
        expect(window.electronAPI.saveCredential).toHaveBeenCalledWith('gitlab', {
          username: 'testuser',
          token: 'glpat-secret123',
        });
      });
    });

    test('clears shared gitlab credential immediately when unchecking remember', async () => {
      const user = userEvent.setup();
      window.electronAPI.loadCredential.mockResolvedValue({
        username: 'ellen.lin',
        token: 'glpat-shared-token',
      });

      renderSourceExtract();

      await waitFor(() => {
        expect(screen.getByPlaceholderText('GitLab 登入帳號')).toHaveValue('ellen.lin');
      });

      const rememberLabel = screen.getByText(/記住帳號與 Token/);
      const rememberCheckbox = rememberLabel.closest('label').querySelector('input[type="checkbox"]');
      await user.click(rememberCheckbox);

      await waitFor(() => {
        expect(window.electronAPI.clearCredential).toHaveBeenCalledWith('gitlab');
      });
    });

    test('toggles Access Token visibility', async () => {
      const user = userEvent.setup();
      renderSourceExtract();

      const tokenInput = screen.getByPlaceholderText('glpat-...');
      expect(tokenInput).toHaveAttribute('type', 'password');

      await user.click(screen.getByRole('button', { name: '顯示密碼' }));
      expect(tokenInput).toHaveAttribute('type', 'text');

      await user.click(screen.getByRole('button', { name: '隱藏密碼' }));
      expect(tokenInput).toHaveAttribute('type', 'password');
    });

    test('loads gitlabHost and defaultRef from tool-parameters and passes host to executePython', async () => {
      const user = userEvent.setup();
      window.electronAPI.loadConfig.mockImplementation((configName) => {
        if (configName === 'tool-parameters') {
          return Promise.resolve({
            extractProjects: mockProjects,
            gitlabSettings: {
              gitlabHost: 'https://gitlab.example.com',
              defaultRef: 'release-1.0',
            },
          });
        }
        return Promise.resolve(null);
      });

      renderSourceExtract();

      await waitFor(() => {
        expect(screen.getByLabelText(/Git Ref/)).toHaveValue('release-1.0');
      });

      await user.type(screen.getByLabelText(/程式清單/), 'src/App.java');
      await clickProject(user, 'FrontEnd');
      await user.click(screen.getByRole('button', { name: /選擇目標目錄/ }));
      await waitFor(() => {
        expect(screen.getByDisplayValue('D:\\output\\target')).toBeInTheDocument();
      });
      await user.type(screen.getByLabelText(/^帳號$/), 'testuser');
      await user.type(screen.getByLabelText(/Access Token/), 'glpat-secret123');
      await user.click(screen.getByRole('button', { name: /執行擷取/ }));

      await waitFor(() => {
        expect(window.electronAPI.executePython).toHaveBeenCalledWith(
          'ellen-source-extract',
          expect.objectContaining({
            host: 'https://gitlab.example.com',
            ref: 'release-1.0',
          })
        );
      });
    });
  });
});
