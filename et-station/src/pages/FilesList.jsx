import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Typography,
  IconButton,
  Tooltip,
} from '@mui/material';
import {
  Folder,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Filter,
  Search,
  Copy,
  Download,
  Trash2,
  History as HistoryIcon,
  ArrowLeft,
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
  PanelFoot,
  Field,
  CheckRow,
  SegControl,
  ExtPill,
  Alert,
  EmptyState,
  ProgressBar,
} from '../components/primitives';
import { ExecuteButton } from '../components/Execution';

// Python 工具僅支援 xlsx 格式輸出
const OUTPUT_FORMAT = 'xlsx';

const DOC_EXTS = ['pdf', 'docx', 'doc', 'xlsx', 'xls', 'csv', 'pptx', 'ppt', 'txt', 'md'];
const MEDIA_EXTS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico'];
const ARCHIVE_EXTS = ['zip', 'rar', '7z', 'tar', 'gz'];

const DEMO_FILES = [
  { name: 'requirements.pdf', size: '1.2 MB', ext: 'pdf', modified: '2026-05-25 14:22' },
  { name: 'release-notes-v1.0.0.md', size: '8.4 KB', ext: 'md', modified: '2026-05-25 09:14' },
  { name: 'budget-Q2.xlsx', size: '342 KB', ext: 'xlsx', modified: '2026-05-24 17:48' },
  { name: 'launch-deck.pptx', size: '12.6 MB', ext: 'pptx', modified: '2026-05-24 11:05' },
  { name: 'product-shot-hero.png', size: '4.8 MB', ext: 'png', modified: '2026-05-23 16:31' },
  { name: 'meeting-notes-0521.docx', size: '88 KB', ext: 'docx', modified: '2026-05-21 10:02' },
  { name: 'archive-old.zip', size: '128 MB', ext: 'zip', modified: '2026-05-20 22:18' },
  { name: 'icon-set-export.zip', size: '32 MB', ext: 'zip', modified: '2026-05-20 09:44' },
  { name: 'screenshot-2026-05-19.png', size: '2.1 MB', ext: 'png', modified: '2026-05-19 15:09' },
  { name: 'invoice-may.pdf', size: '210 KB', ext: 'pdf', modified: '2026-05-18 13:27' },
  { name: 'design-tokens.json', size: '4 KB', ext: 'json', modified: '2026-05-17 11:11' },
  { name: 'team-photo.jpg', size: '6.8 MB', ext: 'jpg', modified: '2026-05-16 18:43' },
];

function FilesList() {
  const navigate = useNavigate();
  const { addProcess, removeProcess, addNotification } = useApp();
  const terminal = useTerminalOutput({ maxLines: 2000 });

  // Form state
  const [config, setConfig] = useState({
    sourcePath: '',
    outputPath: '',
    outputFileName: '', // 自訂輸出檔案名稱（不含副檔名）
    recursive: true,
    includeHidden: false,
  });

  // 檔案已存在警告
  const [fileExistsWarning, setFileExistsWarning] = useState('');

  // Execution state
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [processId, setProcessId] = useState(null);
  const outputListenerRef = useRef(null);
  const errorListenerRef = useRef(null);
  const exitListenerRef = useRef(null);
  const startTimeRef = useRef(null);

  // Results state
  const [results, setResults] = useState([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  // Load default parameters from tool-parameters (參數維護 → 區塊 4)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (!window.electronAPI?.loadConfig) {
          return;
        }
        const params = await window.electronAPI.loadConfig('tool-parameters');
        const fl = params?.otherToolParams?.filesList;
        if (!cancelled && fl) {
          setConfig((prev) => ({
            ...prev,
            sourcePath: prev.sourcePath || (fl.defaultSourcePath || '').trim(),
            outputPath: prev.outputPath || (fl.defaultOutputPath || '').trim(),
            recursive: typeof fl.defaultRecursive === 'boolean' ? fl.defaultRecursive : prev.recursive,
          }));
        }
      } catch (err) {
        console.warn('Failed to load filesList defaults from tool-parameters:', err.message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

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

  const handleConfigChange = (field) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    setConfig((prev) => ({ ...prev, [field]: value }));

    if (field === 'outputFileName' || field === 'outputPath') {
      setFileExistsWarning('');
    }
  };

  const handleSelectFolder = async (field) => {
    try {
      if (!window.electronAPI?.selectDirectory) {
        const mockPath = field === 'sourcePath' ? 'D:\\Projects\\Sample' : 'D:\\Projects\\Sample\\Output';
        setConfig((prev) => ({ ...prev, [field]: mockPath }));
        addNotification({
          type: 'info',
          message: '示範模式：已設定模擬路徑',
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

  const handleExecute = useCallback(async () => {
    if (!config.sourcePath) {
      addNotification({
        type: 'warning',
        message: '請選擇來源資料夾',
      });
      return;
    }

    setFileExistsWarning('');

    if (config.outputPath && config.outputFileName && window.electronAPI?.checkFileExists) {
      const fullPath = `${config.outputPath}\\${config.outputFileName}.xlsx`;
      try {
        const exists = await window.electronAPI.checkFileExists(fullPath);
        if (exists) {
          setFileExistsWarning(`檔案已存在: ${config.outputFileName}.xlsx，請更換檔案名稱`);
          addNotification({
            type: 'error',
            message: '檔案已存在，請更換檔案名稱',
          });
          return;
        }
      } catch (err) {
        console.warn('檔案檢查失敗:', err);
      }
    }

    setIsRunning(true);
    setProgress(10);
    startTimeRef.current = Date.now();
    terminal.clear();
    terminal.appendInfo(`開始執行 檔案清單產生器 (Files List Generator)...`);
    terminal.appendInfo(`來源路徑: ${config.sourcePath}`);
    if (config.outputFileName) {
      terminal.appendInfo(`輸出檔案: ${config.outputFileName}.xlsx`);
    }
    terminal.appendInfo(`輸出格式: ${OUTPUT_FORMAT}`);
    terminal.appendInfo('---');

    const newProcessId = Date.now().toString();
    const process = {
      id: newProcessId,
      tool: 'files-list',
      status: 'running',
      startTime: Date.now(),
    };

    addProcess(process);
    setProcessId(newProcessId);

    try {
      if (!window.electronAPI?.executePython) {
        terminal.appendInfo('示範模式：模擬檔案掃描中...');
        await simulatePythonExecution(terminal, setResults, setProgress);
        setIsRunning(false);
        setProgress(100);
        removeProcess(newProcessId);
        terminal.appendInfo('---');
        terminal.appendInfo('執行完成 (示範模式)');
        addNotification({
          type: 'success',
          message: '掃描完成 (示範模式)',
        });
        return;
      }

      const pythonArgs = {
        input: config.sourcePath,
      };
      if (config.outputPath) {
        if (config.outputFileName) {
          pythonArgs.output = `${config.outputPath}\\${config.outputFileName}.xlsx`;
        } else {
          pythonArgs.output = config.outputPath;
        }
      }

      const result = await window.electronAPI.executePython('ellen-files-list', pythonArgs);

      if (!result.success) {
        throw new Error(result.error || 'Execution failed');
      }

      const realProcessId = result.processId;
      setProcessId(realProcessId);

      outputListenerRef.current = window.electronAPI.onPythonOutput((data) => {
        if (data.processId === realProcessId) {
          const raw = data.data || data.content || '';
          terminal.appendOutput(raw);
          setProgress((p) => Math.min(95, p + 5));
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
          const duration = endTime - (startTimeRef.current || endTime);
          const status = data.exitCode === 0 ? 'success' : 'error';

          setIsRunning(false);
          setProgress(100);
          removeProcess(newProcessId);
          setProcessId(null);

          try {
            if (window.electronAPI?.addHistory) {
              await window.electronAPI.addHistory({
                tool: 'files-list',
                status,
                duration,
                args: [config.sourcePath],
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
              message: '檔案掃描完成',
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
    } catch (error) {
      setIsRunning(false);
      setProgress(0);
      removeProcess(newProcessId);
      setProcessId(null);
      terminal.appendError(`執行錯誤: ${error.message}`);
      addNotification({
        type: 'error',
        message: `執行失敗: ${error.message}`,
      });
    }
  }, [config, addProcess, removeProcess, addNotification, terminal]);

  const handleCancel = useCallback(async () => {
    if (processId) {
      try {
        if (window.electronAPI?.cancelPython) {
          await window.electronAPI.cancelPython(processId);
        }

        const endTime = Date.now();
        const duration = endTime - (startTimeRef.current || endTime);

        try {
          if (window.electronAPI?.addHistory) {
            await window.electronAPI.addHistory({
              tool: 'files-list',
              status: 'cancelled',
              duration,
              args: [config.sourcePath],
              output: '使用者取消執行',
            });
          }
        } catch (err) {
          console.error('Failed to add history:', err);
        }

        setIsRunning(false);
        setProgress(0);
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
  }, [processId, removeProcess, addNotification, terminal, config.sourcePath]);

  const handleCopyLog = useCallback(() => {
    const text = terminal.getRawText();
    navigator.clipboard.writeText(text);
    addNotification({
      type: 'success',
      message: '終端日誌已複製到剪貼簿',
    });
  }, [terminal, addNotification]);

  const handleCopyResults = useCallback(() => {
    if (results.length === 0) {
      addNotification({
        type: 'warning',
        message: '沒有可複製的掃描結果',
      });
      return;
    }
    const lines = results.map((r) => `${r.name}\t${r.ext}\t${r.size}\t${r.modified}`);
    navigator.clipboard.writeText(lines.join('\n'));
    addNotification({
      type: 'success',
      message: `已複製 ${results.length} 筆檔案資訊到剪貼簿`,
    });
  }, [results, addNotification]);

  const handleClear = useCallback(() => {
    terminal.clear();
  }, [terminal]);

  const handleExport = useCallback(async () => {
    const text = terminal.getRawText();
    if (!text) {
      addNotification({
        type: 'warning',
        message: '沒有可匯出的內容',
      });
      return;
    }

    try {
      if (window.electronAPI?.selectFile) {
        const result = await window.electronAPI.selectFile({
          filters: [
            { name: 'Text Files', extensions: ['txt'] },
            { name: 'JSON Files', extensions: ['json'] },
            { name: 'All Files', extensions: ['*'] },
          ],
        });
        if (result) {
          addNotification({
            type: 'success',
            message: `已匯出至: ${result}`,
          });
        }
      } else {
        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `files-list-${new Date().toISOString().slice(0, 10)}.txt`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        addNotification({
          type: 'success',
          message: '檔案已下載',
        });
      }
    } catch (error) {
      addNotification({
        type: 'error',
        message: `匯出失敗: ${error.message}`,
      });
    }
  }, [terminal, addNotification]);

  // 結果篩選與統計
  const filteredResults = useMemo(() => {
    return results.filter((f) => {
      const matchSearch = !search || f.name.toLowerCase().includes(search.toLowerCase());
      const ext = (f.ext || '').replace(/^\./, '').toLowerCase();

      let matchCat = true;
      if (categoryFilter === 'doc') {
        matchCat = DOC_EXTS.includes(ext);
      } else if (categoryFilter === 'media') {
        matchCat = MEDIA_EXTS.includes(ext);
      } else if (categoryFilter === 'archive') {
        matchCat = ARCHIVE_EXTS.includes(ext);
      } else if (categoryFilter === 'other') {
        matchCat =
          !DOC_EXTS.includes(ext) && !MEDIA_EXTS.includes(ext) && !ARCHIVE_EXTS.includes(ext);
      }

      return matchSearch && matchCat;
    });
  }, [results, search, categoryFilter]);

  const counts = useMemo(() => {
    let docs = 0;
    let media = 0;
    let archive = 0;
    let other = 0;

    results.forEach((f) => {
      const ext = (f.ext || '').replace(/^\./, '').toLowerCase();
      if (DOC_EXTS.includes(ext)) {
        docs++;
      } else if (MEDIA_EXTS.includes(ext)) {
        media++;
      } else if (ARCHIVE_EXTS.includes(ext)) {
        archive++;
      } else {
        other++;
      }
    });

    return { docs, media, archive, other, total: results.length };
  }, [results]);

  const expectedFileName = useMemo(() => {
    if (config.outputFileName) {
      return `${config.outputFileName}.xlsx`;
    }
    const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    return `file_inventory_${today}.xlsx`;
  }, [config.outputFileName]);

  return (
    <Box sx={{ pb: 4 }}>
      {/* 1. PageHeader */}
      <PageHeader
        title="檔案清單產生器"
        subtitle="掃描指定資料夾，列出所有檔案資訊並輸出成 Excel 報告。"
        live={isRunning}
        liveText={isRunning ? '掃描中...' : '閒置中'}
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
                color: TOOL_ACCENT['files-list'] || 'primary.main',
              }}
            >
              v{packageJson.version}
            </Box>
            <Typography sx={{ fontSize: '11.5px', color: 'text.tertiary' }}>
              工具模組 · ellen-files-list
            </Typography>
          </Box>
        }
      />

      {/* 2. flow-grid 雙欄結構: 左 360px 掃描設定 / 右 1fr 掃描結果 */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: '360px 1fr' },
          gap: 2,
          mb: 3,
          alignItems: 'start',
        }}
      >
        {/* 左欄: 掃描設定 Panel */}
        <Panel>
          <PanelHead
            title="掃描設定"
            subtitle="選擇來源、過濾條件、輸出格式"
          />
          <PanelBody sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {/* 來源資料夾 */}
            <Field
              id="field-source-path"
              label="來源資料夾"
              required
              value={config.sourcePath}
              onChange={handleConfigChange('sourcePath')}
              placeholder="選擇或輸入要掃描的目錄路徑..."
              startIcon={<Folder size={14} />}
              onBrowse={() => handleSelectFolder('sourcePath')}
              browseText="瀏覽..."
              endIcon={
                config.sourcePath ? (
                  <Tooltip title="開啟此資料夾">
                    <IconButton
                      size="small"
                      onClick={() => handleOpenFolder(config.sourcePath)}
                      sx={{ p: 0.25 }}
                    >
                      <ExternalLink size={13} />
                    </IconButton>
                  </Tooltip>
                ) : null
              }
            />

            {/* 檔名篩選 / 檔案模式 (標記功能尚未實作) */}
            <Field
              id="field-file-pattern"
              label="檔名篩選 (功能尚未實作)"
              value="*.* (所有檔案)"
              disabled
              helperText="目前預設掃描所有檔案格式，後續版本將支援副檔名條件"
              startIcon={<Filter size={14} />}
            />

            {/* 輸出資料夾路徑 */}
            <Field
              id="field-output-path"
              label="輸出資料夾路徑 (可選)"
              value={config.outputPath}
              onChange={handleConfigChange('outputPath')}
              placeholder="留空則輸出至來源目錄..."
              startIcon={<Folder size={14} />}
              onBrowse={() => handleSelectFolder('outputPath')}
              browseText="瀏覽..."
              endIcon={
                config.outputPath ? (
                  <Tooltip title="開啟此資料夾">
                    <IconButton
                      size="small"
                      onClick={() => handleOpenFolder(config.outputPath)}
                      sx={{ p: 0.25 }}
                    >
                      <ExternalLink size={13} />
                    </IconButton>
                  </Tooltip>
                ) : null
              }
            />

            {/* 輸出檔案名稱 */}
            <Field
              id="field-output-filename"
              label="輸出檔案名稱 (可選)"
              value={config.outputFileName}
              onChange={handleConfigChange('outputFileName')}
              placeholder="留空則自動生成 (file_inventory_日期時間)"
              startIcon={<FileSpreadsheet size={14} />}
              endIcon={
                <Typography
                  component="span"
                  sx={{
                    fontSize: '11px',
                    color: 'text.tertiary',
                    fontFamily: 'var(--font-mono, monospace)',
                  }}
                >
                  .xlsx
                </Typography>
              }
              error={fileExistsWarning}
              helperText={fileExistsWarning || '不需輸入副檔名，會自動附加 .xlsx'}
            />

            {/* 選項群 */}
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, pt: 0.5 }}>
              <Typography
                sx={{
                  fontSize: 'max(11px, calc(12px * var(--font-scale, 1)))',
                  fontWeight: 500,
                  color: 'text.secondary',
                }}
              >
                掃描選項
              </Typography>
              <CheckRow
                label="包含子資料夾"
                description="遞迴掃描所有層級的子目錄 (待開發中)"
                checked={config.recursive}
                disabled
              />
              <CheckRow
                label="包含隱藏檔案"
                description="掃描 . 開頭與系統隱藏檔案 (待開發中)"
                checked={config.includeHidden}
                disabled
              />
            </Box>

            {/* 輸出格式群 */}
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              <Typography
                sx={{
                  fontSize: 'max(11px, calc(12px * var(--font-scale, 1)))',
                  fontWeight: 500,
                  color: 'text.secondary',
                }}
              >
                輸出格式
              </Typography>
              <CheckRow
                label="Excel 試算表 (.xlsx)"
                description="Python 工具標準輸出格式，含完整報告統計"
                checked={true}
                disabled
              />
            </Box>

            {/* 檔案已存在警告 */}
            {fileExistsWarning && <Alert severity="error">{fileExistsWarning}</Alert>}

            {/* 主執行按鈕 (36px, 執行中轉為取消) */}
            <Box sx={{ pt: 1 }}>
              <ExecuteButton
                status={isRunning ? 'running' : 'idle'}
                onClick={handleExecute}
                onCancel={handleCancel}
                disabled={!config.sourcePath && !isRunning}
                label="開始掃描"
                cancelLabel="取消掃描"
                height={36}
                fullWidth
              />
            </Box>

            <Alert severity="info" sx={{ mt: 0.5 }}>
              輸出格式固定為 Excel (.xlsx)，若檔案已存在請更換名稱。
            </Alert>
          </PanelBody>
        </Panel>

        {/* 右欄: 掃描結果 Panel */}
        <Panel sx={{ display: 'flex', flexDirection: 'column', minHeight: 480 }}>
          <PanelHead
            title="掃描結果"
            subtitle={
              isRunning ? (
                <span>
                  掃描中... 已找到{' '}
                  <b style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>
                    {results.length}
                  </b>{' '}
                  個檔案
                </span>
              ) : results.length > 0 ? (
                <span>
                  共{' '}
                  <b style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>
                    {filteredResults.length}
                  </b>{' '}
                  個檔案 (總計 {results.length} 個)
                </span>
              ) : (
                '尚未執行掃描'
              )
            }
            actions={
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Tooltip title="複製結果清單">
                  <span>
                    <IconButton
                      size="small"
                      onClick={handleCopyResults}
                      disabled={results.length === 0}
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
                <Tooltip title="匯出日誌內容">
                  <span>
                    <IconButton
                      size="small"
                      onClick={handleExport}
                      disabled={terminal.lines.length === 0}
                      sx={{
                        border: '1px solid',
                        borderColor: 'divider',
                        borderRadius: '6px',
                      }}
                    >
                      <Download size={13} />
                    </IconButton>
                  </span>
                </Tooltip>
              </Box>
            }
          />

          {/* 執行中的 6px 漸層進度條 */}
          {isRunning && (
            <Box sx={{ px: 2, pt: 1.5, pb: 0.5 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.75 }}>
                <Typography sx={{ fontSize: '11.5px', color: 'text.secondary' }}>
                  掃描進度
                </Typography>
                <Typography
                  sx={{
                    fontSize: '11.5px',
                    fontFamily: 'var(--font-mono, monospace)',
                    color: 'text.primary',
                  }}
                >
                  {Math.round(progress)}%
                </Typography>
              </Box>
              <ProgressBar value={progress} height={6} />
            </Box>
          )}

          {/* 搜尋與分類篩選工具列 */}
          <Box
            sx={{
              p: 1.5,
              display: 'flex',
              flexWrap: 'wrap',
              gap: 1.5,
              alignItems: 'center',
              borderBottom: '1px solid',
              borderColor: 'divider',
            }}
          >
            <Box sx={{ flex: 1, minWidth: 180 }}>
              <Field
                placeholder="搜尋檔名..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                startIcon={<Search size={13} />}
                mono={false}
                sx={{
                  '& .MuiBox-root': {
                    height: 30,
                    minHeight: 30,
                  },
                }}
              />
            </Box>

            <SegControl
              size="small"
              value={categoryFilter}
              onChange={setCategoryFilter}
              options={[
                { value: 'all', label: '全部', count: counts.total },
                { value: 'doc', label: '文件', count: counts.docs },
                { value: 'media', label: '圖片', count: counts.media },
                { value: 'archive', label: '壓縮', count: counts.archive },
                { value: 'other', label: '其他', count: counts.other },
              ]}
            />
          </Box>

          {/* 結果列表 / 空狀態 */}
          <PanelBody sx={{ p: 0, flex: 1, overflowY: 'auto', maxHeight: 420 }}>
            {results.length === 0 ? (
              <EmptyState
                icon={<Inbox size={26} />}
                title={isRunning ? '掃描進行中...' : '尚未掃描'}
                description={
                  isRunning
                    ? '正在遍歷來源目錄中的檔案資訊，請稍候...'
                    : '在左側設定「來源資料夾」後，點擊「開始掃描」以列出檔案。'
                }
                compact
                sx={{ py: 6 }}
              />
            ) : filteredResults.length === 0 ? (
              <EmptyState
                icon={<Filter size={24} />}
                title="查無相符檔案"
                description="沒有符合目前搜尋關鍵字或分類篩選條件的檔案。"
                compact
                sx={{ py: 5 }}
              />
            ) : (
              <Box
                className="result-table"
                sx={{
                  display: 'grid',
                  gridTemplateColumns: '40px minmax(180px, 1fr) 75px 85px 110px',
                  fontVariantNumeric: 'tabular-nums',
                  fontSize: 'calc(12px * var(--font-scale, 1))',
                  '& > div': {
                    px: 1.25,
                    py: 1,
                    borderBottom: '1px solid',
                    borderColor: 'divider',
                    display: 'flex',
                    alignItems: 'center',
                  },
                }}
              >
                {/* 表頭 */}
                <Box
                  sx={{
                    gridColumn: '1 / -1',
                    display: 'grid !important',
                    gridTemplateColumns: '40px minmax(180px, 1fr) 75px 85px 110px',
                    p: '0 !important',
                    backgroundColor: (t) =>
                      t.palette.mode === 'light' ? 'rgba(0,0,0,0.025)' : 'rgba(255,255,255,0.03)',
                    color: 'text.tertiary',
                    fontSize: '11px',
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    borderBottom: '1px solid',
                    borderColor: 'divider',
                  }}
                >
                  <Box sx={{ px: 1.25, py: 0.75 }}>#</Box>
                  <Box sx={{ px: 1.25, py: 0.75 }}>檔名</Box>
                  <Box sx={{ px: 1.25, py: 0.75 }}>類型</Box>
                  <Box sx={{ px: 1.25, py: 0.75 }}>大小</Box>
                  <Box sx={{ px: 1.25, py: 0.75 }}>修改時間</Box>
                </Box>

                {/* 資料列 */}
                {filteredResults.map((item, idx) => (
                  <React.Fragment key={`${item.name}-${idx}`}>
                    <Box
                      sx={{
                        color: 'text.tertiary',
                        fontFamily: 'var(--font-mono, monospace)',
                        fontSize: '11px',
                      }}
                    >
                      {String(idx + 1).padStart(3, '0')}
                    </Box>
                    <Box
                      sx={{
                        gap: 1,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      <FileText size={13} style={{ color: 'var(--text-tertiary)', flexShrink: 0 }} />
                      <Typography
                        component="span"
                        sx={{
                          fontSize: 'calc(12px * var(--font-scale, 1))',
                          fontFamily: 'var(--font-mono, monospace)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {item.name}
                      </Typography>
                    </Box>
                    <Box>
                      <ExtPill ext={item.ext} />
                    </Box>
                    <Box
                      sx={{
                        color: 'text.secondary',
                        fontFamily: 'var(--font-mono, monospace)',
                        fontSize: '11.5px',
                      }}
                    >
                      {item.size}
                    </Box>
                    <Box
                      sx={{
                        color: 'text.tertiary',
                        fontFamily: 'var(--font-mono, monospace)',
                        fontSize: '11px',
                      }}
                    >
                      {item.modified}
                    </Box>
                  </React.Fragment>
                ))}
              </Box>
            )}
          </PanelBody>

          {/* PanelFoot: 輸出預計名稱與分類摘要 */}
          <PanelFoot
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 1,
            }}
          >
            <Typography
              sx={{
                fontSize: '11.5px',
                color: 'text.tertiary',
              }}
            >
              預計輸出：
              <Typography
                component="span"
                sx={{
                  fontFamily: 'var(--font-mono, monospace)',
                  color: 'text.secondary',
                  ml: 0.5,
                }}
              >
                {expectedFileName}
              </Typography>
            </Typography>

            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
              <Typography
                sx={{
                  fontSize: '11px',
                  fontFamily: 'var(--font-mono, monospace)',
                  px: 0.8,
                  py: 0.2,
                  borderRadius: '999px',
                  backgroundColor: (t) =>
                    t.palette.mode === 'light' ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.06)',
                  color: 'text.secondary',
                }}
              >
                {counts.docs} 文件
              </Typography>
              <Typography
                sx={{
                  fontSize: '11px',
                  fontFamily: 'var(--font-mono, monospace)',
                  px: 0.8,
                  py: 0.2,
                  borderRadius: '999px',
                  backgroundColor: (t) =>
                    t.palette.mode === 'light' ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.06)',
                  color: 'text.secondary',
                }}
              >
                {counts.media} 圖片
              </Typography>
              <Typography
                sx={{
                  fontSize: '11px',
                  fontFamily: 'var(--font-mono, monospace)',
                  px: 0.8,
                  py: 0.2,
                  borderRadius: '999px',
                  backgroundColor: (t) =>
                    t.palette.mode === 'light' ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.06)',
                  color: 'text.secondary',
                }}
              >
                {counts.archive} 壓縮
              </Typography>
            </Box>
          </PanelFoot>
        </Panel>
      </Box>

      {/* 3. 底部 TerminalOutput Panel */}
      <Panel>
        <PanelHead
          title="執行終端 (Terminal)"
          subtitle="即時指令輸出與掃描日誌"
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

// 示範模式執行模擬函式
async function simulatePythonExecution(terminal, setResults, setProgress) {
  setResults([]);

  for (let i = 0; i < DEMO_FILES.length; i++) {
    await new Promise((resolve) => setTimeout(resolve, 120));
    terminal.appendOutput(`[SCAN] 掃描檔案: ${DEMO_FILES[i].name} (${DEMO_FILES[i].size})`);
    setProgress(Math.round(((i + 1) / DEMO_FILES.length) * 90));
  }

  await new Promise((resolve) => setTimeout(resolve, 200));
  setResults(DEMO_FILES);
  terminal.appendInfo('');
  terminal.appendInfo(`[STAT] 找到 ${DEMO_FILES.length} 個檔案，總計約 156.4 MB`);
  terminal.appendInfo('[OK] 檔案清單已整理完成，準備匯出至 Excel (.xlsx)');
}

export default FilesList;
