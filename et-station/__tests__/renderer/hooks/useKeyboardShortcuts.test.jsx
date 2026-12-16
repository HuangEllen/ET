/**
 * Tests for useKeyboardShortcuts hook
 */

import React from 'react';
import { renderHook, act } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { AppProvider } from '../../../src/context/AppContext';
import { useKeyboardShortcuts } from '../../../src/hooks/useKeyboardShortcuts';

// Mock react-router-dom useNavigate
const mockNavigate = jest.fn();
jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useNavigate: () => mockNavigate,
}));

// Wrapper component for providing context
const AllProviders = ({ children }) => (
  <AppProvider>
    <BrowserRouter>{children}</BrowserRouter>
  </AppProvider>
);

const wrapper = ({ children }) => <AllProviders>{children}</AllProviders>;

describe('useKeyboardShortcuts', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('shortcuts list', () => {
    test('should return shortcuts list', () => {
      const { result } = renderHook(() => useKeyboardShortcuts(), { wrapper });

      expect(result.current.shortcuts).toBeDefined();
      expect(Array.isArray(result.current.shortcuts)).toBe(true);
      expect(result.current.shortcuts.length).toBeGreaterThan(0);
    });

    test('should include navigation shortcuts', () => {
      const { result } = renderHook(() => useKeyboardShortcuts(), { wrapper });

      const navShortcuts = result.current.shortcuts.filter((s) =>
        s.keys.startsWith('Ctrl+')
      );
      expect(navShortcuts.length).toBeGreaterThan(0);
    });

    test('should include theme toggle shortcut', () => {
      const { result } = renderHook(() => useKeyboardShortcuts(), { wrapper });

      const themeShortcut = result.current.shortcuts.find((s) =>
        s.keys.includes('Ctrl+Shift+T')
      );
      expect(themeShortcut).toBeDefined();
    });

    test('should include help shortcut', () => {
      const { result } = renderHook(() => useKeyboardShortcuts(), { wrapper });

      const helpShortcut = result.current.shortcuts.find((s) =>
        s.keys.includes('Ctrl+/')
      );
      expect(helpShortcut).toBeDefined();
    });
  });

  describe('keyboard event handling', () => {
    test('should navigate on Ctrl+1', () => {
      renderHook(() => useKeyboardShortcuts(), { wrapper });

      act(() => {
        const event = new KeyboardEvent('keydown', {
          key: '1',
          ctrlKey: true,
          bubbles: true,
        });
        window.dispatchEvent(event);
      });

      expect(mockNavigate).toHaveBeenCalledWith('/');
    });

    test('should navigate on Ctrl+2', () => {
      renderHook(() => useKeyboardShortcuts(), { wrapper });

      act(() => {
        const event = new KeyboardEvent('keydown', {
          key: '2',
          ctrlKey: true,
          bubbles: true,
        });
        window.dispatchEvent(event);
      });

      expect(mockNavigate).toHaveBeenCalledWith('/files-list');
    });

    test('should navigate on Ctrl+3', () => {
      renderHook(() => useKeyboardShortcuts(), { wrapper });

      act(() => {
        const event = new KeyboardEvent('keydown', {
          key: '3',
          ctrlKey: true,
          bubbles: true,
        });
        window.dispatchEvent(event);
      });

      expect(mockNavigate).toHaveBeenCalledWith('/net-folder');
    });

    test('should navigate on Ctrl+4', () => {
      renderHook(() => useKeyboardShortcuts(), { wrapper });

      act(() => {
        const event = new KeyboardEvent('keydown', {
          key: '4',
          ctrlKey: true,
          bubbles: true,
        });
        window.dispatchEvent(event);
      });

      expect(mockNavigate).toHaveBeenCalledWith('/history');
    });

    test('should navigate on Ctrl+5', () => {
      renderHook(() => useKeyboardShortcuts(), { wrapper });

      act(() => {
        const event = new KeyboardEvent('keydown', {
          key: '5',
          ctrlKey: true,
          bubbles: true,
        });
        window.dispatchEvent(event);
      });

      expect(mockNavigate).toHaveBeenCalledWith('/settings');
    });

    test('should call onShowHelp on Ctrl+/', () => {
      const onShowHelp = jest.fn();
      renderHook(() => useKeyboardShortcuts({ onShowHelp }), { wrapper });

      act(() => {
        const event = new KeyboardEvent('keydown', {
          key: '/',
          ctrlKey: true,
          bubbles: true,
        });
        window.dispatchEvent(event);
      });

      expect(onShowHelp).toHaveBeenCalled();
    });

    test('should call onCloseDialog on Escape', () => {
      const onCloseDialog = jest.fn();
      renderHook(() => useKeyboardShortcuts({ onCloseDialog }), { wrapper });

      act(() => {
        const event = new KeyboardEvent('keydown', {
          key: 'Escape',
          bubbles: true,
        });
        window.dispatchEvent(event);
      });

      expect(onCloseDialog).toHaveBeenCalled();
    });

    test('should not trigger shortcuts when typing in input', () => {
      const onShowHelp = jest.fn();
      renderHook(() => useKeyboardShortcuts({ onShowHelp }), { wrapper });

      // Create a mock input element
      const input = document.createElement('input');
      document.body.appendChild(input);
      input.focus();

      act(() => {
        const event = new KeyboardEvent('keydown', {
          key: '/',
          ctrlKey: true,
          bubbles: true,
          target: input,
        });
        // Manually set target since KeyboardEvent doesn't respect target in constructor
        Object.defineProperty(event, 'target', { value: input });
        window.dispatchEvent(event);
      });

      expect(onShowHelp).not.toHaveBeenCalled();

      document.body.removeChild(input);
    });

    test('should allow Escape in input fields', () => {
      const onCloseDialog = jest.fn();
      renderHook(() => useKeyboardShortcuts({ onCloseDialog }), { wrapper });

      // Create a mock input element
      const input = document.createElement('input');
      document.body.appendChild(input);

      act(() => {
        const event = new KeyboardEvent('keydown', {
          key: 'Escape',
          bubbles: true,
        });
        Object.defineProperty(event, 'target', { value: input });
        window.dispatchEvent(event);
      });

      expect(onCloseDialog).toHaveBeenCalled();

      document.body.removeChild(input);
    });

    test('should not trigger without correct modifier keys', () => {
      renderHook(() => useKeyboardShortcuts(), { wrapper });

      act(() => {
        // Just '1' without Ctrl
        const event = new KeyboardEvent('keydown', {
          key: '1',
          ctrlKey: false,
          bubbles: true,
        });
        window.dispatchEvent(event);
      });

      expect(mockNavigate).not.toHaveBeenCalled();
    });

    test('should ignore unregistered keys', () => {
      const onShowHelp = jest.fn();
      renderHook(() => useKeyboardShortcuts({ onShowHelp }), { wrapper });

      act(() => {
        const event = new KeyboardEvent('keydown', {
          key: 'x',
          ctrlKey: true,
          bubbles: true,
        });
        window.dispatchEvent(event);
      });

      expect(onShowHelp).not.toHaveBeenCalled();
      expect(mockNavigate).not.toHaveBeenCalled();
    });
  });

  describe('cleanup', () => {
    test('should remove event listener on unmount', () => {
      const removeEventListenerSpy = jest.spyOn(window, 'removeEventListener');

      const { unmount } = renderHook(() => useKeyboardShortcuts(), { wrapper });

      unmount();

      expect(removeEventListenerSpy).toHaveBeenCalledWith(
        'keydown',
        expect.any(Function)
      );

      removeEventListenerSpy.mockRestore();
    });
  });
});
