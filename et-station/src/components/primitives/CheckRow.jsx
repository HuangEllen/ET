import React, { useId } from 'react';
import PropTypes from 'prop-types';
import { Box, Typography } from '@mui/material';
import { Check } from 'lucide-react';

/**
 * CheckRow — 自訂核取方塊列 (design-system.md §5.4)
 * 內部整合無障礙原生 input[type="checkbox"] 與外層 label，兼具 v2 設計外觀與全平台語義契約
 */
export function CheckRow({
  id: customId,
  checked = false,
  onChange,
  label,
  description = null,
  disabled = false,
  sx = {},
}) {
  const generatedId = useId();
  const id = customId || generatedId;

  const handleInputChange = (e) => {
    if (disabled) {
      return;
    }
    onChange?.(e.target.checked, e);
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
      component="label"
      htmlFor={id}
      sx={{
        display: 'flex',
        flexDirection: 'column',
        gap: 0.25,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.6 : 1,
        userSelect: 'none',
        position: 'relative',
        ...sx,
      }}
    >
      {/* 原生 input 透明覆蓋，提供真實 pointer-events、a11y 與標準表單契約 */}
      <input
        type="checkbox"
        id={id}
        checked={checked}
        disabled={disabled}
        onChange={handleInputChange}
        onKeyDown={handleKeyDown}
        aria-checked={checked ? 'true' : 'false'}
        style={{
          position: 'absolute',
          opacity: 0,
          width: '100%',
          height: '100%',
          top: 0,
          left: 0,
          margin: 0,
          cursor: disabled ? 'not-allowed' : 'pointer',
          zIndex: 1,
        }}
      />

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Box
          aria-hidden="true"
          sx={{
            width: 16,
            height: 16,
            borderRadius: '4px',
            border: '1.5px solid',
            borderColor: checked ? 'primary.main' : 'dividerStrong',
            backgroundColor: checked ? 'primary.main' : 'background.paper',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'all 120ms ease-out',
            flexShrink: 0,
            color: '#FFFFFF',
            outline: 'none',
            '&:focus-visible': {
              boxShadow: (t) =>
                t.palette.mode === 'light'
                  ? '0 0 0 3px rgba(0, 82, 255, 0.25)'
                  : '0 0 0 3px rgba(94, 106, 210, 0.35)',
            },
          }}
        >
          {checked && <Check size={12} strokeWidth={3} />}
        </Box>

        <Typography
          component="span"
          sx={{
            fontSize: 'calc(13px * var(--font-scale, 1))',
            fontWeight: 500,
            color: 'text.primary',
            lineHeight: 1.3,
          }}
        >
          {label}
        </Typography>
      </Box>

      {description && (
        <Typography
          sx={{
            fontSize: '11.5px',
            color: 'text.tertiary',
            ml: 3,
            lineHeight: 1.4,
          }}
        >
          {description}
        </Typography>
      )}
    </Box>
  );
}

CheckRow.propTypes = {
  id: PropTypes.string,
  checked: PropTypes.bool,
  onChange: PropTypes.func,
  label: PropTypes.node.isRequired,
  description: PropTypes.node,
  disabled: PropTypes.bool,
  sx: PropTypes.object,
};

export default CheckRow;
