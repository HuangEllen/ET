import React, { useState, useCallback, useEffect } from 'react';
import { HashRouter as Router, Routes, Route, useNavigate } from 'react-router-dom';
import {
  Box,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Table,
  TableBody,
  TableCell,
  TableRow,
  Typography,
  Chip,
  GlobalStyles,
} from '@mui/material';
import {
  Keyboard as KeyboardIcon,
  OpenInNew as OpenInNewIcon,
} from '@mui/icons-material';
import { USER_GUIDE_URL, openExternalUrl } from './utils/links';
import AppLayout from './components/Layout/AppLayout';
import Dashboard from './pages/Dashboard';
import FilesList from './pages/FilesList';
import FileTools from './pages/FileTools';
import NetFolderMapper from './pages/NetFolderMapper';
import GitLabDiff from './pages/GitLabDiff';
import SourceExtract from './pages/SourceExtract';
import FileOrganizer from './pages/FileOrganizer';
import TextDiff from './pages/TextDiff';
import CodeFormatter from './pages/CodeFormatter';
import QuickLauncher from './pages/QuickLauncher';
import Feedback from './pages/Feedback';
import History from './pages/History';
import Parameters from './pages/Parameters';
import Settings from './pages/Settings';
import Gallery from './pages/Gallery';
import DevInspector from './components/DevInspector';
import { UpdateSuccessDialog } from './components/Update';
import { SnackbarHost } from './components/primitives';
import { useKeyboardShortcuts, useDevInspector } from './hooks';

function AppWithShortcuts() {
  const [helpOpen, setHelpOpen] = useState(false);
  const [updateNotice, setUpdateNotice] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    if (window.electronAPI?.consumeUpdateSuccessNotice) {
      window.electronAPI.consumeUpdateSuccessNotice().then((notice) => {
        if (active && notice) {
          setUpdateNotice(notice);
        }
      }).catch(() => {});
    }
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!window.electronAPI?.onTrayCheckUpdate) {
      return undefined;
    }
    return window.electronAPI.onTrayCheckUpdate(() => {
      navigate('/settings?action=check-update');
    });
  }, [navigate]);

  // Dev Inspector hook
  const {
    isInspectorMode,
    isDialogOpen: inspectorOpen,
    closeDialog: closeInspector,
    componentInfo,
    currentPath,
    hoveredElement,
  } = useDevInspector();

  const handleShowHelp = useCallback(() => {
    setHelpOpen(true);
  }, []);

  const handleCloseDialog = useCallback(() => {
    setHelpOpen(false);
  }, []);

  const { shortcuts } = useKeyboardShortcuts({
    onShowHelp: handleShowHelp,
    onCloseDialog: handleCloseDialog,
  });

  // Add Dev Inspector shortcut to the list
  const allShortcuts = [
    ...shortcuts,
    { keys: 'Ctrl+Alt+S', description: '開發者檢查器 (右鍵顯示組件資訊)' },
  ];

  return (
    <>
      {/* Global styles for inspector mode */}
      <GlobalStyles
        styles={{
          '.dev-inspector-mode *:hover': {
            outline: '2px solid #1976d2 !important',
            outlineOffset: '2px',
          },
          '.dev-inspector-mode': {
            cursor: 'crosshair !important',
          },
        }}
      />

      <AppLayout onShowHelp={handleShowHelp}>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/files-list" element={<FilesList />} />
          <Route path="/file-tools" element={<FileTools />} />
          <Route path="/net-folder-mapper" element={<NetFolderMapper />} />
          <Route path="/gitlab-diff" element={<GitLabDiff />} />
          <Route path="/source-extract" element={<SourceExtract />} />
          <Route path="/file-organizer" element={<FileOrganizer />} />
          <Route path="/text-diff" element={<TextDiff />} />
          <Route path="/code-formatter" element={<CodeFormatter />} />
          <Route path="/launcher" element={<QuickLauncher />} />
          <Route path="/feedback" element={<Feedback />} />
          <Route path="/history" element={<History />} />
          <Route path="/parameters" element={<Parameters />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/_gallery" element={<Gallery />} />
        </Routes>
      </AppLayout>

      {/* Global Notifications Snackbar Host */}
      <SnackbarHost />

      {/* Inspector Mode Indicator */}
      {isInspectorMode && (
        <Box
          sx={{
            position: 'fixed',
            top: 8,
            right: 8,
            zIndex: 9999,
            background: (t) =>
              t.palette.mode === 'light' ? '#22C55E' : '#34D399',
            color: '#FFFFFF',
            px: 2,
            py: 0.5,
            borderRadius: 1,
            fontSize: '0.75rem',
            fontWeight: 'bold',
            boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
          }}
        >
          檢查模式啟用中 (右鍵查看組件)
        </Box>
      )}

      {/* Dev Inspector Dialog */}
      <DevInspector
        open={inspectorOpen}
        onClose={closeInspector}
        componentInfo={componentInfo}
        currentPath={currentPath}
        hoveredElement={hoveredElement}
        isInspectorMode={isInspectorMode}
      />

      {/* Keyboard Shortcuts Help Dialog */}
      <Dialog open={helpOpen} onClose={() => setHelpOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <KeyboardIcon />
          快捷鍵說明
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            使用鍵盤快捷鍵快速操作應用程式。
          </Typography>
          <Table size="small">
            <TableBody>
              {allShortcuts.map((shortcut, index) => (
                <TableRow key={index}>
                  <TableCell sx={{ width: 150 }}>
                    {/* 快捷鍵是技術標記 → mono(任務 1.2:theme 不再強制,改呼叫端 opt-in)。
                        原本的 sx fontFamily: 'monospace' 會被 MUI 解成 theme.typography.monospace
                        物件而失效,實際是靠 theme 的強制 mono 才看起來對。 */}
                    <Chip
                      label={shortcut.keys}
                      size="small"
                      data-mono="true"
                      sx={{ fontWeight: 'bold' }}
                    />
                  </TableCell>
                  <TableCell>{shortcut.description}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            variant="outlined"
            size="small"
            endIcon={<OpenInNewIcon sx={{ fontSize: 15 }} />}
            onClick={() => openExternalUrl(USER_GUIDE_URL)}
            sx={{ mr: 'auto' }}
          >
            線上使用手冊 (GitHub)
          </Button>
          <Button onClick={() => setHelpOpen(false)}>關閉</Button>
        </DialogActions>
      </Dialog>

      <UpdateSuccessDialog
        open={Boolean(updateNotice)}
        onClose={() => setUpdateNotice(null)}
        notice={updateNotice}
      />
    </>
  );
}

function App() {
  return (
    <Router>
      <AppWithShortcuts />
    </Router>
  );
}

export default App;
