import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import PropTypes from 'prop-types';
import { Box, Typography, ButtonBase, InputBase, Tooltip } from '@mui/material';
import {
  GitCompare,
  User,
  Key,
  Eye,
  EyeOff,
  Copy,
  Download,
  Plus,
  Wrench,
  X,
  FileText,
  Search,
  Check,
  List,
  Layers,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  PageHeader,
  Panel,
  PanelHead,
  PanelBody,
  Field,
  CheckRow,
  KpiCard,
  Alert,
  EmptyState,
  SegControl,
} from '../components/primitives';
import ExecuteButton from '../components/Execution/ExecuteButton';

// Basic URL validation regex (/-/ is optional for older GitLab versions)
const GITLAB_URL_PATTERN =
  /^https?:\/\/.+\/.+\/(-\/)?(commit\/[0-9a-fA-F]+|compare\/.+\.\.\..+|commits\/.+)$/;

// Key used by the main-process credential store (shared with SourceExtract)
const CREDENTIAL_KEY = 'gitlab';

const DEMO_DIFF = [
  { path: 'src/components/FilesList.jsx', type: 'modified', additions: 24, deletions: 8 },
  { path: 'src/components/Dashboard.jsx', type: 'modified', additions: 187, deletions: 92 },
  { path: 'src/theme/tokens.css', type: 'added', additions: 142, deletions: 0 },
  { path: 'src/theme/legacy.css', type: 'deleted', additions: 0, deletions: 78 },
  { path: 'src/utils/format.ts', type: 'modified', additions: 6, deletions: 2 },
  { path: 'README.md', type: 'modified', additions: 3, deletions: 1 },
];

/**
 * ActivityIcon — 語意方塊圖示 (design-system.md §9.3)
 */
function ActivityIcon({ type }) {
  const isAdded = type === 'added';
  const isDeleted = type === 'deleted';

  const config = isAdded
    ? {
        className: 'activity-icon success',
        bg: 'rgba(34, 197, 94, 0.14)',
        color: 'success.main',
        icon: Plus,
      }
    : isDeleted
    ? {
        className: 'activity-icon error',
        bg: 'rgba(239, 68, 68, 0.14)',
        color: 'error.main',
        icon: X,
      }
    : {
        className: 'activity-icon info',
        bg: 'rgba(14, 165, 233, 0.14)',
        color: 'info.main',
        icon: Wrench,
      };

  const IconComp = config.icon;

  return (
    <Box
      className={config.className}
      sx={{
        width: 22,
        height: 22,
        borderRadius: '6px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: config.bg,
        color: config.color,
        flexShrink: 0,
      }}
    >
      <IconComp size={12} strokeWidth={2.5} />
    </Box>
  );
}

ActivityIcon.propTypes = {
  type: PropTypes.oneOf(['added', 'deleted', 'modified']).isRequired,
};

/**
 * FileRow — 單一檔案異動列，包含路徑、增減行數與單檔複製按鈕
 */
function FileRow({ file, isLast = false, onCopy, copiedPath }) {
  const isCopied = copiedPath === file.path;

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: '24px 1fr auto auto auto',
        gap: 1.5,
        alignItems: 'center',
        px: 2,
        py: 1.25,
        borderBottom: isLast ? 'none' : '1px solid',
        borderColor: 'divider',
        fontFamily: 'var(--font-mono, monospace)',
        fontSize: '12px',
        transition: 'background-color 120ms ease',
        '&:hover': {
          backgroundColor: (t) =>
            t.palette.mode === 'light'
              ? 'rgba(0,0,0,0.02)'
              : 'rgba(255,255,255,0.03)',
          '& .row-copy-btn': {
            opacity: 1,
          },
        },
      }}
    >
      <ActivityIcon type={file.type} />
      <Typography
        sx={{
          fontFamily: 'var(--font-mono, monospace)',
          fontSize: '12px',
          color: 'text.primary',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
        title={file.path}
      >
        {file.path}
      </Typography>
      <Typography
        component="span"
        sx={{
          fontFamily: 'var(--font-mono, monospace)',
          fontSize: '12px',
          color: 'success.main',
          fontWeight: 500,
        }}
      >
        +{file.additions}
      </Typography>
      <Typography
        component="span"
        sx={{
          fontFamily: 'var(--font-mono, monospace)',
          fontSize: '12px',
          color: 'error.main',
          fontWeight: 500,
        }}
      >
        −{file.deletions}
      </Typography>
      <Tooltip title={isCopied ? '已複製！' : '複製路徑'}>
        <ButtonBase
          className="row-copy-btn"
          aria-label={`複製 ${file.path}`}
          onClick={() => onCopy(file.path)}
          sx={{
            width: 24,
            height: 24,
            borderRadius: '4px',
            opacity: isCopied ? 1 : 0.45,
            color: isCopied ? 'success.main' : 'text.secondary',
            '&:hover': {
              backgroundColor: 'action.hover',
              color: 'text.primary',
              opacity: 1,
            },
          }}
        >
          {isCopied ? <Check size={13} /> : <Copy size={13} />}
        </ButtonBase>
      </Tooltip>
    </Box>
  );
}

FileRow.propTypes = {
  file: PropTypes.shape({
    path: PropTypes.string.isRequired,
    type: PropTypes.oneOf(['added', 'deleted', 'modified']).isRequired,
    additions: PropTypes.number,
    deletions: PropTypes.number,
  }).isRequired,
  isLast: PropTypes.bool,
  onCopy: PropTypes.func.isRequired,
  copiedPath: PropTypes.string,
};

/**
 * CategorySection — 分類分組區塊 (新增 / 異動 / 刪除)
 */
function CategorySection({
  title,
  type,
  files,
  onCopyCategory,
  onCopySingle,
  copiedPath,
}) {
  const isAdded = type === 'added';
  const isDeleted = type === 'deleted';

  const badgeColor = isAdded
    ? 'success.main'
    : isDeleted
    ? 'error.main'
    : 'info.main';

  const badgeBg = isAdded
    ? 'rgba(34, 197, 94, 0.12)'
    : isDeleted
    ? 'rgba(239, 68, 68, 0.12)'
    : 'rgba(14, 165, 233, 0.12)';

  const totalAdds = files.reduce((s, f) => s + (f.additions || 0), 0);
  const totalDels = files.reduce((s, f) => s + (f.deletions || 0), 0);

  return (
    <Box
      sx={{
        borderRadius: '8px',
        border: '1px solid',
        borderColor: 'divider',
        overflow: 'hidden',
        backgroundColor: (t) =>
          t.palette.mode === 'light' ? 'rgba(0,0,0,0.015)' : 'rgba(255,255,255,0.02)',
      }}
    >
      {/* 區塊標頭 */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          px: 2,
          py: 1.25,
          borderBottom: '1px solid',
          borderColor: 'divider',
          backgroundColor: (t) =>
            t.palette.mode === 'light' ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.04)',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
          <ActivityIcon type={type} />
          <Typography
            sx={{
              fontSize: '13px',
              fontWeight: 600,
              color: 'text.primary',
            }}
          >
            {title}
          </Typography>
          <Box
            sx={{
              px: 1,
              py: 0.2,
              borderRadius: '999px',
              fontSize: '11px',
              fontFamily: 'var(--font-mono, monospace)',
              fontWeight: 600,
              color: badgeColor,
              backgroundColor: badgeBg,
            }}
          >
            {files.length} 個檔案
          </Box>
          <Typography
            component="span"
            sx={{
              fontSize: '11px',
              color: 'text.tertiary',
              fontFamily: 'var(--font-mono, monospace)',
            }}
          >
            (+{totalAdds} / −{totalDels})
          </Typography>
        </Box>

        <ButtonBase
          onClick={() => onCopyCategory(files, title)}
          disabled={files.length === 0}
          sx={{
            px: 1.5,
            height: 30,
            borderRadius: '6px',
            border: '1px solid',
            borderColor: (t) =>
              t.palette.mode === 'light' ? 'divider' : 'rgba(255, 255, 255, 0.18)',
            backgroundColor: (t) =>
              t.palette.mode === 'light' ? 'rgba(0, 0, 0, 0.03)' : 'rgba(255, 255, 255, 0.08)',
            fontSize: 'calc(12px * var(--font-scale, 1))',
            fontWeight: 500,
            color: 'text.primary',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 0.5,
            opacity: files.length === 0 ? 0.4 : 1,
            '&:hover': {
              backgroundColor: (t) =>
                t.palette.mode === 'light' ? 'action.hover' : 'rgba(255, 255, 255, 0.14)',
            },
          }}
        >
          <Copy size={13} />
          複製{title}清單
        </ButtonBase>
      </Box>

      {/* 區塊內容 */}
      {files.length === 0 ? (
        <Box sx={{ p: 2, textAlign: 'center' }}>
          <Typography variant="body2" sx={{ color: 'text.tertiary', fontSize: '12px' }}>
            此分類無檔案
          </Typography>
        </Box>
      ) : (
        <Box>
          {files.map((file, i) => (
            <FileRow
              key={`${file.path}-${i}`}
              file={file}
              isLast={i === files.length - 1}
              onCopy={onCopySingle}
              copiedPath={copiedPath}
            />
          ))}
        </Box>
      )}
    </Box>
  );
}

CategorySection.propTypes = {
  title: PropTypes.string.isRequired,
  type: PropTypes.oneOf(['added', 'deleted', 'modified']).isRequired,
  files: PropTypes.arrayOf(
    PropTypes.shape({
      path: PropTypes.string.isRequired,
      type: PropTypes.string.isRequired,
      additions: PropTypes.number,
      deletions: PropTypes.number,
    })
  ).isRequired,
  onCopyCategory: PropTypes.func.isRequired,
  onCopySingle: PropTypes.func.isRequired,
  copiedPath: PropTypes.string,
};

function GitLabDiff() {
  const { addProcess, removeProcess, addNotification } = useApp();

  // Form state
  const [url, setUrl] = useState('');
  const [username, setUsername] = useState('');
  const [token, setToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [rememberCredential, setRememberCredential] = useState(false);
  const [credentialHint, setCredentialHint] = useState('');

  // Execution state
  const [isRunning, setIsRunning] = useState(false);
  const outputListenerRef = useRef(null);
  const errorListenerRef = useRef(null);
  const exitListenerRef = useRef(null);
  const outputBufferRef = useRef('');

  // Result state
  const [files, setFiles] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [error, setError] = useState('');
  const [urlType, setUrlType] = useState('');

  // Category filter & view state
  const [filterType, setFilterType] = useState('all'); // 'all' | 'added' | 'modified' | 'deleted'
  const [displayMode, setDisplayMode] = useState('list'); // 'list' | 'grouped'
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedPath, setCopiedPath] = useState(null);

  // Restore saved credential (decrypted in the main process, never persisted
  // anywhere outside the OS-encrypted file in userData)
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

  // Cleanup listeners and clear credentials on unmount (page switch)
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

  // Normalize files into object format: { path, type, additions, deletions }
  const normalizedFiles = useMemo(() => {
    return files.map((file) => {
      if (typeof file === 'string') {
        return { path: file, type: 'modified', additions: 0, deletions: 0 };
      }
      return {
        path: file.path || file.name || '',
        type:
          file.type ||
          (file.new_file ? 'added' : file.deleted_file ? 'deleted' : 'modified'),
        additions: Number(file.additions) || 0,
        deletions: Number(file.deletions) || 0,
      };
    });
  }, [files]);

  // Subdivided categories
  const addedFiles = useMemo(
    () => normalizedFiles.filter((d) => d.type === 'added'),
    [normalizedFiles]
  );
  const modifiedFiles = useMemo(
    () => normalizedFiles.filter((d) => d.type === 'modified'),
    [normalizedFiles]
  );
  const deletedFiles = useMemo(
    () => normalizedFiles.filter((d) => d.type === 'deleted'),
    [normalizedFiles]
  );

  const addedCount = addedFiles.length;
  const modifiedCount = modifiedFiles.length;
  const deletedCount = deletedFiles.length;

  const totalAdd = useMemo(
    () => normalizedFiles.reduce((s, d) => s + d.additions, 0),
    [normalizedFiles]
  );
  const totalDel = useMemo(
    () => normalizedFiles.reduce((s, d) => s + d.deletions, 0),
    [normalizedFiles]
  );

  // Search filter helper
  const filterBySearch = useCallback(
    (list) => {
      if (!searchQuery.trim()) {
        return list;
      }
      const q = searchQuery.trim().toLowerCase();
      return list.filter((f) => f.path.toLowerCase().includes(q));
    },
    [searchQuery]
  );

  // Filtered lists for each category
  const filteredAdded = useMemo(
    () => filterBySearch(addedFiles),
    [filterBySearch, addedFiles]
  );
  const filteredModified = useMemo(
    () => filterBySearch(modifiedFiles),
    [filterBySearch, modifiedFiles]
  );
  const filteredDeleted = useMemo(
    () => filterBySearch(deletedFiles),
    [filterBySearch, deletedFiles]
  );

  // Current visible files in list mode
  const visibleFiles = useMemo(() => {
    let list = normalizedFiles;
    if (filterType !== 'all') {
      list = list.filter((d) => d.type === filterType);
    }
    return filterBySearch(list);
  }, [normalizedFiles, filterType, filterBySearch]);

  const getListText = useCallback(
    () => normalizedFiles.map((d) => d.path).join('\n'),
    [normalizedFiles]
  );

  // Copy helper for file arrays
  const copyFiles = useCallback(
    (targetFiles, label = '檔案清單') => {
      if (!targetFiles || targetFiles.length === 0) {
        addNotification({ type: 'info', message: `${label}中沒有檔案` });
        return;
      }
      const text = targetFiles.map((d) => d.path).join('\n');
      navigator.clipboard.writeText(text);
      addNotification({
        type: 'success',
        message: `${label}已複製 (${targetFiles.length} 個檔案)`,
      });
    },
    [addNotification]
  );

  // Copy single file path
  const handleCopySingle = useCallback(
    (filePath) => {
      navigator.clipboard.writeText(filePath);
      setCopiedPath(filePath);
      addNotification({ type: 'success', message: `已複製檔案路徑: ${filePath}` });
      setTimeout(() => {
        setCopiedPath((prev) => (prev === filePath ? null : prev));
      }, 1500);
    },
    [addNotification]
  );

  // Copy all or currently filtered list
  const handleCopyList = useCallback(() => {
    if (normalizedFiles.length === 0) {
      return;
    }
    // If user is in default all mode and no search, copy entire raw list (matches test expectations)
    if (filterType === 'all' && !searchQuery.trim()) {
      navigator.clipboard.writeText(getListText());
      addNotification({ type: 'success', message: '檔案清單已複製到剪貼簿' });
      return;
    }
    const text = visibleFiles.map((d) => d.path).join('\n');
    navigator.clipboard.writeText(text);
    addNotification({
      type: 'success',
      message: `已複製目前顯示清單 (${visibleFiles.length} 個檔案)`,
    });
  }, [
    normalizedFiles.length,
    filterType,
    searchQuery,
    getListText,
    visibleFiles,
    addNotification,
  ]);

  // Copy categorized structured format
  const handleCopyCategorized = useCallback(() => {
    if (normalizedFiles.length === 0) {
      return;
    }
    const sections = [];
    if (addedFiles.length > 0) {
      sections.push(
        `【新增檔案】(${addedFiles.length})\n` +
          addedFiles.map((d) => d.path).join('\n')
      );
    }
    if (modifiedFiles.length > 0) {
      sections.push(
        `【異動檔案】(${modifiedFiles.length})\n` +
          modifiedFiles.map((d) => d.path).join('\n')
      );
    }
    if (deletedFiles.length > 0) {
      sections.push(
        `【刪除檔案】(${deletedFiles.length})\n` +
          deletedFiles.map((d) => d.path).join('\n')
      );
    }
    const fullText = sections.join('\n\n');
    navigator.clipboard.writeText(fullText);
    addNotification({
      type: 'success',
      message: '已複製分類格式清單（新增/異動/刪除）',
    });
  }, [normalizedFiles.length, addedFiles, modifiedFiles, deletedFiles, addNotification]);

  const handleDownload = useCallback(() => {
    if (normalizedFiles.length === 0) {
      return;
    }
    const blob = new Blob([getListText()], { type: 'text/plain;charset=utf-8' });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    const timestamp = new Date().toISOString().slice(0, 10);
    a.download = `gitlab-diff-${timestamp}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(blobUrl);
    addNotification({ type: 'success', message: '清單檔案已下載' });
  }, [normalizedFiles.length, addNotification, getListText]);

  // Setup event listeners
  const setupListeners = useCallback(
    (realProcessId, newProcessId) => {
      outputListenerRef.current = window.electronAPI.onPythonOutput((data) => {
        if (data.processId === realProcessId) {
          outputBufferRef.current += data.data || data.content || '';
        }
      });

      errorListenerRef.current = window.electronAPI.onPythonError((data) => {
        if (data.processId === realProcessId) {
          outputBufferRef.current += data.error || data.content || '';
        }
      });

      exitListenerRef.current = window.electronAPI.onPythonExit(async (data) => {
        if (data.processId === realProcessId) {
          setIsRunning(false);
          removeProcess(newProcessId);

          // Parse collected JSON output
          const raw = outputBufferRef.current.trim();
          try {
            const result = JSON.parse(raw);
            if (result.success) {
              setFiles(result.files || []);
              setTotalCount(result.total || (result.files ? result.files.length : 0));
              setUrlType(result.url_type || '');
              setError('');
              addNotification({
                type: 'success',
                message: `抓取完成，共 ${result.total || result.files?.length || 0} 個異動檔案`,
              });
            } else {
              setFiles([]);
              setTotalCount(0);
              setError(result.error || '未知錯誤');
            }
          } catch {
            setFiles([]);
            setTotalCount(0);
            setError(raw || `執行失敗 (exit code: ${data.exitCode})`);
          }

          // Record history
          try {
            if (window.electronAPI?.addHistory) {
              await window.electronAPI.addHistory({
                tool: 'gitlab-diff',
                status: data.exitCode === 0 ? 'success' : 'error',
                duration: 0,
                args: ['<url>', '<username>', '<token>'],
                output: raw.slice(-500),
              });
            }
          } catch (err) {
            console.error('Failed to add history:', err);
          }
        }
      });
    },
    [removeProcess, addNotification]
  );

  const handleFetch = useCallback(async () => {
    // Validate
    if (!url.trim()) {
      addNotification({ type: 'warning', message: '請輸入 GitLab URL' });
      return;
    }

    // Strip query string before validation (& would be rejected by validateArgValue)
    const cleanUrl = url.trim().split('?')[0];

    if (!GITLAB_URL_PATTERN.test(cleanUrl)) {
      setError(
        '不支援的 URL 格式。請貼上 GitLab 的 commit、compare 或 commits 頁面 URL。'
      );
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
    setFiles([]);
    setTotalCount(0);
    setError('');
    setUrlType('');
    setFilterType('all');
    setSearchQuery('');
    outputBufferRef.current = '';

    const startTime = Date.now();
    const newProcessId = startTime.toString();
    const process = {
      id: newProcessId,
      tool: 'GitLab Diff',
      status: 'running',
      startTime,
    };
    addProcess(process);

    try {
      if (!window.electronAPI?.executePython) {
        // Demo mode
        await new Promise((resolve) => setTimeout(resolve, 500));
        setFiles(DEMO_DIFF);
        setTotalCount(DEMO_DIFF.length);
        setUrlType('commit');
        setIsRunning(false);
        removeProcess(newProcessId);
        addNotification({ type: 'success', message: '示範模式：抓取完成' });
        return;
      }

      // Base64 encode the token to avoid shell special char rejection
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

      const result = await window.electronAPI.executePython('ellen-gitlab-diff', [
        cleanUrl,
        username.trim(),
        tokenB64,
      ]);

      if (!result.success) {
        throw new Error(result.error || 'Execution failed');
      }

      const realProcessId = result.processId;
      setupListeners(realProcessId, newProcessId);
    } catch (err) {
      setIsRunning(false);
      removeProcess(newProcessId);
      setError(`執行失敗: ${err.message}`);
    }
  }, [
    url,
    username,
    token,
    rememberCredential,
    addProcess,
    removeProcess,
    addNotification,
    setupListeners,
  ]);

  // Unchecking wipes the stored credential right away, no need to press 抓取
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

  const getUrlTypeLabel = (type) => {
    const labels = {
      commit: '單次 Commit 變更',
      compare: '分支 Compare 比較',
      commits: 'Commits 列表變更',
    };
    return labels[type] || '異動清單';
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      {/* 頁面標頭 */}
      <PageHeader
        title="GitLab 異動抓取"
        subtitle="貼上 GitLab 的 Commit 或 Compare 頁面 URL，抓取異動檔案清單。"
        meta="工具模組 · ellen-gitlab-diff"
      />

      {/* 設定面板 */}
      <Panel>
        <PanelHead
          title="連線設定與 URL"
          subtitle="輸入 GitLab 頁面網址與個人存取權杖"
        />
        <PanelBody>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {/* 9.1: URL 輸入列 (Field) + 36px 抓取按鈕 */}
            <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start' }}>
              <Box sx={{ flex: 1 }}>
                <Field
                  label="GitLab URL"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="例: https://gitlab.example.com/group/project/commit/abc123"
                  helperText="支援 commit、compare、commits 三種頁面 URL"
                  startIcon={<GitCompare size={14} />}
                  mono
                  fullWidth
                />
              </Box>
              <Box sx={{ pt: '24px' }}>
                <ExecuteButton
                  status={isRunning ? 'running' : 'idle'}
                  label="抓取"
                  cancelLabel="抓取中..."
                  onClick={handleFetch}
                  disabled={isRunning}
                  height={36}
                  sx={{ px: 2.5 }}
                />
              </Box>
            </Box>

            {/* 9.4: 帳號密碼欄位 (Field)，密碼欄位支援顯示/隱藏切換，提供安全儲存開關 */}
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

            {/* 記住憑證開關 */}
            <Box sx={{ mt: 0.5 }}>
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
          </Box>
        </PanelBody>
      </Panel>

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

      {/* 9.2: 4 格 KPI 卡片 (變更檔案數、新增檔案數 success、修改/異動檔案數 info、刪除檔案數 error) */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
          gap: 2,
        }}
      >
        <KpiCard
          label="變更檔案"
          value={totalCount || normalizedFiles.length}
          icon={<FileText size={14} />}
          sparklineColor="var(--accent-500, #1CC8E6)"
          onClick={() => setFilterType('all')}
          sx={{
            cursor: 'pointer',
            transition: 'all 150ms ease',
            ...(filterType === 'all' && normalizedFiles.length > 0
              ? {
                  borderColor: 'primary.main',
                  boxShadow: (t) =>
                    t.palette.mode === 'light'
                      ? '0 0 0 2px rgba(14, 165, 233, 0.2)'
                      : '0 0 0 2px rgba(14, 165, 233, 0.35)',
                }
              : {}),
          }}
        />
        <KpiCard
          label="新增"
          value={addedCount}
          icon={<Plus size={14} />}
          sparklineColor="var(--success, #10B981)"
          onClick={() =>
            setFilterType((prev) => (prev === 'added' ? 'all' : 'added'))
          }
          sx={{
            cursor: 'pointer',
            transition: 'all 150ms ease',
            ...(filterType === 'added'
              ? {
                  borderColor: 'success.main',
                  boxShadow: '0 0 0 2px rgba(34, 197, 94, 0.25)',
                }
              : {}),
          }}
        />
        <KpiCard
          label="修改"
          value={modifiedCount}
          icon={<Wrench size={14} />}
          sparklineColor="var(--info, #3B82F6)"
          onClick={() =>
            setFilterType((prev) => (prev === 'modified' ? 'all' : 'modified'))
          }
          sx={{
            cursor: 'pointer',
            transition: 'all 150ms ease',
            ...(filterType === 'modified'
              ? {
                  borderColor: 'info.main',
                  boxShadow: '0 0 0 2px rgba(59, 130, 246, 0.25)',
                }
              : {}),
          }}
        />
        <KpiCard
          label="刪除"
          value={deletedCount}
          icon={<X size={14} />}
          sparklineColor="var(--error, #EF4444)"
          onClick={() =>
            setFilterType((prev) => (prev === 'deleted' ? 'all' : 'deleted'))
          }
          sx={{
            cursor: 'pointer',
            transition: 'all 150ms ease',
            ...(filterType === 'deleted'
              ? {
                  borderColor: 'error.main',
                  boxShadow: '0 0 0 2px rgba(239, 68, 68, 0.25)',
                }
              : {}),
          }}
        />
      </Box>

      {/* 9.3 & 9.5: 變更清單 Panel */}
      <Panel>
        <PanelHead
          title="變更清單"
          subtitle={urlType ? getUrlTypeLabel(urlType) : '異動清單與程式碼行數異動'}
          actions={
            normalizedFiles.length > 0 ? (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Typography
                  component="span"
                  sx={{
                    fontSize: '12px',
                    color: 'success.main',
                    fontFamily: 'var(--font-mono, monospace)',
                    fontWeight: 600,
                  }}
                >
                  +{totalAdd}
                </Typography>
                <Typography
                  component="span"
                  sx={{ fontSize: '12px', color: 'text.tertiary' }}
                >
                  /
                </Typography>
                <Typography
                  component="span"
                  sx={{
                    fontSize: '12px',
                    color: 'error.main',
                    fontFamily: 'var(--font-mono, monospace)',
                    fontWeight: 600,
                  }}
                >
                  −{totalDel}
                </Typography>
                <ButtonBase
                  onClick={handleCopyList}
                  sx={{
                    ml: 1,
                    px: 1.5,
                    height: 32,
                    borderRadius: '6px',
                    border: '1px solid',
                    borderColor: (t) =>
                      t.palette.mode === 'light' ? 'divider' : 'rgba(255, 255, 255, 0.18)',
                    backgroundColor: (t) =>
                      t.palette.mode === 'light' ? 'rgba(0, 0, 0, 0.03)' : 'rgba(255, 255, 255, 0.08)',
                    fontSize: 'calc(12.5px * var(--font-scale, 1))',
                    fontWeight: 500,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 0.75,
                    color: 'text.primary',
                    '&:hover': {
                      backgroundColor: (t) =>
                        t.palette.mode === 'light' ? 'action.hover' : 'rgba(255, 255, 255, 0.14)',
                    },
                  }}
                >
                  <Copy size={13} />
                  複製清單
                </ButtonBase>
                <ButtonBase
                  onClick={handleDownload}
                  sx={{
                    px: 1.5,
                    height: 32,
                    borderRadius: '6px',
                    backgroundColor: 'primary.main',
                    color: 'primary.contrastText',
                    fontSize: 'calc(12.5px * var(--font-scale, 1))',
                    fontWeight: 500,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 0.75,
                    '&:hover': { opacity: 0.9 },
                  }}
                >
                  <Download size={13} />
                  下載 .txt
                </ButtonBase>
              </Box>
            ) : null
          }
        />
        {normalizedFiles.length === 0 ? (
          <Box sx={{ p: 3 }}>
            <EmptyState
              title="尚未抓取任何異動"
              description="請輸入 GitLab 的 Commit 或 Compare 頁面網址並點擊「抓取」按鈕。"
            />
          </Box>
        ) : (
          <PanelBody>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {/* 工具列：類別切換、檢視模式切換、搜尋欄 */}
              <Box
                sx={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 1.5,
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  p: 1.25,
                  borderRadius: '8px',
                  backgroundColor: (t) =>
                    t.palette.mode === 'light'
                      ? 'rgba(0,0,0,0.025)'
                      : 'rgba(255,255,255,0.03)',
                  border: '1px solid',
                  borderColor: 'divider',
                }}
              >
                {/* 分類篩選 Tab */}
                <SegControl
                  value={filterType}
                  onChange={(val) => setFilterType(val)}
                  options={[
                    { value: 'all', label: '全部', count: normalizedFiles.length },
                    { value: 'added', label: '新增', count: addedCount },
                    { value: 'modified', label: '異動', count: modifiedCount },
                    { value: 'deleted', label: '刪除', count: deletedCount },
                  ]}
                  size="small"
                />

                {/* 右側：檢視模式切換 + 搜尋 */}
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
                  <SegControl
                    value={displayMode}
                    onChange={(val) => setDisplayMode(val)}
                    options={[
                      { value: 'list', label: '列表清單', icon: <List size={13} /> },
                      { value: 'grouped', label: '分類分組', icon: <Layers size={13} /> },
                    ]}
                    size="small"
                  />

                  {/* 搜尋框 */}
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 1,
                      px: 1.25,
                      height: 28,
                      borderRadius: '6px',
                      backgroundColor: (t) =>
                        t.palette.mode === 'light'
                          ? 'rgba(0,0,0,0.04)'
                          : 'rgba(255,255,255,0.06)',
                      border: '1px solid',
                      borderColor: 'divider',
                      width: { xs: '100%', sm: 180 },
                    }}
                  >
                    <Search size={13} style={{ opacity: 0.6 }} />
                    <InputBase
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="搜尋檔案路徑..."
                      sx={{
                        fontSize: '11px',
                        fontFamily: 'var(--font-mono, monospace)',
                        flex: 1,
                      }}
                    />
                    {searchQuery && (
                      <ButtonBase
                        onClick={() => setSearchQuery('')}
                        sx={{ p: 0.25, borderRadius: '4px', color: 'text.secondary' }}
                      >
                        <X size={12} />
                      </ButtonBase>
                    )}
                  </Box>
                </Box>
              </Box>

              {/* 快速批次操作列 (複製特定類別) */}
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1,
                  flexWrap: 'wrap',
                  px: 0.5,
                }}
              >
                <Typography variant="caption" sx={{ color: 'text.tertiary', mr: 0.5 }}>
                  快速複製：
                </Typography>
                <ButtonBase
                  onClick={() => copyFiles(addedFiles, '新增檔案清單')}
                  disabled={addedCount === 0}
                  sx={{
                    px: 1.25,
                    height: 28,
                    borderRadius: '5px',
                    fontSize: 'calc(12px * var(--font-scale, 1))',
                    fontWeight: 500,
                    border: '1px solid',
                    borderColor: 'rgba(34, 197, 94, 0.45)',
                    color: 'success.main',
                    backgroundColor: 'rgba(34, 197, 94, 0.12)',
                    opacity: addedCount === 0 ? 0.4 : 1,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 0.5,
                    '&:hover': { backgroundColor: 'rgba(34, 197, 94, 0.22)' },
                  }}
                >
                  <Plus size={12} />
                  複製新增 ({addedCount})
                </ButtonBase>
                <ButtonBase
                  onClick={() => copyFiles(modifiedFiles, '異動檔案清單')}
                  disabled={modifiedCount === 0}
                  sx={{
                    px: 1.25,
                    height: 28,
                    borderRadius: '5px',
                    fontSize: 'calc(12px * var(--font-scale, 1))',
                    fontWeight: 500,
                    border: '1px solid',
                    borderColor: 'rgba(14, 165, 233, 0.45)',
                    color: 'info.main',
                    backgroundColor: 'rgba(14, 165, 233, 0.12)',
                    opacity: modifiedCount === 0 ? 0.4 : 1,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 0.5,
                    '&:hover': { backgroundColor: 'rgba(14, 165, 233, 0.22)' },
                  }}
                >
                  <Wrench size={12} />
                  複製異動 ({modifiedCount})
                </ButtonBase>
                <ButtonBase
                  onClick={() => copyFiles(deletedFiles, '刪除檔案清單')}
                  disabled={deletedCount === 0}
                  sx={{
                    px: 1.25,
                    height: 28,
                    borderRadius: '5px',
                    fontSize: 'calc(12px * var(--font-scale, 1))',
                    fontWeight: 500,
                    border: '1px solid',
                    borderColor: 'rgba(239, 68, 68, 0.45)',
                    color: 'error.main',
                    backgroundColor: 'rgba(239, 68, 68, 0.12)',
                    opacity: deletedCount === 0 ? 0.4 : 1,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 0.5,
                    '&:hover': { backgroundColor: 'rgba(239, 68, 68, 0.22)' },
                  }}
                >
                  <X size={12} />
                  複製刪除 ({deletedCount})
                </ButtonBase>
                <ButtonBase
                  onClick={handleCopyCategorized}
                  sx={{
                    px: 1.25,
                    height: 28,
                    borderRadius: '5px',
                    fontSize: 'calc(12px * var(--font-scale, 1))',
                    fontWeight: 500,
                    border: '1px solid',
                    borderColor: (t) =>
                      t.palette.mode === 'light' ? 'divider' : 'rgba(255, 255, 255, 0.18)',
                    backgroundColor: (t) =>
                      t.palette.mode === 'light' ? 'rgba(0, 0, 0, 0.03)' : 'rgba(255, 255, 255, 0.08)',
                    color: 'text.primary',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 0.5,
                    '&:hover': {
                      backgroundColor: (t) =>
                        t.palette.mode === 'light' ? 'action.hover' : 'rgba(255, 255, 255, 0.14)',
                    },
                  }}
                >
                  <Copy size={12} />
                  複製分類格式
                </ButtonBase>
              </Box>

              {/* 內容呈現：列表模式 vs 分類分組模式 */}
              {displayMode === 'grouped' ? (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {(filterType === 'all' || filterType === 'added') && (
                    <CategorySection
                      title="新增檔案"
                      type="added"
                      files={filteredAdded}
                      onCopyCategory={copyFiles}
                      onCopySingle={handleCopySingle}
                      copiedPath={copiedPath}
                    />
                  )}
                  {(filterType === 'all' || filterType === 'modified') && (
                    <CategorySection
                      title="異動檔案"
                      type="modified"
                      files={filteredModified}
                      onCopyCategory={copyFiles}
                      onCopySingle={handleCopySingle}
                      copiedPath={copiedPath}
                    />
                  )}
                  {(filterType === 'all' || filterType === 'deleted') && (
                    <CategorySection
                      title="刪除檔案"
                      type="deleted"
                      files={filteredDeleted}
                      onCopyCategory={copyFiles}
                      onCopySingle={handleCopySingle}
                      copiedPath={copiedPath}
                    />
                  )}
                </Box>
              ) : (
                <Box
                  sx={{
                    borderRadius: '8px',
                    border: '1px solid',
                    borderColor: 'divider',
                    overflow: 'hidden',
                  }}
                >
                  {visibleFiles.length === 0 ? (
                    <Box sx={{ p: 3, textAlign: 'center' }}>
                      <Typography
                        variant="body2"
                        sx={{ color: 'text.tertiary', fontSize: '12px' }}
                      >
                        {searchQuery ? '找不到符合搜尋條件的檔案' : '此分類目前無檔案'}
                      </Typography>
                    </Box>
                  ) : (
                    visibleFiles.map((file, i) => (
                      <FileRow
                        key={`${file.path}-${i}`}
                        file={file}
                        isLast={i === visibleFiles.length - 1}
                        onCopy={handleCopySingle}
                        copiedPath={copiedPath}
                      />
                    ))
                  )}
                </Box>
              )}
            </Box>
          </PanelBody>
        )}
      </Panel>
    </Box>
  );
}

export default GitLabDiff;
