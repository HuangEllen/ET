import React from 'react';
import PropTypes from 'prop-types';
import { Button, Box, Tooltip } from '@mui/material';
import { Play, Square, Check, AlertCircle, RotateCcw, Loader2 } from 'lucide-react';

/**
 * ExecuteButton — v2 Deep Space 規範執行/取消按鈕 (design-system.md §5.1)
 * 支援狀態: idle (主要 accent) / running (error 取消色 + 旋轉指示) / success / error
 */
function ExecuteButton({
  onClick,
  onCancel,
  onRetry,
  status = 'idle', // 'idle' | 'running' | 'success' | 'error'
  disabled = false,
  label = '執行',
  cancelLabel = '取消',
  retryLabel = '重試',
  size = 'medium',
  height = 36,
  fullWidth = false,
  variant = 'contained',
  showRetryOnError = true,
  startIcon = null,
  sx = {},
  ...props
}) {
  const getButtonProps = () => {
    switch (status) {
      case 'running':
        return {
          sx: {
            backgroundColor: 'error.main',
            color: '#FFFFFF',
            '&:hover': {
              backgroundColor: 'error.dark',
            },
            ...sx,
          },
          onClick: onCancel,
          startIcon: (
            <Box
              component="span"
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                animation: 'spin 1s linear infinite',
                '@keyframes spin': {
                  '0%': { transform: 'rotate(0deg)' },
                  '100%': { transform: 'rotate(360deg)' },
                },
              }}
            >
              <Loader2 size={15} />
            </Box>
          ),
          children: cancelLabel,
        };
      case 'success':
        return {
          sx: {
            backgroundColor: 'success.main',
            color: '#FFFFFF',
            '&:hover': {
              backgroundColor: 'success.dark',
            },
            ...sx,
          },
          onClick: onClick,
          startIcon: <Check size={15} />,
          children: label,
        };
      case 'error':
        if (showRetryOnError && onRetry) {
          return {
            sx: {
              backgroundColor: 'error.main',
              color: '#FFFFFF',
              '&:hover': {
                backgroundColor: 'error.dark',
              },
              ...sx,
            },
            onClick: onRetry,
            startIcon: <RotateCcw size={15} />,
            children: retryLabel,
          };
        }
        return {
          sx: {
            backgroundColor: 'error.main',
            color: '#FFFFFF',
            '&:hover': {
              backgroundColor: 'error.dark',
            },
            ...sx,
          },
          onClick: onClick,
          startIcon: <AlertCircle size={15} />,
          children: label,
        };
      default: // idle
        return {
          sx: {
            backgroundColor: 'primary.main',
            color: '#FFFFFF',
            '&:hover': {
              backgroundColor: 'primary.dark',
            },
            ...sx,
          },
          onClick: onClick,
          startIcon: startIcon || <Play size={15} />,
          children: label,
        };
    }
  };

  const buttonProps = getButtonProps();

  return (
    <Button
      variant={variant}
      size={size}
      fullWidth={fullWidth}
      disabled={disabled && status !== 'running'}
      sx={{
        height,
        borderRadius: '8px',
        fontSize: 'calc(12.5px * var(--font-scale, 1))',
        fontWeight: 500,
        textTransform: 'none',
        boxShadow: 'none',
        '&:hover': {
          boxShadow: 'none',
        },
        ...buttonProps.sx,
      }}
      onClick={buttonProps.onClick}
      startIcon={buttonProps.startIcon}
      {...props}
    >
      {buttonProps.children}
    </Button>
  );
}

ExecuteButton.propTypes = {
  onClick: PropTypes.func.isRequired,
  onCancel: PropTypes.func,
  onRetry: PropTypes.func,
  status: PropTypes.oneOf(['idle', 'running', 'success', 'error']),
  disabled: PropTypes.bool,
  label: PropTypes.node,
  cancelLabel: PropTypes.node,
  retryLabel: PropTypes.node,
  size: PropTypes.oneOf(['small', 'medium', 'large']),
  height: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  fullWidth: PropTypes.bool,
  variant: PropTypes.oneOf(['text', 'outlined', 'contained']),
  showRetryOnError: PropTypes.bool,
  startIcon: PropTypes.node,
  sx: PropTypes.object,
};

/**
 * ExecuteButtonGroup — 組合主要執行與輔助停止按鈕
 */
export function ExecuteButtonGroup({
  onExecute,
  onCancel,
  onRetry,
  status = 'idle',
  disabled = false,
  executeLabel = '執行',
  cancelLabel = '取消',
  size = 'medium',
  height = 36,
}) {
  return (
    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
      <ExecuteButton
        onClick={onExecute}
        onCancel={onCancel}
        onRetry={onRetry}
        status={status}
        disabled={disabled}
        label={executeLabel}
        cancelLabel={cancelLabel}
        size={size}
        height={height}
      />
      {status === 'running' && (
        <Tooltip title="強制停止">
          <Button
            variant="outlined"
            color="error"
            size={size}
            onClick={onCancel}
            sx={{ minWidth: height, height, px: 0, borderRadius: '8px' }}
          >
            <Square size={14} />
          </Button>
        </Tooltip>
      )}
    </Box>
  );
}

ExecuteButtonGroup.propTypes = {
  onExecute: PropTypes.func.isRequired,
  onCancel: PropTypes.func,
  onRetry: PropTypes.func,
  status: PropTypes.oneOf(['idle', 'running', 'success', 'error']),
  disabled: PropTypes.bool,
  executeLabel: PropTypes.node,
  cancelLabel: PropTypes.node,
  size: PropTypes.oneOf(['small', 'medium', 'large']),
  height: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
};

export default ExecuteButton;
