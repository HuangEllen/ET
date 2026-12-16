import React, { useCallback, useRef, useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { Box, Paper } from '@mui/material';
import { FixedSizeList as List } from 'react-window';
import TerminalLine from './TerminalLine';
import TerminalToolbar from './TerminalToolbar';
import { stripAnsi } from '../../utils/ansiParser';
import { terminalColors } from '../../theme/tokens/terminal';

/**
 * TerminalOutput — 終端輸出顯示元件 (design-system.md §5.16)
 * 刻意維持 VS Code 深色, 不隨 light/dark 主題切換。
 */
function TerminalOutput({
  lines = [],
  height = 400,
  maxLines = 1000,
  autoScroll: initialAutoScroll = true,
  showLineNumbers = false,
  showTimestamps = false,
  onCopy,
  onClear,
}) {
  const listRef = useRef(null);
  const [autoScroll, setAutoScroll] = useState(initialAutoScroll);
  const [filterTypes, setFilterTypes] = useState(['stdout', 'stderr', 'info']);

  // Filter lines based on selected types
  const filteredLines = useMemo(() => {
    if (filterTypes.length === 3) {
      return lines;
    }
    return lines.filter((line) => filterTypes.includes(line.type));
  }, [lines, filterTypes]);

  // Truncate lines if exceeding maxLines
  const displayLines = useMemo(() => {
    if (filteredLines.length <= maxLines) {
      return filteredLines;
    }
    return filteredLines.slice(filteredLines.length - maxLines);
  }, [filteredLines, maxLines]);

  // Auto-scroll to bottom when new lines are added
  useEffect(() => {
    if (autoScroll && listRef.current && displayLines.length > 0) {
      listRef.current.scrollToItem(displayLines.length - 1, 'end');
    }
  }, [displayLines.length, autoScroll]);

  // Handle scroll to bottom
  const handleScrollToBottom = useCallback(() => {
    if (listRef.current && displayLines.length > 0) {
      listRef.current.scrollToItem(displayLines.length - 1, 'end');
    }
  }, [displayLines.length]);

  // Handle auto-scroll toggle
  const handleAutoScrollToggle = useCallback(() => {
    setAutoScroll((prev) => !prev);
  }, []);

  // Handle copy all output
  const handleCopy = useCallback(() => {
    const text = displayLines.map((line) => stripAnsi(line.content || '')).join('\n');

    navigator.clipboard.writeText(text).then(() => {
      if (onCopy) {
        onCopy();
      }
    });
  }, [displayLines, onCopy]);

  // Handle clear
  const handleClear = useCallback(() => {
    if (onClear) {
      onClear();
    }
  }, [onClear]);

  // Handle filter change
  const handleFilterChange = useCallback((newFilters) => {
    setFilterTypes(newFilters);
  }, []);

  // Row renderer for virtualized list
  const Row = useCallback(
    ({ index, style }) => {
      const line = displayLines[index];
      return (
        <TerminalLine
          line={line}
          style={style}
          showLineNumber={showLineNumbers}
          showTimestamp={showTimestamps}
          lineNumber={index + 1}
        />
      );
    },
    [displayLines, showLineNumbers, showTimestamps]
  );

  // Calculate item key
  const getItemKey = useCallback(
    (index) => {
      const line = displayLines[index];
      return line.id || `line-${index}`;
    },
    [displayLines]
  );

  return (
    <Paper
      elevation={0}
      sx={{
        backgroundColor: terminalColors.background,
        color: terminalColors.foreground,
        overflow: 'hidden',
        borderRadius: '8px',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Toolbar */}
      <TerminalToolbar
        onCopy={handleCopy}
        onClear={handleClear}
        onScrollToBottom={handleScrollToBottom}
        filterTypes={filterTypes}
        onFilterChange={handleFilterChange}
        lineCount={displayLines.length}
        isAutoScroll={autoScroll}
        onAutoScrollToggle={handleAutoScrollToggle}
      />

      {/* Output area */}
      <Box
        sx={{
          fontFamily: '"Fira Code", "JetBrains Mono", Monaco, Consolas, monospace',
          fontSize: 'calc(12.5px * var(--font-scale, 1))',
          lineHeight: 1.55,
          py: 0.5,
        }}
      >
        {displayLines.length === 0 ? (
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              height,
              color: terminalColors.empty,
              fontStyle: 'italic',
              fontSize: '12px',
            }}
          >
            尚無輸出紀錄，執行命令後將於此處顯示結果。
          </Box>
        ) : (
          <List
            ref={listRef}
            height={height}
            itemCount={displayLines.length}
            itemSize={22}
            width="100%"
            itemKey={getItemKey}
          >
            {Row}
          </List>
        )}
      </Box>
    </Paper>
  );
}

TerminalOutput.propTypes = {
  lines: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
      content: PropTypes.string,
      timestamp: PropTypes.number,
      type: PropTypes.oneOf(['stdout', 'stderr', 'info']),
    })
  ),
  height: PropTypes.number,
  maxLines: PropTypes.number,
  autoScroll: PropTypes.bool,
  showLineNumbers: PropTypes.bool,
  showTimestamps: PropTypes.bool,
  onCopy: PropTypes.func,
  onClear: PropTypes.func,
};

export default TerminalOutput;
