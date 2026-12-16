/**
 * Tests for useConfig hook
 */

import React from 'react';
import { renderHook, act, waitFor } from '@testing-library/react';
import { AppProvider } from '../../../src/context/AppContext';
import { useConfig } from '../../../src/hooks/useConfig';

// Wrapper component for providing context
const wrapper = ({ children }) => <AppProvider>{children}</AppProvider>;

describe('useConfig', () => {
  beforeEach(() => {
    // Reset window.electronAPI mock
    delete window.electronAPI;
  });

  describe('initialization', () => {
    test('should initialize with default value when no electronAPI', async () => {
      const defaultValue = { theme: 'light' };
      const { result } = renderHook(() => useConfig('settings', defaultValue), {
        wrapper,
      });

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.config).toEqual(defaultValue);
    });

    test('should set loading to true initially', () => {
      const { result } = renderHook(() => useConfig('test'), { wrapper });
      expect(result.current.loading).toBe(true);
    });

    test('should set error to null initially', () => {
      const { result } = renderHook(() => useConfig('test'), { wrapper });
      expect(result.current.error).toBe(null);
    });
  });

  describe('loadConfig', () => {
    test('should load config from electronAPI', async () => {
      const mockConfig = { key: 'value' };
      window.electronAPI = {
        loadConfig: jest.fn().mockResolvedValue(mockConfig),
      };

      const { result } = renderHook(() => useConfig('testKey'), { wrapper });

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.config).toEqual(mockConfig);
      expect(window.electronAPI.loadConfig).toHaveBeenCalledWith('testKey');
    });

    test('should use default value when loadConfig returns null', async () => {
      window.electronAPI = {
        loadConfig: jest.fn().mockResolvedValue(null),
      };

      const defaultValue = { default: true };
      const { result } = renderHook(() => useConfig('testKey', defaultValue), {
        wrapper,
      });

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.config).toEqual(defaultValue);
    });

    test('should handle loadConfig error', async () => {
      window.electronAPI = {
        loadConfig: jest.fn().mockRejectedValue(new Error('Load failed')),
      };

      const defaultValue = { fallback: true };
      const { result } = renderHook(() => useConfig('testKey', defaultValue), {
        wrapper,
      });

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.error).toBe('Load failed');
      expect(result.current.config).toEqual(defaultValue);
    });

    test('should be callable manually', async () => {
      window.electronAPI = {
        loadConfig: jest.fn().mockResolvedValue({ reloaded: true }),
      };

      const { result } = renderHook(() => useConfig('testKey'), { wrapper });

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        await result.current.loadConfig();
      });

      expect(window.electronAPI.loadConfig).toHaveBeenCalledTimes(2);
    });
  });

  describe('saveConfig', () => {
    test('should save config via electronAPI', async () => {
      window.electronAPI = {
        loadConfig: jest.fn().mockResolvedValue({}),
        saveConfig: jest.fn().mockResolvedValue(true),
      };

      const { result } = renderHook(() => useConfig('testKey'), { wrapper });

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      const newConfig = { updated: true };
      let saveResult;

      await act(async () => {
        saveResult = await result.current.saveConfig(newConfig);
      });

      expect(saveResult).toBe(true);
      expect(window.electronAPI.saveConfig).toHaveBeenCalledWith('testKey', newConfig);
      expect(result.current.config).toEqual(newConfig);
    });

    test('should update local config even without electronAPI', async () => {
      const { result } = renderHook(() => useConfig('testKey'), { wrapper });

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      const newConfig = { localOnly: true };
      await act(async () => {
        await result.current.saveConfig(newConfig);
      });

      expect(result.current.config).toEqual(newConfig);
    });

    test('should handle saveConfig error', async () => {
      window.electronAPI = {
        loadConfig: jest.fn().mockResolvedValue({}),
        saveConfig: jest.fn().mockRejectedValue(new Error('Save failed')),
      };

      const { result } = renderHook(() => useConfig('testKey'), { wrapper });

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      let saveResult;
      await act(async () => {
        saveResult = await result.current.saveConfig({ data: 'test' });
      });

      expect(saveResult).toBe(false);
      expect(result.current.error).toBe('Save failed');
    });
  });

  describe('updateConfig', () => {
    test('should update config locally without saving', async () => {
      const { result } = renderHook(
        () => useConfig('testKey', { a: 1, b: 2 }),
        { wrapper }
      );

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      act(() => {
        result.current.updateConfig({ b: 3, c: 4 });
      });

      expect(result.current.config).toEqual({ a: 1, b: 3, c: 4 });
    });

    test('should handle non-object config', async () => {
      const { result } = renderHook(() => useConfig('testKey', 'string'), {
        wrapper,
      });

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      act(() => {
        result.current.updateConfig('new string');
      });

      expect(result.current.config).toBe('new string');
    });
  });

  describe('resetConfig', () => {
    test('should reset to default value', async () => {
      window.electronAPI = {
        loadConfig: jest.fn().mockResolvedValue({ modified: true }),
        saveConfig: jest.fn().mockResolvedValue(true),
      };

      const defaultValue = { default: true };
      const { result } = renderHook(() => useConfig('testKey', defaultValue), {
        wrapper,
      });

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.config).toEqual({ modified: true });

      let resetResult;
      await act(async () => {
        resetResult = await result.current.resetConfig();
      });

      expect(resetResult).toBe(true);
      expect(result.current.config).toEqual(defaultValue);
      expect(window.electronAPI.saveConfig).toHaveBeenCalledWith('testKey', defaultValue);
    });

    test('should handle reset error', async () => {
      window.electronAPI = {
        loadConfig: jest.fn().mockResolvedValue({}),
        saveConfig: jest.fn().mockRejectedValue(new Error('Reset failed')),
      };

      const { result } = renderHook(() => useConfig('testKey', {}), { wrapper });

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      let resetResult;
      await act(async () => {
        resetResult = await result.current.resetConfig();
      });

      expect(resetResult).toBe(false);
      expect(result.current.error).toBe('Reset failed');
    });
  });

  describe('setConfig', () => {
    test('should allow direct config setting', async () => {
      const { result } = renderHook(() => useConfig('testKey'), { wrapper });

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      act(() => {
        result.current.setConfig({ direct: true });
      });

      expect(result.current.config).toEqual({ direct: true });
    });
  });
});
