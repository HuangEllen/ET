import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Typography,
  IconButton,
  Tooltip,
  Slider,
} from '@mui/material';
import {
  Folder,
  FolderTree,
  Copy,
  FolderPlus,
  FileText,
  ExternalLink,
  Trash2,
  History as HistoryIcon,
  ArrowLeft,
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
  TabBar,
  Alert,
  EmptyState,
} from '../components/primitives';
import { ExecuteButton } from '../components/Execution';

const DEMO_TREE_OUTPUT = `ProjectRoot/
├── 📁 src/
│   ├── 📁 components/
│   │   ├── 📄 Dashboard.jsx
│   │   ├── 📄 FilesList.jsx
│   │   ├── 📄 FileTools.jsx
│   │   └── 📄 Sidebar.jsx
│   ├── 📁 theme/
│   │   ├── 📄 tokens.js
│   │   └── 📄 index.js
│   └── 📄 App.js
├── 📁 public/
│   ├── 📄 index.html
│   └── 📄 electron.js
├── 📁 scripts/
│   └── 📄 dev.js
├── 📄 package.json
└── 📄 README.md`;

function FileTools() {
  const navigate = useNavigate();
  const { addProcess, removeProcess, addNotification } = useApp();
  const terminal = useTerminalOutput({ maxLines: 2000 });

  // Tab state: 'tree' | 'copy' | 'create'
  const [activeTab, setActiveTab] = useState('tree');

  // Execution state
  const [isRunning, setIsRunning] = useState(false);
  const [currentTool, setCurrentTool] = useState(null);
  const [processId, setProcessId] = useState(null);
  const outputListenerRef = useRef(null);
  const errorListenerRef = useRef(null);
  const exitListenerRef = useRef(null);
  const executionContextRef = useRef(null);

  // Tab 1: Tree Generator config
  const [treeConfig, setTreeConfig] = useState({
    inputFolder: '',
    outputPath: '',
    outputFileName: '',
    depth: 5,
    includeFiles: true,
    includeHidden: false,
  });
  const [treeResultText, setTreeResultText] = useState('');

  // Tab 2: File Copy config
  const [copyConfig, setCopyConfig] = useState({
    listFile: '',
    sourceFolder: '',
    targetFolder: '',
  });

  // Tab 3: Folder Create config
  const [folderConfig, setFolderConfig] = useState({
    singlePath: '',
    batchPaths: '',
    autoOpen: true,
  });

  // Cleanup listeners on unmount
  useEffect(() => {
    return () => {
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

  const handleSelectFolder = async (setter, field) => {
    try {
      if (!window.electronAPI?.selectDirectory) {
        setter((prev) => ({ ...prev, [field]: 'D:\\Projects\\Sample' }));
        addNotification({
          type: 'info',
          message: '示範模式：已設定模擬目錄',
        });
        return;
      }
      const result = await window.electronAPI.selectDirectory();
      if (result) {
        setter((prev) => ({ ...prev, [field]: result }));
      }
    } catch (error) {
      addNotification({
        type: 'error',
        message: '無法開啟資料夾選擇器',
      });
    }
  };

  const handleSelectFile = async (setter, field) => {
    try {
      if (!window.electronAPI?.selectFile) {
        setter((prev) => ({ ...prev, [field]: 'D:\\Projects\\file_list.txt' }));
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
        setter((prev) => ({ ...prev, [field]: result }));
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
          const content = data.data || data.content || '';
          terminal.appendOutput(content);
          if (activeTab === 'tree') {
            setTreeResultText((prev) => (prev ? `${prev}\n${content}` : content));
          }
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
          setCurrentTool(null);
          removeProcess(newProcessId);
          setProcessId(null);

          try {
            if (window.electronAPI?.addHistory) {
              await window.electronAPI.addHistory({
                tool: ctx.toolName || 'file-tools',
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
              message: `${ctx.toolTitle || '任務'} 執行完成`,
            });
          } else {
            terminal.appendError(`執行失敗 (exit code: ${data.exitCode})`);
            addNotification({
              type: 'error',
              message: `${ctx.toolTitle || '任務'} 執行失敗 (exit code: ${data.exitCode})`,
            });
          }
        }
      });
    },
    [terminal, removeProcess, addNotification, activeTab]
  );

  // Generic execute function
  const executeCommand = useCallback(
    async (tool, args, toolTitle, toolId) => {
      setIsRunning(true);
      setCurrentTool(toolId);
      terminal.clear();
      terminal.appendInfo(`開始執行 ${toolTitle}...`);
      terminal.appendInfo('---');

      const startTime = Date.now();
      const newProcessId = startTime.toString();
      const process = {
        id: newProcessId,
        tool: toolId,
        status: 'running',
        startTime,
      };

      executionContextRef.current = { toolTitle, toolName: toolId, startTime, args };
      addProcess(process);
      setProcessId(newProcessId);

      try {
        if (!window.electronAPI?.executePython) {
          terminal.appendInfo('示範模式：模擬執行中...');
          await new Promise((resolve) => setTimeout(resolve, 800));

          if (toolId === 'tree') {
            setTreeResultText(DEMO_TREE_OUTPUT);
            terminal.appendOutput(DEMO_TREE_OUTPUT);
          } else if (toolId === 'copy') {
            terminal.appendOutput('[COPY] 正在複製清單中的檔案至目標資料夾...');
            terminal.appendOutput('[OK] 檔案已複製完成: 12 個檔案已成功傳輸');
          } else {
            terminal.appendOutput('[MKDIR] 正在建立指定目錄結構...');
            terminal.appendOutput('[OK] 目錄已建立完成');
          }

          terminal.appendInfo('---');
          terminal.appendInfo('執行完成 (示範模式)');
          setIsRunning(false);
          setCurrentTool(null);
          removeProcess(newProcessId);
          addNotification({
            type: 'success',
            message: `${toolTitle} 執行完成 (示範模式)`,
          });
          return;
        }

        const result = await window.electronAPI.executePython(tool, args);

        if (!result.success) {
          throw new Error(result.error || 'Execution failed');
        }

        const realProcessId = result.processId;
        setProcessId(realProcessId);
        setupListeners(realProcessId, newProcessId);
      } catch (error) {
        setIsRunning(false);
        setCurrentTool(null);
        removeProcess(newProcessId);
        setProcessId(null);
        terminal.appendError(`執行錯誤: ${error.message}`);
        addNotification({
          type: 'error',
          message: `${toolTitle} 執行失敗: ${error.message}`,
        });
      }
    },
    [addProcess, removeProcess, addNotification, terminal, setupListeners]
  );

  // Tab 1: Tree Generator
  const handleTreeExecute = useCallback(async () => {
    if (!treeConfig.inputFolder) {
      addNotification({
        type: 'warning',
        message: '請選擇來源資料夾',
      });
      return;
    }

    const args = [treeConfig.inputFolder];
    if (treeConfig.outputPath || treeConfig.outputFileName) {
      let outputFile = '';
      if (treeConfig.outputPath && treeConfig.outputFileName) {
        outputFile = `${treeConfig.outputPath}\\${treeConfig.outputFileName}`;
      } else if (treeConfig.outputPath) {
        outputFile = treeConfig.outputPath;
      } else {
        outputFile = treeConfig.outputFileName;
      }
      if (outputFile) {
        args.push(outputFile);
      }
    }

    terminal.appendInfo(`來源資料夾: ${treeConfig.inputFolder}`);
    terminal.appendInfo(`深度上限: ${treeConfig.depth}`);
    if (args.length > 1) {
      terminal.appendInfo(`輸出檔案: ${args[1]}`);
    }

    await executeCommand('ellen-tree-generator', args, '樹狀結構產生器', 'tree');
  }, [treeConfig, addNotification, terminal, executeCommand]);

  // Tab 2: File Copy
  const handleCopyExecute = useCallback(async () => {
    if (!copyConfig.listFile || !copyConfig.sourceFolder || !copyConfig.targetFolder) {
      addNotification({
        type: 'warning',
        message: '請填寫所有必要欄位',
      });
      return;
    }

    const args = [copyConfig.listFile, copyConfig.sourceFolder, copyConfig.targetFolder];

    terminal.appendInfo(`清單檔案: ${copyConfig.listFile}`);
    terminal.appendInfo(`來源目錄: ${copyConfig.sourceFolder}`);
    terminal.appendInfo(`目標目錄: ${copyConfig.targetFolder}`);

    await executeCommand('ellen-file-copy', args, '檔案複製', 'copy');
  }, [copyConfig, addNotification, terminal, executeCommand]);

  // Tab 3: Folder Create - Single
  const handleFolderCreateSingle = useCallback(async () => {
    if (!folderConfig.singlePath) {
      addNotification({
        type: 'warning',
        message: '請輸入資料夾路徑',
      });
      return;
    }

    const args = [folderConfig.singlePath];
    if (!folderConfig.autoOpen) {
      args.push('--no-open');
    }

    terminal.appendInfo(`建立資料夾: ${folderConfig.singlePath}`);
    await executeCommand('ellen-folder-create', args, '資料夾建立', 'create-single');
  }, [folderConfig, addNotification, terminal, executeCommand]);

  // Tab 3: Folder Create - Batch
  const handleFolderCreateBatch = useCallback(async () => {
    if (!folderConfig.batchPaths.trim()) {
      addNotification({
        type: 'warning',
        message: '請輸入資料夾路徑（每行一個）',
      });
      return;
    }

    const paths = folderConfig.batchPaths
      .split('\n')
      .map((p) => p.trim())
      .filter((p) => p.length > 0);

    if (paths.length === 0) {
      addNotification({
        type: 'warning',
        message: '沒有有效的路徑',
      });
      return;
    }

    const args = [...paths];
    if (!folderConfig.autoOpen) {
      args.push('--no-open');
    }

    terminal.appendInfo(`批次建立 ${paths.length} 個資料夾...`);
    await executeCommand('ellen-folder-create', args, '批次建立資料夾', 'create-batch');
  }, [folderConfig, addNotification, terminal, executeCommand]);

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
              tool: ctx.toolName || 'file-tools',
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
        setCurrentTool(null);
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

  const handleCopyTree = useCallback(() => {
    const text = treeResultText || DEMO_TREE_OUTPUT;
    navigator.clipboard.writeText(text);
    addNotification({
      type: 'success',
      message: '樹狀結構已複製到剪貼簿',
    });
  }, [treeResultText, addNotification]);

  const handleClear = useCallback(() => {
    terminal.clear();
  }, [terminal]);

  // 批次資料夾行數計算
  const parsedBatchPaths = useMemo(() => {
    return folderConfig.batchPaths
      .split('\n')
      .map((p) => p.trim())
      .filter((p) => p.length > 0);
  }, [folderConfig.batchPaths]);

  return (
    <Box sx={{ pb: 4 }}>
      {/* 1. PageHeader */}
      <PageHeader
        title="檔案管理工具"
        subtitle="樹狀結構產生器、檔案複製、資料夾建立 — 三合一工具集。"
        live={isRunning}
        liveText={isRunning ? '執行中...' : '閒置中'}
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
                color: TOOL_ACCENT['file-tools'] || 'info.main',
              }}
            >
              v{packageJson.version}
            </Box>
            <Typography sx={{ fontSize: '11.5px', color: 'text.tertiary' }}>
              工具模組 · ellen-file-tools
            </Typography>
          </Box>
        }
      />

      {/* 2. 頁面級 TabBar (Task 7.1) */}
      <TabBar
        tabs={[
          { value: 'tree', label: '樹狀結構', icon: <FolderTree size={15} /> },
          { value: 'copy', label: '檔案複製', icon: <Copy size={15} /> },
          { value: 'create', label: '建立資料夾', icon: <FolderPlus size={15} /> },
        ]}
        value={activeTab}
        onChange={setActiveTab}
      />

      {/* 3. 分頁內容區: 三分頁皆為 flow-grid 雙欄結構 (Task 7.2) */}

      {/* Tab 1: 樹狀結構產生器 */}
      <Box sx={{ display: activeTab === 'tree' ? 'block' : 'none' }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', lg: '360px 1fr' },
            gap: 2,
            mb: 3,
            alignItems: 'start',
          }}
        >
          {/* 左欄: 設定 Panel */}
          <Panel>
            <PanelHead title="產生設定" subtitle="產生資料夾結構的文字樹狀表示" />
            <PanelBody sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Field
                id="field-tree-input-folder"
                label="來源資料夾"
                required
                value={treeConfig.inputFolder}
                onChange={(e) =>
                  setTreeConfig((prev) => ({ ...prev, inputFolder: e.target.value }))
                }
                placeholder="選擇要掃描的目錄路徑..."
                startIcon={<Folder size={14} />}
                onBrowse={() => handleSelectFolder(setTreeConfig, 'inputFolder')}
                browseText="瀏覽..."
                endIcon={
                  treeConfig.inputFolder ? (
                    <Tooltip title="開啟此資料夾">
                      <IconButton
                        size="small"
                        onClick={() => handleOpenFolder(treeConfig.inputFolder)}
                        sx={{ p: 0.25 }}
                      >
                        <ExternalLink size={13} />
                      </IconButton>
                    </Tooltip>
                  ) : null
                }
              />

              {/* Task 7.3: 樹狀深度改用 .slider */}
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Typography
                    sx={{
                      fontSize: 'max(11px, calc(12px * var(--font-scale, 1)))',
                      fontWeight: 500,
                      color: 'text.secondary',
                    }}
                  >
                    深度上限
                  </Typography>
                  <Typography
                    sx={{
                      fontSize: '11.5px',
                      fontFamily: 'var(--font-mono, monospace)',
                      color: 'primary.main',
                      fontWeight: 600,
                    }}
                  >
                    {treeConfig.depth} 層
                  </Typography>
                </Box>
                <Slider
                  value={treeConfig.depth}
                  min={1}
                  max={10}
                  step={1}
                  onChange={(_, val) => setTreeConfig((prev) => ({ ...prev, depth: val }))}
                  sx={{
                    color: 'primary.main',
                    height: 4,
                    '& .MuiSlider-thumb': {
                      width: 14,
                      height: 14,
                      backgroundColor: 'primary.main',
                      border: '2px solid',
                      borderColor: 'background.paper',
                      boxShadow: 'none',
                      '&:hover, &.Mui-focusVisible': {
                        boxShadow: (t) =>
                          t.palette.mode === 'light'
                            ? '0 0 0 4px rgba(0, 82, 255, 0.16)'
                            : '0 0 0 4px rgba(94, 106, 210, 0.25)',
                      },
                    },
                    '& .MuiSlider-track': {
                      border: 'none',
                      backgroundColor: 'primary.main',
                    },
                    '& .MuiSlider-rail': {
                      opacity: 1,
                      backgroundColor: (t) =>
                        t.palette.mode === 'light'
                          ? 'rgba(0,0,0,0.08)'
                          : 'rgba(255,255,255,0.1)',
                    },
                  }}
                />
                <Box
                  sx={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '10.5px',
                    color: 'text.tertiary',
                    fontFamily: 'var(--font-mono, monospace)',
                  }}
                >
                  <span>1 層</span>
                  <span>5 層</span>
                  <span>10 層</span>
                </Box>
              </Box>

              <Field
                id="field-tree-output-path"
                label="輸出資料夾路徑 (選填)"
                value={treeConfig.outputPath}
                onChange={(e) =>
                  setTreeConfig((prev) => ({ ...prev, outputPath: e.target.value }))
                }
                placeholder="留空則輸出至來源目錄..."
                startIcon={<Folder size={14} />}
                onBrowse={() => handleSelectFolder(setTreeConfig, 'outputPath')}
                browseText="瀏覽..."
                endIcon={
                  treeConfig.outputPath ? (
                    <Tooltip title="開啟此資料夾">
                      <IconButton
                        size="small"
                        onClick={() => handleOpenFolder(treeConfig.outputPath)}
                        sx={{ p: 0.25 }}
                      >
                        <ExternalLink size={13} />
                      </IconButton>
                    </Tooltip>
                  ) : null
                }
              />

              <Field
                id="field-tree-output-filename"
                label="輸出檔案名稱 (選填)"
                value={treeConfig.outputFileName}
                onChange={(e) =>
                  setTreeConfig((prev) => ({ ...prev, outputFileName: e.target.value }))
                }
                placeholder="留空則自動生成 (tree_structure_日期)"
                startIcon={<FileText size={14} />}
                helperText="不需輸入副檔名，會自動儲存為 .txt"
              />

              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, pt: 0.5 }}>
                <Typography
                  sx={{
                    fontSize: 'max(11px, calc(12px * var(--font-scale, 1)))',
                    fontWeight: 500,
                    color: 'text.secondary',
                  }}
                >
                  包含選項
                </Typography>
                <CheckRow
                  label="包含檔案項目"
                  description="在樹狀圖中列出子檔案名稱"
                  checked={treeConfig.includeFiles}
                  onChange={(checked) =>
                    setTreeConfig((prev) => ({ ...prev, includeFiles: checked }))
                  }
                />
                <CheckRow
                  label="包含隱藏項目"
                  description="包含以 . 開頭的目錄或檔案"
                  checked={treeConfig.includeHidden}
                  onChange={(checked) =>
                    setTreeConfig((prev) => ({ ...prev, includeHidden: checked }))
                  }
                />
              </Box>

              <Box sx={{ pt: 1 }}>
                <ExecuteButton
                  status={isRunning && currentTool === 'tree' ? 'running' : 'idle'}
                  onClick={handleTreeExecute}
                  onCancel={handleCancel}
                  disabled={!treeConfig.inputFolder && !isRunning}
                  label="產生樹狀結構"
                  cancelLabel="取消產生"
                  height={36}
                  fullWidth
                />
              </Box>
            </PanelBody>
          </Panel>

          {/* 右欄: 預覽 Panel */}
          <Panel sx={{ display: 'flex', flexDirection: 'column', minHeight: 460 }}>
            <PanelHead
              title="樹狀結構預覽"
              subtitle={
                treeResultText
                  ? '純文字結構樹 (使用 ├── 連線符)'
                  : '產生完成後將在此即時預覽文字樹'
              }
              actions={
                <Box sx={{ display: 'flex', gap: 1 }}>
                  <Tooltip title="複製樹狀文字">
                    <span>
                      <IconButton
                        size="small"
                        onClick={handleCopyTree}
                        disabled={!treeResultText}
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
                </Box>
              }
            />
            <PanelBody sx={{ p: 2, flex: 1, overflowY: 'auto' }}>
              {treeResultText ? (
                <Box
                  component="pre"
                  sx={{
                    m: 0,
                    p: 2,
                    borderRadius: '8px',
                    backgroundColor: (t) =>
                      t.palette.mode === 'light' ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.03)',
                    border: '1px solid',
                    borderColor: 'divider',
                    fontFamily: 'var(--font-mono, monospace)',
                    fontSize: 'calc(12px * var(--font-scale, 1))',
                    lineHeight: 1.6,
                    color: 'text.primary',
                    overflowX: 'auto',
                    whiteSpace: 'pre',
                  }}
                >
                  {treeResultText}
                </Box>
              ) : (
                <EmptyState
                  icon={<FolderTree size={28} />}
                  title="尚未產生樹狀結構"
                  description="在左側設定「來源資料夾」後，點擊「產生樹狀結構」以預覽階層關係。"
                  compact
                  sx={{ py: 8 }}
                />
              )}
            </PanelBody>
          </Panel>
        </Box>
      </Box>

      {/* Tab 2: 檔案複製 */}
      <Box sx={{ display: activeTab === 'copy' ? 'block' : 'none' }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', lg: '360px 1fr' },
            gap: 2,
            mb: 3,
            alignItems: 'start',
          }}
        >
          {/* 左欄: 設定 Panel */}
          <Panel>
            <PanelHead title="複製設定" subtitle="依清單進行本機或 UNC 檔案複製" />
            <PanelBody sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Field
                id="field-copy-list-file"
                label="檔案清單 (.txt)"
                required
                value={copyConfig.listFile}
                onChange={(e) =>
                  setCopyConfig((prev) => ({ ...prev, listFile: e.target.value }))
                }
                placeholder="選擇包含檔案相對路徑的文字檔..."
                startIcon={<FileText size={14} />}
                onBrowse={() => handleSelectFile(setCopyConfig, 'listFile')}
                browseText="瀏覽..."
              />

              <Field
                id="field-copy-source-folder"
                label="來源資料夾"
                required
                value={copyConfig.sourceFolder}
                onChange={(e) =>
                  setCopyConfig((prev) => ({ ...prev, sourceFolder: e.target.value }))
                }
                placeholder="選擇來源根目錄..."
                startIcon={<Folder size={14} />}
                onBrowse={() => handleSelectFolder(setCopyConfig, 'sourceFolder')}
                browseText="瀏覽..."
                endIcon={
                  copyConfig.sourceFolder ? (
                    <Tooltip title="開啟此資料夾">
                      <IconButton
                        size="small"
                        onClick={() => handleOpenFolder(copyConfig.sourceFolder)}
                        sx={{ p: 0.25 }}
                      >
                        <ExternalLink size={13} />
                      </IconButton>
                    </Tooltip>
                  ) : null
                }
              />

              <Field
                id="field-copy-target-folder"
                label="目標資料夾"
                required
                value={copyConfig.targetFolder}
                onChange={(e) =>
                  setCopyConfig((prev) => ({ ...prev, targetFolder: e.target.value }))
                }
                placeholder="選擇目標目錄或 \\server\share\..."
                startIcon={<Folder size={14} />}
                onBrowse={() => handleSelectFolder(setCopyConfig, 'targetFolder')}
                browseText="瀏覽..."
                endIcon={
                  copyConfig.targetFolder ? (
                    <Tooltip title="開啟此資料夾">
                      <IconButton
                        size="small"
                        onClick={() => handleOpenFolder(copyConfig.targetFolder)}
                        sx={{ p: 0.25 }}
                      >
                        <ExternalLink size={13} />
                      </IconButton>
                    </Tooltip>
                  ) : null
                }
              />

              <Alert severity="info">
                檔案清單中的每一行是相對路徑，系統會依結構複製到目標資料夾。
              </Alert>

              <Box sx={{ pt: 1 }}>
                <ExecuteButton
                  status={isRunning && currentTool === 'copy' ? 'running' : 'idle'}
                  onClick={handleCopyExecute}
                  onCancel={handleCancel}
                  disabled={
                    (!copyConfig.listFile ||
                      !copyConfig.sourceFolder ||
                      !copyConfig.targetFolder) &&
                    !isRunning
                  }
                  label="開始檔案複製"
                  cancelLabel="取消複製"
                  height={36}
                  fullWidth
                />
              </Box>
            </PanelBody>
          </Panel>

          {/* 右欄: 複製任務提示 Panel */}
          <Panel sx={{ display: 'flex', flexDirection: 'column', minHeight: 460 }}>
            <PanelHead title="複製狀態說明" subtitle="執行進度與參數檢查" />
            <PanelBody sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Box
                sx={{
                  p: 2,
                  borderRadius: '8px',
                  backgroundColor: (t) =>
                    t.palette.mode === 'light' ? 'rgba(0,0,0,0.02)' : 'rgba(255,255,255,0.03)',
                  border: '1px solid',
                  borderColor: 'divider',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 1.5,
                }}
              >
                <Typography sx={{ fontSize: '13px', fontWeight: 600, color: 'text.primary' }}>
                  傳輸規則須知
                </Typography>
                <Typography sx={{ fontSize: '12px', color: 'text.secondary', lineHeight: 1.6 }}>
                  1. 支援本機磁碟與網路共用資料夾（UNC 路徑，如 <code>\\fileserver\share</code>）。
                  <br />
                  2. 目標資料夾若不存在，系統會依相對路徑層級自動建立所需子目錄。
                  <br />
                  3. 執行詳細日誌與檔案寫入狀態請見下方終端輸出。
                </Typography>
              </Box>

              <EmptyState
                icon={<Copy size={28} />}
                title={isRunning ? '正在複製檔案中...' : '尚未啟動複製作業'}
                description={
                  isRunning
                    ? '請觀察下方終端機記錄即時傳輸進度。'
                    : '在左側填入檔案清單、來源與目標目錄後，點擊「開始檔案複製」。'
                }
                compact
                sx={{ py: 4 }}
              />
            </PanelBody>
          </Panel>
        </Box>
      </Box>

      {/* Tab 3: 資料夾建立 */}
      <Box sx={{ display: activeTab === 'create' ? 'block' : 'none' }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', lg: '360px 1fr' },
            gap: 2,
            mb: 3,
            alignItems: 'start',
          }}
        >
          {/* 左欄: 建立設定 Panel */}
          <Panel>
            <PanelHead title="建立設定" subtitle="單一路徑或多行批次建立目錄" />
            <PanelBody sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
              {/* 單一路徑建立 */}
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                <Typography sx={{ fontSize: '12.5px', fontWeight: 600, color: 'text.primary' }}>
                  單一路徑建立
                </Typography>
                <Field
                  id="field-folder-single-path"
                  label="資料夾路徑"
                  value={folderConfig.singlePath}
                  onChange={(e) =>
                    setFolderConfig((prev) => ({ ...prev, singlePath: e.target.value }))
                  }
                  placeholder="輸入要建立的單一目錄完整路徑..."
                  startIcon={<Folder size={14} />}
                  onBrowse={() => handleSelectFolder(setFolderConfig, 'singlePath')}
                  browseText="選擇..."
                />
                <ExecuteButton
                  status={isRunning && currentTool === 'create-single' ? 'running' : 'idle'}
                  onClick={handleFolderCreateSingle}
                  onCancel={handleCancel}
                  disabled={!folderConfig.singlePath && !isRunning}
                  label="建立單一資料夾"
                  cancelLabel="取消建立"
                  height={32}
                  fullWidth
                />
              </Box>

              <Box sx={{ borderBottom: '1px solid', borderColor: 'divider' }} />

              {/* Task 7.4: 批次路徑改用 .textarea (mono 12.5px) */}
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                <Typography sx={{ fontSize: '12.5px', fontWeight: 600, color: 'text.primary' }}>
                  批次建立目錄
                </Typography>
                <Field
                  id="field-folder-batch-paths"
                  label={`資料夾清單 · 每行一個 (${parsedBatchPaths.length} 個目錄)`}
                  multiline
                  rows={6}
                  mono
                  value={folderConfig.batchPaths}
                  onChange={(e) =>
                    setFolderConfig((prev) => ({ ...prev, batchPaths: e.target.value }))
                  }
                  placeholder={'D:\\Project\\docs\nD:\\Project\\src\nD:\\Project\\dist'}
                  helperText="支援絕對路徑或相對路徑，每行一個"
                />

                <CheckRow
                  label="建立完成後自動開啟資料夾"
                  checked={folderConfig.autoOpen}
                  onChange={(checked) =>
                    setFolderConfig((prev) => ({ ...prev, autoOpen: checked }))
                  }
                />

                <ExecuteButton
                  status={isRunning && currentTool === 'create-batch' ? 'running' : 'idle'}
                  onClick={handleFolderCreateBatch}
                  onCancel={handleCancel}
                  disabled={!folderConfig.batchPaths.trim() && !isRunning}
                  label={
                    parsedBatchPaths.length > 0
                      ? `批次建立 (${parsedBatchPaths.length} 個資料夾)`
                      : '批次建立'
                  }
                  cancelLabel="取消批次建立"
                  height={36}
                  fullWidth
                />
              </Box>
            </PanelBody>
          </Panel>

          {/* 右欄: 批次建立預覽 Panel */}
          <Panel sx={{ display: 'flex', flexDirection: 'column', minHeight: 460 }}>
            <PanelHead
              title="待建立清單預覽"
              subtitle={`共 ${parsedBatchPaths.length} 個待建立目錄項目`}
            />
            <PanelBody sx={{ p: 2, flex: 1, overflowY: 'auto', maxHeight: 420 }}>
              {parsedBatchPaths.length > 0 ? (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  {parsedBatchPaths.map((p, idx) => (
                    <Box
                      key={`${p}-${idx}`}
                      sx={{
                        p: 1.25,
                        borderRadius: '6px',
                        backgroundColor: (t) =>
                          t.palette.mode === 'light'
                            ? 'rgba(0,0,0,0.02)'
                            : 'rgba(255,255,255,0.03)',
                        border: '1px solid',
                        borderColor: 'divider',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1.25,
                      }}
                    >
                      <Box
                        sx={{
                          fontSize: '11px',
                          fontFamily: 'var(--font-mono, monospace)',
                          color: 'text.tertiary',
                          minWidth: 24,
                        }}
                      >
                        {String(idx + 1).padStart(2, '0')}
                      </Box>
                      <Folder size={14} style={{ color: 'var(--text-tertiary)', flexShrink: 0 }} />
                      <Typography
                        sx={{
                          fontSize: 'calc(12px * var(--font-scale, 1))',
                          fontFamily: 'var(--font-mono, monospace)',
                          color: 'text.primary',
                          wordBreak: 'break-all',
                        }}
                      >
                        {p}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              ) : (
                <EmptyState
                  icon={<FolderPlus size={28} />}
                  title="尚未輸入建立清單"
                  description="在左側「批次建立目錄」欄位輸入或貼上要建立的資料夾路徑，此處將即時解析並預覽。"
                  compact
                  sx={{ py: 8 }}
                />
              )}
            </PanelBody>
          </Panel>
        </Box>
      </Box>

      {/* 4. 底部 TerminalOutput Panel (共用且分頁切換時不斷線) */}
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

export default FileTools;
