import React from 'react';
import PropTypes from 'prop-types';
import { Box, Typography } from '@mui/material';
import { Loader2 } from 'lucide-react';

/**
 * Spinner — 旋轉載入圖示
 */
export function Spinner({ size = 16, color = 'primary.main', sx = {} }) {
  return (
    <Box
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        color,
        animation: 'spin 1s linear infinite',
        '@keyframes spin': {
          '0%': { transform: 'rotate(0deg)' },
          '100%': { transform: 'rotate(360deg)' },
        },
        ...sx,
      }}
    >
      <Loader2 size={size} />
    </Box>
  );
}

Spinner.propTypes = {
  size: PropTypes.number,
  color: PropTypes.string,
  sx: PropTypes.object,
};

/**
 * PanelLoading — 面板內置中載入中狀態 (design-system.md §5.21)
 */
export function PanelLoading({ message = '載入中...', minHeight = 160, sx = {} }) {
  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 1.5,
        minHeight,
        color: 'text.secondary',
        ...sx,
      }}
    >
      <Spinner size={24} />
      {message && (
        <Typography sx={{ fontSize: 'calc(12.5px * var(--font-scale, 1))', color: 'text.tertiary' }}>
          {message}
        </Typography>
      )}
    </Box>
  );
}

PanelLoading.propTypes = {
  message: PropTypes.node,
  minHeight: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  sx: PropTypes.object,
};

/**
 * ProgressBar — 漸層進度條 (design-system.md §5.15)
 */
export function ProgressBar({
  value = 0,
  height = 6,
  indeterminate = false,
  sx = {},
}) {
  const clamped = Math.min(100, Math.max(0, value));

  return (
    <Box
      sx={{
        width: '100%',
        height,
        borderRadius: 999,
        backgroundColor: (t) =>
          t.palette.mode === 'light' ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.08)',
        overflow: 'hidden',
        position: 'relative',
        ...sx,
      }}
    >
      <Box
        sx={{
          height: '100%',
          borderRadius: 999,
          background: (t) =>
            t.palette.mode === 'light'
              ? 'linear-gradient(90deg, var(--accent-500, #1CC8E6) 0%, var(--accent-600, #0FA6C6) 100%)'
              : 'linear-gradient(90deg, var(--accent-500, #1CC8E6) 0%, var(--accent-300, #5FE0F4) 100%)',
          ...(indeterminate
            ? {
                width: '40%',
                position: 'absolute',
                animation: 'indeterminate 1.5s infinite ease-in-out',
                '@keyframes indeterminate': {
                  '0%': { left: '-40%' },
                  '100%': { left: '100%' },
                },
              }
            : {
                width: `${clamped}%`,
                transition: 'width 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
              }),
        }}
      />
    </Box>
  );
}

ProgressBar.propTypes = {
  value: PropTypes.number,
  height: PropTypes.number,
  indeterminate: PropTypes.bool,
  sx: PropTypes.object,
};

export default {
  Spinner,
  PanelLoading,
  ProgressBar,
};
