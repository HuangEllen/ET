import React, { useId } from 'react';
import PropTypes from 'prop-types';
import { Box, Typography, ButtonBase } from '@mui/material';

/**
 * Field — 統一輸入欄位元件 (design-system.md §5.3 / 任務 3.6 契約)
 */
export function Field({
  id: customId,
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  disabled = false,
  error = null,
  helperText = null,
  startIcon = null,
  endIcon = null,
  onBrowse = null,
  browseText = '瀏覽...',
  multiline = false,
  rows = 3,
  mono = true,
  required = false,
  fullWidth = true,
  autoFocus = false,
  readOnly = false,
  inputProps = {},
  sx = {},
  ...props
}) {
  const generatedId = useId();
  const id = customId || generatedId;
  const errorId = error ? `${id}-error` : undefined;
  const helperId = helperText ? `${id}-helper` : undefined;
  const describedBy = [errorId, helperId].filter(Boolean).join(' ') || undefined;

  return (
    <Box
      sx={{
        width: fullWidth ? '100%' : 'auto',
        display: 'flex',
        flexDirection: 'column',
        gap: 0.5,
        ...sx,
      }}
      {...props}
    >
      {/* Label (真實 label 且帶 htmlFor 對應 input id) */}
      {label && (
        <Box
          component="label"
          htmlFor={id}
          sx={{
            fontSize: 'calc(13px * var(--font-scale, 1))',
            fontWeight: 600,
            color: error ? 'error.main' : 'text.secondary',
            display: 'flex',
            alignItems: 'center',
            gap: 0.5,
            cursor: disabled ? 'default' : 'pointer',
            userSelect: 'none',
            mb: 0.25,
          }}
        >
          {label}
          {required && (
            <Typography component="span" sx={{ color: 'error.main', fontSize: '13px' }}>
              *
            </Typography>
          )}
        </Box>
      )}

      {/* Input Container */}
      <Box
        sx={{
          display: 'flex',
          alignItems: multiline ? 'flex-start' : 'center',
          gap: 1,
          px: 1.5,
          py: multiline ? 1 : 0,
          height: multiline ? 'auto' : 38,
          minHeight: multiline ? 80 : 38,
          backgroundColor: (t) =>
            t.palette.mode === 'dark' ? 'rgba(11, 18, 27, 0.75)' : '#FFFFFF',
          border: '1px solid',
          borderColor: (t) =>
            error
              ? t.palette.error.main
              : t.palette.mode === 'dark'
                ? 'rgba(255, 255, 255, 0.20)'
                : '#CBD5E1',
          borderRadius: '8px',
          boxShadow: (t) =>
            t.palette.mode === 'dark'
              ? 'inset 0 1px 2px rgba(0,0,0,0.25)'
              : 'inset 0 1px 2px rgba(0,0,0,0.04)',
          transition:
            'border-color 150ms ease-out, box-shadow 150ms ease-out, background-color 150ms ease-out',
          '&:hover': {
            borderColor: (t) =>
              error
                ? t.palette.error.main
                : t.palette.mode === 'dark'
                  ? 'rgba(255, 255, 255, 0.35)'
                  : '#94A3B8',
          },
          '&:focus-within': {
            borderColor: error ? 'error.main' : 'primary.main',
            boxShadow: (t) =>
              error
                ? '0 0 0 3px rgba(239, 68, 68, 0.18)'
                : `0 0 0 3px ${
                    t.palette.mode === 'light'
                      ? 'rgba(0, 82, 255, 0.15)'
                      : 'rgba(94, 106, 210, 0.25)'
                  }`,
          },
          ...(disabled && {
            opacity: 0.6,
            backgroundColor: (t) =>
              t.palette.mode === 'light' ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.03)',
            cursor: 'not-allowed',
          }),
        }}
      >
        {startIcon && (
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              color: 'text.tertiary',
              fontSize: 14,
              flexShrink: 0,
            }}
          >
            {startIcon}
          </Box>
        )}

        {multiline ? (
          <Box
            component="textarea"
            id={id}
            value={value}
            onChange={onChange}
            placeholder={placeholder}
            disabled={disabled}
            readOnly={readOnly}
            autoFocus={autoFocus}
            rows={rows}
            aria-invalid={Boolean(error)}
            aria-describedby={describedBy}
            aria-required={required}
            sx={{
              flex: 1,
              width: '100%',
              border: 'none',
              outline: 'none',
              backgroundColor: 'transparent',
              color: 'text.primary',
              fontFamily: mono ? 'var(--font-mono, monospace)' : 'inherit',
              fontSize: 'calc(13.5px * var(--font-scale, 1))',
              lineHeight: 1.6,
              resize: 'vertical',
              p: 0,
              '&::placeholder': {
                color: 'text.tertiary',
              },
            }}
            {...inputProps}
          />
        ) : (
          <Box
            component="input"
            id={id}
            type={type}
            value={value}
            onChange={onChange}
            placeholder={placeholder}
            disabled={disabled}
            readOnly={readOnly}
            autoFocus={autoFocus}
            aria-invalid={Boolean(error)}
            aria-describedby={describedBy}
            aria-required={required}
            sx={{
              flex: 1,
              width: '100%',
              border: 'none',
              outline: 'none',
              backgroundColor: 'transparent',
              color: 'text.primary',
              fontFamily: mono ? 'var(--font-mono, monospace)' : 'inherit',
              fontSize: 'calc(13.5px * var(--font-scale, 1))',
              lineHeight: 1,
              p: 0,
              '&::placeholder': {
                color: 'text.tertiary',
              },
            }}
            {...inputProps}
          />
        )}

        {endIcon && (
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              color: 'text.tertiary',
              fontSize: 14,
              flexShrink: 0,
            }}
          >
            {endIcon}
          </Box>
        )}

        {onBrowse && !disabled && (
          <ButtonBase
            onClick={onBrowse}
            sx={{
              fontSize: '12.5px',
              fontWeight: 600,
              color: (t) =>
                t.palette.mode === 'light' ? 'primary.main' : 'primary.light',
              backgroundColor: (t) =>
                t.palette.mode === 'light'
                  ? 'rgba(0, 82, 255, 0.08)'
                  : 'rgba(94, 106, 210, 0.18)',
              border: '1px solid',
              borderColor: (t) =>
                t.palette.mode === 'light'
                  ? 'rgba(0, 82, 255, 0.25)'
                  : 'rgba(94, 106, 210, 0.35)',
              px: 1.25,
              py: 0.5,
              borderRadius: '6px',
              flexShrink: 0,
              cursor: 'pointer',
              transition: 'all 150ms ease-out',
              '&:hover': {
                backgroundColor: (t) =>
                  t.palette.mode === 'light'
                    ? 'rgba(0, 82, 255, 0.16)'
                    : 'rgba(94, 106, 210, 0.28)',
                borderColor: 'primary.main',
              },
            }}
          >
            {browseText}
          </ButtonBase>
        )}
      </Box>

      {/* Error / Helper text */}
      {error && (
        <Typography
          id={errorId}
          className="field-error"
          sx={{
            fontSize: '11.5px',
            color: 'error.main',
            mt: 0.25,
            lineHeight: 1.3,
          }}
        >
          {error}
        </Typography>
      )}
      {!error && helperText && (
        <Typography
          id={helperId}
          sx={{
            fontSize: '11.5px',
            color: 'text.tertiary',
            mt: 0.25,
            lineHeight: 1.3,
          }}
        >
          {helperText}
        </Typography>
      )}
    </Box>
  );
}

Field.propTypes = {
  id: PropTypes.string,
  label: PropTypes.node,
  value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  onChange: PropTypes.func,
  placeholder: PropTypes.string,
  type: PropTypes.string,
  disabled: PropTypes.bool,
  error: PropTypes.node,
  helperText: PropTypes.node,
  startIcon: PropTypes.node,
  endIcon: PropTypes.node,
  onBrowse: PropTypes.func,
  browseText: PropTypes.string,
  multiline: PropTypes.bool,
  rows: PropTypes.number,
  mono: PropTypes.bool,
  required: PropTypes.bool,
  fullWidth: PropTypes.bool,
  autoFocus: PropTypes.bool,
  readOnly: PropTypes.bool,
  inputProps: PropTypes.object,
  sx: PropTypes.object,
};

export default Field;
