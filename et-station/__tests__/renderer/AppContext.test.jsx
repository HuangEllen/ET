/**
 * Tests for AppContext
 */

import React from 'react';
import { render, screen, act } from '@testing-library/react';
import { AppProvider, useApp } from '../../src/context/AppContext';

// Test component to access context
function TestComponent() {
  const {
    theme,
    sidebarOpen,
    runningProcesses,
    notifications,
    toggleTheme,
    toggleSidebar,
    addProcess,
    removeProcess,
    addNotification,
  } = useApp();

  return (
    <div>
      <span data-testid="theme">{theme}</span>
      <span data-testid="sidebarOpen">{sidebarOpen.toString()}</span>
      <span data-testid="processCount">{runningProcesses.length}</span>
      <span data-testid="notificationCount">{notifications.length}</span>
      <button data-testid="toggleTheme" onClick={toggleTheme}>
        Toggle Theme
      </button>
      <button data-testid="toggleSidebar" onClick={toggleSidebar}>
        Toggle Sidebar
      </button>
      <button
        data-testid="addProcess"
        onClick={() => addProcess({ id: 'test', tool: 'test', status: 'running' })}
      >
        Add Process
      </button>
      <button data-testid="removeProcess" onClick={() => removeProcess('test')}>
        Remove Process
      </button>
      <button
        data-testid="addNotification"
        onClick={() => addNotification({ type: 'info', message: 'Test' })}
      >
        Add Notification
      </button>
    </div>
  );
}

describe('AppContext', () => {
  const renderWithProvider = () => {
    return render(
      <AppProvider>
        <TestComponent />
      </AppProvider>
    );
  };

  describe('initial state', () => {
    test('should have default theme as light', () => {
      renderWithProvider();
      expect(screen.getByTestId('theme')).toHaveTextContent('light');
    });

    test('should have sidebar open by default', () => {
      renderWithProvider();
      expect(screen.getByTestId('sidebarOpen')).toHaveTextContent('true');
    });

    test('should have empty running processes', () => {
      renderWithProvider();
      expect(screen.getByTestId('processCount')).toHaveTextContent('0');
    });

    test('should have empty notifications', () => {
      renderWithProvider();
      expect(screen.getByTestId('notificationCount')).toHaveTextContent('0');
    });
  });

  describe('theme toggle', () => {
    test('should toggle theme from light to dark', () => {
      renderWithProvider();

      act(() => {
        screen.getByTestId('toggleTheme').click();
      });

      expect(screen.getByTestId('theme')).toHaveTextContent('dark');
    });

    test('should toggle theme from dark to light', () => {
      renderWithProvider();

      act(() => {
        screen.getByTestId('toggleTheme').click();
        screen.getByTestId('toggleTheme').click();
      });

      expect(screen.getByTestId('theme')).toHaveTextContent('light');
    });
  });

  describe('sidebar toggle', () => {
    test('should toggle sidebar state', () => {
      renderWithProvider();

      act(() => {
        screen.getByTestId('toggleSidebar').click();
      });

      expect(screen.getByTestId('sidebarOpen')).toHaveTextContent('false');
    });
  });

  describe('process management', () => {
    test('should add process', () => {
      renderWithProvider();

      act(() => {
        screen.getByTestId('addProcess').click();
      });

      expect(screen.getByTestId('processCount')).toHaveTextContent('1');
    });

    test('should remove process', () => {
      renderWithProvider();

      act(() => {
        screen.getByTestId('addProcess').click();
        screen.getByTestId('removeProcess').click();
      });

      expect(screen.getByTestId('processCount')).toHaveTextContent('0');
    });
  });

  describe('notification management', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    test('should add notification', () => {
      renderWithProvider();

      act(() => {
        screen.getByTestId('addNotification').click();
      });

      expect(screen.getByTestId('notificationCount')).toHaveTextContent('1');
    });

    test('should auto-remove notification after 5 seconds', () => {
      renderWithProvider();

      act(() => {
        screen.getByTestId('addNotification').click();
      });

      expect(screen.getByTestId('notificationCount')).toHaveTextContent('1');

      act(() => {
        jest.advanceTimersByTime(5000);
      });

      expect(screen.getByTestId('notificationCount')).toHaveTextContent('0');
    });
  });

  describe('error handling', () => {
    test('should throw error when useApp is used outside provider', () => {
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

      expect(() => {
        render(<TestComponent />);
      }).toThrow('useApp must be used within an AppProvider');

      consoleError.mockRestore();
    });
  });
});
