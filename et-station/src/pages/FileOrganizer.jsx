import React, { useState, useCallback, useEffect, useMemo } from 'react';
import PropTypes from 'prop-types';
import {
  Box,
  Typography,
  ButtonBase,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
} from '@mui/material';
import {
  Folder,
  FolderOpen,
  Plus,
  Trash2,
  Save,
  RotateCcw,
  RefreshCw,
  X,
  List,
  Table as TableIcon,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import TerminalOutput from '../components/Terminal/TerminalOutput';
import {
  PageHeader,
  Panel,
  PanelHead,
  PanelBody,
  Field,
  StatusChip,
  ActivityList,
  ActivityItem,
  EmptyState,
  SegControl,
} from '../components/primitives';
import ExecuteButton from '../components/Execution/ExecuteButton';

/**
 * CatChip — 依 design-system.md §5.10 規範定義之分類標籤
 * radius 999, padding: 6px 10px, 12px/500, surface 底 + border 框, 內嵌 .cat-ext 計數 pill
 */
function CatChip({ label, count, onDelete, disabled }) {
  return (
    <Box
      className="cat-chip"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.75,
        px: 1.25,
        py: 0.5,
        borderRadius: '999px',
        backgroundColor: (t) =>
          t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.05)',
        border: '1px solid',
        borderColor: (t) =>
          t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.16)' : '#CBD5E1',
        fontSize: '12.5px',
        fontWeight: 500,
        color: 'text.primary',
        userSelect: 'none',
        transition: 'border-color 120ms ease, background-color 120ms ease',
        '&:hover': {
          borderColor: 'dividerStrong',
        },
      }}
    >
      <Box component="span" sx={{ fontFamily: 'var(--font-mono, monospace)' }}>
        {label}
      </Box>
      {count !== undefined && count !== null && (
        <Box
          component="span"
          className="cat-ext"
          sx={{
            fontSize: '11px',
            fontFamily: 'var(--font-mono, monospace)',
            px: 0.75,
            py: 0.1,
            borderRadius: '999px',
            backgroundColor: (t) =>
              t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.06)',
            color: 'text.secondary',
          }}
        >
          {count}
        </Box>
      )}
      {!disabled && onDelete && (
        <Box
          component="button"
          type="button"
          aria-label={`刪除 ${label}`}
          onClick={onDelete}
          sx={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: 'none',
            background: 'none',
            p: 0,
            cursor: 'pointer',
            color: 'text.secondary',
            '&:hover': { color: 'error.main' },
          }}
        >
          <X size={13} />
        </Box>
      )}
    </Box>
  );
}

CatChip.propTypes = {
  label: PropTypes.string.isRequired,
  count: PropTypes.number,
  onDelete: PropTypes.func,
  disabled: PropTypes.bool,
};

function FileOrganizer({ embedded = false }) {
  const { addNotification, fileOrganizer } = useApp();
  const {
    config,
    isRunning,
    logEntries,
    terminal,
    updateConfig,
    loadConfig,
    saveConfig,
    loadLog,
    start: handleStart,
    stop: handleStop,
  } = fileOrganizer;

  const [newMonitorPath, setNewMonitorPath] = useState('');
  const [newExtension, setNewExtension] = useState('');
  const [newExcludeFolder, setNewExcludeFolder] = useState('');

  // Log viewer state
  const [logViewMode, setLogViewMode] = useState('activity'); // 'activity' | 'table'
  const [logPage, setLogPage] = useState(0);
  const [logRowsPerPage, setLogRowsPerPage] = useState(10);

  // 進入畫面時同步載入最新異動紀錄
  useEffect(() => {
    loadLog();
  }, [loadLog]);

  // --- Monitor path operations ---

  const addMonitorPathByPicker = useCallback(async () => {
    if (window.electronAPI?.selectDirectory) {
      const result = await window.electronAPI.selectDirectory();
      if (result && !config.monitorPaths.includes(result)) {
        updateConfig('monitorPaths', [...config.monitorPaths, result]);
      }
    }
  }, [config.monitorPaths, updateConfig]);

  const addMonitorPathManual = useCallback(() => {
    const p = newMonitorPath.trim();
    if (p && !config.monitorPaths.includes(p)) {
      updateConfig('monitorPaths', [...config.monitorPaths, p]);
      setNewMonitorPath('');
    }
  }, [newMonitorPath, config.monitorPaths, updateConfig]);

  const removeMonitorPath = useCallback(
    (index) => {
      updateConfig(
        'monitorPaths',
        config.monitorPaths.filter((_, i) => i !== index)
      );
    },
    [config.monitorPaths, updateConfig]
  );

  const selectBasePath = useCallback(async () => {
    if (window.electronAPI?.selectDirectory) {
      const result = await window.electronAPI.selectDirectory();
      if (result) {
        updateConfig('basePath', result);
      }
    }
  }, [updateConfig]);

  // --- Chip array operations ---

  const addExtension = useCallback(() => {
    const ext = newExtension.trim().replace(/^\./, '');
    if (ext && !config.excludeExtensions.includes(ext)) {
      updateConfig('excludeExtensions', [...config.excludeExtensions, ext]);
      setNewExtension('');
    }
  }, [newExtension, config.excludeExtensions, updateConfig]);

  const removeExtension = useCallback(
    (ext) => {
      updateConfig(
        'excludeExtensions',
        config.excludeExtensions.filter((e) => e !== ext)
      );
    },
    [config.excludeExtensions, updateConfig]
  );

  const addExcludeFolder = useCallback(() => {
    const folder = newExcludeFolder.trim();
    if (folder && !config.excludeFolders.includes(folder)) {
      updateConfig('excludeFolders', [...config.excludeFolders, folder]);
      setNewExcludeFolder('');
    }
  }, [newExcludeFolder, config.excludeFolders, updateConfig]);

  const removeExcludeFolder = useCallback(
    (folder) => {
      updateConfig(
        'excludeFolders',
        config.excludeFolders.filter((f) => f !== folder)
      );
    },
    [config.excludeFolders, updateConfig]
  );

  const handleTerminalCopy = useCallback(() => {
    addNotification({ type: 'success', message: '已複製到剪貼簿' });
  }, [addNotification]);

  // Paginated log entries for table view
  const paginatedLogEntries = useMemo(() => {
    const start = logPage * logRowsPerPage;
    return logEntries.slice(start, start + logRowsPerPage);
  }, [logEntries, logPage, logRowsPerPage]);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      {/* 獨立頁面才顯示頂部 PageHeader；嵌入設定頁時由設定區塊標題呈現 */}
      {!embedded && (
        <PageHeader
          title="下載自動分類器"
          subtitle="監控指定資料夾，自動將新檔案依日期歸檔整理。"
          meta="工具模組 · ellen-file-organizer"
          live={isRunning}
          liveText={isRunning ? '監控中' : '已停止'}
        />
      )}

      {/* 雙欄設定與終端主體 */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: '1.15fr 0.85fr' },
          gap: 2.5,
          alignItems: 'start',
        }}
      >
        {/* 左欄：設定面板 */}
        <Panel>
          <PanelHead
            title="設定"
            subtitle="配置監控目錄、輸出位置與排除規則"
            actions={
              <Box sx={{ display: 'flex', gap: 1 }}>
                <ButtonBase
                  onClick={saveConfig}
                  disabled={isRunning}
                  sx={{
                    px: 1.75,
                    height: 32,
                    borderRadius: '6px',
                    border: '1px solid',
                    borderColor: (t) =>
                      t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.18)' : '#CBD5E1',
                    backgroundColor: (t) =>
                      t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.08)' : '#F8FAFC',
                    fontSize: '12.5px',
                    fontWeight: 500,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 0.75,
                    color: 'text.primary',
                    cursor: 'pointer',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
                    transition: 'all 150ms ease-out',
                    '&:hover': {
                      backgroundColor: (t) =>
                        t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.14)' : '#F1F5F9',
                      borderColor: (t) =>
                        t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.35)' : '#94A3B8',
                    },
                    '&:disabled': { opacity: 0.4, cursor: 'not-allowed' },
                  }}
                >
                  <Save size={14} />
                  儲存設定
                </ButtonBase>
                <ButtonBase
                  onClick={() => loadConfig(false)}
                  disabled={isRunning}
                  sx={{
                    px: 1.75,
                    height: 32,
                    borderRadius: '6px',
                    border: '1px solid',
                    borderColor: (t) =>
                      t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.18)' : '#CBD5E1',
                    backgroundColor: (t) =>
                      t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.08)' : '#F8FAFC',
                    fontSize: '12.5px',
                    fontWeight: 500,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 0.75,
                    color: 'text.primary',
                    cursor: 'pointer',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
                    transition: 'all 150ms ease-out',
                    '&:hover': {
                      backgroundColor: (t) =>
                        t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.14)' : '#F1F5F9',
                      borderColor: (t) =>
                        t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.35)' : '#94A3B8',
                    },
                    '&:disabled': { opacity: 0.4, cursor: 'not-allowed' },
                  }}
                >
                  <RotateCcw size={14} />
                  載入設定
                </ButtonBase>
              </Box>
            }
          />
          <PanelBody>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {/* 監控路徑清單 */}
              <Box>
                <Box
                  sx={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    mb: 1,
                  }}
                >
                  <Typography
                    variant="caption"
                    sx={{
                      fontSize: 'max(11px, calc(12px * var(--font-scale, 1)))',
                      fontWeight: 500,
                      color: 'text.secondary',
                    }}
                  >
                    監控路徑
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{ fontSize: '11px', color: 'text.tertiary' }}
                  >
                    共 {config.monitorPaths.length} 個
                  </Typography>
                </Box>

                {config.monitorPaths.length === 0 ? (
                  <Box
                    sx={{
                      p: 1.5,
                      border: '1px dashed',
                      borderColor: 'divider',
                      borderRadius: '8px',
                      color: 'text.tertiary',
                      fontSize: '12px',
                      textAlign: 'center',
                      mb: 1.5,
                    }}
                  >
                    尚未新增任何監控路徑
                  </Box>
                ) : (
                  <Box
                    sx={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 0.75,
                      mb: 1.5,
                    }}
                  >
                    {config.monitorPaths.map((p, index) => (
                      <Box
                        key={index}
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 1,
                          px: 1.5,
                          py: 0.75,
                          borderRadius: '6px',
                          border: '1px solid',
                          borderColor: 'divider',
                          backgroundColor: 'background.paper',
                        }}
                      >
                        <Box
                          component="span"
                          sx={{
                            fontFamily: 'var(--font-mono, monospace)',
                            fontSize: '12px',
                            color: 'text.primary',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {p}
                        </Box>
                        <ButtonBase
                          onClick={() => removeMonitorPath(index)}
                          disabled={isRunning}
                          aria-label={`移除 ${p}`}
                          sx={{
                            color: 'text.tertiary',
                            p: 0.5,
                            borderRadius: '4px',
                            '&:hover': { color: 'error.main' },
                            '&:disabled': { opacity: 0.5, cursor: 'not-allowed' },
                          }}
                        >
                          <Trash2 size={13} />
                        </ButtonBase>
                      </Box>
                    ))}
                  </Box>
                )}

                {/* 新增監控路徑列 */}
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                  <Box sx={{ flex: 1 }}>
                    <Field
                      size="small"
                      placeholder="輸入路徑或點擊瀏覽"
                      value={newMonitorPath}
                      onChange={(e) => setNewMonitorPath(e.target.value)}
                      disabled={isRunning}
                      inputProps={{
                        onKeyDown: (e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addMonitorPathManual();
                          }
                        },
                      }}
                      mono
                      fullWidth
                    />
                  </Box>
                  <ButtonBase
                    onClick={addMonitorPathByPicker}
                    disabled={isRunning}
                    title="瀏覽資料夾"
                    sx={{
                      width: 38,
                      height: 38,
                      borderRadius: '8px',
                      border: '1px solid',
                      borderColor: (t) =>
                        t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.18)' : '#CBD5E1',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'text.primary',
                      backgroundColor: (t) =>
                        t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.08)' : '#F8FAFC',
                      cursor: 'pointer',
                      boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
                      transition: 'all 150ms ease-out',
                      '&:hover': {
                        color: 'primary.main',
                        backgroundColor: (t) =>
                          t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.14)' : '#F1F5F9',
                        borderColor: 'primary.main',
                      },
                      '&:disabled': { opacity: 0.4, cursor: 'not-allowed' },
                    }}
                  >
                    <Folder size={16} />
                  </ButtonBase>
                  <ButtonBase
                    onClick={addMonitorPathManual}
                    disabled={isRunning}
                    sx={{
                      px: 2,
                      height: 38,
                      borderRadius: '8px',
                      border: '1px solid',
                      borderColor: (t) =>
                        t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.18)' : '#CBD5E1',
                      fontSize: '13px',
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 0.75,
                      color: 'text.primary',
                      backgroundColor: (t) =>
                        t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.08)' : '#F8FAFC',
                      cursor: 'pointer',
                      boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
                      transition: 'all 150ms ease-out',
                      '&:hover': {
                        backgroundColor: (t) =>
                          t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.14)' : '#F1F5F9',
                        borderColor: 'primary.main',
                        color: 'primary.main',
                      },
                      '&:disabled': { opacity: 0.4, cursor: 'not-allowed' },
                    }}
                  >
                    <Plus size={14} />
                    新增
                  </ButtonBase>
                </Box>
              </Box>

              {/* 輸出資料夾 */}
              <Box>
                <Box
                  sx={{
                    fontSize: 'calc(13px * var(--font-scale, 1))',
                    fontWeight: 600,
                    color: 'text.secondary',
                    mb: 0.5,
                  }}
                >
                  輸出資料夾
                </Box>
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                  <Box sx={{ flex: 1 }}>
                    <Field
                      value={config.basePath}
                      onChange={(e) => updateConfig('basePath', e.target.value)}
                      disabled={isRunning}
                      placeholder="預設: Downloads\Organized"
                      mono
                      fullWidth
                    />
                  </Box>
                  <ButtonBase
                    onClick={selectBasePath}
                    disabled={isRunning}
                    title="選擇輸出目錄"
                    sx={{
                      width: 38,
                      height: 38,
                      borderRadius: '8px',
                      border: '1px solid',
                      borderColor: (t) =>
                        t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.18)' : '#CBD5E1',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'text.primary',
                      backgroundColor: (t) =>
                        t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.08)' : '#F8FAFC',
                      cursor: 'pointer',
                      boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
                      transition: 'all 150ms ease-out',
                      '&:hover': {
                        color: 'primary.main',
                        backgroundColor: (t) =>
                          t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.14)' : '#F1F5F9',
                        borderColor: 'primary.main',
                      },
                      '&:disabled': { opacity: 0.4, cursor: 'not-allowed' },
                    }}
                  >
                    <FolderOpen size={16} />
                  </ButtonBase>
                </Box>
              </Box>

              {/* 11.2: 排除副檔名 (.cat-chip 清單 + 新增) */}
              <Box>
                <Box
                  sx={{
                    fontSize: 'calc(13px * var(--font-scale, 1))',
                    fontWeight: 600,
                    color: 'text.secondary',
                    mb: 0.75,
                  }}
                >
                  排除副檔名
                </Box>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: 1.5 }}>
                  {config.excludeExtensions.map((ext) => (
                    <CatChip
                      key={ext}
                      label={`.${ext}`}
                      onDelete={isRunning ? undefined : () => removeExtension(ext)}
                      disabled={isRunning}
                    />
                  ))}
                </Box>
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                  <Box sx={{ width: 180 }}>
                    <Field
                      placeholder="新增副檔名"
                      value={newExtension}
                      onChange={(e) => setNewExtension(e.target.value)}
                      disabled={isRunning}
                      inputProps={{
                        onKeyDown: (e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addExtension();
                          }
                        },
                      }}
                      mono
                      fullWidth
                    />
                  </Box>
                  <ButtonBase
                    onClick={addExtension}
                    disabled={isRunning}
                    sx={{
                      px: 2,
                      height: 38,
                      borderRadius: '8px',
                      border: '1px solid',
                      borderColor: (t) =>
                        t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.18)' : '#CBD5E1',
                      fontSize: '13px',
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 0.75,
                      color: 'text.primary',
                      backgroundColor: (t) =>
                        t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.08)' : '#F8FAFC',
                      cursor: 'pointer',
                      boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
                      transition: 'all 150ms ease-out',
                      '&:hover': {
                        backgroundColor: (t) =>
                          t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.14)' : '#F1F5F9',
                        borderColor: 'primary.main',
                        color: 'primary.main',
                      },
                      '&:disabled': { opacity: 0.4, cursor: 'not-allowed' },
                    }}
                  >
                    <Plus size={14} />
                    新增
                  </ButtonBase>
                </Box>
              </Box>

              {/* 11.2: 排除資料夾 (.cat-chip 清單 + 新增) */}
              <Box>
                <Box
                  sx={{
                    fontSize: 'calc(13px * var(--font-scale, 1))',
                    fontWeight: 600,
                    color: 'text.secondary',
                    mb: 0.75,
                  }}
                >
                  排除資料夾
                </Box>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: 1.5 }}>
                  {config.excludeFolders.map((folder) => (
                    <CatChip
                      key={folder}
                      label={folder}
                      onDelete={isRunning ? undefined : () => removeExcludeFolder(folder)}
                      disabled={isRunning}
                    />
                  ))}
                </Box>
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                  <Box sx={{ width: 220 }}>
                    <Field
                      placeholder="新增排除資料夾"
                      value={newExcludeFolder}
                      onChange={(e) => setNewExcludeFolder(e.target.value)}
                      disabled={isRunning}
                      inputProps={{
                        onKeyDown: (e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addExcludeFolder();
                          }
                        },
                      }}
                      mono
                      fullWidth
                    />
                  </Box>
                  <ButtonBase
                    onClick={addExcludeFolder}
                    disabled={isRunning}
                    sx={{
                      px: 2,
                      height: 38,
                      borderRadius: '8px',
                      border: '1px solid',
                      borderColor: (t) =>
                        t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.18)' : '#CBD5E1',
                      fontSize: '13px',
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 0.75,
                      color: 'text.primary',
                      backgroundColor: (t) =>
                        t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.08)' : '#F8FAFC',
                      cursor: 'pointer',
                      boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
                      transition: 'all 150ms ease-out',
                      '&:hover': {
                        backgroundColor: (t) =>
                          t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.14)' : '#F1F5F9',
                        borderColor: 'primary.main',
                        color: 'primary.main',
                      },
                      '&:disabled': { opacity: 0.4, cursor: 'not-allowed' },
                    }}
                  >
                    <Plus size={14} />
                    新增
                  </ButtonBase>
                </Box>
              </Box>

              {/* 控制按鈕 (ExecuteButton) */}
              <Box sx={{ pt: 1 }}>
                <ExecuteButton
                  status={isRunning ? 'running' : 'idle'}
                  label="開始監控"
                  cancelLabel="停止監控"
                  onClick={isRunning ? handleStop : handleStart}
                  onCancel={handleStop}
                  height={36}
                  fullWidth
                />
              </Box>
            </Box>
          </PanelBody>
        </Panel>

        {/* 右欄：終端輸出 */}
        <Panel>
          <PanelHead
            title="終端日誌"
            subtitle="PowerShell 背景分類腳本即時輸出"
            actions={
              <StatusChip
                status={isRunning ? 'running' : 'idle'}
                label={isRunning ? '監控中' : '已停止'}
              />
            }
          />
          <PanelBody sx={{ p: 0 }}>
            <TerminalOutput
              lines={terminal.lines}
              height={520}
              onCopy={handleTerminalCopy}
              onClear={terminal.clear}
            />
          </PanelBody>
        </Panel>
      </Box>

      {/* 11.5: 異動紀錄 Panel (取代原本的 Collapse，改以 ActivityList 呈現活動流並支援表格切換) */}
      <Panel>
        <PanelHead
          title="異動紀錄"
          subtitle={
            logEntries.length > 0
              ? `共累積 ${logEntries.length} 筆檔案歸檔紀錄`
              : '尚無歸檔紀錄'
          }
          actions={
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <SegControl
                value={logViewMode}
                onChange={setLogViewMode}
                options={[
                  { value: 'activity', label: '活動流', icon: <List size={13} /> },
                  { value: 'table', label: '詳細表格', icon: <TableIcon size={13} /> },
                ]}
              />
              <ButtonBase
                onClick={loadLog}
                sx={{
                  px: 1.5,
                  height: 30,
                  borderRadius: '6px',
                  border: '1px solid',
                  borderColor: 'divider',
                  fontSize: '12px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 0.5,
                  color: 'text.primary',
                  '&:hover': { backgroundColor: 'action.hover' },
                }}
              >
                <RefreshCw size={13} />
                重新載入
              </ButtonBase>
            </Box>
          }
        />
        <PanelBody sx={{ p: logViewMode === 'activity' ? 0 : 2 }}>
          {logEntries.length === 0 ? (
            <Box sx={{ p: 3 }}>
              <EmptyState
                icon={<FolderOpen size={22} />}
                title="尚無異動紀錄"
                description="當自動分類器偵測並歸檔新檔案時，處理紀錄將自動更新於此。"
                compact
              />
            </Box>
          ) : logViewMode === 'activity' ? (
            /* 11.5: ActivityList 活動流檢視 */
            <ActivityList>
              {logEntries.slice(0, 15).map((entry, idx) => (
                <ActivityItem
                  key={`${entry.timestamp}-${idx}`}
                  type={entry.status === 'success' ? 'success' : 'error'}
                  toolName={entry.fileName}
                  action={
                    entry.renamedTo
                      ? `→ ${entry.renamedTo}`
                      : entry.status === 'success'
                      ? '已自動歸檔'
                      : '歸檔失敗'
                  }
                  detail={`${entry.source} → ${entry.destination}`}
                  time={entry.timestamp}
                  isLast={idx === Math.min(logEntries.length, 15) - 1}
                />
              ))}
            </ActivityList>
          ) : (
            /* 11.4: 保留 MUI Table 與 TablePagination，靠 v2 外觀覆寫 */
            <>
              <TableContainer sx={{ maxHeight: 420 }}>
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell
                        sx={{
                          fontSize: '11px',
                          fontWeight: 600,
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                          color: 'text.tertiary',
                          py: 1,
                          px: 1.5,
                          backgroundColor: 'background.paper',
                          borderBottom: '1px solid',
                          borderColor: 'divider',
                        }}
                      >
                        時間
                      </TableCell>
                      <TableCell
                        sx={{
                          fontSize: '11px',
                          fontWeight: 600,
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                          color: 'text.tertiary',
                          py: 1,
                          px: 1.5,
                          backgroundColor: 'background.paper',
                          borderBottom: '1px solid',
                          borderColor: 'divider',
                        }}
                      >
                        檔案名稱
                      </TableCell>
                      <TableCell
                        sx={{
                          fontSize: '11px',
                          fontWeight: 600,
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                          color: 'text.tertiary',
                          py: 1,
                          px: 1.5,
                          backgroundColor: 'background.paper',
                          borderBottom: '1px solid',
                          borderColor: 'divider',
                        }}
                      >
                        來源
                      </TableCell>
                      <TableCell
                        sx={{
                          fontSize: '11px',
                          fontWeight: 600,
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                          color: 'text.tertiary',
                          py: 1,
                          px: 1.5,
                          backgroundColor: 'background.paper',
                          borderBottom: '1px solid',
                          borderColor: 'divider',
                        }}
                      >
                        目的地
                      </TableCell>
                      <TableCell
                        sx={{
                          fontSize: '11px',
                          fontWeight: 600,
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                          color: 'text.tertiary',
                          py: 1,
                          px: 1.5,
                          backgroundColor: 'background.paper',
                          borderBottom: '1px solid',
                          borderColor: 'divider',
                        }}
                      >
                        狀態
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {paginatedLogEntries.map((entry, idx) => (
                      <TableRow
                        key={`${entry.timestamp}-${idx}`}
                        sx={{
                          '&:hover td': { backgroundColor: 'action.hover' },
                        }}
                      >
                        <TableCell
                          sx={{
                            whiteSpace: 'nowrap',
                            fontFamily: 'var(--font-mono, monospace)',
                            fontSize: '12px',
                            color: 'text.secondary',
                            py: 1,
                            px: 1.5,
                            borderBottom: '1px solid',
                            borderColor: 'divider',
                          }}
                        >
                          {entry.timestamp}
                        </TableCell>
                        <TableCell
                          sx={{
                            fontFamily: 'var(--font-mono, monospace)',
                            fontSize: '12px',
                            maxWidth: 220,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            py: 1,
                            px: 1.5,
                            borderBottom: '1px solid',
                            borderColor: 'divider',
                          }}
                        >
                          <Typography
                            component="span"
                            sx={{
                              fontFamily: 'var(--font-mono, monospace)',
                              fontSize: '12px',
                              color: 'text.primary',
                            }}
                          >
                            {entry.fileName}
                          </Typography>
                          {entry.renamedTo && (
                            <Typography
                              variant="caption"
                              sx={{
                                display: 'block',
                                color: 'text.tertiary',
                                fontSize: '11px',
                              }}
                            >
                              → {entry.renamedTo}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell
                          sx={{
                            fontFamily: 'var(--font-mono, monospace)',
                            fontSize: '12px',
                            color: 'text.secondary',
                            maxWidth: 240,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            py: 1,
                            px: 1.5,
                            borderBottom: '1px solid',
                            borderColor: 'divider',
                          }}
                          title={entry.source}
                        >
                          {entry.source}
                        </TableCell>
                        <TableCell
                          sx={{
                            fontFamily: 'var(--font-mono, monospace)',
                            fontSize: '12px',
                            color: 'text.secondary',
                            maxWidth: 240,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            py: 1,
                            px: 1.5,
                            borderBottom: '1px solid',
                            borderColor: 'divider',
                          }}
                          title={entry.destination}
                        >
                          {entry.destination}
                        </TableCell>
                        <TableCell
                          sx={{
                            py: 1,
                            px: 1.5,
                            borderBottom: '1px solid',
                            borderColor: 'divider',
                          }}
                        >
                          <StatusChip
                            status={entry.status === 'success' ? 'success' : 'error'}
                            label={entry.status === 'success' ? '成功' : '失敗'}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
              <TablePagination
                component="div"
                count={logEntries.length}
                page={logPage}
                onPageChange={(_, newPage) => setLogPage(newPage)}
                rowsPerPage={logRowsPerPage}
                onRowsPerPageChange={(e) => {
                  setLogRowsPerPage(parseInt(e.target.value, 10));
                  setLogPage(0);
                }}
                rowsPerPageOptions={[10, 25, 50]}
                labelRowsPerPage="每頁筆數"
              />
            </>
          )}
        </PanelBody>
      </Panel>
    </Box>
  );
}

FileOrganizer.propTypes = {
  embedded: PropTypes.bool,
};

export default FileOrganizer;
