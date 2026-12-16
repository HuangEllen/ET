import React, { useState, useEffect, useRef } from 'react';
import {
  Box,
  Typography,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  CircularProgress,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  Button,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Tooltip,
  Tabs,
  Tab,
  Chip,
  Grid,
  InputAdornment,
  MenuItem,
  Select,
  FormControl,
  InputLabel,
  FormControlLabel,
  Switch,
  Divider,
} from '@mui/material';
import {
  ExpandMore as ExpandIcon,
  FolderOpen as FolderIcon,
  Save as SaveIcon,
  RotateLeft as ResetIcon,
  OpenInNew as OpenInNewIcon,
  Code as CodeIcon,
  Dns as DnsIcon,
  Tune as TuneIcon,
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
} from '@mui/icons-material';
import { useApp } from '../context/AppContext';
import {
  PROJECT_TYPES,
  PROJECT_TYPE_LABELS,
  PROJECT_TYPE_SHORT_LABELS,
  DEFAULT_NET_FOLDER_CONFIG,
  DEFAULT_EXTRACT_PROJECTS,
  DEFAULT_GITLAB_SETTINGS,
  DEFAULT_TOOL_PARAMETERS,
} from '../constants/projectTypes';

const CONFIG_NAME = 'tool-parameters';

function Parameters() {
  const { addNotification, fileOrganizer } = useApp();

  // Loading state
  const [loading, setLoading] = useState(true);

  // Track if config loaded has extended structure (for backward compatibility in tests)
  const hasExtendedConfigRef = useRef(false);

  // ==========================================
  // Section 1: 文采部署路徑參數 State
  // ==========================================
  const [netFolderConfig, setNetFolderConfig] = useState(DEFAULT_NET_FOLDER_CONFIG);
  const [netFolderLoading, setNetFolderLoading] = useState(false);
  const [netFolderChanged, setNetFolderChanged] = useState(false);
  const [netFolderTab, setNetFolderTab] = useState(0); // 0: 來源路徑, 1: 對應路徑
  const [sourceProjectType, setSourceProjectType] = useState('adm'); // 'adm' | 'admh' | 'trans'

  // New mapping dialog state
  const [addMappingOpen, setAddMappingOpen] = useState(false);
  const [newMappingData, setNewMappingData] = useState({ key: '', value: '' });
  const [newMappingError, setNewMappingError] = useState('');

  // ==========================================
  // Section 2: 版本原始碼擷取專案 State
  // ==========================================
  const [projects, setProjects] = useState([]);
  const [projectFilter, setProjectFilter] = useState('all'); // 'all' | 'adm' | 'admh' | 'trans'

  // Project Add/Edit Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState(null);
  const [formData, setFormData] = useState({ name: '', projectPath: '', type: 'adm' });
  const [formErrors, setFormErrors] = useState({});

  // Delete confirmation dialog
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteIndex, setDeleteIndex] = useState(null);

  // ==========================================
  // Section 3: GitLab 伺服器連線 State
  // ==========================================
  const [gitlabSettings, setGitlabSettings] = useState(DEFAULT_GITLAB_SETTINGS);
  const [gitlabChanged, setGitlabChanged] = useState(false);

  // ==========================================
  // Section 4: 其他工具參數 State
  // ==========================================
  const [otherToolParams, setOtherToolParams] = useState(DEFAULT_TOOL_PARAMETERS);
  const [otherToolsChanged, setOtherToolsChanged] = useState(false);

  // ==========================================
  // Initial Data Loading
  // ==========================================
  useEffect(() => {
    loadAllConfigs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadAllConfigs = async () => {
    setLoading(true);
    try {
      // 1. 載入 tool-parameters 設定
      if (window.electronAPI?.loadConfig) {
        const config = await window.electronAPI.loadConfig(CONFIG_NAME);
        if (config) {
          if (config.extractProjectsByType) {
            hasExtendedConfigRef.current = true;
          }

          // 擷取專案設定
          if (Array.isArray(config.extractProjects)) {
            // 如果專案項目缺少 type，預設歸入 adm
            const normalized = config.extractProjects.map((p) => ({
              ...p,
              type: p.type || 'adm',
            }));
            setProjects(normalized);
          } else if (config.extractProjectsByType) {
            const list = [];
            PROJECT_TYPES.forEach((t) => {
              const subList = config.extractProjectsByType[t] || [];
              subList.forEach((p) => list.push({ ...p, type: t }));
            });
            setProjects(list);
          }

          // GitLab 設定
          if (config.gitlabSettings) {
            setGitlabSettings({
              gitlabHost: config.gitlabSettings.gitlabHost || DEFAULT_GITLAB_SETTINGS.gitlabHost,
              defaultRef: config.gitlabSettings.defaultRef || DEFAULT_GITLAB_SETTINGS.defaultRef,
            });
          }

          // 其他工具設定（同時與 file-organizer、settings 同步最新狀態）
          const mergedOther = {
            filesList: {
              ...DEFAULT_TOOL_PARAMETERS.filesList,
              ...(config.otherToolParams?.filesList || {}),
            },
            fileOrganizer: {
              ...DEFAULT_TOOL_PARAMETERS.fileOrganizer,
              ...(config.otherToolParams?.fileOrganizer || {}),
            },
            systemLogs: {
              ...DEFAULT_TOOL_PARAMETERS.systemLogs,
              ...(config.otherToolParams?.systemLogs || {}),
            },
          };

          try {
            const orgCfg = await window.electronAPI.loadConfig('file-organizer');
            const savedOrg = orgCfg?.config || orgCfg;
            if (savedOrg && typeof savedOrg === 'object') {
              mergedOther.fileOrganizer = {
                basePath: savedOrg.basePath ?? mergedOther.fileOrganizer.basePath,
                checkInterval: savedOrg.checkInterval ?? mergedOther.fileOrganizer.checkInterval,
                excludeExtensions: Array.isArray(savedOrg.excludeExtensions)
                  ? savedOrg.excludeExtensions.join(', ')
                  : (savedOrg.excludeExtensions ?? mergedOther.fileOrganizer.excludeExtensions),
                excludeFolders: Array.isArray(savedOrg.excludeFolders)
                  ? savedOrg.excludeFolders.join(', ')
                  : (savedOrg.excludeFolders ?? mergedOther.fileOrganizer.excludeFolders),
              };
            }
          } catch {
            // ignore if file-organizer config does not exist yet
          }

          try {
            const sysSettings = await window.electronAPI.loadConfig('settings');
            if (sysSettings && typeof sysSettings === 'object') {
              mergedOther.systemLogs = {
                logPath: sysSettings.logPath ?? mergedOther.systemLogs.logPath,
                tempRetainDays:
                  Number(sysSettings.tempRetainDays) || mergedOther.systemLogs.tempRetainDays,
              };
            }
          } catch {
            // ignore if settings config does not exist yet
          }

          setOtherToolParams(mergedOther);
        }
      }

      // 2. 載入文采部署路徑設定 (regular.json)
      await loadNetFolderConfigData();
    } catch (error) {
      console.error('Failed to load tool-parameters config:', error);
      addNotification({
        type: 'error',
        message: `載入參數設定失敗: ${error.message}`,
      });
    } finally {
      setLoading(false);
    }
  };

  const loadNetFolderConfigData = async () => {
    setNetFolderLoading(true);
    try {
      if (window.electronAPI?.loadNetFolderConfig) {
        const result = await window.electronAPI.loadNetFolderConfig();
        if (result && result.success && result.config) {
          const cfg = result.config;
          // 確保 source_paths 內有 adm, admh, trans
          const mergedSourcePaths = {
            adm: { ...DEFAULT_NET_FOLDER_CONFIG.source_paths.adm, ...(cfg.source_paths?.adm || {}) },
            admh: { ...DEFAULT_NET_FOLDER_CONFIG.source_paths.admh, ...(cfg.source_paths?.admh || {}) },
            trans: { ...DEFAULT_NET_FOLDER_CONFIG.source_paths.trans, ...(cfg.source_paths?.trans || {}) },
          };
          const mergedPaths = {
            ...DEFAULT_NET_FOLDER_CONFIG.paths,
            ...(cfg.paths || {}),
          };
          setNetFolderConfig({
            ...DEFAULT_NET_FOLDER_CONFIG,
            ...cfg,
            source_paths: mergedSourcePaths,
            paths: mergedPaths,
          });
          setNetFolderChanged(false);
          return;
        }
      }
      // Fallback
      setNetFolderConfig(DEFAULT_NET_FOLDER_CONFIG);
      setNetFolderChanged(false);
    } catch (error) {
      console.warn('Load netfolder config error, using defaults:', error);
      setNetFolderConfig(DEFAULT_NET_FOLDER_CONFIG);
    } finally {
      setNetFolderLoading(false);
    }
  };

  // ==========================================
  // Section 1 Handlers: 文采部署路徑
  // ==========================================
  const handleSourcePathChange = (project, field, value) => {
    setNetFolderConfig((prev) => ({
      ...prev,
      source_paths: {
        ...prev.source_paths,
        [project]: {
          ...(prev.source_paths?.[project] || {}),
          [field]: value,
        },
      },
    }));
    setNetFolderChanged(true);
  };

  const handleSelectSourceFolder = async (project, field) => {
    try {
      if (!window.electronAPI?.selectDirectory) {
        return;
      }
      const result = await window.electronAPI.selectDirectory();
      if (result) {
        handleSourcePathChange(project, field, result);
      }
    } catch (error) {
      addNotification({
        type: 'error',
        message: `無法開啟資料夾選擇器: ${error.message}`,
      });
    }
  };

  const handleOpenFolder = async (folderPath) => {
    if (!folderPath) {
      return;
    }
    try {
      if (window.electronAPI?.openPath) {
        await window.electronAPI.openPath(folderPath);
      }
    } catch (error) {
      addNotification({
        type: 'error',
        message: `開啟路徑失敗: ${error.message}`,
      });
    }
  };

  const handlePathMappingChange = (key, value) => {
    setNetFolderConfig((prev) => ({
      ...prev,
      paths: {
        ...prev.paths,
        [key]: value,
      },
    }));
    setNetFolderChanged(true);
  };

  const handleOpenAddMappingDialog = () => {
    setNewMappingData({ key: '', value: '' });
    setNewMappingError('');
    setAddMappingOpen(true);
  };

  const handleSaveNewMapping = () => {
    const k = newMappingData.key.trim();
    const v = newMappingData.value.trim();
    if (!k) {
      setNewMappingError('來源鍵名為必填');
      return;
    }
    if (netFolderConfig.paths && netFolderConfig.paths[k]) {
      setNewMappingError('此鍵名已存在於映射規則中');
      return;
    }
    setNetFolderConfig((prev) => ({
      ...prev,
      paths: {
        ...prev.paths,
        [k]: v,
      },
    }));
    setNetFolderChanged(true);
    setAddMappingOpen(false);
    addNotification({
      type: 'success',
      message: `已新增映射規則: ${k}`,
    });
  };

  const handleDeleteMapping = (key) => {
    setNetFolderConfig((prev) => {
      const updated = { ...prev.paths };
      delete updated[key];
      return {
        ...prev,
        paths: updated,
      };
    });
    setNetFolderChanged(true);
    addNotification({
      type: 'info',
      message: `已移除映射規則: ${key}`,
    });
  };

  const handleSaveNetFolderConfig = async () => {
    try {
      if (window.electronAPI?.saveNetFolderConfig) {
        const result = await window.electronAPI.saveNetFolderConfig(netFolderConfig);
        if (result && result.success) {
          setNetFolderChanged(false);
          addNotification({
            type: 'success',
            message: '文采部署路徑與映射設定已儲存',
          });
          return;
        }
        throw new Error(result?.error || '儲存失敗');
      } else {
        setNetFolderChanged(false);
        addNotification({
          type: 'info',
          message: '示範模式：文采部署設定已儲存',
        });
      }
    } catch (error) {
      console.error('Failed to save netfolder config:', error);
      addNotification({
        type: 'error',
        message: `儲存文采部署設定失敗: ${error.message}`,
      });
    }
  };

  const handleResetNetFolderDefaults = () => {
    setNetFolderConfig(DEFAULT_NET_FOLDER_CONFIG);
    setNetFolderChanged(true);
    addNotification({
      type: 'info',
      message: '已載入文采部署預設設定值，請點擊「儲存部署設定」以確認生效',
    });
  };

  // ==========================================
  // Section 2 Handlers: 版本原始碼擷取專案
  // ==========================================
  const saveProjects = async (updatedProjects) => {
    try {
      // 依相容性保存格式
      const cleanList = updatedProjects.map((p) => {
        if (p.type && p.type !== 'adm') {
          return { name: p.name, projectPath: p.projectPath, type: p.type };
        }
        return { name: p.name, projectPath: p.projectPath };
      });

      const payload = {
        extractProjects: cleanList,
      };

      if (hasExtendedConfigRef.current) {
        payload.extractProjectsByType = {
          adm: updatedProjects.filter((p) => p.type === 'adm' || !p.type),
          admh: updatedProjects.filter((p) => p.type === 'admh'),
          trans: updatedProjects.filter((p) => p.type === 'trans'),
        };
      }

      if (window.electronAPI?.saveConfig) {
        await window.electronAPI.saveConfig(CONFIG_NAME, payload);
      }
      setProjects(updatedProjects);
      addNotification({
        type: 'success',
        message: '專案設定已儲存',
      });
    } catch (error) {
      console.error('Failed to save tool-parameters config:', error);
      addNotification({
        type: 'error',
        message: `儲存專案設定失敗: ${error.message}`,
      });
    }
  };

  const handleOpenDialog = (index = null) => {
    if (index !== null) {
      setEditingIndex(index);
      setFormData({
        name: projects[index].name,
        projectPath: projects[index].projectPath,
        type: projects[index].type || 'adm',
      });
    } else {
      setEditingIndex(null);
      setFormData({
        name: '',
        projectPath: '',
        type: projectFilter === 'all' ? 'adm' : projectFilter,
      });
    }
    setFormErrors({});
    setDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setDialogOpen(false);
    setEditingIndex(null);
    setFormErrors({});
  };

  const handleFormChange = (field) => (event) => {
    setFormData((prev) => ({ ...prev, [field]: event.target.value }));
    if (formErrors[field]) {
      setFormErrors((prev) => ({ ...prev, [field]: null }));
    }
  };

  const validateForm = () => {
    const errors = {};
    const trimmedName = formData.name.trim();
    const trimmedPath = formData.projectPath.trim();

    if (!trimmedName) {
      errors.name = '顯示名稱為必填欄位';
    } else {
      const isDuplicate = projects.some(
        (p, idx) => p.name === trimmedName && idx !== editingIndex
      );
      if (isDuplicate) {
        errors.name = '此名稱已存在，請使用不同的名稱';
      }
    }

    if (!trimmedPath) {
      errors.projectPath = 'GitLab 專案路徑為必填欄位';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSaveProject = async () => {
    if (!validateForm()) {
      return;
    }

    const newProject = {
      name: formData.name.trim(),
      projectPath: formData.projectPath.trim(),
    };

    if (formData.type && formData.type !== 'adm') {
      newProject.type = formData.type;
      hasExtendedConfigRef.current = true;
    }

    let updatedProjects;
    if (editingIndex !== null) {
      updatedProjects = projects.map((p, idx) =>
        idx === editingIndex ? newProject : p
      );
    } else {
      updatedProjects = [...projects, newProject];
    }

    await saveProjects(updatedProjects);
    handleCloseDialog();
  };

  const handleOpenDeleteDialog = (index) => {
    setDeleteIndex(index);
    setDeleteDialogOpen(true);
  };

  const handleCloseDeleteDialog = () => {
    setDeleteDialogOpen(false);
    setDeleteIndex(null);
  };

  const handleConfirmDelete = async () => {
    if (deleteIndex === null) {
      return;
    }
    const updatedProjects = projects.filter((_, idx) => idx !== deleteIndex);
    await saveProjects(updatedProjects);
    handleCloseDeleteDialog();
  };

  // Filtered projects for display
  const displayedProjects = projects.filter((p) => {
    if (projectFilter === 'all') {
      return true;
    }
    return (p.type || 'adm') === projectFilter;
  });

  // ==========================================
  // Section 3 Handlers: GitLab 伺服器連線
  // ==========================================
  const handleGitlabChange = (field) => (e) => {
    setGitlabSettings((prev) => ({ ...prev, [field]: e.target.value }));
    setGitlabChanged(true);
  };

  const handleSaveGitlabSettings = async () => {
    try {
      if (window.electronAPI?.saveConfig) {
        const current = (await window.electronAPI.loadConfig(CONFIG_NAME)) || {};
        await window.electronAPI.saveConfig(CONFIG_NAME, {
          ...current,
          gitlabSettings,
        });
      }
      setGitlabChanged(false);
      addNotification({
        type: 'success',
        message: 'GitLab 伺服器參數已儲存',
      });
    } catch (error) {
      addNotification({
        type: 'error',
        message: `儲存 GitLab 參數失敗: ${error.message}`,
      });
    }
  };

  // ==========================================
  // Section 4 Handlers: 其他工具參數
  // ==========================================
  const handleSelectToolFolder = async (section, field) => {
    try {
      if (!window.electronAPI?.selectDirectory) {
        return;
      }
      const result = await window.electronAPI.selectDirectory();
      if (result) {
        setOtherToolParams((prev) => ({
          ...prev,
          [section]: {
            ...prev[section],
            [field]: result,
          },
        }));
        setOtherToolsChanged(true);
      }
    } catch (error) {
      addNotification({
        type: 'error',
        message: `選取目錄失敗: ${error.message}`,
      });
    }
  };

  const handleSaveOtherTools = async () => {
    try {
      if (window.electronAPI?.saveConfig) {
        const current = (await window.electronAPI.loadConfig(CONFIG_NAME)) || {};
        await window.electronAPI.saveConfig(CONFIG_NAME, {
          ...current,
          otherToolParams,
        });

        // 同步寫入 file-organizer 設定，讓「下載自動分類器」與參數維護保持一致
        const orgParams = otherToolParams.fileOrganizer;
        if (orgParams) {
          const currentOrgRaw = await window.electronAPI.loadConfig('file-organizer');
          const currentOrg = (currentOrgRaw?.config || currentOrgRaw) || {};
          const parseCsv = (val, fallback) => {
            if (Array.isArray(val)) {
              return val;
            }
            if (typeof val === 'string') {
              return val.split(',').map((s) => s.trim()).filter(Boolean);
            }
            return fallback;
          };
          await window.electronAPI.saveConfig('file-organizer', {
            ...currentOrg,
            basePath: (orgParams.basePath || '').trim(),
            checkInterval: Number(orgParams.checkInterval) || 2,
            excludeExtensions: parseCsv(
              orgParams.excludeExtensions,
              currentOrg.excludeExtensions || ['tmp', 'crdownload', 'part', 'download']
            ),
            excludeFolders: parseCsv(
              orgParams.excludeFolders,
              currentOrg.excludeFolders || ['Organized', 'Temp', 'Cache']
            ),
          });
          if (fileOrganizer?.loadConfig) {
            await fileOrganizer.loadConfig(true);
          }
        }

        // 無論 logPath 是否為空，皆同步寫入 settings 的 logPath 與 tempRetainDays
        if (otherToolParams.systemLogs) {
          const currentSettings = (await window.electronAPI.loadConfig('settings')) || {};
          await window.electronAPI.saveConfig('settings', {
            ...currentSettings,
            logPath: (otherToolParams.systemLogs.logPath || '').trim(),
            tempRetainDays: Number(otherToolParams.systemLogs.tempRetainDays) || 5,
          });
        }
      }
      setOtherToolsChanged(false);
      addNotification({
        type: 'success',
        message: '其他工具參數已儲存',
      });
    } catch (error) {
      addNotification({
        type: 'error',
        message: `儲存工具參數失敗: ${error.message}`,
      });
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', py: 4 }}>
        <CircularProgress size={32} />
        <Typography sx={{ mt: 2 }}>載入參數設定中...</Typography>
      </Box>
    );
  }

  const currentSourcePaths = netFolderConfig.source_paths?.[sourceProjectType] || {};

  return (
    <Box sx={{ pb: 6 }}>
      {/* 頁面標頭 */}
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" component="h1" gutterBottom sx={{ fontWeight: 600 }}>
          參數維護
        </Typography>
        <Typography variant="body1" color="text.secondary">
          集中維護各工具的參數設定，包含文采部署路徑、版本原始碼擷取專案與其他工具預設值。
        </Typography>
      </Box>

      {/* ======================================================== */}
      {/* 區塊 1：文采部署路徑參數 (NetFolderMapper) */}
      {/* ======================================================== */}
      <Accordion defaultExpanded sx={{ mb: 2.5, borderRadius: '8px', overflow: 'hidden' }}>
        <AccordionSummary expandIcon={<ExpandIcon />}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flex: 1 }}>
            <FolderIcon color="primary" />
            <Box>
              <Typography variant="h6" sx={{ fontSize: '16px', fontWeight: 600 }}>
                文采部署路徑參數
              </Typography>
              <Typography variant="caption" color="text.secondary">
                維護 ADM (高行)、ADMH (最高行)、TRANS (傳輸) 之原始碼來源目錄與部署相對路徑映射規則
              </Typography>
            </Box>
            {netFolderChanged && (
              <Chip
                label="未儲存變更"
                size="small"
                color="warning"
                variant="outlined"
                sx={{ ml: 'auto', mr: 2, height: 22, fontSize: '11px' }}
              />
            )}
          </Box>
        </AccordionSummary>
        <AccordionDetails sx={{ pt: 1 }}>
          {netFolderLoading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}>
              <CircularProgress size={24} />
            </Box>
          ) : (
            <>
              {/* 主分頁：來源路徑 (source_paths) vs 對應路徑映射 (paths) */}
              <Tabs
                value={netFolderTab}
                onChange={(_, v) => setNetFolderTab(v)}
                sx={{ borderBottom: 1, borderColor: 'divider', mb: 2.5 }}
              >
                <Tab label="來源目錄設定 (source_paths)" sx={{ fontWeight: 500 }} />
                <Tab
                  label={`檔案映射規則 (paths · ${Object.keys(netFolderConfig.paths || {}).length} 項)`}
                  sx={{ fontWeight: 500 }}
                />
              </Tabs>

              {/* 1.1 來源路徑設定 */}
              {netFolderTab === 0 && (
                <Box>
                  {/* 專案類型切換 Tabs */}
                  <Box sx={{ mb: 2.5, borderBottom: 1, borderColor: 'divider' }}>
                    <Tabs
                      value={sourceProjectType}
                      onChange={(_, v) => setSourceProjectType(v)}
                      variant="scrollable"
                      scrollButtons="auto"
                    >
                      <Tab value="adm" label="ADM (高等行政法院)" />
                      <Tab value="admh" label="ADMH (最高行政法院)" />
                      <Tab value="trans" label="TRANS (傳輸/過渡專案)" />
                    </Tabs>
                  </Box>

                  {/* 4 個路徑設定欄位 */}
                  <Grid container spacing={2}>
                    {/* 1. 擴充路徑 base */}
                    <Grid item xs={12}>
                      <TextField
                        fullWidth
                        size="small"
                        label="擴充路徑 (base / extend 交付程式目錄)"
                        value={currentSourcePaths.base || ''}
                        onChange={(e) => handleSourcePathChange(sourceProjectType, 'base', e.target.value)}
                        placeholder="例如：D:\Projects\my-project-adm"
                        helperText="專案客製化程式碼根目錄，如 project-adm, project-admh 等"
                        InputProps={{
                          endAdornment: (
                            <InputAdornment position="end">
                              {currentSourcePaths.base && (
                                <Tooltip title="開啟此資料夾">
                                  <IconButton
                                    size="small"
                                    onClick={() => handleOpenFolder(currentSourcePaths.base)}
                                  >
                                    <OpenInNewIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              )}
                              <Tooltip title="瀏覽資料夾">
                                <IconButton
                                  size="small"
                                  onClick={() => handleSelectSourceFolder(sourceProjectType, 'base')}
                                >
                                  <FolderIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            </InputAdornment>
                          ),
                        }}
                      />
                    </Grid>

                    {/* 2. 基礎核心路徑 resources */}
                    <Grid item xs={12}>
                      <TextField
                        fullWidth
                        size="small"
                        label="基礎核心路徑 (resources / base 核心共用資源目錄)"
                        value={currentSourcePaths.resources || ''}
                        onChange={(e) => handleSourcePathChange(sourceProjectType, 'resources', e.target.value)}
                        placeholder="例如：D:\Projects\my-project-base"
                        helperText="基礎共用核心資源庫目錄"
                        InputProps={{
                          endAdornment: (
                            <InputAdornment position="end">
                              {currentSourcePaths.resources && (
                                <Tooltip title="開啟此資料夾">
                                  <IconButton
                                    size="small"
                                    onClick={() => handleOpenFolder(currentSourcePaths.resources)}
                                  >
                                    <OpenInNewIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              )}
                              <Tooltip title="瀏覽資料夾">
                                <IconButton
                                  size="small"
                                  onClick={() => handleSelectSourceFolder(sourceProjectType, 'resources')}
                                >
                                  <FolderIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            </InputAdornment>
                          ),
                        }}
                      />
                    </Grid>

                    {/* 3. DLL 路徑 dll */}
                    <Grid item xs={12} sm={6}>
                      <TextField
                        fullWidth
                        size="small"
                        label="DLL 二進位輸出路徑 (dll)"
                        value={currentSourcePaths.dll || ''}
                        onChange={(e) => handleSourcePathChange(sourceProjectType, 'dll', e.target.value)}
                        placeholder="例如：D:\Projects\my-project-net\bin\x86\Release"
                        helperText="主程式編譯後之 DLL 輸出目錄"
                        InputProps={{
                          endAdornment: (
                            <InputAdornment position="end">
                              {currentSourcePaths.dll && (
                                <Tooltip title="開啟此資料夾">
                                  <IconButton
                                    size="small"
                                    onClick={() => handleOpenFolder(currentSourcePaths.dll)}
                                  >
                                    <OpenInNewIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              )}
                              <Tooltip title="瀏覽資料夾">
                                <IconButton
                                  size="small"
                                  onClick={() => handleSelectSourceFolder(sourceProjectType, 'dll')}
                                >
                                  <FolderIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            </InputAdornment>
                          ),
                        }}
                      />
                    </Grid>

                    {/* 4. Proxy DLL 路徑 proxy */}
                    <Grid item xs={12} sm={6}>
                      <TextField
                        fullWidth
                        size="small"
                        label="Proxy DLL 二進位輸出路徑 (proxy)"
                        value={currentSourcePaths.proxy || ''}
                        onChange={(e) => handleSourcePathChange(sourceProjectType, 'proxy', e.target.value)}
                        placeholder="例如：D:\Projects\my-project-net\proxy\bin\x86\Release"
                        helperText="Proxy 模組編譯後之 DLL 輸出目錄"
                        InputProps={{
                          endAdornment: (
                            <InputAdornment position="end">
                              {currentSourcePaths.proxy && (
                                <Tooltip title="開啟此資料夾">
                                  <IconButton
                                    size="small"
                                    onClick={() => handleOpenFolder(currentSourcePaths.proxy)}
                                  >
                                    <OpenInNewIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              )}
                              <Tooltip title="瀏覽資料夾">
                                <IconButton
                                  size="small"
                                  onClick={() => handleSelectSourceFolder(sourceProjectType, 'proxy')}
                                >
                                  <FolderIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            </InputAdornment>
                          ),
                        }}
                      />
                    </Grid>
                  </Grid>
                </Box>
              )}

              {/* 1.2 檔案映射規則 (paths) */}
              {netFolderTab === 1 && (
                <Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                    <Typography variant="body2" color="text.secondary">
                      定義清單中的來源目錄關鍵字映射至目標部署結構的相對路徑。
                    </Typography>
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<AddIcon />}
                      onClick={handleOpenAddMappingDialog}
                    >
                      新增映射規則
                    </Button>
                  </Box>

                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                    {Object.entries(netFolderConfig.paths || {}).map(([key, value]) => (
                      <Box
                        key={key}
                        sx={{
                          display: 'grid',
                          gridTemplateColumns: { xs: '1fr', md: '200px 1fr 40px' },
                          gap: 1.5,
                          alignItems: 'center',
                          p: 1.25,
                          borderRadius: '6px',
                          border: '1px solid',
                          borderColor: 'divider',
                          backgroundColor: (t) =>
                            t.palette.mode === 'light' ? 'rgba(0,0,0,0.02)' : 'rgba(255,255,255,0.02)',
                        }}
                      >
                        <Typography
                          variant="body2"
                          sx={{
                            fontFamily: 'monospace',
                            fontWeight: 600,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {key}
                        </Typography>
                        <TextField
                          fullWidth
                          size="small"
                          value={value || ''}
                          onChange={(e) => handlePathMappingChange(key, e.target.value)}
                          placeholder="目標相對路徑..."
                          InputProps={{ sx: { fontFamily: 'monospace', fontSize: '13px' } }}
                        />
                        <Tooltip title="移除此規則">
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => handleDeleteMapping(key)}
                          >
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Box>
                    ))}
                  </Box>
                </Box>
              )}

              {/* 操作按鈕列 */}
              <Divider sx={{ my: 2.5 }} />
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Button
                  size="small"
                  variant="outlined"
                  color="inherit"
                  startIcon={<ResetIcon />}
                  onClick={handleResetNetFolderDefaults}
                >
                  載入預設部署參數
                </Button>
                <Box sx={{ display: 'flex', gap: 1.5 }}>
                  <Button
                    variant="contained"
                    color="primary"
                    startIcon={<SaveIcon />}
                    onClick={handleSaveNetFolderConfig}
                    disabled={!netFolderChanged}
                  >
                    儲存部署設定
                  </Button>
                </Box>
              </Box>
            </>
          )}
        </AccordionDetails>
      </Accordion>

      {/* ======================================================== */}
      {/* 區塊 2：版本原始碼擷取專案設定 (SourceExtract Projects) */}
      {/* ======================================================== */}
      <Accordion defaultExpanded sx={{ mb: 2.5, borderRadius: '8px', overflow: 'hidden' }}>
        <AccordionSummary expandIcon={<ExpandIcon />}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <CodeIcon color="primary" />
            <Box>
              <Typography variant="h6" sx={{ fontSize: '16px', fontWeight: 600 }}>
                專案設定
              </Typography>
              <Typography variant="caption" color="text.secondary">
                維護版本原始碼擷取功能使用的 GitLab 專案清單（可依 ADM、ADMH、TRANS 分類管理）
              </Typography>
            </Box>
          </Box>
        </AccordionSummary>
        <AccordionDetails sx={{ pt: 1 }}>
          {/* 操作與分類篩選 */}
          <Box
            sx={{
              display: 'flex',
              flexDirection: { xs: 'column', sm: 'row' },
              justifyContent: 'space-between',
              alignItems: { xs: 'flex-start', sm: 'center' },
              gap: 1.5,
              mb: 2,
            }}
          >
            <Tabs
              value={projectFilter}
              onChange={(_, v) => setProjectFilter(v)}
              sx={{
                minHeight: 36,
                '& .MuiTab-root': {
                  minHeight: 36,
                  py: 0.5,
                  px: 1.5,
                  fontSize: '13px',
                  fontWeight: 500,
                  textTransform: 'none',
                  color: 'text.secondary',
                  borderRadius: '6px',
                  transition: 'all 150ms ease-out',
                  '&.Mui-selected': {
                    color: 'primary.main',
                    fontWeight: 600,
                  },
                  '&:hover': {
                    color: 'text.primary',
                    backgroundColor: (t) =>
                      t.palette.mode === 'dark' ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)',
                  },
                },
              }}
            >
              <Tab value="all" label={`全部 (${projects.length})`} />
              <Tab
                value="adm"
                label={`ADM (${projects.filter((p) => p.type === 'adm' || !p.type).length})`}
              />
              <Tab
                value="admh"
                label={`ADMH (${projects.filter((p) => p.type === 'admh').length})`}
              />
              <Tab
                value="trans"
                label={`TRANS (${projects.filter((p) => p.type === 'trans').length})`}
              />
            </Tabs>
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Button
                variant="outlined"
                color="inherit"
                startIcon={<ResetIcon />}
                onClick={() => saveProjects(DEFAULT_EXTRACT_PROJECTS)}
                size="small"
              >
                載入預設專案
              </Button>
              <Button
                variant="contained"
                startIcon={<AddIcon />}
                onClick={() => handleOpenDialog()}
                size="small"
              >
                新增專案
              </Button>
            </Box>
          </Box>

          {/* 專案清單 */}
          {displayedProjects.length === 0 ? (
            <Box sx={{ py: 3, textAlign: 'center' }}>
              <Typography variant="body2" color="text.secondary">
                尚未設定任何專案。請新增專案以供「版本原始碼擷取」功能使用。
              </Typography>
            </Box>
          ) : (
            <List disablePadding sx={{ border: '1px solid', borderColor: 'divider', borderRadius: '6px' }}>
              {displayedProjects.map((project, idx) => {
                // Find index in overall projects array for editing/deleting
                const originalIndex = projects.findIndex((p) => p.name === project.name);
                return (
                  <ListItem
                    key={project.name}
                    divider={idx < displayedProjects.length - 1}
                    sx={{
                      '&:hover': {
                        backgroundColor: (t) =>
                          t.palette.mode === 'light' ? 'rgba(0,0,0,0.02)' : 'rgba(255,255,255,0.03)',
                      },
                    }}
                  >
                    <ListItemText
                      primary={
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                            {project.name}
                          </Typography>
                          <Chip
                            label={PROJECT_TYPE_SHORT_LABELS[project.type || 'adm'] || 'ADM'}
                            size="small"
                            variant="outlined"
                            color={
                              project.type === 'admh'
                                ? 'secondary'
                                : project.type === 'trans'
                                ? 'warning'
                                : 'primary'
                            }
                            sx={{ height: 18, fontSize: '10.5px' }}
                          />
                        </Box>
                      }
                      secondary={project.projectPath}
                    />
                    <ListItemSecondaryAction>
                      <Tooltip title="編輯">
                        <IconButton
                          size="small"
                          aria-label="編輯"
                          onClick={() => handleOpenDialog(originalIndex)}
                        >
                          <EditIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="刪除">
                        <IconButton
                          size="small"
                          color="error"
                          aria-label="刪除"
                          onClick={() => handleOpenDeleteDialog(originalIndex)}
                        >
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </ListItemSecondaryAction>
                  </ListItem>
                );
              })}
            </List>
          )}
        </AccordionDetails>
      </Accordion>

      {/* ======================================================== */}
      {/* 區塊 3：GitLab 連線與伺服器參數 */}
      {/* ======================================================== */}
      <Accordion sx={{ mb: 2.5, borderRadius: '8px', overflow: 'hidden' }}>
        <AccordionSummary expandIcon={<ExpandIcon />}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flex: 1 }}>
            <DnsIcon color="primary" />
            <Box>
              <Typography variant="h6" sx={{ fontSize: '16px', fontWeight: 600 }}>
                GitLab 連線與伺服器參數
              </Typography>
              <Typography variant="caption" color="text.secondary">
                設定 GitLab 異動抓取與原始碼擷取的預設主機位址與預設 Git Ref 分支
              </Typography>
            </Box>
            {gitlabChanged && (
              <Chip
                label="未儲存"
                size="small"
                color="warning"
                variant="outlined"
                sx={{ ml: 'auto', mr: 2, height: 22, fontSize: '11px' }}
              />
            )}
          </Box>
        </AccordionSummary>
        <AccordionDetails sx={{ pt: 1 }}>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={8}>
              <TextField
                fullWidth
                size="small"
                label="GitLab 主機 URL"
                value={gitlabSettings.gitlabHost}
                onChange={handleGitlabChange('gitlabHost')}
                placeholder="例如：https://gitlab.example.com"
                helperText="GitLab 伺服器主機網址（含協定 http:// 或 https://）"
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                fullWidth
                size="small"
                label="預設 Git 分支 / Ref"
                value={gitlabSettings.defaultRef}
                onChange={handleGitlabChange('defaultRef')}
                placeholder="例如：master 或 main"
                helperText="預設載入之分支或版本標籤名稱"
              />
            </Grid>
          </Grid>
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 2 }}>
            <Button
              variant="contained"
              size="small"
              startIcon={<SaveIcon />}
              onClick={handleSaveGitlabSettings}
              disabled={!gitlabChanged}
            >
              儲存 GitLab 參數
            </Button>
          </Box>
        </AccordionDetails>
      </Accordion>

      {/* ======================================================== */}
      {/* 區塊 4：其他工具預設參數 (清單、分類器與日誌) */}
      {/* ======================================================== */}
      <Accordion sx={{ borderRadius: '8px', overflow: 'hidden' }}>
        <AccordionSummary expandIcon={<ExpandIcon />}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flex: 1 }}>
            <TuneIcon color="primary" />
            <Box>
              <Typography variant="h6" sx={{ fontSize: '16px', fontWeight: 600 }}>
                其他工具預設參數 (清單產生器、自動分類器與系統日誌)
              </Typography>
              <Typography variant="caption" color="text.secondary">
                維護檔案清單產生器、檔案自動分類器以及日誌存放預設參數
              </Typography>
            </Box>
            {otherToolsChanged && (
              <Chip
                label="未儲存"
                size="small"
                color="warning"
                variant="outlined"
                sx={{ ml: 'auto', mr: 2, height: 22, fontSize: '11px' }}
              />
            )}
          </Box>
        </AccordionSummary>
        <AccordionDetails sx={{ pt: 1 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1.5 }}>
            1. 檔案清單產生器 (FilesList)
          </Typography>
          <Grid container spacing={2} sx={{ mb: 3 }}>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth size="small">
                <InputLabel>預設輸出格式</InputLabel>
                <Select
                  value={otherToolParams.filesList?.defaultFormat || 'excel'}
                  label="預設輸出格式"
                  onChange={(e) => {
                    setOtherToolParams((prev) => ({
                      ...prev,
                      filesList: { ...prev.filesList, defaultFormat: e.target.value },
                    }));
                    setOtherToolsChanged(true);
                  }}
                >
                  <MenuItem value="excel">Excel (.xlsx)</MenuItem>
                  <MenuItem value="json" disabled>JSON (.json) — 尚未支援</MenuItem>
                  <MenuItem value="txt" disabled>純文字清單 (.txt) — 尚未支援</MenuItem>
                  <MenuItem value="csv" disabled>CSV (.csv) — 尚未支援</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControlLabel
                control={
                  <Switch
                    checked={Boolean(otherToolParams.filesList?.defaultRecursive)}
                    onChange={(e) => {
                      setOtherToolParams((prev) => ({
                        ...prev,
                        filesList: { ...prev.filesList, defaultRecursive: e.target.checked },
                      }));
                      setOtherToolsChanged(true);
                    }}
                  />
                }
                label="預設搜尋包含子目錄 (遞迴搜尋)"
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                size="small"
                label="預設來源路徑"
                value={otherToolParams.filesList?.defaultSourcePath || ''}
                onChange={(e) => {
                  setOtherToolParams((prev) => ({
                    ...prev,
                    filesList: { ...prev.filesList, defaultSourcePath: e.target.value },
                  }));
                  setOtherToolsChanged(true);
                }}
                placeholder="留空則每次手動選擇"
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        onClick={() => handleSelectToolFolder('filesList', 'defaultSourcePath')}
                      >
                        <FolderIcon fontSize="small" />
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                size="small"
                label="預設輸出路徑"
                value={otherToolParams.filesList?.defaultOutputPath || ''}
                onChange={(e) => {
                  setOtherToolParams((prev) => ({
                    ...prev,
                    filesList: { ...prev.filesList, defaultOutputPath: e.target.value },
                  }));
                  setOtherToolsChanged(true);
                }}
                placeholder="留空則預設存於來源目錄"
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        onClick={() => handleSelectToolFolder('filesList', 'defaultOutputPath')}
                      >
                        <FolderIcon fontSize="small" />
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
              />
            </Grid>
          </Grid>

          <Divider sx={{ my: 2 }} />

          <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1.5 }}>
            2. 檔案自動分類器 (FileOrganizer)
          </Typography>
          <Grid container spacing={2} sx={{ mb: 3 }}>
            <Grid item xs={12} sm={8}>
              <TextField
                fullWidth
                size="small"
                label="預設整理目標基礎路徑 (basePath)"
                value={otherToolParams.fileOrganizer?.basePath || ''}
                onChange={(e) => {
                  setOtherToolParams((prev) => ({
                    ...prev,
                    fileOrganizer: { ...prev.fileOrganizer, basePath: e.target.value },
                  }));
                  setOtherToolsChanged(true);
                }}
                placeholder="例如：D:\OrganizedFiles"
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        onClick={() => handleSelectToolFolder('fileOrganizer', 'basePath')}
                      >
                        <FolderIcon fontSize="small" />
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="檢查間隔秒數"
                value={otherToolParams.fileOrganizer?.checkInterval || 2}
                onChange={(e) => {
                  setOtherToolParams((prev) => ({
                    ...prev,
                    fileOrganizer: { ...prev.fileOrganizer, checkInterval: Number(e.target.value) },
                  }));
                  setOtherToolsChanged(true);
                }}
                inputProps={{ min: 1, max: 60 }}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                size="small"
                label="排除副檔名"
                value={otherToolParams.fileOrganizer?.excludeExtensions || ''}
                onChange={(e) => {
                  setOtherToolParams((prev) => ({
                    ...prev,
                    fileOrganizer: { ...prev.fileOrganizer, excludeExtensions: e.target.value },
                  }));
                  setOtherToolsChanged(true);
                }}
                helperText="以逗號分隔，如：tmp, crdownload, part, download"
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                size="small"
                label="排除資料夾"
                value={otherToolParams.fileOrganizer?.excludeFolders || ''}
                onChange={(e) => {
                  setOtherToolParams((prev) => ({
                    ...prev,
                    fileOrganizer: { ...prev.fileOrganizer, excludeFolders: e.target.value },
                  }));
                  setOtherToolsChanged(true);
                }}
                helperText="以逗號分隔，如：Organized, Temp, Cache"
              />
            </Grid>
          </Grid>

          <Divider sx={{ my: 2 }} />

          <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1.5 }}>
            3. 系統日誌與暫存設定
          </Typography>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={8}>
              <TextField
                fullWidth
                size="small"
                label="日誌存放路徑"
                value={otherToolParams.systemLogs?.logPath || ''}
                onChange={(e) => {
                  setOtherToolParams((prev) => ({
                    ...prev,
                    systemLogs: { ...prev.systemLogs, logPath: e.target.value },
                  }));
                  setOtherToolsChanged(true);
                }}
                placeholder="留空則使用預設 logs 資料夾"
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        onClick={() => handleSelectToolFolder('systemLogs', 'logPath')}
                      >
                        <FolderIcon fontSize="small" />
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="暫存檔保留天數"
                value={otherToolParams.systemLogs?.tempRetainDays || 5}
                onChange={(e) => {
                  setOtherToolParams((prev) => ({
                    ...prev,
                    systemLogs: { ...prev.systemLogs, tempRetainDays: Number(e.target.value) },
                  }));
                  setOtherToolsChanged(true);
                }}
                inputProps={{ min: 1, max: 30 }}
                helperText="超過天數之暫存目錄自動清除"
              />
            </Grid>
          </Grid>

          <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 2.5 }}>
            <Button
              variant="contained"
              size="small"
              startIcon={<SaveIcon />}
              onClick={handleSaveOtherTools}
              disabled={!otherToolsChanged}
            >
              儲存工具參數
            </Button>
          </Box>
        </AccordionDetails>
      </Accordion>

      {/* ======================================================== */}
      {/* Dialogs */}
      {/* ======================================================== */}

      {/* 新增/編輯專案 Dialog */}
      <Dialog open={dialogOpen} onClose={handleCloseDialog} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>
          {editingIndex !== null ? '編輯專案' : '新增專案'}
        </DialogTitle>
        <DialogContent>
          <TextField
            fullWidth
            label="顯示名稱"
            value={formData.name}
            onChange={handleFormChange('name')}
            placeholder="例如：my-project 或 MyProject"
            required
            error={!!formErrors.name}
            helperText={formErrors.name}
            sx={{ mt: 2, mb: 2 }}
          />
          <TextField
            fullWidth
            label="GitLab 專案路徑"
            value={formData.projectPath}
            onChange={handleFormChange('projectPath')}
            placeholder="例如：group/my-project"
            required
            error={!!formErrors.projectPath}
            helperText={
              formErrors.projectPath ||
              '可填專案路徑（如 group/subgroup/project）或完整專案網址（如 https://gitlab.example.com/group/subgroup/project）'
            }
            sx={{ mb: 2 }}
          />
          <FormControl fullWidth>
            <InputLabel>專案類型</InputLabel>
            <Select
              value={formData.type || 'adm'}
              label="專案類型"
              onChange={(e) => setFormData((prev) => ({ ...prev, type: e.target.value }))}
            >
              <MenuItem value="adm">{PROJECT_TYPE_LABELS.adm}</MenuItem>
              <MenuItem value="admh">{PROJECT_TYPE_LABELS.admh}</MenuItem>
              <MenuItem value="trans">{PROJECT_TYPE_LABELS.trans}</MenuItem>
            </Select>
          </FormControl>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={handleCloseDialog}>取消</Button>
          <Button variant="contained" onClick={handleSaveProject}>
            {editingIndex !== null ? '更新' : '新增'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* 刪除專案確認 Dialog */}
      <Dialog open={deleteDialogOpen} onClose={handleCloseDeleteDialog}>
        <DialogTitle sx={{ fontWeight: 600 }}>確認刪除</DialogTitle>
        <DialogContent>
          <Typography>
            確定要刪除專案「{deleteIndex !== null ? projects[deleteIndex]?.name : ''}」嗎？此操作無法復原。
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={handleCloseDeleteDialog}>取消</Button>
          <Button variant="contained" color="error" onClick={handleConfirmDelete}>
            刪除
          </Button>
        </DialogActions>
      </Dialog>

      {/* 新增映射規則 Dialog */}
      <Dialog open={addMappingOpen} onClose={() => setAddMappingOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>新增路徑映射規則</DialogTitle>
        <DialogContent>
          <TextField
            fullWidth
            label="來源目錄鍵名 (Key)"
            value={newMappingData.key}
            onChange={(e) => setNewMappingData((prev) => ({ ...prev, key: e.target.value }))}
            placeholder="例如：plugin/special 或 context-menu/new"
            required
            error={Boolean(newMappingError)}
            helperText={newMappingError || '清單檔案中的相對路徑比對鍵名'}
            sx={{ mt: 2, mb: 2 }}
          />
          <TextField
            fullWidth
            label="目標部署相對路徑 (Value)"
            value={newMappingData.value}
            onChange={(e) => setNewMappingData((prev) => ({ ...prev, value: e.target.value }))}
            placeholder="例如：plugins\custom\special"
            helperText="整理後放置在目標資料夾內的相對路徑"
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setAddMappingOpen(false)}>取消</Button>
          <Button variant="contained" onClick={handleSaveNewMapping}>
            加入規則
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default Parameters;
