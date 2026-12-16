import { useState, useCallback, useRef, useEffect } from 'react';

/**
 * Custom hook for managing terminal output with buffering and ANSI parsing
 */
export function useTerminalOutput(options = {}) {
  const {
    maxLines = 1000,
    autoScroll = true,
  } = options;

  const [lines, setLines] = useState([]);
  const [isScrolledToBottom, setIsScrolledToBottom] = useState(true);
  const containerRef = useRef(null);
  const lineIdRef = useRef(0);

  // Auto-scroll to bottom when new content is added
  useEffect(() => {
    if (autoScroll && isScrolledToBottom && containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [lines, autoScroll, isScrolledToBottom]);

  const appendOutput = useCallback((text) => {
    if (!text) {return;}

    const newLines = text.split('\n').map((content) => ({
      id: ++lineIdRef.current,
      content,
      timestamp: Date.now(),
      type: 'stdout',
    }));

    setLines((prev) => {
      const combined = [...prev, ...newLines];
      // Trim to max lines
      if (combined.length > maxLines) {
        return combined.slice(-maxLines);
      }
      return combined;
    });
  }, [maxLines]);

  const appendError = useCallback((text) => {
    if (!text) {return;}

    const newLines = text.split('\n').map((content) => ({
      id: ++lineIdRef.current,
      content,
      timestamp: Date.now(),
      type: 'stderr',
    }));

    setLines((prev) => {
      const combined = [...prev, ...newLines];
      if (combined.length > maxLines) {
        return combined.slice(-maxLines);
      }
      return combined;
    });
  }, [maxLines]);

  const appendInfo = useCallback((text) => {
    setLines((prev) => [
      ...prev,
      {
        id: ++lineIdRef.current,
        content: text,
        timestamp: Date.now(),
        type: 'info',
      },
    ]);
  }, []);

  const clear = useCallback(() => {
    setLines([]);
    lineIdRef.current = 0;
  }, []);

  const handleScroll = useCallback((event) => {
    const { scrollTop, scrollHeight, clientHeight } = event.target;
    const isAtBottom = scrollHeight - scrollTop - clientHeight < 10;
    setIsScrolledToBottom(isAtBottom);
  }, []);

  const scrollToBottom = useCallback(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
      setIsScrolledToBottom(true);
    }
  }, []);

  const scrollToTop = useCallback(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = 0;
      setIsScrolledToBottom(false);
    }
  }, []);

  // Get raw text content
  const getRawText = useCallback(() => {
    return lines.map((line) => line.content).join('\n');
  }, [lines]);

  // Filter lines by type
  const getFilteredLines = useCallback((types) => {
    if (!types || types.length === 0) {return lines;}
    return lines.filter((line) => types.includes(line.type));
  }, [lines]);

  return {
    lines,
    containerRef,
    isScrolledToBottom,
    appendOutput,
    appendError,
    appendInfo,
    clear,
    handleScroll,
    scrollToBottom,
    scrollToTop,
    getRawText,
    getFilteredLines,
  };
}

export default useTerminalOutput;
