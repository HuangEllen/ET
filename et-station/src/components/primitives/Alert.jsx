import React from 'react';
import PropTypes from 'prop-types';
import { Box, Typography, IconButton } from '@mui/material';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';

const alertConfig = {
  success: {
    bg: 'rgba(34, 197, 94, 0.12)',
    color: 'success.main',
    Icon: CheckCircle2,
    role: 'status',
  },
  error: {
    bg: 'rgba(239, 68, 68, 0.12)',
    color: 'error.main',
    Icon: AlertCircle,
    role: 'alert',
  },
  warning: {
    bg: 'rgba(245, 158, 11, 0.14)',
    color: 'warning.main',
    Icon: AlertTriangle,
    role: 'status',
  },
  warn: {
    bg: 'rgba(245, 158, 11, 0.14)',
    color: 'warning.main',
    Icon: AlertTriangle,
    role: 'status',
  },
  info: {
    bg: 'rgba(14, 165, 233, 0.12)',
    color: 'info.main',
    Icon: Info,
    role: 'status',
  },
};

/**
 * Alert — 全站統一提示條元件 (design-system.md §5.19)
 */
export function Alert({
  severity = 'info',
  title = null,
  children,
  onClose = null,
  icon = null,
  sx = {},
}) {
  const config = alertConfig[severity] || alertConfig.info;
  const DefaultIcon = config.Icon;

  return (
    <Box
      role={config.role}
      sx={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 1,
        p: 1.5,
        borderRadius: '8px',
        backgroundColor: config.bg,
        border: '1px solid transparent',
        color: 'text.primary',
        lineHeight: 1.55,
        ...sx,
      }}
    >
      {/* 圖示 */}
      <Box
        sx={{
          color: config.color,
          display: 'flex',
          alignItems: 'center',
          flexShrink: 0,
          mt: '2px',
        }}
      >
        {icon || <DefaultIcon size={16} strokeWidth={2.25} />}
      </Box>

      {/* 訊息本體 */}
      <Box sx={{ flex: 1, minWidth: 0 }}>
        {title && (
          <Typography
            sx={{
              fontSize: 'calc(12.5px * var(--font-scale, 1))',
              fontWeight: 600,
              color: config.color,
              lineHeight: 1.3,
              mb: children ? 0.35 : 0,
            }}
          >
            {title}
          </Typography>
        )}
        {children && (
          <Typography
            component="div"
            sx={{
              fontSize: title ? 'calc(12px * var(--font-scale, 1))' : 'calc(12.5px * var(--font-scale, 1))',
              color: title ? 'text.secondary' : 'text.primary',
              fontWeight: title ? 400 : 500,
              lineHeight: 1.5,
            }}
          >
            {children}
          </Typography>
        )}
      </Box>

      {/* 關閉按鈕 */}
      {onClose && (
        <IconButton
          size="small"
          onClick={onClose}
          aria-label="關閉提示"
          sx={{
            width: 20,
            height: 20,
            p: 0.25,
            color: config.color,
            opacity: 0.7,
            flexShrink: 0,
            '&:hover': {
              opacity: 1,
              backgroundColor: 'rgba(0,0,0,0.06)',
            },
          }}
        >
          <X size={14} />
        </IconButton>
      )}
    </Box>
  );
}

Alert.propTypes = {
  severity: PropTypes.oneOf(['success', 'error', 'warning', 'warn', 'info']),
  title: PropTypes.node,
  children: PropTypes.node,
  onClose: PropTypes.func,
  icon: PropTypes.node,
  sx: PropTypes.object,
};

export default Alert;
