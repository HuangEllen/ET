import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Box,
  Typography,
  Paper,
  Grid,
  TextField,
  Button,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  FormControlLabel,
  Switch,
  Divider,
  Alert,
  IconButton,
  InputAdornment,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Chip,
  CircularProgress,
  Radio,
  RadioGroup,
  FormLabel,
} from '@mui/material';
import {
  FolderOpen as FolderIcon,
  FolderSpecial as FolderSpecialIcon,
  Save as SaveIcon,
  Refresh as ResetIcon,
  ExpandMore as ExpandIcon,
  Update as UpdateIcon,
  CheckCircle as CheckCircleIcon,
  Error as ErrorIcon,
  MenuBookOutlined as MenuBookIcon,
  OpenInNew as OpenInNewIcon,
} from '@mui/icons-material';
import { useApp } from '../context/AppContext';
import { USER_GUIDE_URL, openExternalUrl } from '../utils/links';
import FileOrganizer from './FileOrganizer';
import {
  UpdateAvailableDialog,
  DownloadProgressDialog,
  UpdateReadyDialog,
  NoUpdateDialog,
  UpdateErrorDialog,
  UPDATE_MODE,
} from '../components/Update';

const defaultSettings = {
  // General
  language: 'zh-TW',
  autoUpdate: true,
  startMinimized: false,
  closeToTray: true,
  autoStartOrganizer: true,

  // Appearance
  theme: 'system',
  fontSize: 'medium',

  // Python
  pythonPath: '',
  pythonEnv: 'system',

  // Tools
  filesListDefaultFormat: 'json',
  filesListDefaultRecursive: true,
  netFolderAutoTest: false,

  // Advanced
  logLevel: 'info',
  logPath: '',  // 空字串表示使用預設位置 (專案內 logs 資料夾)
  maxHistoryItems: 100,
  terminalBufferSize: 10000,
  tempRetainDays: 5,
};

function Settings() {
  const location = useLocation();
  const navigate = useNavigate();
  const { setThemeMode, setFontSizeMode, addNotification, fileOrganizer } = useApp();
  const organizerSectionRef = useRef(null);
  const trayCheckTriggeredRef = useRef(false);
  const [organizerExpanded, setOrganizerExpanded] = useState(
    () => new URLSearchParams(location.search).get('section') === 'file-organizer'
  );

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('section') === 'file-organizer') {
      setOrganizerExpanded(true);
      setTimeout(() => {
        organizerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    }
  }, [location.search]);

  // Settings state
  const [settings, setSettings] = useState(defaultSettings);
  const [hasChanges, setHasChanges] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [appVersion, setAppVersion] = useState('1.0.0');

  // Update settings state
  const [updateSettings, setUpdateSettings] = useState({
    updateMode: UPDATE_MODE.GITHUB_FIRST,
    gitlabHost: '',
    autoCheckOnStartup: true,
  });
  const [updateStatus, setUpdateStatus] = useState({
    isChecking: false,
    updateAvailable: false,
    updateDownloaded: false,
    lastCheckTime: null,
    sourceStatus: { github: null, gitlab: null },
  });
  const [updateDialogs, setUpdateDialogs] = useState({
    available: false,
    progress: false,
    ready: false,
    noUpdate: false,
    error: false,
  });
  const [updateInfo, setUpdateInfo] = useState(null);
  const [downloadProgress, setDownloadProgress] = useState(null);
  const [updateError, setUpdateError] = useState(null);
  const [currentSource, setCurrentSource] = useState(null);
  const [hasUpdateSettingsChanges, setHasUpdateSettingsChanges] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('action') === 'check-update' && !loading && !trayCheckTriggeredRef.current) {
      trayCheckTriggeredRef.current = true;
      navigate('/settings', { replace: true });
      handleCheckForUpdate();
    } else if (params.get('action') !== 'check-update') {
      trayCheckTriggeredRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search, loading]);
  useEffect(() => {
    loadSettings();
    loadAppVersion();
    loadUpdateSettings();
    setupUpdateListeners();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadAppVersion = async () => {
    try {
      if (window.electronAPI?.getAppVersion) {
        const version = await window.electronAPI.getAppVersion();
        setAppVersion(version);
      }
    } catch (error) {
      console.error('Failed to get app version:', error);
    }
  };

  // 載入更新設定
  const loadUpdateSettings = async () => {
    try {
      if (window.electronAPI?.loadUpdateSettings) {
        const result = await window.electronAPI.loadUpdateSettings();
        if (result.success && result.settings) {
          setUpdateSettings(prev => ({ ...prev, ...result.settings }));
          if (result.settings.lastCheckTime) {
            setUpdateStatus(prev => ({
              ...prev,
              lastCheckTime: result.settings.lastCheckTime,
            }));
          }
        }
      }
    } catch (error) {
      console.error('Failed to load update settings:', error);
    }
  };

  // 設定更新事件監聽器
  const setupUpdateListeners = useCallback(() => {
    if (!window.electronAPI) {
      return;
    }

    const cleanups = [];

    // 正在檢查更新
    if (window.electronAPI.onUpdateChecking) {
      const cleanup = window.electronAPI.onUpdateChecking(() => {
        setUpdateStatus(prev => ({ ...prev, isChecking: true }));
      });
      cleanups.push(cleanup);
    }

    // 有新版本可用
    if (window.electronAPI.onUpdateAvailable) {
      const cleanup = window.electronAPI.onUpdateAvailable((data) => {
        setUpdateStatus(prev => ({
          ...prev,
          isChecking: false,
          updateAvailable: true,
        }));
        setUpdateInfo(data);
        setCurrentSource(data.source);
        setUpdateDialogs(prev => ({ ...prev, available: true }));
      });
      cleanups.push(cleanup);
    }

    // 沒有新版本
    if (window.electronAPI.onUpdateNotAvailable) {
      const cleanup = window.electronAPI.onUpdateNotAvailable((data) => {
        setUpdateStatus(prev => ({
          ...prev,
          isChecking: false,
          updateAvailable: false,
          lastCheckTime: new Date().toISOString(),
        }));
        setCurrentSource(data.source);
        setUpdateDialogs(prev => ({ ...prev, noUpdate: true }));
      });
      cleanups.push(cleanup);
    }

    // 下載進度
    if (window.electronAPI.onUpdateDownloadProgress) {
      const cleanup = window.electronAPI.onUpdateDownloadProgress((progress) => {
        setDownloadProgress(progress);
      });
      cleanups.push(cleanup);
    }

    // 下載完成
    if (window.electronAPI.onUpdateDownloaded) {
      const cleanup = window.electronAPI.onUpdateDownloaded((data) => {
        setUpdateStatus(prev => ({
          ...prev,
          updateDownloaded: true,
        }));
        setUpdateInfo(data);
        setUpdateDialogs(prev => ({ ...prev, progress: false, ready: true }));
      });
      cleanups.push(cleanup);
    }

    // 更新錯誤
    if (window.electronAPI.onUpdateError) {
      const cleanup = window.electronAPI.onUpdateError((data) => {
        setUpdateStatus(prev => ({ ...prev, isChecking: false }));
        setUpdateError(data.message);
        setCurrentSource(data.source);
        setUpdateDialogs(prev => ({ ...prev, progress: false, error: true }));
      });
      cleanups.push(cleanup);
    }

    // 下載開始
    if (window.electronAPI.onUpdateDownloadStarted) {
      const cleanup = window.electronAPI.onUpdateDownloadStarted(() => {
        setUpdateDialogs(prev => ({ ...prev, available: false, progress: true }));
      });
      cleanups.push(cleanup);
    }

    return () => {
      cleanups.forEach(cleanup => cleanup && cleanup());
    };
  }, []);

  // 用於取消檢查更新的 ref
  const checkCancelledRef = useRef(false);

  // 取消檢查更新
  const handleCancelCheck = () => {
    checkCancelledRef.current = true;
    setUpdateStatus(prev => ({ ...prev, isChecking: false }));
    addNotification({
      type: 'info',
      message: '已取消檢查更新',
    });
  };

  // 檢查更新（含 15 秒超時保護）
  const handleCheckForUpdate = async () => {
    if (isDemoMode) {
      addNotification({
        type: 'info',
        message: '示範模式：無法檢查更新',
      });
      return;
    }

    // 如果正在檢查中，則取消
    if (updateStatus.isChecking) {
      handleCancelCheck();
      return;
    }

    const CLIENT_TIMEOUT = 15000; // 15 秒

    checkCancelledRef.current = false;
    let timer;

    try {
      setUpdateStatus(prev => ({ ...prev, isChecking: true }));

      const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('檢查更新逾時（15 秒），請確認網路連線後重試')),
          CLIENT_TIMEOUT
        );
      });

      const result = await Promise.race([
        window.electronAPI.checkForUpdate(),
        timeoutPromise,
      ]);
      clearTimeout(timer);

      // 如果已被使用者取消，忽略結果
      if (checkCancelledRef.current) {
        return;
      }

      // 不論成功或失敗，都要重置 isChecking
      setUpdateStatus(prev => ({ ...prev, isChecking: false }));

      if (!result.success) {
        const errorMsg = result.error || '未知錯誤';
        addNotification({
          type: result.isDev ? 'info' : 'warning',
          message: errorMsg,
        });
      } else {
        // 成功發起檢查，更新來源資訊
        setUpdateStatus(prev => ({
          ...prev,
          lastCheckTime: new Date().toISOString(),
        }));
        if (result.source) {
          setCurrentSource(result.source);
        }
        addNotification({
          type: 'success',
          message: `已透過 ${result.source || 'unknown'} 完成檢查，目前為最新版本`,
        });
      }
    } catch (error) {
      clearTimeout(timer);
      if (checkCancelledRef.current) {
        return;
      }
      setUpdateStatus(prev => ({ ...prev, isChecking: false }));
      const errorMsg = error.message || '未知錯誤';
      addNotification({
        type: 'error',
        message: `檢查更新失敗: ${errorMsg}`,
      });
      setUpdateError(errorMsg);
      setUpdateDialogs(prev => ({ ...prev, error: true }));
    }
  };

  // 下載更新
  const handleDownloadUpdate = async () => {
    try {
      setUpdateDialogs(prev => ({ ...prev, available: false, progress: true }));
      await window.electronAPI.downloadUpdate();
    } catch (error) {
      addNotification({
        type: 'error',
        message: `下載更新失敗: ${error.message}`,
      });
    }
  };

  // 安裝更新
  const handleInstallUpdate = async () => {
    try {
      await window.electronAPI.installUpdate();
    } catch (error) {
      addNotification({
        type: 'error',
        message: `安裝更新失敗: ${error.message}`,
      });
    }
  };

  // 處理更新設定變更
  const handleUpdateSettingsChange = (field) => (event) => {
    const value = event.target.type === 'checkbox'
      ? event.target.checked
      : event.target.value;
    setUpdateSettings(prev => ({ ...prev, [field]: value }));
    setHasUpdateSettingsChanges(true);
  };

  // 儲存更新設定
  const handleSaveUpdateSettings = async () => {
    try {
      if (window.electronAPI?.saveUpdateSettings) {
        await window.electronAPI.saveUpdateSettings(updateSettings);
        setHasUpdateSettingsChanges(false);
        addNotification({
          type: 'success',
          message: '更新設定已儲存',
        });
      }
    } catch (error) {
      addNotification({
        type: 'error',
        message: `儲存更新設定失敗: ${error.message}`,
      });
    }
  };

  // 關閉對話框
  const closeDialog = (dialogName) => {
    setUpdateDialogs(prev => ({ ...prev, [dialogName]: false }));
  };

  // 格式化時間
  const formatLastCheckTime = (isoString) => {
    if (!isoString) {
      return '從未檢查';
    }
    const date = new Date(isoString);
    return date.toLocaleString('zh-TW');
  };

  const loadSettings = async () => {
    setLoading(true);
    try {
      if (window.electronAPI?.loadConfig) {
        // preload.js 的 loadConfig 已經直接返回 config 物件
        const config = await window.electronAPI.loadConfig('settings');
        if (config) {
          setSettings({ ...defaultSettings, ...config });
        }
        setIsDemoMode(false);
      } else {
        // Demo mode - use defaults
        setIsDemoMode(true);
      }
    } catch (error) {
      console.error('Failed to load settings:', error);
      setIsDemoMode(true);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (field) => (event) => {
    const value = event.target.type === 'checkbox'
      ? event.target.checked
      : event.target.value;
    setSettings((prev) => ({ ...prev, [field]: value }));
    setHasChanges(true);

    // 主題變更時立即套用
    if (field === 'theme') {
      setThemeMode(value);
    }
    // 字體大小變更時立即套用
    if (field === 'fontSize') {
      setFontSizeMode(value);
    }
  };

  const handleSelectFolder = async (field) => {
    try {
      if (!window.electronAPI?.selectDirectory) {
        // Demo mode - show mock path
        const mockPath = '/usr/bin/python3';
        setSettings((prev) => ({ ...prev, [field]: mockPath }));
        setHasChanges(true);
        addNotification({
          type: 'info',
          message: '示範模式：使用模擬路徑',
        });
        return;
      }
      const result = await window.electronAPI.selectDirectory();
      if (result) {
        setSettings((prev) => ({ ...prev, [field]: result }));
        setHasChanges(true);
      }
    } catch (error) {
      addNotification({
        type: 'error',
        message: '無法開啟資料夾選擇器',
      });
    }
  };

  const handleSave = async () => {
    try {
      if (window.electronAPI?.saveConfig) {
        await window.electronAPI.saveConfig('settings', settings);
      }
      setHasChanges(false);
      addNotification({
        type: 'success',
        message: isDemoMode ? '設定已儲存 (示範模式)' : '設定已儲存',
      });

      // Apply theme and font size immediately
      setThemeMode(settings.theme);
      setFontSizeMode(settings.fontSize);
    } catch (error) {
      addNotification({
        type: 'error',
        message: `儲存失敗: ${error.message}`,
      });
    }
  };

  const handleReset = () => {
    if (window.confirm('確定要重置所有設定嗎？')) {
      setSettings(defaultSettings);
      setHasChanges(true);
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', py: 4 }}>
        <CircularProgress size={32} />
        <Typography sx={{ mt: 2 }}>載入設定中...</Typography>
      </Box>
    );
  }

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 3 }}>
        <Box>
          <Typography variant="h4" component="h1" gutterBottom>
            設定
          </Typography>
          <Typography variant="body1" color="text.secondary">
            配置應用程式偏好設定。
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
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button
            variant="outlined"
            startIcon={<ResetIcon />}
            onClick={handleReset}
          >
            重置
          </Button>
          <Button
            variant="contained"
            startIcon={<SaveIcon />}
            onClick={handleSave}
            disabled={!hasChanges}
          >
            儲存
          </Button>
        </Box>
      </Box>

      {hasChanges && (
        <Alert severity="warning" sx={{ mb: 3 }}>
          您有未儲存的變更。
        </Alert>
      )}

      {/* Update Settings */}
      <Accordion defaultExpanded>
        <AccordionSummary expandIcon={<ExpandIcon />}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <UpdateIcon />
            <Typography variant="h6">更新設定</Typography>
          </Box>
        </AccordionSummary>
        <AccordionDetails>
          <Grid container spacing={3}>
            {/* 更新源優先順序 */}
            <Grid item xs={12}>
              <FormControl component="fieldset">
                <FormLabel component="legend">更新源優先順序</FormLabel>
                <RadioGroup
                  value={updateSettings.updateMode}
                  onChange={handleUpdateSettingsChange('updateMode')}
                >
                  <FormControlLabel
                    value={UPDATE_MODE.GITHUB_FIRST}
                    control={<Radio />}
                    label="GitHub（外網）優先，GitLab（內網）備援"
                  />
                  <FormControlLabel
                    value={UPDATE_MODE.GITLAB_ONLY}
                    control={<Radio />}
                    label="僅使用 GitLab（內網）"
                  />
                  <FormControlLabel
                    value={UPDATE_MODE.GITHUB_ONLY}
                    control={<Radio />}
                    label="僅使用 GitHub（外網）"
                  />
                </RadioGroup>
              </FormControl>
            </Grid>

            {/* 自動檢查開關 */}
            <Grid item xs={12}>
              <FormControlLabel
                control={
                  <Switch
                    checked={updateSettings.autoCheckOnStartup}
                    onChange={handleUpdateSettingsChange('autoCheckOnStartup')}
                  />
                }
                label="啟動時自動檢查更新"
              />
            </Grid>

            {/* 儲存按鈕 */}
            {hasUpdateSettingsChanges && (
              <Grid item xs={12}>
                <Button
                  variant="outlined"
                  onClick={handleSaveUpdateSettings}
                  size="small"
                >
                  儲存更新設定
                </Button>
              </Grid>
            )}

            <Grid item xs={12}>
              <Divider sx={{ my: 1 }} />
            </Grid>

            {/* 檢查更新按鈕 */}
            <Grid item xs={12} sm={6}>
              <Button
                variant="contained"
                color={updateStatus.isChecking ? 'error' : 'primary'}
                startIcon={updateStatus.isChecking ? <CircularProgress size={20} color="inherit" /> : <UpdateIcon />}
                onClick={handleCheckForUpdate}
                disabled={isDemoMode}
              >
                {updateStatus.isChecking ? '取消檢查' : '立即檢查更新'}
              </Button>
              {updateStatus.isChecking && (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                  超過 15 秒將自動逾時
                </Typography>
              )}
            </Grid>

            {/* 狀態資訊 */}
            <Grid item xs={12}>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mt: 1 }}>
                <Typography variant="body2" color="text.secondary">
                  目前版本: <strong>v{appVersion}</strong>
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  上次檢查: {formatLastCheckTime(updateStatus.lastCheckTime)}
                </Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Typography variant="body2" color="text.secondary">
                    更新源狀態:
                  </Typography>
                  <Chip
                    size="small"
                    label="GitHub"
                    color={updateStatus.sourceStatus?.github === 'ok' ? 'success' : updateStatus.sourceStatus?.github === 'error' ? 'error' : 'default'}
                    icon={updateStatus.sourceStatus?.github === 'ok' ? <CheckCircleIcon /> : updateStatus.sourceStatus?.github === 'error' ? <ErrorIcon /> : null}
                    variant="outlined"
                  />
                  <Chip
                    size="small"
                    label="GitLab"
                    color={updateStatus.sourceStatus?.gitlab === 'ok' ? 'success' : updateStatus.sourceStatus?.gitlab === 'error' ? 'error' : 'default'}
                    icon={updateStatus.sourceStatus?.gitlab === 'ok' ? <CheckCircleIcon /> : updateStatus.sourceStatus?.gitlab === 'error' ? <ErrorIcon /> : null}
                    variant="outlined"
                  />
                </Box>
              </Box>
            </Grid>
          </Grid>
        </AccordionDetails>
      </Accordion>

      {/* General Settings */}
      <Accordion defaultExpanded>
        <AccordionSummary expandIcon={<ExpandIcon />}>
          <Typography variant="h6">一般設定</Typography>
        </AccordionSummary>
        <AccordionDetails>
          <Grid container spacing={3}>
            <Grid item xs={12}>
              <FormControlLabel
                control={
                  <Switch
                    checked={settings.closeToTray}
                    onChange={handleChange('closeToTray')}
                  />
                }
                label="關閉視窗時隱藏至系統匣"
              />
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', ml: 4 }}>
                開啟時，關閉視窗會將程式縮至右下角系統匣（雙擊圖示可重新開啟）；關閉此選項則會直接結束程式。
              </Typography>
            </Grid>
            <Grid item xs={12}>
              <FormControlLabel
                control={
                  <Switch
                    checked={settings.autoStartOrganizer}
                    onChange={handleChange('autoStartOrganizer')}
                  />
                }
                label="啟動時自動開啟下載自動分類器"
              />
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', ml: 4 }}>
                開啟 ET Station 時自動啟動下載資料夾監控（若偵測到外部分類器已在執行會自動略過，不會衝突）。
              </Typography>
            </Grid>
          </Grid>
        </AccordionDetails>
      </Accordion>

      {/* General Settings (legacy placeholder) - 尚未開發，暫時隱藏 */}
      {/*
      <Accordion defaultExpanded>
        <AccordionSummary expandIcon={<ExpandIcon />}>
          <Typography variant="h6">一般設定</Typography>
        </AccordionSummary>
        <AccordionDetails>
          <Grid container spacing={3}>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <InputLabel>語言</InputLabel>
                <Select
                  value={settings.language}
                  label="語言"
                  onChange={handleChange('language')}
                >
                  <MenuItem value="zh-TW">繁體中文</MenuItem>
                  <MenuItem value="zh-CN">簡體中文</MenuItem>
                  <MenuItem value="en">English</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControlLabel
                control={
                  <Switch
                    checked={settings.autoUpdate}
                    onChange={handleChange('autoUpdate')}
                  />
                }
                label="自動檢查更新"
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControlLabel
                control={
                  <Switch
                    checked={settings.startMinimized}
                    onChange={handleChange('startMinimized')}
                  />
                }
                label="啟動時最小化"
              />
            </Grid>
          </Grid>
        </AccordionDetails>
      </Accordion>
      */}

      {/* Appearance Settings */}
      <Accordion defaultExpanded>
        <AccordionSummary expandIcon={<ExpandIcon />}>
          <Typography variant="h6">外觀</Typography>
        </AccordionSummary>
        <AccordionDetails>
          <Grid container spacing={3}>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <InputLabel>主題</InputLabel>
                <Select
                  value={settings.theme}
                  label="主題"
                  onChange={handleChange('theme')}
                >
                  <MenuItem value="system">跟隨系統</MenuItem>
                  <MenuItem value="light">淺色</MenuItem>
                  <MenuItem value="dark">深色</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <InputLabel>字體大小</InputLabel>
                <Select
                  value={settings.fontSize}
                  label="字體大小"
                  onChange={handleChange('fontSize')}
                >
                  <MenuItem value="small">小</MenuItem>
                  <MenuItem value="medium">中</MenuItem>
                  <MenuItem value="large">大</MenuItem>
                </Select>
              </FormControl>
            </Grid>
          </Grid>
        </AccordionDetails>
      </Accordion>

      {/* 下載自動分類器設定（原側欄「檔案自動分類器」整併至設定） */}
      <Accordion
        ref={organizerSectionRef}
        expanded={organizerExpanded}
        onChange={(_e, expanded) => setOrganizerExpanded(expanded)}
      >
        <AccordionSummary expandIcon={<ExpandIcon />}>
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              width: '100%',
              pr: 1,
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <FolderSpecialIcon fontSize="small" />
              <Typography variant="h6">下載自動分類器</Typography>
              <Chip
                size="small"
                label={fileOrganizer?.isRunning ? '監控中' : '已停止'}
                color={fileOrganizer?.isRunning ? 'success' : 'default'}
                variant={fileOrganizer?.isRunning ? 'filled' : 'outlined'}
                sx={{ height: 20, fontSize: '11px' }}
              />
            </Box>
            <Box
              onClick={(e) => e.stopPropagation()}
              sx={{ display: 'flex', alignItems: 'center' }}
            >
              <Switch
                size="small"
                checked={Boolean(fileOrganizer?.isRunning)}
                onChange={() => fileOrganizer?.toggle?.()}
                inputProps={{ 'aria-label': '啟用或停用下載自動分類器' }}
              />
            </Box>
          </Box>
        </AccordionSummary>
        <AccordionDetails>
          <FileOrganizer embedded />
        </AccordionDetails>
      </Accordion>

      {/* Python Settings - 尚未開發，暫時隱藏 */}
      {/*
      <Accordion defaultExpanded>
        <AccordionSummary expandIcon={<ExpandIcon />}>
          <Typography variant="h6">Python 設定</Typography>
        </AccordionSummary>
        <AccordionDetails>
          <Grid container spacing={3}>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Python 路徑"
                value={settings.pythonPath}
                onChange={handleChange('pythonPath')}
                placeholder="留空使用系統預設"
                helperText="指定 Python 執行檔路徑，留空則自動偵測"
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton onClick={() => handleSelectFolder('pythonPath')}>
                        <FolderIcon />
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <InputLabel>Python 環境</InputLabel>
                <Select
                  value={settings.pythonEnv}
                  label="Python 環境"
                  onChange={handleChange('pythonEnv')}
                >
                  <MenuItem value="system">系統 Python</MenuItem>
                  <MenuItem value="venv">虛擬環境 (venv)</MenuItem>
                  <MenuItem value="conda">Conda 環境</MenuItem>
                </Select>
              </FormControl>
            </Grid>
          </Grid>
        </AccordionDetails>
      </Accordion>
      */}

      {/* Tools Default Settings - 尚未開發，暫時隱藏 */}
      {/*
      <Accordion>
        <AccordionSummary expandIcon={<ExpandIcon />}>
          <Typography variant="h6">工具預設值</Typography>
        </AccordionSummary>
        <AccordionDetails>
          <Typography variant="subtitle2" gutterBottom>
            Files List Generator
          </Typography>
          <Grid container spacing={3} sx={{ mb: 3 }}>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <InputLabel>預設輸出格式</InputLabel>
                <Select
                  value={settings.filesListDefaultFormat}
                  label="預設輸出格式"
                  onChange={handleChange('filesListDefaultFormat')}
                >
                  <MenuItem value="json">JSON</MenuItem>
                  <MenuItem value="csv">CSV</MenuItem>
                  <MenuItem value="txt">TXT</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControlLabel
                control={
                  <Switch
                    checked={settings.filesListDefaultRecursive}
                    onChange={handleChange('filesListDefaultRecursive')}
                  />
                }
                label="預設遞迴掃描"
              />
            </Grid>
          </Grid>

          <Divider sx={{ my: 2 }} />

          <Typography variant="subtitle2" gutterBottom>
            Net Folder Mapper
          </Typography>
          <Grid container spacing={3}>
            <Grid item xs={12} sm={6}>
              <FormControlLabel
                control={
                  <Switch
                    checked={settings.netFolderAutoTest}
                    onChange={handleChange('netFolderAutoTest')}
                  />
                }
                label="啟動時自動測試連線"
              />
            </Grid>
          </Grid>
        </AccordionDetails>
      </Accordion>
      */}

      {/* Advanced Settings */}
      <Accordion>
        <AccordionSummary expandIcon={<ExpandIcon />}>
          <Typography variant="h6">進階設定</Typography>
        </AccordionSummary>
        <AccordionDetails>
          <Grid container spacing={3}>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <InputLabel>日誌等級</InputLabel>
                <Select
                  value={settings.logLevel}
                  label="日誌等級"
                  onChange={handleChange('logLevel')}
                >
                  <MenuItem value="error">Error</MenuItem>
                  <MenuItem value="warn">Warning</MenuItem>
                  <MenuItem value="info">Info</MenuItem>
                  <MenuItem value="debug">Debug</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="日誌存放路徑"
                value={settings.logPath}
                onChange={handleChange('logPath')}
                placeholder="留空則使用預設位置 (專案內 logs 資料夾)"
                helperText="指定日誌檔案存放位置，留空則存放在應用程式目錄下的 logs 資料夾"
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton onClick={() => handleSelectFolder('logPath')}>
                        <FolderIcon />
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                type="number"
                label="歷史記錄上限"
                value={settings.maxHistoryItems}
                onChange={handleChange('maxHistoryItems')}
                inputProps={{ min: 10, max: 1000 }}
                helperText="保留的最大歷史記錄數量"
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                type="number"
                label="終端緩衝區大小"
                value={settings.terminalBufferSize}
                onChange={handleChange('terminalBufferSize')}
                inputProps={{ min: 1000, max: 100000 }}
                helperText="終端輸出的最大字元數"
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                type="number"
                label="暫存檔保留天數"
                value={settings.tempRetainDays}
                onChange={handleChange('tempRetainDays')}
                inputProps={{ min: 1, max: 30 }}
                helperText="手動輸入清單產生的暫存檔保留天數（1–30 天），超過的日期資料夾會自動刪除"
              />
            </Grid>
          </Grid>
        </AccordionDetails>
      </Accordion>

      {/* App Info */}
      <Paper sx={{ p: 3, mt: 3 }}>
        <Typography variant="h6" gutterBottom>
          關於
        </Typography>
        <Grid container spacing={2}>
          <Grid item xs={12} sm={6}>
            <Typography variant="body2" color="text.secondary">
              應用程式版本
            </Typography>
            <Typography variant="body1">{appVersion}</Typography>
          </Grid>
          <Grid item xs={12} sm={6}>
            <Typography variant="body2" color="text.secondary">
              Electron 版本
            </Typography>
            <Typography variant="body1">28.x</Typography>
          </Grid>
          <Grid item xs={12} sm={6}>
            <Typography variant="body2" color="text.secondary">
              React 版本
            </Typography>
            <Typography variant="body1">18.x</Typography>
          </Grid>
          <Grid item xs={12} sm={6}>
            <Typography variant="body2" color="text.secondary">
              平台
            </Typography>
            <Typography variant="body1">
              {window.electronAPI?.getPlatform?.() || (typeof navigator !== 'undefined' ? navigator.platform : 'N/A')}
            </Typography>
          </Grid>
          <Grid item xs={12}>
            <Divider sx={{ my: 1 }} />
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, pt: 0.5 }}>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  使用說明文件
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  查看各工具詳細操作步驟、快捷鍵一覽與常見問題排除
                </Typography>
              </Box>
              <Button
                variant="outlined"
                size="small"
                startIcon={<MenuBookIcon fontSize="small" />}
                endIcon={<OpenInNewIcon sx={{ fontSize: 15 }} />}
                onClick={() => openExternalUrl(USER_GUIDE_URL)}
              >
                開啟線上使用手冊 (GitHub)
              </Button>
            </Box>
          </Grid>
        </Grid>
      </Paper>

      {/* Update Dialogs */}
      <UpdateAvailableDialog
        open={updateDialogs.available}
        onClose={() => closeDialog('available')}
        onDownload={handleDownloadUpdate}
        updateInfo={updateInfo}
        source={currentSource}
      />

      <DownloadProgressDialog
        open={updateDialogs.progress}
        onCancel={() => closeDialog('progress')}
        progress={downloadProgress}
      />

      <UpdateReadyDialog
        open={updateDialogs.ready}
        onClose={() => closeDialog('ready')}
        onInstall={handleInstallUpdate}
        updateInfo={updateInfo}
      />

      <NoUpdateDialog
        open={updateDialogs.noUpdate}
        onClose={() => closeDialog('noUpdate')}
        currentVersion={appVersion}
        source={currentSource}
      />

      <UpdateErrorDialog
        open={updateDialogs.error}
        onClose={() => closeDialog('error')}
        onRetry={handleCheckForUpdate}
        error={updateError}
        source={currentSource}
      />
    </Box>
  );
}

export default Settings;
