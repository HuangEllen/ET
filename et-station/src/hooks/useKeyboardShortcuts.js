import { useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';

/**
 * Keyboard shortcuts configuration
 * Format: { key: { ctrl?: boolean, shift?: boolean, alt?: boolean, action: string } }
 */
const SHORTCUTS = {
  // Navigation shortcuts (Ctrl+Number)
  '1': { ctrl: true, action: 'navigate', path: '/' },
  '2': { ctrl: true, action: 'navigate', path: '/files-list' },
  '3': { ctrl: true, action: 'navigate', path: '/file-tools' },
  '4': { ctrl: true, action: 'navigate', path: '/net-folder-mapper' },
  '5': { ctrl: true, action: 'navigate', path: '/gitlab-diff' },
  '6': { ctrl: true, action: 'navigate', path: '/history' },
  '7': { ctrl: true, action: 'navigate', path: '/settings' },
  '8': { ctrl: true, action: 'navigate', path: '/settings?section=file-organizer' },
  '9': { ctrl: true, action: 'navigate', path: '/feedback' },

  // Navigation shortcuts with Shift
  'e': { ctrl: true, shift: true, action: 'navigate', path: '/source-extract' },
  'd': { ctrl: true, shift: true, action: 'navigate', path: '/text-diff' },
  'f': { ctrl: true, shift: true, action: 'navigate', path: '/code-formatter' },
  'l': { ctrl: true, shift: true, action: 'navigate', path: '/launcher' },

  // Theme toggle (Ctrl+Shift+T)
  't': { ctrl: true, shift: true, action: 'toggleTheme' },

  // Sidebar toggle (Ctrl+B)
  'b': { ctrl: true, action: 'toggleSidebar' },

  // Help/Shortcuts dialog (Ctrl+/)
  '/': { ctrl: true, action: 'showHelp' },

  // Escape to close dialogs
  'Escape': { action: 'closeDialog' },
};

/**
 * Custom hook for handling keyboard shortcuts
 * @param {Object} options - Additional options
 * @param {Function} options.onShowHelp - Callback when help shortcut is triggered
 * @param {Function} options.onCloseDialog - Callback when escape is pressed
 */
export function useKeyboardShortcuts(options = {}) {
  const navigate = useNavigate();
  const { toggleTheme, toggleSidebar } = useApp();

  const handleKeyDown = useCallback(
    (event) => {
      // Don't trigger shortcuts when typing in input fields
      const tagName = event.target.tagName.toLowerCase();
      if (tagName === 'input' || tagName === 'textarea' || event.target.isContentEditable) {
        // Only allow Escape in inputs
        if (event.key !== 'Escape') {
          return;
        }
      }

      // Find matching shortcut
      const key = event.key.toLowerCase();
      const shortcut = SHORTCUTS[key] || SHORTCUTS[event.key];

      if (!shortcut) {
        return;
      }

      // Check modifier keys
      const ctrlMatch = shortcut.ctrl ? event.ctrlKey || event.metaKey : !event.ctrlKey && !event.metaKey;
      const shiftMatch = shortcut.shift ? event.shiftKey : !event.shiftKey;
      const altMatch = shortcut.alt ? event.altKey : !event.altKey;

      if (!ctrlMatch || !shiftMatch || !altMatch) {
        return;
      }

      // Execute action
      event.preventDefault();

      switch (shortcut.action) {
        case 'navigate':
          navigate(shortcut.path);
          break;
        case 'toggleTheme':
          toggleTheme();
          break;
        case 'toggleSidebar':
          toggleSidebar();
          break;
        case 'showHelp':
          options.onShowHelp?.();
          break;
        case 'closeDialog':
          options.onCloseDialog?.();
          break;
        default:
          break;
      }
    },
    [navigate, toggleTheme, toggleSidebar, options]
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleKeyDown]);

  // Return shortcut list for display
  return {
    shortcuts: [
      { keys: 'Ctrl+1', description: '前往首頁' },
      { keys: 'Ctrl+2', description: '前往檔案清單產生器' },
      { keys: 'Ctrl+3', description: '前往檔案管理工具' },
      { keys: 'Ctrl+4', description: '前往文采部署路徑' },
      { keys: 'Ctrl+5', description: '前往 GitLab 異動抓取' },
      { keys: 'Ctrl+6', description: '前往歷史紀錄' },
      { keys: 'Ctrl+7', description: '前往設定' },
      { keys: 'Ctrl+8', description: '前往下載自動分類器（設定）' },
      { keys: 'Ctrl+9', description: '前往回報問題' },
      { keys: 'Ctrl+Shift+E', description: '前往版本原始碼擷取' },
      { keys: 'Ctrl+Shift+D', description: '前往文字內容比對' },
      { keys: 'Ctrl+Shift+F', description: '前往程式碼排版工具' },
      { keys: 'Ctrl+Shift+L', description: '前往快速啟動台 & SSH' },
      { keys: 'Ctrl+Shift+T', description: '切換深色/淺色主題' },
      { keys: 'Ctrl+B', description: '切換側邊欄' },
      { keys: 'Ctrl+/', description: '顯示快捷鍵說明' },
      { keys: 'Esc', description: '關閉對話框' },
    ],
  };
}

export default useKeyboardShortcuts;
