import React from 'react';
import PropTypes from 'prop-types';
import { Box, Typography } from '@mui/material';

/**
 * SegControl — 分段控制按鈕組 (design-system.md §5.5)
 */
export function SegControl({
  options = [],
  value,
  onChange,
  size = 'medium',
  disabled = false,
  sx = {},
}) {
  const isSmall = size === 'small';

  return (
    <Box
      role="radiogroup"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        p: '2px',
        backgroundColor: (t) =>
          t.palette.mode === 'light' ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.06)',
        borderRadius: '8px',
        border: '1px solid',
        borderColor: 'divider',
        userSelect: 'none',
        ...sx,
      }}
    >
      {options.map((opt) => {
        const isSelected = value === opt.value;
        const optDisabled = disabled || opt.disabled;

        return (
          <Box
            key={opt.value}
            role="radio"
            aria-checked={isSelected}
            tabIndex={optDisabled ? -1 : 0}
            onClick={() => {
              if (!optDisabled) {
                onChange?.(opt.value);
              }
            }}
            onKeyDown={(e) => {
              if (optDisabled) {
                return;
              }
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                onChange?.(opt.value);
              }
            }}
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 0.75,
              px: isSmall ? 1 : 1.5,
              py: isSmall ? 0.35 : 0.6,
              borderRadius: '5px',
              fontSize: 'max(11px, calc(12px * var(--font-scale, 1)))',
              fontWeight: isSelected ? 600 : 500,
              color: isSelected ? 'text.primary' : 'text.secondary',
              backgroundColor: isSelected ? 'background.paper' : 'transparent',
              boxShadow: isSelected
                ? (t) =>
                    t.palette.mode === 'light'
                      ? '0 1px 2px rgba(18,38,50,.05), 0 1px 1px rgba(18,38,50,.03)'
                      : '0 1px 3px rgba(0,0,0,.4)'
                : 'none',
              cursor: optDisabled ? 'not-allowed' : 'pointer',
              opacity: optDisabled ? 0.5 : 1,
              transition: 'background-color 150ms ease, color 150ms ease, box-shadow 150ms ease',
              outline: 'none',
              '&:focus-visible': {
                boxShadow: (t) =>
                  t.palette.mode === 'light'
                    ? '0 0 0 2px rgba(0, 82, 255, 0.25)'
                    : '0 0 0 2px rgba(94, 106, 210, 0.35)',
              },
            }}
          >
            {opt.icon && (
              <Box sx={{ display: 'flex', alignItems: 'center', fontSize: 13 }}>{opt.icon}</Box>
            )}
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <Typography
                component="span"
                sx={{
                  fontSize: '10.5px',
                  fontFamily: 'var(--font-mono, monospace)',
                  px: 0.6,
                  py: 0.1,
                  borderRadius: '999px',
                  backgroundColor: (t) =>
                    t.palette.mode === 'light' ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.08)',
                  color: isSelected ? 'text.primary' : 'text.tertiary',
                  lineHeight: 1.2,
                }}
              >
                {opt.count}
              </Typography>
            )}
          </Box>
        );
      })}
    </Box>
  );
}

SegControl.propTypes = {
  options: PropTypes.arrayOf(
    PropTypes.shape({
      value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
      label: PropTypes.node.isRequired,
      count: PropTypes.number,
      icon: PropTypes.node,
      disabled: PropTypes.bool,
    })
  ).isRequired,
  value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  onChange: PropTypes.func,
  size: PropTypes.oneOf(['small', 'medium']),
  disabled: PropTypes.bool,
  sx: PropTypes.object,
};

export default SegControl;
