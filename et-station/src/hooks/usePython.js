import { useState, useCallback, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';

/**
 * Custom hook for executing Python scripts via Electron IPC
 */
export function usePython() {
  const { addProcess, removeProcess, updateProcess, addNotification } = useApp();

  const [isRunning, setIsRunning] = useState(false);
  const [output, setOutput] = useState('');
  const [error, setError] = useState(null);
  const [exitCode, setExitCode] = useState(null);

  const processIdRef = useRef(null);
  const outputListenerRef = useRef(null);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (outputListenerRef.current) {
        // Remove listener
        outputListenerRef.current();
      }
    };
  }, []);

  const execute = useCallback(async (tool, args = [], options = {}) => {
    // Reset state
    setIsRunning(true);
    setOutput('');
    setError(null);
    setExitCode(null);

    const processId = Date.now().toString();
    processIdRef.current = processId;

    // Add to running processes
    addProcess({
      id: processId,
      tool,
      status: 'running',
      startTime: Date.now(),
    });

    try {
      // Set up output listener
      outputListenerRef.current = window.electronAPI.onPythonOutput((data) => {
        if (data.processId === processId) {
          setOutput((prev) => prev + data.content);
          updateProcess({
            id: processId,
            lastOutput: data.content,
          });
        }
      });

      // Execute Python script
      const result = await window.electronAPI.executePython(tool, args, {
        timeout: options.timeout || 300000, // 5 minutes default
        ...options,
      });

      setExitCode(result.exitCode);

      if (result.exitCode === 0) {
        addNotification({
          type: 'success',
          message: `${tool} 執行完成`,
        });
      } else {
        setError(`進程以代碼 ${result.exitCode} 結束`);
        addNotification({
          type: 'warning',
          message: `${tool} 執行完成，但有警告`,
        });
      }

      return result;
    } catch (err) {
      setError(err.message);
      addNotification({
        type: 'error',
        message: `執行失敗: ${err.message}`,
      });
      throw err;
    } finally {
      setIsRunning(false);
      removeProcess(processId);
      processIdRef.current = null;

      // Clean up listener
      if (outputListenerRef.current) {
        outputListenerRef.current();
        outputListenerRef.current = null;
      }
    }
  }, [addProcess, removeProcess, updateProcess, addNotification]);

  const cancel = useCallback(async () => {
    if (processIdRef.current) {
      try {
        await window.electronAPI.cancelPython(processIdRef.current);
        addNotification({
          type: 'info',
          message: '任務已取消',
        });
      } catch (err) {
        console.error('Cancel failed:', err);
      }
    }
  }, [addNotification]);

  const clearOutput = useCallback(() => {
    setOutput('');
    setError(null);
    setExitCode(null);
  }, []);

  return {
    execute,
    cancel,
    clearOutput,
    isRunning,
    output,
    error,
    exitCode,
  };
}

export default usePython;
