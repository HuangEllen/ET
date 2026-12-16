import React from 'react';
import PropTypes from 'prop-types';
import { Box } from '@mui/material';

/**
 * Toggle — 自訂開關切換元件 (design-system.md §5.4)
 */
export function Toggle({
  checked = false,
  onChange,
  disabled = false,
  ariaLabel = '切換開關',
  sx = {},
}) {
  const handleClick = (e) => {
    if (disabled) {
      return;
    }
    onChange?.(!checked, e);
  };

  const handleKeyDown = (e) => {
    if (disabled) {
      return;
    }
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      onChange?.(!checked, e);
    }
  };

  return (
    <Box
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      aria-disabled={disabled}
      tabIndex={disabled ? -1 : 0}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      sx={{
        width: 36,
        height: 20,
        borderRadius: 999,
        backgroundColor: checked
          ? 'primary.main'
          : (t) => (t.palette.mode === 'light' ? '#E7ECEF' : '#1A2932'),
        border: '1px solid',
        borderColor: checked ? 'primary.main' : 'divider',
        position: 'relative',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        transition: 'background-color 180ms cubic-bezier(0.16, 1, 0.3, 1), border-color 180ms ease',
        flexShrink: 0,
        outline: 'none',
        '&:focus-visible': {
          boxShadow: (t) =>
            t.palette.mode === 'light'
              ? '0 0 0 3px rgba(0, 82, 255, 0.25)'
              : '0 0 0 3px rgba(94, 106, 210, 0.35)',
        },
        ...sx,
      }}
    >
      <Box
        sx={{
          width: 14,
          height: 14,
          borderRadius: '50%',
          backgroundColor: '#FFFFFF',
          boxShadow: '0 1px 3px rgba(0,0,0,0.25)',
          position: 'absolute',
          top: 2,
          left: 2,
          transform: checked ? 'translateX(16px)' : 'translateX(0)',
          transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      />
    </Box>
  );
}

Toggle.propTypes = {
  checked: PropTypes.bool,
  onChange: PropTypes.func,
  disabled: PropTypes.bool,
  ariaLabel: PropTypes.string,
  sx: PropTypes.object,
};

export default Toggle;
