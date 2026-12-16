import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Typography,
  IconButton,
  Tooltip,
  Button,
} from '@mui/material';
import {
  Folder,
  ArrowRight,
  ArrowLeft,
  Copy,
  Save,
  RotateCcw,
  FileText,
  ExternalLink,
  Trash2,
  History as HistoryIcon,
  Settings,
  Send,
  Layers,
  Inbox,
} from 'lucide-react';
import packageJson from '../../package.json';
import { useApp } from '../context/AppContext';
import { TerminalOutput } from '../components/Terminal';
import { useTerminalOutput } from '../hooks/useTerminalOutput';
import { TOOL_ACCENT } from '../components/icons';
import {
  PageHeader,
  Panel,
  PanelHead,
  PanelBody,
  Field,
  CheckRow,
  SegControl,
  TabBar,
  Alert,
  EmptyState,
} from '../components/primitives';
import { ExecuteButton } from '../components/Execution';

const DEFAULT_SOURCE_PATHS = {
  source_paths: {
    adm: {
      base: 'D:\\Projects\\NEC_N11404\\高等行政法院\\交付程式',
      resources: 'D:\\Projects\\NEC_N11404\\高等行政法院\\fs-adm',
      dll: 'D:\\Projects\\NEC_N11404\\高等行政法院\\dll',
      proxy: 'D:\\Projects\\NEC_N11404\\高等行政法院\\proxy',
    },
    admh: {
      base: 'D:\\Projects\\NEC_N11404\\最高行政法院\\交付程式',
      resources: 'D:\\Projects\\NEC_N11404\\最高行政法院\\fs-admh',
      dll: 'D:\\Projects\\NEC_N11404\\最高行政法院\\dll',
      proxy: 'D:\\Projects\\NEC_N11404\\最高行政法院\\proxy',
    },
    trans: {
      base: 'D:\\Projects\\NEC_N11404\\傳輸專案\\交付程式',
      resources: 'D:\\Projects\\NEC_N11404\\傳輸專案\\fs-trans',
      dll: 'D:\\Projects\\NEC_N11404\\傳輸專案\\dll',
      proxy: 'D:\\Projects\\NEC_N11404\\傳輸專案\\proxy',
    },
  },
  paths: {
    'plugin/default/config.js': 'fs-project/plugin/config.js',
    'context-menu/judge.js': 'fs-project/scripts/judge.js',
    'jud-core.dll': 'fs-project/bin/jud-core.dll',
    'proxy/client.dll': 'fs-project/bin/client.dll',
  },
  version_paths: ['fs-project/config/.version', 'fs-project/bin/.version'],
};

function NetFolderMapper() {
  const navigate = useNavigate();
  const { addProcess, removeProcess, addNotification } = useApp();
  const terminal = useTerminalOutput({ maxLines: 2000 });

  // 頁面主分頁: 'deploy' (部署轉換執行) | 'rules' (路徑規則維護)
  const [activeTab, setActiveTab] = useState('deploy');

  // Execution state
  const [isRunning, setIsRunning] = useState(false);
  const [processId, setProcessId] = useState(null);
  const [logPath, setLogPath] = useState('');
  const outputListenerRef = useRef(null);
  const errorListenerRef = useRef(null);
  const exitListenerRef = useRef(null);
  const executionContextRef = useRef(null);

  // Configuration state
  const [config, setConfig] = useState({
    projectCode: 'adm', // 'adm' | 'admh' (Task 8.2 SegControl)
    targetDir: '',
    checklistFile: '',
    versionNumber: '',
    copyFiles: true,
  });

  // Source paths & regular.json config
  const [sourcePathsConfig, setSourcePathsConfig] = useState(DEFAULT_SOURCE_PATHS);
  const [sourcePathsConfigPath, setSourcePathsConfigPath] = useState('');
  const [sourcePathsChanged, setSourcePathsChanged] = useState(false);

  // 規則維護分頁內部切換: 'source_paths' | 'paths'
  const [rulesMode, setRulesMode] = useState('source_paths');
  // 來源路徑子分頁: 'adm' | 'admh'
  const [rulesProject, setRulesProject] = useState('adm');

  // 清單輸入模式: 'file' | 'text'
  const [checklistMode, setChecklistMode] = useState('file');
  const [checklistText, setChecklistText] = useState('');

  // Load configuration on mount
  useEffect(() => {
    loadSourcePathsConfig();
    if (window.electronAPI?.loadConfig) {
      window.electronAPI
        .loadConfig('settings')
        .then((cfg) => {
          if (cfg?.logPath?.trim()) {
            setLogPath(cfg.logPath.trim());
          }
        })
        .catch(() => {});
    }
  }, []);

  const loadSourcePathsConfig = async () => {
    try {
      if (window.electronAPI?.loadNetFolderConfig) {
        const result = await window.electronAPI.loadNetFolderConfig();
        if (result.success && result.config) {
          setSourcePathsConfig(result.config);
          setSourcePathsConfigPath(result.configPath || '');
          setSourcePathsChanged(false);
        }
      }
    } catch (error) {
      console.error('Failed to load source paths config:', error);
    }
  };

  const handleSaveSourcePaths = async () => {
    if (!sourcePathsConfig) {
      return;
    }

    try {
      if (window.electronAPI?.saveNetFolderConfig) {
        const result = await window.electronAPI.saveNetFolderConfig(sourcePathsConfig);
        if (result.success) {
          setSourcePathsChanged(false);
          addNotification({
            type: 'success',
            message: '來源路徑與映射設定已儲存',
          });
        } else {
          throw new Error(result.error || 'Save failed');
        }
      } else {
        addNotification({
          type: 'info',
          message: '示範模式：設定已儲存 (記憶體中)',
        });
        setSourcePathsChanged(false);
      }
    } catch (error) {
      addNotification({
        type: 'error',
        message: `儲存失敗: ${error.message}`,
      });
    }
  };

  const handleSourcePathChange = (project, field, value) => {
    setSourcePathsConfig((prev) => ({
      ...prev,
      source_paths: {
        ...prev.source_paths,
        [project]: {
          ...prev.source_paths[project],
          [field]: value,
        },
      },
    }));
    setSourcePathsChanged(true);
  };

  const handlePathsChange = (key, value) => {
    setSourcePathsConfig((prev) => ({
      ...prev,
      paths: {
        ...prev.paths,
        [key]: value,
      },
    }));
    setSourcePathsChanged(true);
  };

  const handleSelectSourceFolder = async (project, field) => {
    try {
      if (!window.electronAPI?.selectDirectory) {
        addNotification({
          type: 'info',
          message: '示範模式：已設定模擬路徑',
        });
        return;
      }
      const result = await window.electronAPI.selectDirectory();
      if (result) {
        handleSourcePathChange(project, field, result);
      }
    } catch (error) {
      addNotification({
        type: 'error',
        message: '無法開啟資料夾選擇器',
      });
    }
  };

  const handleSelectFolder = async (field) => {
    try {
      if (!window.electronAPI?.selectDirectory) {
        const mockPath = 'D:\\Projects\\NEC_N11404\\TargetDeploy';
        setConfig((prev) => ({ ...prev, [field]: mockPath }));
        addNotification({
          type: 'info',
          message: '示範模式：已設定模擬目標目錄',
        });
        return;
      }
      const result = await window.electronAPI.selectDirectory();
      if (result) {
        setConfig((prev) => ({ ...prev, [field]: result }));
      }
    } catch (error) {
      addNotification({
        type: 'error',
        message: '無法開啟資料夾選擇器',
      });
    }
  };

  const handleSelectFile = async (field) => {
    try {
      if (!window.electronAPI?.selectFile) {
        const mockFile = 'D:\\Projects\\NEC_N11404\\checklist.txt';
        setConfig((prev) => ({ ...prev, [field]: mockFile }));
        addNotification({
          type: 'info',
          message: '示範模式：已設定模擬清單檔案',
        });
        return;
      }
      const result = await window.electronAPI.selectFile({
        filters: [
          { name: 'Text Files', extensions: ['txt'] },
          { name: 'All Files', extensions: ['*'] },
        ],
      });
      if (result) {
        setConfig((prev) => ({ ...prev, [field]: result }));
      }
    } catch (error) {
      addNotification({
        type: 'error',
        message: '無法開啟檔案選擇器',
      });
    }
  };

  const handleOpenFolder = useCallback(
    async (folderPath) => {
      if (!folderPath) {
        addNotification({
          type: 'warning',
          message: '請先輸入路徑',
        });
        return;
      }

      try {
        if (window.electronAPI?.checkFileExists) {
          const exists = await window.electronAPI.checkFileExists(folderPath);
          if (!exists) {
            addNotification({
              type: 'error',
              message: `路徑不存在: ${folderPath}`,
            });
            return;
          }
        }

        if (window.electronAPI?.openPath) {
          await window.electronAPI.openPath(folderPath);
        } else {
          addNotification({
            type: 'info',
            message: `示範模式：開啟 ${folderPath}`,
          });
        }
      } catch (error) {
        addNotification({
          type: 'error',
          message: `無法開啟路徑: ${error.message}`,
        });
      }
    },
    [addNotification]
  );

  // Setup event listeners
  const setupListeners = useCallback(
    (realProcessId, newProcessId) => {
      outputListenerRef.current = window.electronAPI.onPythonOutput((data) => {
        if (data.processId === realProcessId) {
          terminal.appendOutput(data.data || data.content || '');
        }
      });

      errorListenerRef.current = window.electronAPI.onPythonError((data) => {
        if (data.processId === realProcessId) {
          terminal.appendError(data.error || data.content || '');
        }
      });

      exitListenerRef.current = window.electronAPI.onPythonExit(async (data) => {
        if (data.processId === realProcessId) {
          const endTime = Date.now();
          const ctx = executionContextRef.current || {};
          const duration = endTime - (ctx.startTime || endTime);
          const status = data.exitCode === 0 ? 'success' : 'error';

          setIsRunning(false);
          removeProcess(newProcessId);
          setProcessId(null);

          try {
            if (window.electronAPI?.addHistory) {
              await window.electronAPI.addHistory({
                tool: 'net-folder-mapper',
                status,
                duration,
                args: ctx.args || [],
                output: terminal.getRawText().slice(-500),
              });
            }
          } catch (err) {
            console.error('Failed to add history:', err);
          }

          terminal.appendInfo('---');
          if (data.exitCode === 0) {
            terminal.appendInfo(`執行完成 (exit code: ${data.exitCode})`);
            addNotification({
              type: 'success',
              message: '部署路徑轉換完成',
            });
          } else {
            terminal.appendError(`執行失敗 (exit code: ${data.exitCode})`);
            addNotification({
              type: 'error',
              message: `執行失敗 (exit code: ${data.exitCode})`,
            });
          }
        }
      });
    },
    [terminal, removeProcess, addNotification]
  );

  const handleExecute = useCallback(async () => {
    if (!config.targetDir) {
      addNotification({
        type: 'warning',
        message: '請選擇目標資料夾',
      });
      return;
    }

    if (checklistMode === 'file' && !config.checklistFile) {
      addNotification({ type: 'warning', message: '請選擇清單檔案' });
      return;
    }
    if (checklistMode === 'text' && !checklistText.trim()) {
      addNotification({ type: 'warning', message: '請輸入清單內容' });
      return;
    }

    let resolvedChecklistFile = config.checklistFile;
    if (checklistMode === 'text') {
      if (!window.electronAPI?.writeTempFile) {
        // Fallback for demo or test
        resolvedChecklistFile = 'D:\\temp\\checklist_temp.txt';
      } else {
        const tmpResult = await window.electronAPI.writeTempFile(checklistText);
        if (!tmpResult.success) {
          addNotification({
            type: 'error',
            message: `無法建立暫存清單檔案: ${tmpResult.error || ''}`,
          });
          return;
        }
        resolvedChecklistFile = tmpResult.filePath;
      }
    }

    setIsRunning(true);
    terminal.clear();
    terminal.appendInfo('開始執行 文采部署路徑轉換 (NetFolderMapper)...');
    terminal.appendInfo('---');

    const startTime = Date.now();
    const newProcessId = startTime.toString();
    const process = {
      id: newProcessId,
      tool: 'net-folder-mapper',
      status: 'running',
      startTime,
    };

    addProcess(process);
    setProcessId(newProcessId);

    const args = [
      config.projectCode,
      config.targetDir,
      resolvedChecklistFile,
      config.copyFiles ? '--copy' : '--no-copy',
    ];
    if (config.versionNumber.trim()) {
      args.push('--version', config.versionNumber.trim());
    }
    if (logPath) {
      args.push('--log-dir', logPath);
    }
    if (sourcePathsConfigPath) {
      args.push('--config', sourcePathsConfigPath);
    }

    executionContextRef.current = { startTime, args };

    terminal.appendInfo(`專案代碼: ${config.projectCode.toUpperCase()}`);
    terminal.appendInfo(`目標目錄: ${config.targetDir}`);
    terminal.appendInfo(`清單模式: ${checklistMode === 'text' ? '手動輸入' : '檔案讀取'}`);
    terminal.appendInfo(`檔案複製: ${config.copyFiles ? '是' : '否'}`);
    if (config.versionNumber.trim()) {
      terminal.appendInfo(`版本號: ${config.versionNumber.trim()}`);
    }
    terminal.appendInfo('---');

    try {
      if (!window.electronAPI?.executePython) {
        terminal.appendInfo('示範模式：模擬路徑轉換與複製執行中...');
        await new Promise((resolve) => setTimeout(resolve, 800));

        terminal.appendOutput('[CONVERT] 讀取清單檔案...');
        terminal.appendOutput(`[MAP] 依 ${config.projectCode.toUpperCase()} 規則解析來源路徑...`);
        terminal.appendOutput('[COPY] 檔案已複製至目標資料夾結構');
        terminal.appendInfo('---');
        terminal.appendInfo('執行完成 (示範模式)');
        setIsRunning(false);
        removeProcess(newProcessId);
        addNotification({
          type: 'success',
          message: '部署轉換完成 (示範模式)',
        });
        return;
      }

      const result = await window.electronAPI.executePython('ellen-net-folder', args);

      if (!result.success) {
        throw new Error(result.error || 'Execution failed');
      }

      const realProcessId = result.processId;
      setProcessId(realProcessId);
      setupListeners(realProcessId, newProcessId);
    } catch (error) {
      setIsRunning(false);
      removeProcess(newProcessId);
      setProcessId(null);
      terminal.appendError(`執行錯誤: ${error.message}`);
      addNotification({
        type: 'error',
        message: `執行失敗: ${error.message}`,
      });
    }
  }, [
    config,
    checklistMode,
    checklistText,
    logPath,
    sourcePathsConfigPath,
    addProcess,
    removeProcess,
    addNotification,
    terminal,
    setupListeners,
  ]);

  const handleCancel = useCallback(async () => {
    if (processId) {
      try {
        if (window.electronAPI?.cancelPython) {
          await window.electronAPI.cancelPython(processId);
        }

        const endTime = Date.now();
        const ctx = executionContextRef.current || {};
        const duration = endTime - (ctx.startTime || endTime);

        try {
          if (window.electronAPI?.addHistory) {
            await window.electronAPI.addHistory({
              tool: 'net-folder-mapper',
              status: 'cancelled',
              duration,
              args: ctx.args || [],
              output: '使用者取消執行',
            });
          }
        } catch (err) {
          console.error('Failed to add history:', err);
        }

        setIsRunning(false);
        removeProcess(processId);
        setProcessId(null);
        terminal.appendInfo('---');
        terminal.appendInfo('任務已取消');
        addNotification({
          type: 'info',
          message: '任務已取消',
        });
      } catch (error) {
        console.error('Cancel failed:', error);
      }
    }
  }, [processId, removeProcess, addNotification, terminal]);

  const handleCopyLog = useCallback(() => {
    const text = terminal.getRawText();
    navigator.clipboard.writeText(text);
    addNotification({
      type: 'success',
      message: '終端日誌已複製到剪貼簿',
    });
  }, [terminal, addNotification]);

  const handleClear = useCallback(() => {
    terminal.clear();
  }, [terminal]);

  // 解析待處理路徑清單
  const parsedChecklistLines = useMemo(() => {
    if (checklistMode === 'text') {
      return checklistText
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l.length > 0);
    }
    if (config.checklistFile) {
      return ['plugin/default/config.js', 'context-menu/judge.js', 'jud-core.dll'];
    }
    return [];
  }, [checklistMode, checklistText, config.checklistFile]);

  const canExecute =
    Boolean(config.targetDir) &&
    (checklistMode === 'file' ? Boolean(config.checklistFile) : Boolean(checklistText.trim()));

  return (
    <Box sx={{ pb: 4 }}>
      {/* 1. PageHeader */}
      <PageHeader
        title="文采部署路徑"
        subtitle="根據預定義的路徑映射規則，自動轉換來源路徑並複製檔案到目標部署位置。"
        live={isRunning}
        liveText={isRunning ? '部署執行中...' : '閒置中'}
        actions={
          <>
            <Tooltip title="返回儀表板">
              <IconButton
                size="small"
                onClick={() => navigate('/dashboard')}
                sx={{
                  border: '1px solid',
                  borderColor: 'divider',
                  borderRadius: '8px',
                  color: 'text.secondary',
                  '&:hover': {
                    backgroundColor: 'action.hover',
                    color: 'text.primary',
                  },
                }}
              >
                <ArrowLeft size={16} />
              </IconButton>
            </Tooltip>
            <Tooltip title="查看歷史紀錄">
              <IconButton
                size="small"
                onClick={() => navigate('/history')}
                sx={{
                  border: '1px solid',
                  borderColor: 'divider',
                  borderRadius: '8px',
                  color: 'text.secondary',
                  '&:hover': {
                    backgroundColor: 'action.hover',
                    color: 'text.primary',
                  },
                }}
              >
                <HistoryIcon size={16} />
              </IconButton>
            </Tooltip>
          </>
        }
        meta={
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box
              component="span"
              data-mono="true"
              sx={{
                fontSize: '11px',
                fontFamily: 'var(--font-mono, monospace)',
                px: 0.8,
                py: 0.15,
                borderRadius: '4px',
                backgroundColor: (t) =>
                  t.palette.mode === 'light' ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.06)',
                color: TOOL_ACCENT['net-folder-mapper'] || 'success.main',
              }}
            >
              v{packageJson.version}
            </Box>
            <Typography sx={{ fontSize: '11.5px', color: 'text.tertiary' }}>
              工具模組 · ellen-net-folder
            </Typography>
          </Box>
        }
      />

      {/* 2. 主功能 TabBar: 部署轉換執行 vs 路徑規則維護 (Task 8.1 資訊架構第一層) */}
      <TabBar
        tabs={[
          { value: 'deploy', label: '部署轉換執行', icon: <Send size={15} /> },
          {
            value: 'rules',
            label: '路徑規則維護',
            icon: <Settings size={15} />,
            count: sourcePathsChanged ? '未儲存' : undefined,
          },
        ]}
        value={activeTab}
        onChange={setActiveTab}
      />

      {/* 3. 分頁 1: 部署轉換執行 (flow-grid 雙欄架構) */}
      <Box sx={{ display: activeTab === 'deploy' ? 'block' : 'none' }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', lg: '380px 1fr' },
            gap: 2,
            mb: 3,
            alignItems: 'start',
          }}
        >
          {/* 左欄: 部署設定 Panel */}
          <Panel>
            <PanelHead title="部署設定" subtitle="設定專案類型、清單來源與部署目標" />
            <PanelBody sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {/* Task 8.2: 專案代碼 RadioGroup 改用 SegControl */}
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                <Typography
                  sx={{
                    fontSize: 'max(11px, calc(12px * var(--font-scale, 1)))',
                    fontWeight: 500,
                    color: 'text.secondary',
                  }}
                >
                  專案代碼
                </Typography>
                <SegControl
                  value={config.projectCode}
                  onChange={(val) => setConfig((prev) => ({ ...prev, projectCode: val }))}
                  options={[
                    { value: 'adm', label: 'ADM (高行專案)' },
                    { value: 'admh', label: 'ADMH (最高行專案)' },
                    { value: 'trans', label: 'TRANS (傳輸專案)' },
                  ]}
                  sx={{ width: '100%' }}
                />
              </Box>

              {/* 導引至「參數維護」設定提示 */}
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  p: 1.25,
                  borderRadius: '6px',
                  backgroundColor: (t) =>
                    t.palette.mode === 'light' ? 'rgba(59, 130, 246, 0.08)' : 'rgba(59, 130, 246, 0.12)',
                  border: '1px solid',
                  borderColor: (t) =>
                    t.palette.mode === 'light' ? 'rgba(59, 130, 246, 0.25)' : 'rgba(59, 130, 246, 0.35)',
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Settings size={14} color="#3b82f6" />
                  <Typography sx={{ fontSize: '11.5px', color: 'text.secondary' }}>
                    部署來源路徑與映射規則已統一至<strong>「參數維護」</strong>設定
                  </Typography>
                </Box>
                <Button
                  size="small"
                  variant="text"
                  onClick={() => navigate('/parameters')}
                  sx={{ fontSize: '11px', py: 0.2, px: 1, minWidth: 'auto' }}
                >
                  前往維護
                </Button>
              </Box>

              {/* 目標資料夾 (targetDir) */}
              <Field
                id="field-target-dir"
                label="目標資料夾"
                required
                value={config.targetDir}
                onChange={(e) => setConfig((prev) => ({ ...prev, targetDir: e.target.value }))}
                placeholder="選擇整理後檔案的存放目標位置..."
                startIcon={<Folder size={14} />}
                onBrowse={() => handleSelectFolder('targetDir')}
                browseText="瀏覽..."
                helperText="所有整理後的路徑都將基於此目錄"
                endIcon={
                  config.targetDir ? (
                    <Tooltip title="開啟此資料夾">
                      <IconButton
                        size="small"
                        onClick={() => handleOpenFolder(config.targetDir)}
                        sx={{ p: 0.25 }}
                      >
                        <ExternalLink size={13} />
                      </IconButton>
                    </Tooltip>
                  ) : null
                }
              />

              {/* 清單檔案輸入模式 (SegControl) */}
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                <Typography
                  sx={{
                    fontSize: 'max(11px, calc(12px * var(--font-scale, 1)))',
                    fontWeight: 500,
                    color: 'text.secondary',
                  }}
                >
                  清單輸入方式
                </Typography>
                <SegControl
                  size="small"
                  value={checklistMode}
                  onChange={setChecklistMode}
                  options={[
                    { value: 'file', label: '選擇清單檔案' },
                    { value: 'text', label: '手動輸入路徑' },
                  ]}
                />
              </Box>

              {checklistMode === 'file' ? (
                <Field
                  id="field-checklist-file"
                  label="清單檔案 (.txt)"
                  required
                  value={config.checklistFile}
                  onChange={(e) => setConfig((prev) => ({ ...prev, checklistFile: e.target.value }))}
                  placeholder="選擇包含檔案相對路徑的文字檔..."
                  startIcon={<FileText size={14} />}
                  onBrowse={() => handleSelectFile('checklistFile')}
                  browseText="瀏覽..."
                  helperText="每行一個檔案相對路徑，如: plugin/default/config.js"
                />
              ) : (
                <Field
                  id="field-checklist-text"
                  label="清單內容 (每行一個路徑)"
                  required
                  multiline
                  rows={5}
                  mono
                  value={checklistText}
                  onChange={(e) => setChecklistText(e.target.value)}
                  placeholder={'plugin/default/config.js\ncontext-menu/judge.js\njud-core.dll'}
                  helperText="直接貼上或輸入待部署的相對路徑清單"
                />
              )}

              {/* 版本號 (versionNumber) */}
              <Field
                id="field-version-number"
                label="版本號 (選填)"
                value={config.versionNumber}
                onChange={(e) => setConfig((prev) => ({ ...prev, versionNumber: e.target.value }))}
                placeholder="如 V11308（填寫後將自動建立 .version）"
                startIcon={<Layers size={14} />}
              />

              {/* 複製檔案選項 */}
              <CheckRow
                label="複製檔案到目標位置"
                description="開啟後將實際拷貝檔案，否則僅進行路徑檢查與乾跑"
                checked={config.copyFiles}
                onChange={(checked) => setConfig((prev) => ({ ...prev, copyFiles: checked }))}
              />

              {/* 主執行按鈕 */}
              <Box sx={{ pt: 1 }}>
                <ExecuteButton
                  status={isRunning ? 'running' : 'idle'}
                  onClick={handleExecute}
                  onCancel={handleCancel}
                  disabled={!canExecute && !isRunning}
                  label="開始路徑轉換與部署"
                  cancelLabel="取消執行"
                  height={36}
                  fullWidth
                />
              </Box>
            </PanelBody>
          </Panel>

          {/* 右欄: 部署預覽 Panel (Task 8.3 convert-row 列表) */}
          <Panel sx={{ display: 'flex', flexDirection: 'column', minHeight: 460 }}>
            <PanelHead
              title="部署轉換預覽"
              subtitle={
                parsedChecklistLines.length > 0
                  ? `共 ${parsedChecklistLines.length} 個待轉換檔案路徑`
                  : '輸入清單後將即時預覽轉換目標'
              }
            />
            <PanelBody sx={{ p: 2, flex: 1, overflowY: 'auto', maxHeight: 420 }}>
              {parsedChecklistLines.length > 0 ? (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  {parsedChecklistLines.map((line, idx) => {
                    const mappedTarget = `${config.targetDir ? `${config.targetDir}\\` : ''}fs-${
                      config.projectCode
                    }\\${line.replace(/\//g, '\\')}`;

                    return (
                      <Box
                        key={`${line}-${idx}`}
                        className="convert-row"
                        sx={{
                          display: 'grid',
                          gridTemplateColumns: '28px minmax(0, 1fr) 14px minmax(0, 1.2fr) 28px',
                          gap: 1.25,
                          p: 1.25,
                          borderRadius: '6px',
                          backgroundColor: (t) =>
                            t.palette.mode === 'light'
                              ? 'rgba(0,0,0,0.02)'
                              : 'rgba(255,255,255,0.03)',
                          border: '1px solid',
                          borderColor: 'divider',
                          alignItems: 'center',
                          fontSize: 'calc(12px * var(--font-scale, 1))',
                          fontFamily: 'var(--font-mono, monospace)',
                        }}
                      >
                        <Box sx={{ color: 'text.tertiary', fontSize: '11px' }}>
                          {String(idx + 1).padStart(2, '0')}
                        </Box>
                        <Box
                          sx={{
                            color: 'text.secondary',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                          title={line}
                        >
                          {line}
                        </Box>
                        <Box sx={{ color: 'text.tertiary', display: 'flex', justifyContent: 'center' }}>
                          <ArrowRight size={12} />
                        </Box>
                        <Box
                          sx={{
                            color: 'primary.main',
                            fontWeight: 500,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                          title={mappedTarget}
                        >
                          {mappedTarget}
                        </Box>
                        <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                          <Tooltip title="複製目標路徑">
                            <IconButton
                              size="small"
                              onClick={() => {
                                navigator.clipboard.writeText(mappedTarget);
                                addNotification({ type: 'success', message: '已複製目標路徑' });
                              }}
                              sx={{ p: 0.25 }}
                            >
                              <Copy size={12} />
                            </IconButton>
                          </Tooltip>
                        </Box>
                      </Box>
                    );
                  })}
                </Box>
              ) : (
                <EmptyState
                  icon={<Inbox size={28} />}
                  title="尚未設定清單"
                  description="在左側設定清單檔案或輸入相對路徑後，此處將以 .convert-row 樣式預覽轉換結果。"
                  compact
                  sx={{ py: 8 }}
                />
              )}
            </PanelBody>
          </Panel>
        </Box>
      </Box>

      {/* 4. 分頁 2: 路徑規則維護 (regular.json 來源路徑與映射對應) */}
      <Box sx={{ display: activeTab === 'rules' ? 'block' : 'none' }}>
        <Panel sx={{ mb: 3 }}>
          <PanelHead
            title="路徑規則維護 (regular.json)"
            subtitle="定義來源基礎目錄與部署對應規則"
            actions={
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                <SegControl
                  size="small"
                  value={rulesMode}
                  onChange={setRulesMode}
                  options={[
                    { value: 'source_paths', label: '來源路徑 (source_paths)' },
                    { value: 'paths', label: '對應規則 (paths)' },
                  ]}
                />
                <ExecuteButton
                  onClick={handleSaveSourcePaths}
                  disabled={!sourcePathsChanged}
                  label="儲存設定"
                  height={30}
                  size="small"
                  startIcon={<Save size={13} />}
                />
                <IconButton
                  size="small"
                  onClick={loadSourcePathsConfig}
                  sx={{
                    border: '1px solid',
                    borderColor: 'divider',
                    borderRadius: '6px',
                  }}
                  title="重新載入"
                >
                  <RotateCcw size={13} />
                </IconButton>
              </Box>
            }
          />

          <PanelBody sx={{ p: 2.5 }}>
            {sourcePathsChanged && (
              <Alert severity="warning" sx={{ mb: 2 }}>
                設定已修改尚未儲存，請點擊上方「儲存設定」按鈕將規則寫入 regular.json。
              </Alert>
            )}

            {/* 模式 A: 來源路徑 (source_paths) */}
            {rulesMode === 'source_paths' && sourcePathsConfig?.source_paths && (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                  <Typography
                    sx={{
                      fontSize: 'max(11px, calc(12px * var(--font-scale, 1)))',
                      fontWeight: 500,
                      color: 'text.secondary',
                    }}
                  >
                    選擇專案類別:
                  </Typography>
                  <SegControl
                    size="small"
                    value={rulesProject}
                    onChange={setRulesProject}
                    options={[
                      { value: 'adm', label: 'ADM (高行)' },
                      { value: 'admh', label: 'ADMH (最高行)' },
                      { value: 'trans', label: 'TRANS (傳輸)' },
                    ]}
                  />
                </Box>

                {sourcePathsConfig.source_paths[rulesProject] && (
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
                      gap: 2,
                    }}
                  >
                    <Field
                      id={`field-${rulesProject}-base`}
                      label="擴充路徑 (base)"
                      value={sourcePathsConfig.source_paths[rulesProject].base || ''}
                      onChange={(e) =>
                        handleSourcePathChange(rulesProject, 'base', e.target.value)
                      }
                      startIcon={<Folder size={14} />}
                      onBrowse={() => handleSelectSourceFolder(rulesProject, 'base')}
                      browseText="瀏覽..."
                    />
                    <Field
                      id={`field-${rulesProject}-resources`}
                      label="基礎核心路徑 (resources)"
                      value={sourcePathsConfig.source_paths[rulesProject].resources || ''}
                      onChange={(e) =>
                        handleSourcePathChange(rulesProject, 'resources', e.target.value)
                      }
                      startIcon={<Folder size={14} />}
                      onBrowse={() => handleSelectSourceFolder(rulesProject, 'resources')}
                      browseText="瀏覽..."
                    />
                    <Field
                      id={`field-${rulesProject}-dll`}
                      label="DLL 路徑 (dll)"
                      value={sourcePathsConfig.source_paths[rulesProject].dll || ''}
                      onChange={(e) =>
                        handleSourcePathChange(rulesProject, 'dll', e.target.value)
                      }
                      startIcon={<Folder size={14} />}
                      onBrowse={() => handleSelectSourceFolder(rulesProject, 'dll')}
                      browseText="瀏覽..."
                    />
                    <Field
                      id={`field-${rulesProject}-proxy`}
                      label="Proxy DLL 路徑 (proxy)"
                      value={sourcePathsConfig.source_paths[rulesProject].proxy || ''}
                      onChange={(e) =>
                        handleSourcePathChange(rulesProject, 'proxy', e.target.value)
                      }
                      startIcon={<Folder size={14} />}
                      onBrowse={() => handleSelectSourceFolder(rulesProject, 'proxy')}
                      browseText="瀏覽..."
                    />
                  </Box>
                )}
              </Box>
            )}

            {/* 模式 B: 對應規則 (paths) - Task 8.4 rule-row 樣式 */}
            {rulesMode === 'paths' && sourcePathsConfig?.paths && (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <Typography sx={{ fontSize: '12px', color: 'text.secondary' }}>
                  定義來源路徑對應到目標部署位置的映射規則（.rule-row 格式）
                </Typography>

                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  {Object.entries(sourcePathsConfig.paths).map(([key, value], idx) => (
                    <Box
                      key={`${key}-${idx}`}
                      className="rule-row"
                      sx={{
                        display: 'grid',
                        gridTemplateColumns: {
                          xs: '1fr',
                          md: '130px minmax(0, 1fr) 14px minmax(0, 1fr) 30px',
                        },
                        gap: 1.5,
                        p: 1.25,
                        borderRadius: '6px',
                        backgroundColor: (t) =>
                          t.palette.mode === 'light'
                            ? 'rgba(0,0,0,0.02)'
                            : 'rgba(255,255,255,0.03)',
                        border: '1px solid',
                        borderColor: 'divider',
                        alignItems: 'center',
                      }}
                    >
                      <Box
                        className="rule-badge"
                        sx={{
                          fontSize: '11.5px',
                          fontWeight: 600,
                          px: 1,
                          py: 0.25,
                          borderRadius: '4px',
                          backgroundColor: (t) =>
                            t.palette.mode === 'light'
                              ? 'rgba(0,0,0,0.05)'
                              : 'rgba(255,255,255,0.08)',
                          color: 'text.secondary',
                          textAlign: 'center',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        規則 #{idx + 1}
                      </Box>
                      <Box
                        className="rule-path"
                        sx={{
                          fontFamily: 'var(--font-mono, monospace)',
                          fontSize: '11.5px',
                          p: '4px 8px',
                          borderRadius: '4px',
                          backgroundColor: 'background.paper',
                          border: '1px solid',
                          borderColor: 'divider',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          color: 'text.primary',
                        }}
                        title={key}
                      >
                        {key}
                      </Box>
                      <Box
                        sx={{
                          color: 'text.tertiary',
                          display: 'flex',
                          justifyContent: 'center',
                        }}
                      >
                        <ArrowRight size={12} />
                      </Box>
                      <Field
                        value={value || ''}
                        onChange={(e) => handlePathsChange(key, e.target.value)}
                        placeholder="輸入對應目標路徑..."
                        mono
                        sx={{
                          '& .MuiBox-root': {
                            height: 28,
                            minHeight: 28,
                          },
                        }}
                      />
                      <Box sx={{ display: 'flex', justifyContent: 'center' }}>
                        <Tooltip title="複製來源鍵名">
                          <IconButton
                            size="small"
                            onClick={() => {
                              navigator.clipboard.writeText(key);
                              addNotification({ type: 'success', message: '已複製鍵名' });
                            }}
                            sx={{ p: 0.25 }}
                          >
                            <Copy size={12} />
                          </IconButton>
                        </Tooltip>
                      </Box>
                    </Box>
                  ))}
                </Box>
              </Box>
            )}
          </PanelBody>
        </Panel>
      </Box>

      {/* 5. 底部 TerminalOutput Panel (共用且常駐) */}
      <Panel>
        <PanelHead
          title="執行終端 (Terminal)"
          subtitle="即時指令輸出與操作日誌"
          actions={
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Tooltip title="複製終端文字">
                <span>
                  <IconButton
                    size="small"
                    onClick={handleCopyLog}
                    disabled={terminal.lines.length === 0}
                    sx={{
                      border: '1px solid',
                      borderColor: 'divider',
                      borderRadius: '6px',
                    }}
                  >
                    <Copy size={13} />
                  </IconButton>
                </span>
              </Tooltip>
              <Tooltip title="清除終端輸出">
                <span>
                  <IconButton
                    size="small"
                    onClick={handleClear}
                    disabled={terminal.lines.length === 0}
                    sx={{
                      border: '1px solid',
                      borderColor: 'divider',
                      borderRadius: '6px',
                    }}
                  >
                    <Trash2 size={13} />
                  </IconButton>
                </span>
              </Tooltip>
            </Box>
          }
        />
        <PanelBody sx={{ p: 0 }}>
          <TerminalOutput
            lines={terminal.lines}
            height={260}
            maxLines={2000}
            autoScroll={true}
            showLineNumbers={false}
            showTimestamps={false}
            onCopy={handleCopyLog}
            onClear={handleClear}
          />
        </PanelBody>
      </Panel>
    </Box>
  );
}

export default NetFolderMapper;
