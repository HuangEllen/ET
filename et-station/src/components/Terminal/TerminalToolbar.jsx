import React from 'react';
import PropTypes from 'prop-types';
import {
  Box,
  IconButton,
  Tooltip,
  Typography,
  ToggleButton,
  ToggleButtonGroup,
  Divider,
} from '@mui/material';
import {
  Copy,
  Trash2,
  ArrowDown,
  Filter,
  CheckCircle2,
  AlertCircle,
  Info,
} from 'lucide-react';
import { terminalColors } from '../../theme/tokens/terminal';

/**
 * TerminalToolbar — 終端工具列 (design-system.md §5.16)
 */
function TerminalToolbar({
  onCopy,
  onClear,
  onScrollToBottom,
  filterTypes = ['stdout', 'stderr', 'info'],
  onFilterChange,
  lineCount = 0,
  isAutoScroll = true,
  onAutoScrollToggle,
}) {
  const handleFilterChange = (event, newFilters) => {
    if (onFilterChange) {
      // Ensure at least one filter is always selected
      if (newFilters.length > 0) {
        onFilterChange(newFilters);
      }
    }
  };

  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        px: 1.25,
        height: 32,
        minHeight: 32,
        maxHeight: 32,
        borderBottom: `1px solid ${terminalColors.toolbarBorder}`,
        backgroundColor: terminalColors.toolbarBackground,
        userSelect: 'none',
      }}
    >
      {/* Left side - Filter toggles */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', color: 'rgba(255, 255, 255, 0.4)' }}>
          <Filter size={13} />
        </Box>
        <ToggleButtonGroup
          value={filterTypes}
          onChange={handleFilterChange}
          size="small"
          aria-label="輸出篩選"
          sx={{ height: 22 }}
        >
          <ToggleButton
            value="stdout"
            aria-label="一般輸出"
            sx={{
              height: 22,
              px: 0.75,
              py: 0,
              fontSize: '11px',
              textTransform: 'none',
              color: 'rgba(255, 255, 255, 0.55)',
              borderColor: 'rgba(255, 255, 255, 0.1)',
              borderRadius: '4px',
              display: 'flex',
              gap: 0.5,
              '&.Mui-selected': {
                backgroundColor: 'rgba(255, 255, 255, 0.1)',
                color: terminalColors.lineTypes.stdout,
              },
            }}
          >
            <CheckCircle2 size={11} />
            <span>stdout</span>
          </ToggleButton>
          <ToggleButton
            value="stderr"
            aria-label="錯誤輸出"
            sx={{
              height: 22,
              px: 0.75,
              py: 0,
              fontSize: '11px',
              textTransform: 'none',
              color: 'rgba(255, 255, 255, 0.55)',
              borderColor: 'rgba(255, 255, 255, 0.1)',
              borderRadius: '4px',
              display: 'flex',
              gap: 0.5,
              '&.Mui-selected': {
                backgroundColor: 'rgba(244, 135, 113, 0.15)',
                color: terminalColors.lineTypes.stderr,
              },
            }}
          >
            <AlertCircle size={11} />
            <span>stderr</span>
          </ToggleButton>
          <ToggleButton
            value="info"
            aria-label="資訊輸出"
            sx={{
              height: 22,
              px: 0.75,
              py: 0,
              fontSize: '11px',
              textTransform: 'none',
              color: 'rgba(255, 255, 255, 0.55)',
              borderColor: 'rgba(255, 255, 255, 0.1)',
              borderRadius: '4px',
              display: 'flex',
              gap: 0.5,
              '&.Mui-selected': {
                backgroundColor: 'rgba(79, 193, 255, 0.15)',
                color: terminalColors.lineTypes.info,
              },
            }}
          >
            <Info size={11} />
            <span>info</span>
          </ToggleButton>
        </ToggleButtonGroup>
      </Box>

      {/* Right side - Actions */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
        {/* Line count */}
        <Typography
          sx={{
            fontSize: '11px',
            fontFamily: 'var(--font-mono, monospace)',
            color: 'rgba(255, 255, 255, 0.35)',
            mr: 0.5,
          }}
        >
          {lineCount} 行
        </Typography>

        <Divider
          orientation="vertical"
          flexItem
          sx={{ mx: 0.5, my: 0.5, borderColor: 'rgba(255, 255, 255, 0.1)' }}
        />

        {/* Auto-scroll toggle */}
        <Tooltip title={isAutoScroll ? '自動捲動：開啟' : '自動捲動：關閉'}>
          <IconButton
            size="small"
            onClick={onAutoScrollToggle}
            sx={{
              width: 22,
              height: 22,
              borderRadius: '4px',
              color: isAutoScroll ? 'success.main' : 'rgba(255, 255, 255, 0.4)',
              '&:hover': {
                backgroundColor: terminalColors.btnHover,
                color: '#FFFFFF',
              },
            }}
          >
            <ArrowDown size={13} />
          </IconButton>
        </Tooltip>

        {/* Scroll to bottom */}
        <Tooltip title="捲動至底部">
          <IconButton
            size="small"
            onClick={onScrollToBottom}
            sx={{
              width: 22,
              height: 22,
              borderRadius: '4px',
              color: 'rgba(255, 255, 255, 0.65)',
              '&:hover': {
                backgroundColor: terminalColors.btnHover,
                color: '#FFFFFF',
              },
            }}
          >
            <ArrowDown size={13} />
          </IconButton>
        </Tooltip>

        {/* Copy all */}
        <Tooltip title="複製所有終端內容">
          <IconButton
            size="small"
            onClick={onCopy}
            sx={{
              width: 22,
              height: 22,
              borderRadius: '4px',
              color: 'rgba(255, 255, 255, 0.65)',
              '&:hover': {
                backgroundColor: terminalColors.btnHover,
                color: '#FFFFFF',
              },
            }}
          >
            <Copy size={13} />
          </IconButton>
        </Tooltip>

        {/* Clear */}
        <Tooltip title="清空終端輸出">
          <IconButton
            size="small"
            onClick={onClear}
            sx={{
              width: 22,
              height: 22,
              borderRadius: '4px',
              color: 'rgba(255, 255, 255, 0.65)',
              '&:hover': {
                backgroundColor: terminalColors.btnHover,
                color: '#FFFFFF',
              },
            }}
          >
            <Trash2 size={13} />
          </IconButton>
        </Tooltip>
      </Box>
    </Box>
  );
}

TerminalToolbar.propTypes = {
  onCopy: PropTypes.func,
  onClear: PropTypes.func,
  onScrollToBottom: PropTypes.func,
  filterTypes: PropTypes.arrayOf(PropTypes.oneOf(['stdout', 'stderr', 'info'])),
  onFilterChange: PropTypes.func,
  lineCount: PropTypes.number,
  isAutoScroll: PropTypes.bool,
  onAutoScrollToggle: PropTypes.func,
};

export default React.memo(TerminalToolbar);
