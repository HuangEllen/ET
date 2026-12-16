import React from 'react';
import PropTypes from 'prop-types';
import { Box } from '@mui/material';

const variantStyles = {
  default: {
    bg: (t) => (t.palette.mode === 'light' ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.06)'),
    color: 'text.secondary',
    dot: 'text.tertiary',
  },
  success: {
    bg: 'rgba(34, 197, 94, 0.12)',
    color: 'success.main',
    dot: 'success.main',
  },
  error: {
    bg: 'rgba(239, 68, 68, 0.12)',
    color: 'error.main',
    dot: 'error.main',
  },
  warn: {
    bg: 'rgba(245, 158, 11, 0.14)',
    color: 'warning.main',
    dot: 'warning.main',
  },
  info: {
    bg: 'rgba(14, 165, 233, 0.12)',
    color: 'info.main',
    dot: 'info.main',
  },
  accent: {
    bg: (t) => (t.palette.mode === 'light' ? 'rgba(0, 82, 255, 0.1)' : 'rgba(94, 106, 210, 0.2)'),
    color: 'primary.main',
    dot: 'primary.main',
  },
};

/**
 * StatusChip — 狀態標記元件 (design-system.md §5.10)
 */
export function StatusChip({
  label,
  variant = 'default',
  dot = true,
  pulse = false,
  mono = false,
  size = 'medium',
  sx = {},
}) {
  const currentVariant = variantStyles[variant] || variantStyles.default;
  const isSmall = size === 'small';

  return (
    <Box
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.75,
        px: isSmall ? 0.75 : 1,
        py: isSmall ? 0.1 : 0.25,
        borderRadius: 999,
        backgroundColor: currentVariant.bg,
        color: currentVariant.color,
        fontSize: isSmall ? '10px' : '11px',
        fontWeight: 500,
        fontFamily: mono ? 'var(--font-mono, monospace)' : 'inherit',
        userSelect: 'none',
        lineHeight: 1.2,
        ...sx,
      }}
    >
      {dot && (
        <Box
          sx={{
            width: isSmall ? 5 : 6,
            height: isSmall ? 5 : 6,
            borderRadius: '50%',
            backgroundColor: currentVariant.dot,
            ...(pulse && {
              animation: 'pulse 1.6s infinite ease-in-out',
              '@keyframes pulse': {
                '0%': { opacity: 1, transform: 'scale(1)' },
                '50%': { opacity: 0.4, transform: 'scale(0.85)' },
                '100%': { opacity: 1, transform: 'scale(1)' },
              },
            }),
          }}
        />
      )}
      <span>{label}</span>
    </Box>
  );
}

StatusChip.propTypes = {
  label: PropTypes.node.isRequired,
  variant: PropTypes.oneOf(['default', 'success', 'error', 'warn', 'info', 'accent']),
  dot: PropTypes.bool,
  pulse: PropTypes.bool,
  mono: PropTypes.bool,
  size: PropTypes.oneOf(['small', 'medium']),
  sx: PropTypes.object,
};

export default StatusChip;
