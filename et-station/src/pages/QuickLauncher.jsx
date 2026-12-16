import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Box,
  Typography,
  Button,
  IconButton,
  TextField,
  InputAdornment,
  Chip,
  Tooltip,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Divider,
  Collapse,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';
import {
  Plus,
  Server,
  FileCode2,
  RefreshCw,
  Search,
  X,
  LayoutGrid,
  Star,
  FolderKanban,
  FolderCog,
  Upload,
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  Settings2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PageHeader, Panel, PanelBody, Alert, EmptyState } from '../components/primitives';
import LauncherCard from '../components/Launcher/LauncherCard';
import AddItemDialog from '../components/Launcher/AddItemDialog';
import CategoryManagerDialog from '../components/Launcher/CategoryManagerDialog';
import ParamDialog from '../components/Launcher/ParamDialog';
import ProdConfirmDialog from '../components/Launcher/ProdConfirmDialog';
import SshSettingsDialog from '../components/Launcher/SshSettingsDialog';
import { matchesSearch, DEMO_LAUNCHER_STATE } from '../utils/launcherHelpers';

const NAV_ALL = '__all__';
const NAV_FAVORITES = '__favorites__';

function QuickLauncher() {
  const { addNotification } = useApp();

  const [state, setState] = useState(null);
  const [selectedNav, setSelectedNav] = useState(NAV_ALL);
  const [searchText, setSearchText] = useState('');
  const [collapsedSections, setCollapsedSections] = useState({});
  const [iconsMap, setIconsMap] = useState({});
  const [showWarnings, setShowWarnings] = useState(false);

  // 拖放狀態
  const [isDragging, setIsDragging] = useState(false);
  const dragDepthRef = useRef(0);

  // 對話框狀態
  const [addDialog, setAddDialog] = useState({
    open: false,
    draft: null,
    defaultCategory: null,
    isFromDrop: false,
    editTarget: null,
  });
  const [paramItem, setParamItem] = useState(null);
  const [prodConfirmItem, setProdConfirmItem] = useState(null);
  const [sshSettingsOpen, setSshSettingsOpen] = useState(false);
  const [categoryManagerOpen, setCategoryManagerOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState(null);

  const searchInputRef = useRef(null);
  const requestedIconsRef = useRef(new Set());

  const hasAnyDialogOpen =
    addDialog.open ||
    Boolean(paramItem) ||
    Boolean(prodConfirmItem) ||
    sshSettingsOpen ||
    categoryManagerOpen ||
    Boolean(removeTarget);

  // 載入初始狀態 + 監聽 500ms 熱重載推播
  const loadState = useCallback(async () => {
    if (!window.electronAPI?.launcherGetState) {
      setState(DEMO_LAUNCHER_STATE);
      return;
    }
    const res = await window.electronAPI.launcherGetState();
    if (res?.success && res.state) {
      setState(res.state);
    }
  }, []);

  useEffect(() => {
    loadState();

    const unsubUpdated = window.electronAPI?.onLauncherConfigUpdated?.((nextState) => {
      setState(nextState);
      setSelectedNav((prev) => {
        if (prev === NAV_ALL || prev === NAV_FAVORITES) {
          return prev;
        }
        const exists = (nextState?.categories || []).some((c) => c.name === prev);
        return exists ? prev : NAV_ALL;
      });
      addNotification({ type: 'info', message: '設定檔已自動重新載入' });
    });

    const unsubError = window.electronAPI?.onLauncherConfigError?.((errInfo) => {
      setState((prev) =>
        prev
          ? { ...prev, error: errInfo.error, errorLine: errInfo.errorLine }
          : prev
      );
      addNotification({
        type: 'error',
        message: errInfo.error || '設定檔語法錯誤，已保留原本設定',
      });
    });

    return () => {
      if (unsubUpdated) {
        unsubUpdated();
      }
      if (unsubError) {
        unsubError();
      }
    };
  }, [loadState, addNotification]);

  // 延遲非同步載入 Windows Shell 原生透明圖示
  useEffect(() => {
    if (!state?.categories || !window.electronAPI?.launcherGetIcon) {
      return;
    }

    const pendingPaths = new Set();
    for (const cat of state.categories) {
      for (const item of cat.items || []) {
        if (item.iconPath && !requestedIconsRef.current.has(item.iconPath)) {
          pendingPaths.add(item.iconPath);
        }
      }
    }

    if (pendingPaths.size === 0) {
      return;
    }

    let cancelled = false;
    const queue = Array.from(pendingPaths);

    const loadBatch = async () => {
      for (const iconPath of queue) {
        if (cancelled) {
          return;
        }
        requestedIconsRef.current.add(iconPath);
        const res = await window.electronAPI.launcherGetIcon(iconPath);
        if (!cancelled && res?.success && res.dataUrl) {
          setIconsMap((prev) => ({ ...prev, [iconPath]: res.dataUrl }));
        }
      }
    };

    const timer = setTimeout(loadBatch, 60);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [state]);

  // 整理所有分類與常用清單
  const allCategories = useMemo(() => state?.categories || [], [state]);

  const categoriesWithItems = useMemo(() => {
    return allCategories.filter((c) => (c.items || []).length > 0);
  }, [allCategories]);

  const allFlatItems = useMemo(() => {
    const out = [];
    for (const cat of categoriesWithItems) {
      for (const item of cat.items || []) {
        out.push({ category: cat.name, item });
      }
    }
    return out;
  }, [categoriesWithItems]);

  const favoriteItems = useMemo(() => {
    return allFlatItems.filter((entry) => entry.item.isFavorite);
  }, [allFlatItems]);

  // 依選取分類與關鍵字產生顯示區塊（搜尋時看全部分類且不重複顯示「常用」）
  const visibleSections = useMemo(() => {
    const kw = searchText.trim();
    const sections = [];

    if (kw.length > 0) {
      for (const cat of categoriesWithItems) {
        const matched = (cat.items || [])
          .filter((item) => matchesSearch(item, cat.name, kw))
          .map((item) => ({ category: cat.name, item }));
        if (matched.length > 0) {
          sections.push({ key: cat.name, title: cat.name, isFavorites: false, entries: matched });
        }
      }
      return sections;
    }

    if (selectedNav === NAV_FAVORITES) {
      if (favoriteItems.length > 0) {
        sections.push({
          key: NAV_FAVORITES,
          title: '常用',
          isFavorites: true,
          entries: favoriteItems,
        });
      }
      return sections;
    }

    if (selectedNav !== NAV_ALL) {
      const cat = categoriesWithItems.find((c) => c.name === selectedNav);
      if (cat) {
        sections.push({
          key: cat.name,
          title: cat.name,
          isFavorites: false,
          entries: (cat.items || []).map((item) => ({ category: cat.name, item })),
        });
      }
      return sections;
    }

    // 全部：先顯示常用，再依序顯示各分類
    if (favoriteItems.length > 0) {
      sections.push({
        key: NAV_FAVORITES,
        title: '常用',
        isFavorites: true,
        entries: favoriteItems,
      });
    }
    for (const cat of categoriesWithItems) {
      sections.push({
        key: cat.name,
        title: cat.name,
        isFavorites: false,
        entries: (cat.items || []).map((item) => ({ category: cat.name, item })),
      });
    }
    return sections;
  }, [categoriesWithItems, favoriteItems, selectedNav, searchText]);

  const firstVisibleEntry = useMemo(() => {
    for (const sec of visibleSections) {
      if (sec.entries.length > 0) {
        return sec.entries[0];
      }
    }
    return null;
  }, [visibleSections]);

  // 實際執行啟動
  const executeLaunch = useCallback(
    async (item, values = {}) => {
      if (!window.electronAPI?.launcherLaunch) {
        addNotification({
          type: 'info',
          message: `示範模式：已模擬啟動「${item.name}」`,
        });
        return;
      }

      const res = await window.electronAPI.launcherLaunch(item, values);
      if (!res?.success) {
        addNotification({
          type: 'error',
          message: res?.error || `無法啟動「${item.name}」`,
        });
        return;
      }

      if (res.runHidden) {
        if (res.exitCode === 0) {
          addNotification({
            type: 'success',
            message: `「${item.name}」背景執行完成${res.outputTail ? `：${res.outputTail}` : ''}`,
          });
        } else {
          addNotification({
            type: 'error',
            message: `「${item.name}」執行結束（代碼 ${res.exitCode}）${
              res.outputTail ? `：${res.outputTail}` : ''
            }`,
          });
        }
      } else {
        addNotification({
          type: 'success',
          message:
            item.type === 'ssh' ? `已開啟終端機連線：${item.name}` : `已啟動：${item.name}`,
        });
      }
    },
    [addNotification]
  );

  // 點選卡片啟動流程（先檢查 PROD 確認與參數表單）
  const handleLaunchItem = useCallback(
    (item) => {
      if (!item) {
        return;
      }
      if (item.precheck?.confirmMessage || (item.type === 'ssh' && item.isProd)) {
        setProdConfirmItem(item);
        return;
      }
      if (Array.isArray(item.parameters) && item.parameters.length > 0) {
        setParamItem(item);
        return;
      }
      executeLaunch(item, {});
    },
    [executeLaunch]
  );

  // 直接打字快搜 + Enter 開啟第一筆 + Esc 清除搜尋 + Ctrl+F 聚焦搜尋框
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (hasAnyDialogOpen) {
        return;
      }

      // Ctrl+F 聚焦搜尋框
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      if (e.key === 'Escape' && searchText.length > 0) {
        e.preventDefault();
        e.stopPropagation();
        setSearchText('');
        return;
      }

      const tag = (e.target?.tagName || '').toLowerCase();
      const isInputFocused =
        tag === 'input' || tag === 'textarea' || e.target?.isContentEditable;

      if (e.key === 'Enter' && searchInputRef.current === document.activeElement) {
        if (firstVisibleEntry) {
          e.preventDefault();
          handleLaunchItem(firstVisibleEntry.item);
        }
        return;
      }

      // 在頁面上直接打字立即切入搜尋框
      if (
        !isInputFocused &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        e.key.length === 1
      ) {
        searchInputRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hasAnyDialogOpen, searchText, firstVisibleEntry, handleLaunchItem]);

  // 整頁拖放新增檔案／資料夾
  const handleDragEnter = (e) => {
    e.preventDefault();
    dragDepthRef.current += 1;
    if (e.dataTransfer?.types?.includes('Files')) {
      setIsDragging(true);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDragging(false);

    const file = e.dataTransfer?.files?.[0];
    if (!file) {
      return;
    }

    const droppedPath = file.path;
    if (!droppedPath) {
      addNotification({
        type: 'warning',
        message: '無法讀取拖放檔案的本機路徑（請於 Electron 桌面模式使用拖放功能）',
      });
      return;
    }

    if (window.electronAPI?.launcherDetectPath) {
      const res = await window.electronAPI.launcherDetectPath(droppedPath);
      if (res?.success) {
        setAddDialog({
          open: true,
          draft: res.draft,
          defaultCategory:
            selectedNav !== NAV_ALL && selectedNav !== NAV_FAVORITES
              ? selectedNav
              : res.suggestedCategory,
          isFromDrop: true,
          editTarget: null,
        });
        return;
      }
    }

    setAddDialog({
      open: true,
      draft: { name: file.name, type: 'app', path: droppedPath },
      defaultCategory:
        selectedNav !== NAV_ALL && selectedNav !== NAV_FAVORITES ? selectedNav : null,
      isFromDrop: true,
      editTarget: null,
    });
  };

  // 操作處理
  const handleReload = async () => {
    if (!window.electronAPI?.launcherReload) {
      return;
    }
    const res = await window.electronAPI.launcherReload();
    if (res?.state) {
      setState(res.state);
    }
    if (res?.success) {
      addNotification({ type: 'success', message: '已重新載入設定檔與 ~/.ssh/config' });
    } else if (res?.error) {
      addNotification({ type: 'error', message: res.error });
    }
  };

  const handleOpenConfig = async () => {
    if (!window.electronAPI?.launcherOpenConfig) {
      addNotification({ type: 'info', message: '僅桌面應用程式模式可開啟本機設定檔' });
      return;
    }
    const res = await window.electronAPI.launcherOpenConfig();
    if (!res?.success) {
      addNotification({ type: 'error', message: res?.error || '無法開啟設定檔' });
    }
  };

  const handleSaveItem = async (categoryName, item) => {
    const editTarget = addDialog.editTarget;
    if (editTarget) {
      if (!window.electronAPI?.launcherUpdateItem) {
        addNotification({ type: 'info', message: '示範模式無法寫入本機設定檔' });
        return { success: true };
      }
      const res = await window.electronAPI.launcherUpdateItem(
        editTarget.category,
        editTarget.name,
        categoryName,
        item,
        editTarget.yamlIndex
      );
      if (!res?.success) {
        return { error: res?.error || '更新項目失敗' };
      }
      if (res.state) {
        setState(res.state);
      }
      addNotification({
        type: 'success',
        message: `已更新「${item.name}」`,
      });
      return { success: true };
    }

    if (!window.electronAPI?.launcherAddItem) {
      addNotification({ type: 'info', message: '示範模式無法寫入本機設定檔' });
      return { success: true };
    }
    const res = await window.electronAPI.launcherAddItem(categoryName, item);
    if (!res?.success) {
      return { error: res?.error || '新增失敗' };
    }
    if (res.state) {
      setState(res.state);
    }
    addNotification({
      type: 'success',
      message: `已將「${item.name}」加入「${categoryName}」`,
    });
    return { success: true };
  };

  const handleEditItem = (categoryName, item) => {
    setAddDialog({
      open: true,
      draft: { ...item },
      defaultCategory: categoryName,
      isFromDrop: false,
      editTarget: {
        category: categoryName,
        name: item.name,
        yamlIndex: item.yamlIndex,
      },
    });
  };

  const handleToggleFavorite = async (categoryName, item) => {
    if (!window.electronAPI?.launcherSetFavorite) {
      return;
    }
    const nextFav = !item.isFavorite;
    const res = await window.electronAPI.launcherSetFavorite(
      categoryName,
      item.name,
      nextFav,
      item.yamlIndex
    );
    if (res?.success) {
      if (res.state) {
        setState(res.state);
      }
      addNotification({
        type: 'success',
        message: nextFav
          ? `已將「${item.name}」加入常用`
          : `已將「${item.name}」移出常用`,
      });
    } else {
      addNotification({ type: 'error', message: res?.error || '更新常用狀態失敗' });
    }
  };

  const handleConfirmRemove = async () => {
    if (!removeTarget || !window.electronAPI?.launcherRemoveItem) {
      setRemoveTarget(null);
      return;
    }
    const { category, item } = removeTarget;
    const res = await window.electronAPI.launcherRemoveItem(
      category,
      item.name,
      item.yamlIndex
    );
    setRemoveTarget(null);
    if (res?.success) {
      if (res.state) {
        setState(res.state);
      }
      addNotification({ type: 'success', message: `已從啟動台移除「${item.name}」` });
    } else {
      addNotification({ type: 'error', message: res?.error || '移除項目失敗' });
    }
  };

  const handleSaveSshSettings = async (sshSettings) => {
    if (!window.electronAPI?.launcherUpdateSshSettings) {
      return { success: true };
    }
    const res = await window.electronAPI.launcherUpdateSshSettings(sshSettings);
    if (!res?.success) {
      return { error: res?.error || '儲存 SSH 設定失敗' };
    }
    if (res.state) {
      setState(res.state);
    }
    addNotification({ type: 'success', message: '已更新 SSH 自動匯入設定' });
    return { success: true };
  };

  const handleAddCategory = async (categoryName) => {
    if (!window.electronAPI?.launcherAddCategory) {
      addNotification({ type: 'info', message: '示範模式無法寫入本機設定檔' });
      return { success: true };
    }
    const res = await window.electronAPI.launcherAddCategory(categoryName);
    if (!res?.success) {
      return { error: res?.error || '新增分類失敗' };
    }
    if (res.state) {
      setState(res.state);
    }
    addNotification({ type: 'success', message: `已新增分類「${categoryName}」` });
    return { success: true };
  };

  const handleRenameCategory = async (oldName, newName) => {
    if (!window.electronAPI?.launcherRenameCategory) {
      addNotification({ type: 'info', message: '示範模式無法寫入本機設定檔' });
      return { success: true };
    }
    const res = await window.electronAPI.launcherRenameCategory(oldName, newName);
    if (!res?.success) {
      return { error: res?.error || '重新命名分類失敗' };
    }
    if (res.state) {
      setState(res.state);
    }
    if (selectedNav === oldName) {
      setSelectedNav(newName);
    }
    addNotification({ type: 'success', message: `已將分類「${oldName}」改名為「${newName}」` });
    return { success: true };
  };

  const handleRemoveCategory = async (categoryName, options = {}) => {
    if (!window.electronAPI?.launcherRemoveCategory) {
      addNotification({ type: 'info', message: '示範模式無法寫入本機設定檔' });
      return { success: true };
    }
    const res = await window.electronAPI.launcherRemoveCategory(categoryName, options);
    if (!res?.success) {
      return { error: res?.error || '刪除分類失敗' };
    }
    if (res.state) {
      setState(res.state);
    }
    if (selectedNav === categoryName) {
      setSelectedNav(NAV_ALL);
    }
    addNotification({
      type: 'success',
      message: options.moveToCategory
        ? `已將項目移至「${options.moveToCategory}」並刪除分類「${categoryName}」`
        : `已刪除分類「${categoryName}」`,
    });
    return { success: true };
  };

  const handleReorderCategories = async (orderedNames) => {
    if (!window.electronAPI?.launcherReorderCategories) {
      addNotification({ type: 'info', message: '示範模式無法寫入本機設定檔' });
      return { success: true };
    }
    const res = await window.electronAPI.launcherReorderCategories(orderedNames);
    if (!res?.success) {
      return { error: res?.error || '調整分類順序失敗' };
    }
    if (res.state) {
      setState(res.state);
    }
    return { success: true };
  };

  const handleOverrideImportedSsh = (category, item) => {
    setAddDialog({
      open: true,
      draft: {
        name: item.name,
        type: 'ssh',
        host: item.host,
        user: item.sshConfigInfo?.user || '',
        port: item.sshConfigInfo?.port || 22,
        env: item.env || '',
        description: item.description || '',
      },
      defaultCategory: category,
      isFromDrop: false,
      editTarget: null,
    });
  };

  const currentCategoryForAdd =
    selectedNav !== NAV_ALL && selectedNav !== NAV_FAVORITES ? selectedNav : null;

  const jdkSummary = useMemo(() => {
    const jdks = state?.jdks || [];
    if (jdks.length === 0) {
      return null;
    }
    return `JDK ${jdks.map((j) => j.major).join(' · ')}`;
  }, [state]);

  return (
    <Box
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      sx={{ position: 'relative', pb: 4 }}
    >
      {/* 整頁拖放浮層 */}
      {isDragging && (
        <Box
          sx={{
            position: 'fixed',
            inset: 0,
            zIndex: 1400,
            bgcolor: 'rgba(14, 165, 233, 0.14)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
          }}
        >
          <Box
            sx={{
              p: 4,
              borderRadius: '16px',
              bgcolor: 'background.paper',
              border: '2px dashed',
              borderColor: 'primary.main',
              textAlign: 'center',
              boxShadow: 8,
            }}
          >
            <Upload size={36} style={{ marginBottom: 8 }} />
            <Typography sx={{ fontSize: '16px', fontWeight: 700 }}>
              放開以自動辨識並新增至啟動台
            </Typography>
            <Typography sx={{ fontSize: '12.5px', color: 'text.secondary', mt: 0.5 }}>
              支援 .exe、.lnk、.url、.sln、.code-workspace、腳本、compose.yaml、Spring Boot 與專案資料夾
            </Typography>
          </Box>
        </Box>
      )}

      {/* 頁首 */}
      <PageHeader
        title="快速啟動台 & SSH"
        subtitle="集中管理本機程式、專案、腳本與 SSH 主機連線；支援拖放自動辨識與 YAML 熱重載。"
        actions={
          <>
            <Button
              variant="outlined"
              size="small"
              startIcon={<Settings2 size={14} />}
              onClick={() => setSshSettingsOpen(true)}
            >
              SSH 設定
            </Button>
            <Button
              variant="outlined"
              size="small"
              startIcon={<FileCode2 size={14} />}
              onClick={handleOpenConfig}
            >
              設定檔
            </Button>
            <Tooltip title="重新載入設定檔與 ~/.ssh/config">
              <IconButton size="small" onClick={handleReload} aria-label="重新載入">
                <RefreshCw size={16} />
              </IconButton>
            </Tooltip>
            <Button
              variant="outlined"
              size="small"
              startIcon={<Server size={14} />}
              onClick={() =>
                setAddDialog({
                  open: true,
                  draft: { type: 'ssh' },
                  defaultCategory: state?.ssh?.category || '主機連線',
                  isFromDrop: false,
                  editTarget: null,
                })
              }
            >
              新增 SSH
            </Button>
            <Button
              variant="contained"
              size="small"
              startIcon={<Plus size={14} />}
              onClick={() =>
                setAddDialog({
                  open: true,
                  draft: null,
                  defaultCategory: currentCategoryForAdd,
                  isFromDrop: false,
                  editTarget: null,
                })
              }
            >
              新增項目
            </Button>
          </>
        }
        meta={
          <>
            <Chip label={`${allFlatItems.length} 個項目`} size="small" />
            <Chip label={`${allCategories.length} 個分類`} size="small" />
            {jdkSummary && <Chip label={jdkSummary} size="small" data-mono="true" />}
            {state?.ssh?.importConfig && (
              <Chip
                icon={<Server size={12} />}
                label="~/.ssh/config 已啟用"
                size="small"
                variant="outlined"
              />
            )}
          </>
        }
      />

      {/* YAML 熱重載語法錯誤提示（不破壞原本可用的清單） */}
      {state?.error && (
        <Box sx={{ mb: 2 }}>
          <Alert severity="error">
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
              <Box>
                <Typography sx={{ fontSize: '13px', fontWeight: 600 }}>
                  設定檔語法錯誤（已保留上次有效設定）
                </Typography>
                <Typography sx={{ fontSize: '12.5px', mt: 0.25 }}>
                  {state.error}
                </Typography>
              </Box>
              <Button size="small" variant="outlined" color="error" onClick={handleOpenConfig}>
                開啟設定檔修正
              </Button>
            </Box>
          </Alert>
        </Box>
      )}

      {/* 單筆項目驗證警告 */}
      {(state?.warnings || []).length > 0 && (
        <Box sx={{ mb: 2 }}>
          <Alert severity="warning">
            <Box
              onClick={() => setShowWarnings((v) => !v)}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 0.75,
                cursor: 'pointer',
                userSelect: 'none',
              }}
            >
              <AlertTriangle size={15} />
              <Typography sx={{ fontSize: '12.5px', fontWeight: 600 }}>
                設定檔有 {state.warnings.length} 筆項目驗證警告（點擊展開）
              </Typography>
              {showWarnings ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </Box>
            <Collapse in={showWarnings}>
              <Box component="ul" sx={{ m: 0, mt: 1, pl: 2.5, fontSize: '12px' }}>
                {state.warnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </Box>
            </Collapse>
          </Alert>
        </Box>
      )}

      {/* 搜尋列 */}
      <Panel sx={{ mb: 2.5 }}>
        <PanelBody sx={{ py: 1.5, px: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
            <TextField
              inputRef={searchInputRef}
              size="small"
              fullWidth
              placeholder="直接打字即時過濾名稱、分類、主機…（Enter 開啟第一筆 · Esc 清除 · 可拖放檔案至此視窗）"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              sx={{ flex: 1, minWidth: 260 }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <Search size={16} />
                  </InputAdornment>
                ),
                endAdornment: searchText ? (
                  <InputAdornment position="end">
                    <IconButton
                      size="small"
                      onClick={() => setSearchText('')}
                      aria-label="清除搜尋"
                    >
                      <X size={15} />
                    </IconButton>
                  </InputAdornment>
                ) : null,
              }}
            />
            {searchText.trim() && firstVisibleEntry && (
              <Chip
                label={`按 Enter 開啟「${firstVisibleEntry.item.name}」`}
                size="small"
                color="primary"
                variant="outlined"
              />
            )}
          </Box>
        </PanelBody>
      </Panel>

      {/* 主內容：左側分類側欄 + 右側卡片分區 */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: '215px 1fr' },
          gap: 2,
          alignItems: 'start',
        }}
      >
        {/* 左側分類導覽 */}
        <Panel>
          <List dense sx={{ p: 1 }}>
            <ListItemButton
              selected={selectedNav === NAV_ALL && !searchText.trim()}
              onClick={() => {
                setSelectedNav(NAV_ALL);
                setSearchText('');
              }}
              sx={{ borderRadius: '6px', mb: 0.25 }}
            >
              <ListItemIcon sx={{ minWidth: 30 }}>
                <LayoutGrid size={16} />
              </ListItemIcon>
              <ListItemText
                primary="全部"
                primaryTypographyProps={{ fontSize: '13px', fontWeight: 500 }}
              />
              <Typography sx={{ fontSize: '11.5px', color: 'text.tertiary' }}>
                {allFlatItems.length}
              </Typography>
            </ListItemButton>

            {favoriteItems.length > 0 && (
              <ListItemButton
                selected={selectedNav === NAV_FAVORITES && !searchText.trim()}
                onClick={() => {
                  setSelectedNav(NAV_FAVORITES);
                  setSearchText('');
                }}
                sx={{ borderRadius: '6px', mb: 0.25 }}
              >
                <ListItemIcon sx={{ minWidth: 30, color: '#F59E0B' }}>
                  <Star size={16} />
                </ListItemIcon>
                <ListItemText
                  primary="常用"
                  primaryTypographyProps={{ fontSize: '13px', fontWeight: 500 }}
                />
                <Typography sx={{ fontSize: '11.5px', color: 'text.tertiary' }}>
                  {favoriteItems.length}
                </Typography>
              </ListItemButton>
            )}

            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                px: 1.25,
                pt: 1,
                pb: 0.5,
              }}
            >
              <Typography
                sx={{
                  fontSize: '11.5px',
                  fontWeight: 600,
                  color: 'text.tertiary',
                  letterSpacing: '0.04em',
                }}
              >
                分類
              </Typography>
              <Tooltip title="管理分類（新增／改名／刪除／排序）">
                <Button
                  size="small"
                  startIcon={<FolderCog size={13} />}
                  onClick={() => setCategoryManagerOpen(true)}
                  sx={{ minWidth: 0, px: 0.75, py: 0.25, fontSize: '11.5px' }}
                >
                  管理
                </Button>
              </Tooltip>
            </Box>

            <Divider sx={{ mb: 0.75 }} />

            {allCategories.map((cat) => {
              const items = cat.items || [];
              const isSshCat =
                cat.name === (state?.ssh?.category || '主機連線') ||
                (items.length > 0 && items.every((i) => i.type === 'ssh'));
              return (
                <ListItemButton
                  key={cat.name}
                  selected={selectedNav === cat.name && !searchText.trim()}
                  onClick={() => {
                    setSelectedNav(cat.name);
                    setSearchText('');
                  }}
                  sx={{ borderRadius: '6px', mb: 0.25 }}
                >
                  <ListItemIcon sx={{ minWidth: 30 }}>
                    {isSshCat ? <Server size={16} /> : <FolderKanban size={16} />}
                  </ListItemIcon>
                  <ListItemText
                    primary={cat.name}
                    primaryTypographyProps={{
                      fontSize: '13px',
                      noWrap: true,
                      color: items.length === 0 ? 'text.secondary' : 'text.primary',
                    }}
                  />
                  <Typography sx={{ fontSize: '11.5px', color: 'text.tertiary' }}>
                    {items.length}
                  </Typography>
                </ListItemButton>
              );
            })}
          </List>
        </Panel>

        {/* 右側卡片區 */}
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {visibleSections.length === 0 ? (
            <Panel>
              <PanelBody>
                <EmptyState
                  title={
                    searchText.trim()
                      ? `找不到符合「${searchText.trim()}」的項目`
                      : currentCategoryForAdd
                        ? `分類「${currentCategoryForAdd}」目前沒有項目`
                        : '此分類目前沒有項目'
                  }
                  description={
                    searchText.trim()
                      ? '按 Esc 清除搜尋條件，或點擊上方「新增項目」建立新捷徑。'
                      : '你可以把 .exe、.lnk、.url、專案資料夾直接拖進視窗，或點擊下方按鈕新增項目。'
                  }
                  action={
                    !searchText.trim() && (
                      <Button
                        variant="contained"
                        size="small"
                        startIcon={<Plus size={14} />}
                        onClick={() =>
                          setAddDialog({
                            open: true,
                            draft: null,
                            defaultCategory: currentCategoryForAdd,
                            isFromDrop: false,
                            editTarget: null,
                          })
                        }
                      >
                        {currentCategoryForAdd
                          ? `在「${currentCategoryForAdd}」新增項目`
                          : '新增項目'}
                      </Button>
                    )
                  }
                />
              </PanelBody>
            </Panel>
          ) : (
            visibleSections.map((section) => {
              const isCollapsed = Boolean(collapsedSections[section.key]);
              return (
                <Panel key={section.key}>
                  <Box
                    onClick={() =>
                      setCollapsedSections((prev) => ({
                        ...prev,
                        [section.key]: !prev[section.key],
                      }))
                    }
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      px: 2,
                      py: 1.25,
                      cursor: 'pointer',
                      userSelect: 'none',
                      borderBottom: isCollapsed ? 'none' : '1px solid',
                      borderColor: 'divider',
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      {isCollapsed ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
                      {section.isFavorites && <Star size={15} color="#F59E0B" fill="#F59E0B" />}
                      <Typography sx={{ fontSize: '13.5px', fontWeight: 700 }}>
                        {section.title}
                      </Typography>
                      <Chip
                        label={section.entries.length}
                        size="small"
                        sx={{ height: 18, fontSize: '11px' }}
                      />
                    </Box>
                    {section.isFavorites && (
                      <Typography sx={{ fontSize: '11.5px', color: 'text.tertiary' }}>
                        星號項目或未設 favorite 且 priority: 1
                      </Typography>
                    )}
                  </Box>

                  <Collapse in={!isCollapsed}>
                    <PanelBody sx={{ p: 1.5 }}>
                      <Box
                        sx={{
                          display: 'grid',
                          gridTemplateColumns: {
                            xs: '1fr',
                            sm: 'repeat(2, 1fr)',
                            lg: 'repeat(3, 1fr)',
                          },
                          gap: 1.25,
                        }}
                      >
                        {section.entries.map(({ category, item }, idx) => {
                          const isFirst =
                            Boolean(searchText.trim()) &&
                            firstVisibleEntry &&
                            firstVisibleEntry.category === category &&
                            firstVisibleEntry.item === item;
                          return (
                            <LauncherCard
                              key={`${section.key}-${category}-${item.name}-${idx}`}
                              item={item}
                              category={category}
                              iconDataUrl={item.iconPath ? iconsMap[item.iconPath] || null : null}
                              isFirstMatch={Boolean(isFirst)}
                              onLaunch={handleLaunchItem}
                              onEdit={handleEditItem}
                              onToggleFavorite={handleToggleFavorite}
                              onRemove={(cat, targetItem) =>
                                setRemoveTarget({ category: cat, item: targetItem })
                              }
                              onOverrideImported={handleOverrideImportedSsh}
                            />
                          );
                        })}
                      </Box>
                    </PanelBody>
                  </Collapse>
                </Panel>
              );
            })
          )}
        </Box>
      </Box>

      {/* 對話框群 */}
      <AddItemDialog
        open={addDialog.open}
        onClose={() =>
          setAddDialog({
            open: false,
            draft: null,
            defaultCategory: null,
            isFromDrop: false,
            editTarget: null,
          })
        }
        onSave={handleSaveItem}
        draft={addDialog.draft}
        defaultCategory={addDialog.defaultCategory}
        categories={state?.categoryNames || []}
        jdks={state?.jdks || []}
        isFromDrop={addDialog.isFromDrop}
        isEditMode={Boolean(addDialog.editTarget)}
      />

      <ParamDialog
        open={Boolean(paramItem)}
        item={paramItem}
        onClose={() => setParamItem(null)}
        onConfirm={(item, values) => executeLaunch(item, values)}
      />

      <ProdConfirmDialog
        open={Boolean(prodConfirmItem)}
        item={prodConfirmItem}
        onCancel={() => setProdConfirmItem(null)}
        onConfirm={(item) => {
          setProdConfirmItem(null);
          executeLaunch(item, {});
        }}
      />

      <SshSettingsDialog
        open={sshSettingsOpen}
        sshSettings={state?.ssh}
        categories={state?.categoryNames || []}
        onClose={() => setSshSettingsOpen(false)}
        onSave={handleSaveSshSettings}
      />

      <CategoryManagerDialog
        open={categoryManagerOpen}
        categories={allCategories}
        sshSettings={state?.ssh}
        onClose={() => setCategoryManagerOpen(false)}
        onAdd={handleAddCategory}
        onRename={handleRenameCategory}
        onRemove={handleRemoveCategory}
        onReorder={handleReorderCategories}
      />

      {/* 移除項目確認視窗 */}
      <Dialog
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>確認從啟動台移除</DialogTitle>
        <DialogContent>
          <Typography sx={{ fontSize: '13.5px', lineHeight: 1.6 }}>
            確定要從分類「<strong>{removeTarget?.category}</strong>」移除「
            <strong>{removeTarget?.item?.name}</strong>」嗎？
          </Typography>
          <Typography sx={{ fontSize: '12px', color: 'text.secondary', mt: 1 }}>
            僅從 YAML 設定檔移除此捷徑（寫入前會備份為 .bak），不會刪除本機檔案。
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRemoveTarget(null)}>取消</Button>
          <Button variant="contained" color="error" onClick={handleConfirmRemove}>
            確認移除
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default QuickLauncher;
