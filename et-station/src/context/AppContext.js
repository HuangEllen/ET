import React, { createContext, useContext, useState, useCallback, useMemo, useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import { useTerminalOutput } from '../hooks/useTerminalOutput';

const DEFAULT_ORGANIZER_CONFIG = {
  monitorPaths: [],
  basePath: '',
  checkInterval: 2,
  namingStyle: 'counter',
  excludeExtensions: ['tmp', 'crdownload', 'part', 'download'],
  excludeFolders: ['Organized', 'Temp', 'Cache'],
};

const ORGANIZER_LOG_FILENAME = 'organizer-log.jsonl';
const ORGANIZER_CONFIG_KEY = 'file-organizer';

// Create the context
const AppContext = createContext(null);

/**
 * App Provider component that manages global application state
 */
export function AppProvider({ children }) {
  // Theme state
  const [theme, setTheme] = useState('light');
  const [fontSize, setFontSize] = useState('medium');
  const [themeLoaded, setThemeLoaded] = useState(false);

  // 套用主題的內部函數 (需要在 useEffect 之前定義)
  const applyTheme = useCallback((mode) => {
    if (mode === 'system') {
      const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
      setTheme(prefersDark ? 'dark' : 'light');
    } else {
      setTheme(mode);
    }
  }, []);

  // 啟動時載入已儲存的主題設定
  useEffect(() => {
    const loadSavedTheme = async () => {
      try {
        if (window.electronAPI?.loadConfig) {
          const config = await window.electronAPI.loadConfig('settings');
          if (config?.theme) {
            applyTheme(config.theme);
          }
          if (config?.fontSize) {
            setFontSize(config.fontSize);
          }
        }
      } catch (error) {
        console.error('Failed to load saved theme:', error);
      } finally {
        setThemeLoaded(true);
      }
    };
    loadSavedTheme();
  }, [applyTheme]);

  // 監聽系統主題變化
  useEffect(() => {
    const mediaQuery = window.matchMedia?.('(prefers-color-scheme: dark)');
    const handleChange = () => {
      // 只有在跟隨系統設定時才更新
      if (window.electronAPI?.loadConfig) {
        window.electronAPI.loadConfig('settings').then(config => {
          if (config?.theme === 'system') {
            setTheme(mediaQuery.matches ? 'dark' : 'light');
          }
        });
      }
    };

    mediaQuery?.addEventListener?.('change', handleChange);
    return () => mediaQuery?.removeEventListener?.('change', handleChange);
  }, []);

  // Sidebar state
  const [sidebarOpen, setSidebarOpen] = useState(true);

  // Pinned tools for dashboard (default: all pinned)
  const defaultPinned = ['files-list', 'file-tools', 'net-folder-mapper', 'gitlab-diff'];
  const [pinnedTools, setPinnedTools] = useState(defaultPinned);

  // Load pinned tools from config on mount
  useEffect(() => {
    const loadPinnedTools = async () => {
      try {
        if (window.electronAPI?.loadConfig) {
          const config = await window.electronAPI.loadConfig('pinned-tools');
          if (config?.pinned && Array.isArray(config.pinned)) {
            setPinnedTools(config.pinned);
          }
        }
      } catch (error) {
        // Config not found, use defaults
      }
    };
    loadPinnedTools();
  }, []);

  // Toggle pin for a tool
  const togglePinTool = useCallback((toolId) => {
    setPinnedTools((prev) => {
      const next = prev.includes(toolId)
        ? prev.filter((id) => id !== toolId)
        : [...prev, toolId];
      // Persist
      if (window.electronAPI?.saveConfig) {
        window.electronAPI.saveConfig('pinned-tools', { pinned: next }).catch(() => {});
      }
      return next;
    });
  }, []);

  // Running processes state
  const [runningProcesses, setRunningProcesses] = useState([]);

  // Notifications state
  const [notifications, setNotifications] = useState([]);

  // Toggle theme
  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  // Set theme directly (for Settings page)
  const setThemeMode = useCallback((mode) => {
    applyTheme(mode);
  }, [applyTheme]);

  // Set font size (for Settings page)
  const setFontSizeMode = useCallback((size) => {
    setFontSize(size);
  }, []);

  // Toggle sidebar
  const toggleSidebar = useCallback(() => {
    setSidebarOpen((prev) => !prev);
  }, []);

  // Add a running process
  const addProcess = useCallback((process) => {
    setRunningProcesses((prev) => [...prev, process]);
  }, []);

  // Remove a running process
  const removeProcess = useCallback((processId) => {
    setRunningProcesses((prev) => prev.filter((p) => p.id !== processId));
  }, []);

  // Add a notification
  const addNotification = useCallback((notification) => {
    const id = Date.now().toString();
    const newNotification = { ...notification, id };
    setNotifications((prev) => [...prev, newNotification]);

    // Auto-remove after 5 seconds
    setTimeout(() => {
      setNotifications((prev) => prev.filter((n) => n.id !== id));
    }, 5000);
  }, []);

  // Remove a notification
  const removeNotification = useCallback((notificationId) => {
    setNotifications((prev) => prev.filter((n) => n.id !== notificationId));
  }, []);

  // =============================================
  // 下載自動分類器（全域背景服務，可於狀態列與設定頁同步控制）
  // =============================================
  const organizerHomePathRef = useRef('');
  const [organizerConfig, setOrganizerConfig] = useState(DEFAULT_ORGANIZER_CONFIG);
  const organizerConfigRef = useRef(DEFAULT_ORGANIZER_CONFIG);
  const [organizerRunning, setOrganizerRunning] = useState(false);
  const [organizerLogEntries, setOrganizerLogEntries] = useState([]);
  const organizerProcessIdRef = useRef(null);
  const organizerUiProcessIdRef = useRef(null);
  const organizerAutoStartedRef = useRef(false);
  const organizerListenersRef = useRef({ output: null, error: null, exit: null });
  const organizerTerminal = useTerminalOutput({ maxLines: 2000 });

  useEffect(() => {
    organizerConfigRef.current = organizerConfig;
  }, [organizerConfig]);

  const cleanupOrganizerListeners = useCallback(() => {
    const { output, error, exit } = organizerListenersRef.current;
    if (typeof output === 'function') {
      output();
    }
    if (typeof error === 'function') {
      error();
    }
    if (typeof exit === 'function') {
      exit();
    }
    organizerListenersRef.current = { output: null, error: null, exit: null };
  }, []);

  const getOrganizerLogFilePath = useCallback((cfgOverride = null) => {
    const cfg = cfgOverride || organizerConfigRef.current;
    const base = cfg.basePath || `${organizerHomePathRef.current}\\Downloads\\Organized`;
    return `${base}\\${ORGANIZER_LOG_FILENAME}`;
  }, []);

  const loadOrganizerLog = useCallback(async () => {
    try {
      if (!window.electronAPI?.readTextFile) {
        return;
      }
      const content = await window.electronAPI.readTextFile(getOrganizerLogFilePath());
      if (!content) {
        setOrganizerLogEntries([]);
        return;
      }
      const entries = content
        .split('\n')
        .filter((line) => line.trim())
        .map((line) => {
          try {
            return JSON.parse(line);
          } catch {
            return null;
          }
        })
        .filter(Boolean)
        .reverse();
      setOrganizerLogEntries(entries);
    } catch {
      setOrganizerLogEntries([]);
    }
  }, [getOrganizerLogFilePath]);

  const loadOrganizerConfig = useCallback(
    async (silent = false) => {
      // 優先透過主程序向作業系統取得真實家目錄與下載資料夾（避免寫死使用者名稱，也支援自訂 Downloads 位置）
      let homePath = window.electronAPI?.getHomePath?.() || '';
      let downloadsPath = homePath ? `${homePath}\\Downloads` : '';

      try {
        if (window.electronAPI?.getSystemPaths) {
          const sys = await window.electronAPI.getSystemPaths();
          if (sys?.success) {
            if (sys.home) {
              homePath = sys.home;
            }
            if (sys.downloads) {
              downloadsPath = sys.downloads;
            }
          }
        }
      } catch {
        // fallback to getHomePath
      }

      organizerHomePathRef.current = homePath;

      try {
        if (window.electronAPI?.loadConfig) {
          const result = await window.electronAPI.loadConfig(ORGANIZER_CONFIG_KEY);
          const saved = result?.config || result;
          if (saved && typeof saved === 'object' && Object.keys(saved).length > 0) {
            const merged = { ...DEFAULT_ORGANIZER_CONFIG, ...saved };
            setOrganizerConfig(merged);
            organizerConfigRef.current = merged;
            if (!silent) {
              addNotification({ type: 'success', message: '設定已載入' });
            }
            return merged;
          }

          // 若尚未儲存過 file-organizer，回退讀取「參數維護 → 區塊 4」的預設值
          const toolParams = await window.electronAPI.loadConfig('tool-parameters');
          const paramOrg = toolParams?.otherToolParams?.fileOrganizer;
          if (paramOrg && typeof paramOrg === 'object') {
            const toArray = (v, fallbackArr) => {
              if (Array.isArray(v)) {
                return v;
              }
              if (typeof v === 'string' && v.trim()) {
                return v.split(',').map((s) => s.trim()).filter(Boolean);
              }
              return fallbackArr;
            };
            const mergedFromParams = {
              ...DEFAULT_ORGANIZER_CONFIG,
              monitorPaths: downloadsPath ? [downloadsPath] : [],
              basePath: paramOrg.basePath || (downloadsPath ? `${downloadsPath}\\Organized` : ''),
              checkInterval: Number(paramOrg.checkInterval) || DEFAULT_ORGANIZER_CONFIG.checkInterval,
              excludeExtensions: toArray(paramOrg.excludeExtensions, DEFAULT_ORGANIZER_CONFIG.excludeExtensions),
              excludeFolders: toArray(paramOrg.excludeFolders, DEFAULT_ORGANIZER_CONFIG.excludeFolders),
            };
            setOrganizerConfig(mergedFromParams);
            organizerConfigRef.current = mergedFromParams;
            return mergedFromParams;
          }
        }
      } catch (err) {
        if (!silent) {
          console.error('Failed to load file organizer config:', err);
        }
      }

      if (downloadsPath) {
        const fallback = {
          ...DEFAULT_ORGANIZER_CONFIG,
          monitorPaths: [downloadsPath],
          basePath: `${downloadsPath}\\Organized`,
        };
        setOrganizerConfig((prev) => {
          const next = {
            ...prev,
            monitorPaths: prev.monitorPaths.length === 0 ? fallback.monitorPaths : prev.monitorPaths,
            basePath: prev.basePath || fallback.basePath,
          };
          organizerConfigRef.current = next;
          return next;
        });
        return fallback;
      }

      return organizerConfigRef.current;
    },
    [addNotification]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await loadOrganizerConfig(true);
      if (cancelled || organizerAutoStartedRef.current) {
        return;
      }
      if (!window.electronAPI?.executePython) {
        return;
      }
      organizerAutoStartedRef.current = true;
      try {
        const appSettings = window.electronAPI?.loadConfig
          ? await window.electronAPI.loadConfig('settings')
          : null;
        const shouldAutoStart = appSettings?.autoStartOrganizer !== false;
        if (shouldAutoStart) {
          startOrganizer();
        }
      } catch {
        startOrganizer();
      }
    })();
    return () => {
      cancelled = true;
      cleanupOrganizerListeners();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadOrganizerConfig, cleanupOrganizerListeners]);

  const updateOrganizerConfig = useCallback((key, value) => {
    setOrganizerConfig((prev) => {
      const next = { ...prev, [key]: value };
      organizerConfigRef.current = next;
      return next;
    });
  }, []);

  const saveOrganizerConfig = useCallback(async () => {
    try {
      if (window.electronAPI?.saveConfig) {
        await window.electronAPI.saveConfig(ORGANIZER_CONFIG_KEY, organizerConfigRef.current);
        addNotification({ type: 'success', message: '設定已儲存' });
      }
    } catch {
      addNotification({ type: 'error', message: '儲存設定失敗' });
    }
  }, [addNotification]);

  const parseAndAppendOrganizerOutput = useCallback(
    (raw) => {
      const lines = raw.split('\n');
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) {
          continue;
        }
        try {
          const parsed = JSON.parse(trimmed);
          const prefix = `[${parsed.timestamp}] `;
          const ansiColor =
            parsed.type === 'SUCCESS'
              ? '\x1b[32m'
              : parsed.type === 'INFO'
                ? '\x1b[34m'
                : parsed.type === 'WARNING'
                  ? '\x1b[33m'
                  : parsed.type === 'ERROR'
                    ? '\x1b[31m'
                    : '\x1b[90m';
          organizerTerminal.appendOutput(`${ansiColor}${prefix}${parsed.message}\x1b[0m`);
        } catch {
          organizerTerminal.appendOutput(trimmed);
        }
      }
    },
    [organizerTerminal]
  );

  const startOrganizer = useCallback(async () => {
    if (organizerProcessIdRef.current) {
      return;
    }

    let activeConfig = organizerConfigRef.current;
    if (!activeConfig.monitorPaths || activeConfig.monitorPaths.length === 0) {
      activeConfig = await loadOrganizerConfig(true);
    }

    if (!activeConfig.monitorPaths || activeConfig.monitorPaths.length === 0) {
      addNotification({ type: 'warning', message: '請先於「設定 → 下載自動分類器」新增監控路徑' });
      return;
    }

    setOrganizerRunning(true);
    organizerTerminal.clear();

    const startTime = Date.now();
    const uiProcessId = startTime.toString();
    organizerUiProcessIdRef.current = uiProcessId;

    addProcess({
      id: uiProcessId,
      tool: '下載自動分類器',
      status: 'running',
      startTime,
    });

    try {
      if (!window.electronAPI?.executePython) {
        organizerTerminal.appendInfo('示範模式：監控已啟動');
        setOrganizerRunning(false);
        removeProcess(uiProcessId);
        organizerUiProcessIdRef.current = null;
        return;
      }

      const psArgs = {
        MonitorPaths: activeConfig.monitorPaths,
        BasePath: activeConfig.basePath || undefined,
        CheckInterval: activeConfig.checkInterval,
        NamingStyle: activeConfig.namingStyle,
        ExcludeExtensions: activeConfig.excludeExtensions,
        ExcludeFolders: activeConfig.excludeFolders,
        LogFile: getOrganizerLogFilePath(activeConfig),
      };

      const result = await window.electronAPI.executePython('ellen-file-organizer', psArgs);

      if (!result.success) {
        throw new Error(result.error || 'Execution failed');
      }

      const realProcessId = result.processId;
      organizerProcessIdRef.current = realProcessId;

      cleanupOrganizerListeners();

      organizerListenersRef.current.output = window.electronAPI.onPythonOutput((data) => {
        if (data.processId === realProcessId) {
          parseAndAppendOrganizerOutput(data.data || data.content || '');
        }
      });

      organizerListenersRef.current.error = window.electronAPI.onPythonError((data) => {
        if (data.processId === realProcessId) {
          organizerTerminal.appendError(data.error || data.content || '');
        }
      });

      organizerListenersRef.current.exit = window.electronAPI.onPythonExit(async (data) => {
        if (data.processId === realProcessId) {
          setOrganizerRunning(false);
          removeProcess(uiProcessId);
          organizerProcessIdRef.current = null;
          organizerUiProcessIdRef.current = null;
          organizerTerminal.appendInfo('監控已停止');
          cleanupOrganizerListeners();
          loadOrganizerLog();

          try {
            if (window.electronAPI?.addHistory) {
              await window.electronAPI.addHistory({
                tool: 'file-organizer',
                status: data.exitCode === 0 ? 'success' : 'error',
                duration: 0,
                args: activeConfig.monitorPaths,
                output: '下載自動分類器',
              });
            }
          } catch (err) {
            console.error('Failed to add history:', err);
          }
        }
      });
    } catch (err) {
      setOrganizerRunning(false);
      removeProcess(uiProcessId);
      organizerUiProcessIdRef.current = null;
      organizerProcessIdRef.current = null;
      organizerTerminal.appendError(`啟動失敗: ${err.message}`);
      addNotification({ type: 'error', message: `啟動失敗: ${err.message}` });
    }
  }, [
    loadOrganizerConfig,
    addNotification,
    organizerTerminal,
    addProcess,
    removeProcess,
    getOrganizerLogFilePath,
    cleanupOrganizerListeners,
    parseAndAppendOrganizerOutput,
    loadOrganizerLog,
  ]);

  const stopOrganizer = useCallback(async () => {
    if (organizerProcessIdRef.current && window.electronAPI?.cancelPython) {
      try {
        await window.electronAPI.cancelPython(organizerProcessIdRef.current);
        addNotification({ type: 'info', message: '正在停止下載自動分類器...' });
      } catch (err) {
        console.error('Cancel failed:', err);
      }
    }
  }, [addNotification]);

  const toggleOrganizer = useCallback(() => {
    if (organizerRunning) {
      stopOrganizer();
    } else {
      startOrganizer();
    }
  }, [organizerRunning, stopOrganizer, startOrganizer]);

  useEffect(() => {
    if (window.electronAPI?.syncTrayState) {
      window.electronAPI.syncTrayState({ organizerRunning });
    }
  }, [organizerRunning]);

  useEffect(() => {
    if (!window.electronAPI?.onTrayToggleOrganizer) {
      return undefined;
    }
    return window.electronAPI.onTrayToggleOrganizer(() => {
      toggleOrganizer();
    });
  }, [toggleOrganizer]);

  const fileOrganizer = useMemo(
    () => ({
      config: organizerConfig,
      isRunning: organizerRunning,
      logEntries: organizerLogEntries,
      terminal: organizerTerminal,
      updateConfig: updateOrganizerConfig,
      loadConfig: loadOrganizerConfig,
      saveConfig: saveOrganizerConfig,
      loadLog: loadOrganizerLog,
      start: startOrganizer,
      stop: stopOrganizer,
      toggle: toggleOrganizer,
    }),
    [
      organizerConfig,
      organizerRunning,
      organizerLogEntries,
      organizerTerminal,
      updateOrganizerConfig,
      loadOrganizerConfig,
      saveOrganizerConfig,
      loadOrganizerLog,
      startOrganizer,
      stopOrganizer,
      toggleOrganizer,
    ]
  );

  // Memoize the context value
  const value = useMemo(
    () => ({
      theme,
      fontSize,
      themeLoaded,
      sidebarOpen,
      pinnedTools,
      runningProcesses,
      notifications,
      fileOrganizer,
      toggleTheme,
      setThemeMode,
      setFontSizeMode,
      toggleSidebar,
      togglePinTool,
      addProcess,
      removeProcess,
      addNotification,
      removeNotification,
    }),
    [
      theme,
      fontSize,
      themeLoaded,
      sidebarOpen,
      pinnedTools,
      runningProcesses,
      notifications,
      fileOrganizer,
      toggleTheme,
      setThemeMode,
      setFontSizeMode,
      toggleSidebar,
      togglePinTool,
      addProcess,
      removeProcess,
      addNotification,
      removeNotification,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

AppProvider.propTypes = {
  children: PropTypes.node.isRequired,
};

/**
 * Custom hook to use the app context
 */
export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}

export default AppContext;
