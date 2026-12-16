import React, { useMemo } from 'react';
import PropTypes from 'prop-types';
import { Box, Typography } from '@mui/material';
import { parseAnsi, styleToCss } from '../../utils/ansiParser';
import { terminalColors } from '../../theme/tokens/terminal';

/**
 * TerminalLine — 終端單行渲染元件 (design-system.md §5.16)
 */
function TerminalLine({ line, style, showLineNumber = false, showTimestamp = false, lineNumber }) {
  // Parse ANSI codes and memoize
  const segments = useMemo(() => {
    return parseAnsi(line.content || '');
  }, [line.content]);

  // Format timestamp
  const formattedTime = useMemo(() => {
    if (!showTimestamp || !line.timestamp) {
      return null;
    }
    const date = new Date(line.timestamp);
    return date.toLocaleTimeString('zh-TW', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }, [showTimestamp, line.timestamp]);

  // Get line type color from single source of truth
  const getTypeColor = () => {
    switch (line.type) {
      case 'stderr':
        return terminalColors.lineTypes.stderr;
      case 'info':
        return terminalColors.lineTypes.info;
      default:
        return terminalColors.lineTypes.stdout;
    }
  };

  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'flex-start',
        fontFamily: '"Fira Code", "JetBrains Mono", Monaco, Consolas, monospace',
        fontSize: 'calc(12.5px * var(--font-scale, 1))',
        lineHeight: 1.55,
        padding: '0 10px',
        minHeight: '22px',
        '&:hover': {
          backgroundColor: terminalColors.lineHover,
        },
        ...style,
      }}
    >
      {/* Line number */}
      {showLineNumber && (
        <Typography
          component="span"
          sx={{
            color: 'rgba(255, 255, 255, 0.3)',
            minWidth: '36px',
            textAlign: 'right',
            paddingRight: '12px',
            userSelect: 'none',
            fontFamily: 'inherit',
            fontSize: '11px',
            lineHeight: 'inherit',
          }}
        >
          {lineNumber}
        </Typography>
      )}

      {/* Timestamp */}
      {showTimestamp && formattedTime && (
        <Typography
          component="span"
          sx={{
            color: terminalColors.time,
            paddingRight: '10px',
            userSelect: 'none',
            fontFamily: 'inherit',
            fontSize: '11px',
            lineHeight: 'inherit',
          }}
        >
          {formattedTime}
        </Typography>
      )}

      {/* Content with ANSI colors */}
      <Box
        component="span"
        sx={{
          flex: 1,
          color: getTypeColor(),
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-all',
        }}
      >
        {segments.map((segment, index) => (
          <span key={index} style={styleToCss(segment.style)}>
            {segment.text}
          </span>
        ))}
      </Box>
    </Box>
  );
}

TerminalLine.propTypes = {
  line: PropTypes.shape({
    id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    content: PropTypes.string,
    timestamp: PropTypes.number,
    type: PropTypes.oneOf(['stdout', 'stderr', 'info']),
  }).isRequired,
  style: PropTypes.object,
  showLineNumber: PropTypes.bool,
  showTimestamp: PropTypes.bool,
  lineNumber: PropTypes.number,
};

export default React.memo(TerminalLine);
