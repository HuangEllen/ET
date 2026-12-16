/**
 * Tests for useTerminalOutput hook
 */

import { renderHook, act } from '@testing-library/react';
import { useTerminalOutput } from '../../../src/hooks/useTerminalOutput';

describe('useTerminalOutput', () => {
  describe('initialization', () => {
    test('should initialize with empty lines', () => {
      const { result } = renderHook(() => useTerminalOutput());
      expect(result.current.lines).toEqual([]);
    });

    test('should initialize with isScrolledToBottom true', () => {
      const { result } = renderHook(() => useTerminalOutput());
      expect(result.current.isScrolledToBottom).toBe(true);
    });

    test('should accept custom options', () => {
      const { result } = renderHook(() =>
        useTerminalOutput({ maxLines: 500, autoScroll: false })
      );
      expect(result.current.lines).toEqual([]);
    });
  });

  describe('appendOutput', () => {
    test('should add single line of output', () => {
      const { result } = renderHook(() => useTerminalOutput());

      act(() => {
        result.current.appendOutput('Hello World');
      });

      expect(result.current.lines).toHaveLength(1);
      expect(result.current.lines[0].content).toBe('Hello World');
      expect(result.current.lines[0].type).toBe('stdout');
    });

    test('should add multiple lines from newline-separated text', () => {
      const { result } = renderHook(() => useTerminalOutput());

      act(() => {
        result.current.appendOutput('Line 1\nLine 2\nLine 3');
      });

      expect(result.current.lines).toHaveLength(3);
      expect(result.current.lines[0].content).toBe('Line 1');
      expect(result.current.lines[1].content).toBe('Line 2');
      expect(result.current.lines[2].content).toBe('Line 3');
    });

    test('should assign unique IDs to each line', () => {
      const { result } = renderHook(() => useTerminalOutput());

      act(() => {
        result.current.appendOutput('Line 1');
        result.current.appendOutput('Line 2');
      });

      const ids = result.current.lines.map((line) => line.id);
      expect(new Set(ids).size).toBe(ids.length);
    });

    test('should include timestamp', () => {
      const { result } = renderHook(() => useTerminalOutput());
      const before = Date.now();

      act(() => {
        result.current.appendOutput('Test');
      });

      const after = Date.now();
      expect(result.current.lines[0].timestamp).toBeGreaterThanOrEqual(before);
      expect(result.current.lines[0].timestamp).toBeLessThanOrEqual(after);
    });

    test('should ignore empty input', () => {
      const { result } = renderHook(() => useTerminalOutput());

      act(() => {
        result.current.appendOutput('');
        result.current.appendOutput(null);
        result.current.appendOutput(undefined);
      });

      expect(result.current.lines).toHaveLength(0);
    });

    test('should trim to maxLines', () => {
      const { result } = renderHook(() => useTerminalOutput({ maxLines: 5 }));

      act(() => {
        for (let i = 1; i <= 10; i++) {
          result.current.appendOutput(`Line ${i}`);
        }
      });

      expect(result.current.lines).toHaveLength(5);
      expect(result.current.lines[0].content).toBe('Line 6');
      expect(result.current.lines[4].content).toBe('Line 10');
    });
  });

  describe('appendError', () => {
    test('should add error line with stderr type', () => {
      const { result } = renderHook(() => useTerminalOutput());

      act(() => {
        result.current.appendError('Error message');
      });

      expect(result.current.lines).toHaveLength(1);
      expect(result.current.lines[0].content).toBe('Error message');
      expect(result.current.lines[0].type).toBe('stderr');
    });

    test('should handle multiple error lines', () => {
      const { result } = renderHook(() => useTerminalOutput());

      act(() => {
        result.current.appendError('Error 1\nError 2');
      });

      expect(result.current.lines).toHaveLength(2);
      expect(result.current.lines[0].type).toBe('stderr');
      expect(result.current.lines[1].type).toBe('stderr');
    });

    test('should ignore empty error input', () => {
      const { result } = renderHook(() => useTerminalOutput());

      act(() => {
        result.current.appendError('');
      });

      expect(result.current.lines).toHaveLength(0);
    });
  });

  describe('appendInfo', () => {
    test('should add info line', () => {
      const { result } = renderHook(() => useTerminalOutput());

      act(() => {
        result.current.appendInfo('Info message');
      });

      expect(result.current.lines).toHaveLength(1);
      expect(result.current.lines[0].content).toBe('Info message');
      expect(result.current.lines[0].type).toBe('info');
    });
  });

  describe('clear', () => {
    test('should clear all lines', () => {
      const { result } = renderHook(() => useTerminalOutput());

      act(() => {
        result.current.appendOutput('Line 1');
        result.current.appendOutput('Line 2');
        result.current.clear();
      });

      expect(result.current.lines).toHaveLength(0);
    });

    test('should reset line ID counter', () => {
      const { result } = renderHook(() => useTerminalOutput());

      act(() => {
        result.current.appendOutput('Line 1');
        result.current.appendOutput('Line 2');
        result.current.clear();
        result.current.appendOutput('New line');
      });

      expect(result.current.lines[0].id).toBe(1);
    });
  });

  describe('getRawText', () => {
    test('should return all content as joined text', () => {
      const { result } = renderHook(() => useTerminalOutput());

      act(() => {
        result.current.appendOutput('Line 1');
        result.current.appendOutput('Line 2');
        result.current.appendError('Error');
      });

      expect(result.current.getRawText()).toBe('Line 1\nLine 2\nError');
    });

    test('should return empty string for empty lines', () => {
      const { result } = renderHook(() => useTerminalOutput());
      expect(result.current.getRawText()).toBe('');
    });
  });

  describe('getFilteredLines', () => {
    test('should filter by type', () => {
      const { result } = renderHook(() => useTerminalOutput());

      act(() => {
        result.current.appendOutput('stdout line');
        result.current.appendError('stderr line');
        result.current.appendInfo('info line');
      });

      const stdoutLines = result.current.getFilteredLines(['stdout']);
      expect(stdoutLines).toHaveLength(1);
      expect(stdoutLines[0].type).toBe('stdout');

      const stderrLines = result.current.getFilteredLines(['stderr']);
      expect(stderrLines).toHaveLength(1);
      expect(stderrLines[0].type).toBe('stderr');
    });

    test('should return all lines when no filter specified', () => {
      const { result } = renderHook(() => useTerminalOutput());

      act(() => {
        result.current.appendOutput('stdout');
        result.current.appendError('stderr');
      });

      const allLines = result.current.getFilteredLines([]);
      expect(allLines).toHaveLength(2);
    });

    test('should filter by multiple types', () => {
      const { result } = renderHook(() => useTerminalOutput());

      act(() => {
        result.current.appendOutput('stdout');
        result.current.appendError('stderr');
        result.current.appendInfo('info');
      });

      const filtered = result.current.getFilteredLines(['stdout', 'stderr']);
      expect(filtered).toHaveLength(2);
    });
  });

  describe('scroll handling', () => {
    test('should update isScrolledToBottom on scroll', () => {
      const { result } = renderHook(() => useTerminalOutput());

      act(() => {
        result.current.handleScroll({
          target: {
            scrollTop: 0,
            scrollHeight: 1000,
            clientHeight: 100,
          },
        });
      });

      expect(result.current.isScrolledToBottom).toBe(false);
    });

    test('should detect when scrolled to bottom', () => {
      const { result } = renderHook(() => useTerminalOutput());

      act(() => {
        result.current.handleScroll({
          target: {
            scrollTop: 895,
            scrollHeight: 1000,
            clientHeight: 100,
          },
        });
      });

      expect(result.current.isScrolledToBottom).toBe(true);
    });
  });
});
