import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Box, Typography, ButtonBase } from '@mui/material';
import {
  GitBranch,
  User,
  Key,
  Eye,
  EyeOff,
  Upload,
  Folder,
  FolderOpen,
  FolderGit2,
  FileSearch,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import {
  PageHeader,
  Panel,
  PanelHead,
  PanelBody,
  Field,
  CheckRow,
  StatusChip,
  Alert,
  EmptyState,
} from '../components/primitives';
import ExecuteButton from '../components/Execution/ExecuteButton';
import TerminalOutput from '../components/Terminal/TerminalOutput';

const CREDENTIAL_KEY = 'gitlab';

function SourceExtract() {
  const { addNotification, addProcess, removeProcess } = useApp();
  const navigate = useNavigate();

  // Form state
  const [fileList, setFileList] = useState('');
  const [ref, setRef] = useState('');
  const [username, setUsername] = useState('');
  const [token, setToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [rememberCredential, setRememberCredential] = useState(false);
  const [credentialHint, setCredentialHint] = useState('');
  const [error, setError] = useState('');

  // Project selection & GitLab settings state
  const [projects, setProjects] = useState([]); // available projects from config
  const [selectedProjects, setSelectedProjects] = useState([]); // selected project names
  const [gitlabHost, setGitlabHost] = useState('');

  // Target directory state
  const [targetDir, setTargetDir] = useState('');

  // Execution state
  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [terminalOutput, setTerminalOutput] = useState('');
  const outputListenerRef = useRef(null);
  const errorListenerRef = useRef(null);
  const exitListenerRef = useRef(null);
  const outputBufferRef = useRef('');

  // File upload ref
  const fileInputRef = useRef(null);

  // Load projects & GitLab settings from tool-parameters config on mount
  useEffect(() => {
    const loadProjects = async () => {
      try {
        if (window.electronAPI?.loadConfig) {
          const config = await window.electronAPI.loadConfig('tool-parameters');
          if (config) {
            if (config.gitlabSettings?.gitlabHost) {
              setGitlabHost(config.gitlabSettings.gitlabHost.trim());
            }
            if (config.gitlabSettings?.defaultRef) {
              setRef((prev) => (prev ? prev : config.gitlabSettings.defaultRef.trim()));
            }
            if (Array.isArray(config.extractProjects) && config.extractProjects.length > 0) {
              setProjects(config.extractProjects);
              return;
            }
            if (config.extractProjectsByType) {
              const list = [];
              ['adm', 'admh', 'trans'].forEach((t) => {
                const sub = config.extractProjectsByType[t] || [];
                sub.forEach((p) => list.push({ ...p, type: t }));
              });
              if (list.length > 0) {
                setProjects(list);
                return;
              }
            }
          }
        }
      } catch (err) {
        // Config may not exist yet — treat as empty
        console.warn('Failed to load tool-parameters:', err.message);
      }
    };
    loadProjects();
  }, []);

  // Restore shared GitLab credential (decrypted in the main process, never
  // persisted anywhere outside the OS-encrypted file in userData)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!window.electronAPI?.loadCredential) {
        return;
      }
      try {
        const saved = await window.electronAPI.loadCredential(CREDENTIAL_KEY);
        if (!cancelled && saved) {
          setUsername(saved.username || '');
          setToken(saved.token || '');
          setRememberCredential(true);
        }
      } catch (err) {
        if (!cancelled) {
          setCredentialHint(`無法讀取已儲存的憑證：${err.message}`);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Clear credentials and cleanup listeners on unmount
  useEffect(() => {
    return () => {
      setUsername('');
      setToken('');
      if (typeof outputListenerRef.current === 'function') {
        outputListenerRef.current();
      }
      if (typeof errorListenerRef.current === 'function') {
        errorListenerRef.current();
      }
      if (typeof exitListenerRef.current === 'function') {
        exitListenerRef.current();
      }
    };
  }, []);

  // Handle .txt file upload
  const handleFileUpload = (event) => {
    const file = event.target.files[0];
    if (!file) {
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      setFileList(e.target.result);
      addNotification({
        type: 'success',
        message: `已載入清單檔案：${file.name}`,
      });
    };
    reader.onerror = () => {
      addNotification({
        type: 'error',
        message: `讀取檔案失敗：${file.name}`,
      });
    };
    reader.readAsText(file);

    // Reset file input so same file can be re-uploaded
    event.target.value = '';
  };

  // Toggle project selection
  const handleProjectToggle = (projectName) => {
    setSelectedProjects((prev) =>
      prev.includes(projectName)
        ? prev.filter((name) => name !== projectName)
        : [...prev, projectName]
    );
  };

  // Select target directory via file dialog
  const handleSelectTargetDir = async () => {
    try {
      if (window.electronAPI?.selectDirectory) {
        const dirPath = await window.electronAPI.selectDirectory();
        if (dirPath) {
          setTargetDir(dirPath);
        }
      }
    } catch (err) {
      addNotification({
        type: 'error',
        message: `選擇目標目錄失敗：${err.message}`,
      });
    }
  };

  // Setup event listeners
  const setupListeners = useCallback(
    (realProcessId, newProcessId) => {
      outputListenerRef.current = window.electronAPI.onPythonOutput((data) => {
        if (data.processId === realProcessId) {
          const chunk = data.data || data.content || '';
          outputBufferRef.current += chunk;
          setTerminalOutput((prev) => prev + chunk);
        }
      });

      errorListenerRef.current = window.electronAPI.onPythonError((data) => {
        if (data.processId === realProcessId) {
          const chunk = data.error || data.content || '';
          outputBufferRef.current += chunk;
          setTerminalOutput((prev) => prev + chunk);
        }
      });

      exitListenerRef.current = window.electronAPI.onPythonExit(async (data) => {
        if (data.processId === realProcessId) {
          setIsRunning(false);
          removeProcess(newProcessId);

          const raw = outputBufferRef.current.trim();
          try {
            const parsed = JSON.parse(raw);
            if (parsed.success) {
              setResult(parsed);
              setError('');
              addNotification({
                type: 'success',
                message: `擷取完成，共命中 ${parsed.totalMatched} 個檔案`,
              });
            } else {
              setResult(null);
              setError(parsed.error || '未知錯誤');
            }
          } catch {
            setResult(null);
            setError(raw || `執行失敗 (exit code: ${data.exitCode})`);
          }

          // Record history
          try {
            if (window.electronAPI?.addHistory) {
              await window.electronAPI.addHistory({
                tool: 'source-extract',
                status: data.exitCode === 0 ? 'success' : 'error',
                duration: 0,
                args: ['<list>', ref, '<projects>', targetDir, '<username>'],
                output: raw.slice(-500),
              });
            }
          } catch (historyErr) {
            console.error('Failed to add history:', historyErr);
          }
        }
      });
    },
    [ref, targetDir, removeProcess, addNotification]
  );

  // Unchecking wipes the shared GitLab credential right away
  const handleRememberChange = useCallback(
    async (next) => {
      setRememberCredential(next);
      setCredentialHint('');
      if (!next && window.electronAPI?.clearCredential) {
        try {
          await window.electronAPI.clearCredential(CREDENTIAL_KEY);
          addNotification({ type: 'info', message: '已清除本機儲存的憑證' });
        } catch (err) {
          setCredentialHint(`清除失敗：${err.message}`);
        }
      }
    },
    [addNotification]
  );

  const handleExecute = useCallback(async () => {
    // Validate required fields
    if (!fileList.trim()) {
      addNotification({ type: 'warning', message: '請輸入程式清單' });
      return;
    }
    if (!ref.trim()) {
      addNotification({ type: 'warning', message: '請輸入 Git Ref' });
      return;
    }
    if (selectedProjects.length === 0) {
      addNotification({ type: 'warning', message: '請至少選擇一個專案' });
      return;
    }
    if (!targetDir) {
      addNotification({ type: 'warning', message: '請選擇目標目錄' });
      return;
    }
    if (!username.trim()) {
      addNotification({ type: 'warning', message: '請輸入帳號' });
      return;
    }
    if (!token) {
      addNotification({ type: 'warning', message: '請輸入 Access Token' });
      return;
    }

    // Reset state
    setIsRunning(true);
    setResult(null);
    setError('');
    outputBufferRef.current = '';
    setTerminalOutput('');

    const startTime = Date.now();
    const newProcessId = startTime.toString();
    const process = {
      id: newProcessId,
      tool: '版本原始碼擷取',
      status: 'running',
      startTime,
    };
    addProcess(process);

    try {
      if (!window.electronAPI?.executePython) {
        // Demo mode
        await new Promise((resolve) => setTimeout(resolve, 800));
        setResult({
          success: true,
          targetDir,
          totalMatched: 2,
          perProject: { FrontEnd: 2 },
          notFound: ['Helper.java'],
        });
        setIsRunning(false);
        removeProcess(newProcessId);
        addNotification({ type: 'success', message: '示範模式：擷取完成' });
        return;
      }

      // Base64 encode token to avoid shell special char rejection
      const tokenB64 = btoa(unescape(encodeURIComponent(token)));

      if (rememberCredential && window.electronAPI?.saveCredential) {
        try {
          await window.electronAPI.saveCredential(CREDENTIAL_KEY, {
            username: username.trim(),
            token,
          });
          setCredentialHint('');
        } catch (err) {
          setRememberCredential(false);
          setCredentialHint(`憑證未儲存：${err.message}`);
        }
      }

      // Build projects param: name=path,name2=path2
      const projectsParam = selectedProjects
        .map((name) => {
          const proj = projects.find((p) => p.name === name);
          return `${name}=${proj ? proj.projectPath : ''}`;
        })
        .join(',');

      const execArgs = {
        list: fileList.trim(),
        ref: ref.trim(),
        projects: projectsParam,
        target: targetDir,
        username: username.trim(),
        password: tokenB64,
      };
      if (gitlabHost) {
        execArgs.host = gitlabHost;
      }

      const resultResp = await window.electronAPI.executePython('ellen-source-extract', execArgs);

      if (!resultResp.success) {
        throw new Error(resultResp.error || 'Execution failed');
      }

      const realProcessId = resultResp.processId;
      setupListeners(realProcessId, newProcessId);
    } catch (err) {
      setIsRunning(false);
      removeProcess(newProcessId);
      setError(`執行失敗: ${err.message}`);
    }
  }, [
    fileList,
    ref,
    selectedProjects,
    projects,
    targetDir,
    username,
    token,
    rememberCredential,
    gitlabHost,
    addProcess,
    removeProcess,
    addNotification,
    setupListeners,
  ]);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      {/* 頁面標頭 */}
      <PageHeader
        title="版本原始碼擷取"
        subtitle="提供程式清單、選定 Git 版本與專案，從 GitLab 擷取原始碼並還原目錄結構。"
        meta="工具模組 · ellen-source-extract"
      />

      {/* 錯誤提示 */}
      {error && (
        <Alert
          severity="error"
          title="執行失敗"
          onClose={() => setError('')}
        >
          <Box sx={{ whiteSpace: 'pre-line' }}>{error}</Box>
        </Alert>
      )}

      {/* 雙欄主體架構 (flow-grid) */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: '1.15fr 0.85fr' },
          gap: 2.5,
          alignItems: 'start',
        }}
      >
        {/* 左欄：設定與輸入 */}
        <Panel>
          <PanelHead
            title="擷取設定"
            subtitle="輸入程式清單、版本、認證與勾選目標專案"
          />
          <PanelBody>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {/* 10.2: 程式清單 (.textarea mono) + 上傳按鈕 */}
              <Box sx={{ position: 'relative' }}>
                <Field
                  label="程式清單"
                  value={fileList}
                  onChange={(e) => setFileList(e.target.value)}
                  placeholder={'每行一個檔案路徑或檔名，例如：\nsrc/main/App.java\nHelper.java'}
                  multiline
                  rows={8}
                  mono
                  fullWidth
                />
                <ButtonBase
                  onClick={() => fileInputRef.current?.click()}
                  sx={{
                    position: 'absolute',
                    top: 0,
                    right: 0,
                    px: 1.5,
                    py: 0.5,
                    borderRadius: '6px',
                    border: '1px solid',
                    borderColor: (t) =>
                      t.palette.mode === 'light' ? 'divider' : 'rgba(255, 255, 255, 0.20)',
                    backgroundColor: (t) =>
                      t.palette.mode === 'light' ? 'rgba(0, 0, 0, 0.04)' : 'rgba(255, 255, 255, 0.08)',
                    fontSize: 'calc(12.5px * var(--font-scale, 1))',
                    fontWeight: 500,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 0.5,
                    color: 'text.primary',
                    '&:hover': {
                      backgroundColor: (t) =>
                        t.palette.mode === 'light' ? 'action.hover' : 'rgba(255, 255, 255, 0.14)',
                    },
                  }}
                >
                  <Upload size={13} />
                  上傳 .txt
                </ButtonBase>
                <input
                  type="file"
                  accept=".txt"
                  ref={fileInputRef}
                  style={{ display: 'none' }}
                  onChange={handleFileUpload}
                />
              </Box>

              {/* Git Ref */}
              <Field
                label="Git Ref (Tag / Branch)"
                value={ref}
                onChange={(e) => setRef(e.target.value)}
                placeholder="例如：v1.0.0 或 main"
                startIcon={<GitBranch size={14} />}
                mono
                fullWidth
              />

              {/* GitLab 帳號與 Access Token（與 GitLab 異動抓取共用憑證） */}
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                  gap: 2,
                }}
              >
                <Field
                  label="帳號"
                  name="gitlab-account"
                  autoComplete="off"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="GitLab 登入帳號"
                  startIcon={<User size={14} />}
                  fullWidth
                />
                <Field
                  label="Access Token"
                  name="gitlab-token"
                  autoComplete="new-password"
                  type={showToken ? 'text' : 'password'}
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="glpat-..."
                  helperText="GitLab 個人存取權杖（Personal Access Token），非登入密碼"
                  startIcon={<Key size={14} />}
                  endIcon={
                    <Box
                      component="button"
                      type="button"
                      aria-label={showToken ? '隱藏密碼' : '顯示密碼'}
                      onClick={() => setShowToken((v) => !v)}
                      sx={{
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        p: 0,
                        display: 'inline-flex',
                        alignItems: 'center',
                        color: 'text.secondary',
                        '&:hover': { color: 'text.primary' },
                      }}
                    >
                      {showToken ? <EyeOff size={15} /> : <Eye size={15} />}
                    </Box>
                  }
                  fullWidth
                />
              </Box>

              {/* 記住憑證開關（與 GitLab 異動抓取共用） */}
              <Box sx={{ mt: -0.5 }}>
                <CheckRow
                  checked={rememberCredential}
                  onChange={handleRememberChange}
                  label="記住帳號與 Token（GitLab 工具共用，加密後只存在這台電腦，不會上傳）"
                />
                {credentialHint && (
                  <Typography
                    variant="caption"
                    sx={{ display: 'block', mt: 0.5, ml: 3, color: 'warning.main' }}
                  >
                    {credentialHint}
                  </Typography>
                )}
              </Box>

              {/* 目標目錄 */}
              <Box>
                <Box
                  sx={{
                    fontSize: 'max(11px, calc(12px * var(--font-scale, 1)))',
                    fontWeight: 500,
                    color: 'text.secondary',
                    mb: 0.5,
                  }}
                >
                  目標目錄
                </Box>
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                  <Box sx={{ flex: 1 }}>
                    <Field
                      value={targetDir}
                      placeholder="請選擇目標目錄"
                      readOnly
                      mono
                      startIcon={<Folder size={14} />}
                      fullWidth
                    />
                  </Box>
                  <ButtonBase
                    onClick={handleSelectTargetDir}
                    sx={{
                      px: 2,
                      height: 38,
                      borderRadius: '8px',
                      border: '1px solid',
                      borderColor: (t) =>
                        t.palette.mode === 'light' ? 'divider' : 'rgba(255, 255, 255, 0.20)',
                      fontSize: 'calc(13px * var(--font-scale, 1))',
                      fontWeight: 500,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 0.75,
                      whiteSpace: 'nowrap',
                      color: 'text.primary',
                      backgroundColor: (t) =>
                        t.palette.mode === 'light' ? 'rgba(0, 0, 0, 0.04)' : 'rgba(255, 255, 255, 0.08)',
                      '&:hover': {
                        backgroundColor: (t) =>
                          t.palette.mode === 'light' ? 'action.hover' : 'rgba(255, 255, 255, 0.14)',
                      },
                    }}
                  >
                    <Folder size={15} />
                    選擇目標目錄
                  </ButtonBase>
                </Box>
              </Box>

              {/* 10.3 & 10.4: 專案選擇 (CheckRow) 與無專案空狀態 */}
              <Box sx={{ mt: 1 }}>
                <Box
                  sx={{
                    fontSize: 'max(11px, calc(12px * var(--font-scale, 1)))',
                    fontWeight: 500,
                    color: 'text.secondary',
                    mb: 1,
                  }}
                >
                  專案選擇
                </Box>

                {projects.length === 0 ? (
                  <EmptyState
                    icon={<FolderGit2 size={22} />}
                    title="尚未設定任何專案"
                    description="請先至「參數維護」頁新增專案設定。"
                    action={
                      <ButtonBase
                        onClick={() => navigate('/parameters')}
                        sx={{
                          px: 2,
                          height: 32,
                          borderRadius: '6px',
                          backgroundColor: 'primary.main',
                          color: 'primary.contrastText',
                          fontSize: '12px',
                          fontWeight: 500,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 0.5,
                          '&:hover': { opacity: 0.9 },
                        }}
                      >
                        前往參數維護
                      </ButtonBase>
                    }
                    compact
                    sx={{
                      border: '1px dashed',
                      borderColor: 'divider',
                      borderRadius: '8px',
                    }}
                  />
                ) : (
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    {projects.map((project) => (
                      <CheckRow
                        key={project.name}
                        checked={selectedProjects.includes(project.name)}
                        onChange={() => handleProjectToggle(project.name)}
                        label={
                          <Box
                            component="span"
                            sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}
                          >
                            <span>{project.name}</span>
                            <Typography
                              component="span"
                              sx={{
                                fontSize: '12px',
                                color: 'text.tertiary',
                                fontFamily: 'var(--font-mono, monospace)',
                              }}
                            >
                              ({project.projectPath})
                            </Typography>
                          </Box>
                        }
                        sx={{
                          p: 1.25,
                          borderRadius: '8px',
                          border: '1px solid',
                          borderColor: selectedProjects.includes(project.name)
                            ? 'primary.main'
                            : 'divider',
                          backgroundColor: selectedProjects.includes(project.name)
                            ? (t) =>
                                t.palette.mode === 'dark'
                                  ? 'rgba(0, 82, 255, 0.08)'
                                  : 'rgba(0, 82, 255, 0.05)'
                            : 'transparent',
                          transition: 'all 120ms ease',
                        }}
                      />
                    ))}
                  </Box>
                )}
              </Box>

              {/* 執行按鈕 */}
              <Box sx={{ pt: 1 }}>
                <ExecuteButton
                  status={isRunning ? 'running' : 'idle'}
                  label="執行擷取"
                  cancelLabel="擷取中..."
                  onClick={handleExecute}
                  disabled={isRunning}
                  height={36}
                  fullWidth
                />
              </Box>
            </Box>
          </PanelBody>
        </Panel>

        {/* 右欄：擷取結果與終端日誌 */}
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          <Panel>
            <PanelHead
              title="擷取結果"
              subtitle={
                result
                  ? `目標目錄：${result.targetDir}`
                  : '執行後呈現命中統計與未命中清單'
              }
              actions={
                result?.targetDir ? (
                  <ButtonBase
                    onClick={() => window.electronAPI?.openPath?.(result.targetDir)}
                    sx={{
                      px: 1.5,
                      height: 30,
                      borderRadius: '6px',
                      border: '1px solid',
                      borderColor: (t) =>
                        t.palette.mode === 'light' ? 'divider' : 'rgba(255, 255, 255, 0.20)',
                      backgroundColor: (t) =>
                        t.palette.mode === 'light' ? 'rgba(0, 0, 0, 0.04)' : 'rgba(255, 255, 255, 0.08)',
                      fontSize: 'calc(12px * var(--font-scale, 1))',
                      fontWeight: 500,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 0.5,
                      color: 'text.primary',
                      '&:hover': {
                        backgroundColor: (t) =>
                          t.palette.mode === 'light' ? 'action.hover' : 'rgba(255, 255, 255, 0.14)',
                      },
                    }}
                  >
                    <FolderOpen size={14} />
                    開啟目錄
                  </ButtonBase>
                ) : null
              }
            />
            <PanelBody>
              {!result ? (
                <EmptyState
                  icon={<FileSearch size={22} />}
                  title="尚未執行擷取任務"
                  description="請在左側填寫程式清單、選擇 Git 版本與目標專案後點擊「執行擷取」。"
                  compact
                />
              ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {/* 總命中數與專案命中數 */}
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                    <StatusChip
                      status="success"
                      label={`共命中 ${result.totalMatched} 個檔案`}
                    />
                    {result.perProject &&
                      Object.entries(result.perProject).map(([name, count]) => (
                        <StatusChip
                          key={name}
                          status="info"
                          label={`${name}: ${count}`}
                        />
                      ))}
                  </Box>

                  {/* 未命中清單 */}
                  {result.notFound && result.notFound.length > 0 && (
                    <Box sx={{ mt: 1 }}>
                      <Typography
                        variant="caption"
                        sx={{
                          fontSize: '12px',
                          fontWeight: 600,
                          color: 'warning.main',
                          display: 'block',
                          mb: 0.75,
                        }}
                      >
                        未命中清單（{result.notFound.length} 項）
                      </Typography>
                      <Field
                        value={result.notFound.join('\n')}
                        readOnly
                        multiline
                        rows={Math.min(result.notFound.length, 10)}
                        mono
                        fullWidth
                      />
                    </Box>
                  )}
                </Box>
              )}
            </PanelBody>
          </Panel>

          {/* 終端輸出 Panel */}
          {terminalOutput && (
            <Panel>
              <PanelHead title="執行日誌" subtitle="擷取腳本即時控制台輸出" />
              <PanelBody sx={{ p: 0 }}>
                <TerminalOutput output={terminalOutput} />
              </PanelBody>
            </Panel>
          )}
        </Box>
      </Box>
    </Box>
  );
}

export default SourceExtract;
