import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  Chip,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Tooltip,
  TextField,
  InputAdornment,
  CircularProgress,
  Alert,
} from '@mui/material';
import {
  Replay as ReplayIcon,
  Delete as DeleteIcon,
  Search as SearchIcon,
  DeleteSweep as ClearAllIcon,
  Visibility as ViewIcon,
} from '@mui/icons-material';
import { useApp } from '../context/AppContext';

// Demo data for development
const DEMO_HISTORY = [
  {
    id: '1',
    tool: 'files-list',
    timestamp: Date.now() - 3600000,
    status: 'success',
    duration: 2340,
    args: ['D:\\projects', '--format', 'json', '--recursive'],
    output: 'Found 156 files\n\nScanning complete.',
  },
  {
    id: '2',
    tool: 'net-folder',
    timestamp: Date.now() - 7200000,
    status: 'success',
    duration: 890,
    args: ['--test', '\\\\server\\share'],
    output: 'Connection successful\nPath accessible: Yes\nLatency: 12ms',
  },
  {
    id: '3',
    tool: 'files-list',
    timestamp: Date.now() - 86400000,
    status: 'error',
    duration: 1200,
    args: ['C:\\invalid\\path', '--format', 'csv'],
    output: 'Error: Path not found\nPlease verify the path exists.',
  },
  {
    id: '4',
    tool: 'net-folder',
    timestamp: Date.now() - 172800000,
    status: 'cancelled',
    duration: 500,
    args: ['--map', '\\\\nas\\backup', 'Z:'],
    output: 'Operation cancelled by user.',
  },
];

function History() {
  const { addNotification } = useApp();

  // History state
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isDemoMode, setIsDemoMode] = useState(false);

  // Detail dialog state
  const [detailDialogOpen, setDetailDialogOpen] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState(null);

  // Load history on mount
  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = async () => {
    setLoading(true);
    try {
      if (window.electronAPI?.getHistory) {
        const result = await window.electronAPI.getHistory();
        setHistory(result?.history || []);
        setIsDemoMode(false);
      } else {
        // Demo mode
        setHistory(DEMO_HISTORY);
        setIsDemoMode(true);
      }
    } catch (error) {
      console.error('Failed to load history:', error);
      // Fallback to demo data
      setHistory(DEMO_HISTORY);
      setIsDemoMode(true);
    } finally {
      setLoading(false);
    }
  };

  const handleRerun = async (entry) => {
    try {
      addNotification({
        type: 'info',
        message: `重新執行 ${entry.tool}...`,
      });

      if (isDemoMode) {
        // Demo mode - simulate execution
        await new Promise(resolve => setTimeout(resolve, 1000));
        addNotification({
          type: 'success',
          message: `${entry.tool} 執行完成 (示範模式)`,
        });
        return;
      }

      if (window.electronAPI?.executePython) {
        await window.electronAPI.executePython(entry.tool, entry.args);
      }
    } catch (error) {
      addNotification({
        type: 'error',
        message: `重新執行失敗: ${error.message}`,
      });
    }
  };

  const handleDelete = async (entry) => {
    if (!window.confirm(`確定要刪除這條記錄嗎？`)) {
      return;
    }

    try {
      const updatedHistory = history.filter((h) => h.id !== entry.id);
      setHistory(updatedHistory);
      addNotification({
        type: 'success',
        message: isDemoMode ? '已刪除記錄 (示範模式)' : '已刪除記錄',
      });
    } catch (error) {
      addNotification({
        type: 'error',
        message: `刪除失敗: ${error.message}`,
      });
    }
  };

  const handleClearAll = async () => {
    if (!window.confirm('確定要清除所有歷史記錄嗎？')) {
      return;
    }

    try {
      if (window.electronAPI?.clearHistory) {
        await window.electronAPI.clearHistory();
      }
      setHistory([]);
      addNotification({
        type: 'success',
        message: isDemoMode ? '已清除所有歷史記錄 (示範模式)' : '已清除所有歷史記錄',
      });
    } catch (error) {
      addNotification({
        type: 'error',
        message: `清除失敗: ${error.message}`,
      });
    }
  };

  const handleViewDetail = (entry) => {
    setSelectedEntry(entry);
    setDetailDialogOpen(true);
  };

  const formatTimestamp = (timestamp) => {
    return new Date(timestamp).toLocaleString('zh-TW', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatDuration = (ms) => {
    if (ms < 1000) {return `${ms}ms`;}
    return `${(ms / 1000).toFixed(1)}s`;
  };

  const getStatusChip = (status) => {
    const config = {
      success: { color: 'success', label: '成功' },
      error: { color: 'error', label: '失敗' },
      cancelled: { color: 'warning', label: '已取消' },
    };
    const { color, label } = config[status] || { color: 'default', label: status };
    return <Chip size="small" color={color} label={label} />;
  };

  const getToolChip = (tool) => {
    const config = {
      'files-list': { color: 'primary', label: 'Files List' },
      'net-folder': { color: 'secondary', label: 'Net Folder' },
    };
    const { color, label } = config[tool] || { color: 'default', label: tool };
    return <Chip size="small" color={color} variant="outlined" label={label} />;
  };

  // Filter history based on search query
  const filteredHistory = history.filter((entry) => {
    if (!searchQuery) {return true;}
    const query = searchQuery.toLowerCase();
    return (
      entry.tool.toLowerCase().includes(query) ||
      entry.args.join(' ').toLowerCase().includes(query) ||
      entry.output?.toLowerCase().includes(query)
    );
  });

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 3 }}>
        <Box>
          <Typography variant="h4" component="h1" gutterBottom>
            歷史紀錄
          </Typography>
          <Typography variant="body1" color="text.secondary">
            查看過去的執行記錄，可重新執行或檢視詳細資訊。
          </Typography>
          {isDemoMode && (
            <Chip
              size="small"
              label="示範模式"
              color="info"
              sx={{ mt: 1 }}
            />
          )}
        </Box>
        <Button
          variant="outlined"
          color="error"
          startIcon={<ClearAllIcon />}
          onClick={handleClearAll}
          disabled={history.length === 0 || loading}
        >
          清除全部
        </Button>
      </Box>

      {/* Search Bar */}
      <Paper sx={{ p: 2, mb: 3 }}>
        <TextField
          fullWidth
          placeholder="搜尋歷史記錄..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon />
              </InputAdornment>
            ),
          }}
          size="small"
        />
      </Paper>

      {/* History Table */}
      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>工具</TableCell>
              <TableCell>時間</TableCell>
              <TableCell>參數</TableCell>
              <TableCell align="center">狀態</TableCell>
              <TableCell align="center">耗時</TableCell>
              <TableCell align="right">操作</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={6} align="center" sx={{ py: 4 }}>
                  <CircularProgress size={24} />
                  <Typography variant="body2" sx={{ mt: 1 }}>載入中...</Typography>
                </TableCell>
              </TableRow>
            ) : filteredHistory.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} align="center" sx={{ py: 4 }}>
                  <Alert severity="info" sx={{ justifyContent: 'center' }}>
                    {searchQuery ? '找不到符合的記錄' : '尚無執行歷史。執行工具後會自動記錄。'}
                  </Alert>
                </TableCell>
              </TableRow>
            ) : (
              filteredHistory.map((entry) => (
                <TableRow key={entry.id} hover>
                  <TableCell>{getToolChip(entry.tool)}</TableCell>
                  <TableCell>
                    <Typography variant="body2">
                      {formatTimestamp(entry.timestamp)}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Typography
                      variant="body2"
                      fontFamily="monospace"
                      sx={{
                        maxWidth: 300,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {entry.args.join(' ')}
                    </Typography>
                  </TableCell>
                  <TableCell align="center">
                    {getStatusChip(entry.status)}
                  </TableCell>
                  <TableCell align="center">
                    <Typography variant="body2" color="text.secondary">
                      {formatDuration(entry.duration)}
                    </Typography>
                  </TableCell>
                  <TableCell align="right">
                    <Tooltip title="檢視詳情">
                      <IconButton size="small" onClick={() => handleViewDetail(entry)}>
                        <ViewIcon />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="重新執行">
                      <IconButton size="small" onClick={() => handleRerun(entry)}>
                        <ReplayIcon />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="刪除">
                      <IconButton
                        size="small"
                        color="error"
                        onClick={() => handleDelete(entry)}
                      >
                        <DeleteIcon />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Detail Dialog */}
      <Dialog
        open={detailDialogOpen}
        onClose={() => setDetailDialogOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>
          執行詳情
        </DialogTitle>
        <DialogContent>
          {selectedEntry && (
            <Box sx={{ mt: 2 }}>
              <Typography variant="subtitle2" gutterBottom>
                工具
              </Typography>
              <Box sx={{ mb: 2 }}>{getToolChip(selectedEntry.tool)}</Box>

              <Typography variant="subtitle2" gutterBottom>
                執行時間
              </Typography>
              <Typography variant="body2" sx={{ mb: 2 }}>
                {formatTimestamp(selectedEntry.timestamp)}
              </Typography>

              <Typography variant="subtitle2" gutterBottom>
                狀態
              </Typography>
              <Box sx={{ mb: 2 }}>{getStatusChip(selectedEntry.status)}</Box>

              <Typography variant="subtitle2" gutterBottom>
                耗時
              </Typography>
              <Typography variant="body2" sx={{ mb: 2 }}>
                {formatDuration(selectedEntry.duration)}
              </Typography>

              <Typography variant="subtitle2" gutterBottom>
                完整指令
              </Typography>
              <Paper
                sx={{
                  p: 2,
                  mb: 2,
                  backgroundColor: 'grey.100',
                  fontFamily: 'monospace',
                  fontSize: '0.875rem',
                }}
              >
                python {selectedEntry.tool}.py {selectedEntry.args.join(' ')}
              </Paper>

              <Typography variant="subtitle2" gutterBottom>
                輸出
              </Typography>
              <Paper
                sx={{
                  p: 2,
                  backgroundColor: 'grey.900',
                  color: 'grey.100',
                  fontFamily: 'monospace',
                  fontSize: '0.875rem',
                  maxHeight: 200,
                  overflow: 'auto',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {selectedEntry.output || '(無輸出)'}
              </Paper>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDetailDialogOpen(false)}>關閉</Button>
          <Button
            variant="contained"
            startIcon={<ReplayIcon />}
            onClick={() => {
              handleRerun(selectedEntry);
              setDetailDialogOpen(false);
            }}
          >
            重新執行
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default History;
