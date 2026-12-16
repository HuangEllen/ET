import { useState, useCallback, useEffect } from 'react';
import { useApp } from '../context/AppContext';

/**
 * Custom hook for managing configuration via Electron IPC
 */
export function useConfig(configKey, defaultValue = null) {
  const { addNotification } = useApp();

  const [config, setConfig] = useState(defaultValue);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      if (window.electronAPI?.loadConfig) {
        const result = await window.electronAPI.loadConfig(configKey);
        setConfig(result ?? defaultValue);
      } else {
        // Demo mode - use default value
        setConfig(defaultValue);
      }
    } catch (err) {
      console.error(`Failed to load config ${configKey}:`, err);
      setError(err.message);
      setConfig(defaultValue);
    } finally {
      setLoading(false);
    }
  }, [configKey, defaultValue]);

  // Load config on mount
  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const saveConfig = useCallback(async (newConfig) => {
    try {
      if (window.electronAPI?.saveConfig) {
        await window.electronAPI.saveConfig(configKey, newConfig);
      }
      setConfig(newConfig);
      addNotification({
        type: 'success',
        message: '設定已儲存',
      });
      return true;
    } catch (err) {
      console.error(`Failed to save config ${configKey}:`, err);
      setError(err.message);
      addNotification({
        type: 'error',
        message: `儲存失敗: ${err.message}`,
      });
      return false;
    }
  }, [configKey, addNotification]);

  const updateConfig = useCallback((updates) => {
    setConfig((prev) => {
      if (typeof prev === 'object' && prev !== null) {
        return { ...prev, ...updates };
      }
      return updates;
    });
  }, []);

  const resetConfig = useCallback(async () => {
    try {
      if (window.electronAPI?.saveConfig) {
        await window.electronAPI.saveConfig(configKey, defaultValue);
      }
      setConfig(defaultValue);
      addNotification({
        type: 'info',
        message: '設定已重置',
      });
      return true;
    } catch (err) {
      setError(err.message);
      addNotification({
        type: 'error',
        message: `重置失敗: ${err.message}`,
      });
      return false;
    }
  }, [configKey, defaultValue, addNotification]);

  return {
    config,
    setConfig,
    loading,
    error,
    loadConfig,
    saveConfig,
    updateConfig,
    resetConfig,
  };
}

export default useConfig;
