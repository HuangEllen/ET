import React from 'react';
import PropTypes from 'prop-types';
import { Box, Typography, IconButton } from '@mui/material';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';

const toastConfig = {
  success: {
    Icon: CheckCircle2,
    color: 'success.main',
    bg: (t) => (t.palette.mode === 'light' ? '#F8FAFB' : '#121E27'),
    border: 'rgba(34, 197, 94, 0.4)',
  },
  error: {
    Icon: AlertCircle,
    color: 'error.main',
    bg: (t) => (t.palette.mode === 'light' ? '#F8FAFB' : '#121E27'),
    border: 'rgba(239, 68, 68, 0.4)',
  },
  warning: {
    Icon: AlertTriangle,
    color: 'warning.main',
    bg: (t) => (t.palette.mode === 'light' ? '#F8FAFB' : '#121E27'),
    border: 'rgba(245, 158, 11, 0.4)',
  },
  info: {
    Icon: Info,
    color: 'info.main',
    bg: (t) => (t.palette.mode === 'light' ? '#F8FAFB' : '#121E27'),
    border: 'rgba(14, 165, 233, 0.4)',
  },
};

/**
 * ToastItem — 單一快顯通知項
 */
export function ToastItem({ notification, onClose }) {
  const { id, type = 'info', message, title } = notification;
  const config = toastConfig[type] || toastConfig.info;
  const Icon = config.Icon;

  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 1.25,
        p: 1.5,
        minWidth: 280,
        maxWidth: 420,
        borderRadius: '8px',
        backgroundColor: config.bg,
        border: '1px solid',
        borderColor: config.border,
        boxShadow: (t) =>
          t.palette.mode === 'light'
            ? '0 6px 16px rgba(18,38,50,.12), 0 2px 4px rgba(18,38,50,.06)'
            : '0 8px 24px rgba(0,0,0,.6)',
        animation: 'slideIn 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
        '@keyframes slideIn': {
          '0%': { opacity: 0, transform: 'translateY(12px) scale(0.96)' },
          '100%': { opacity: 1, transform: 'translateY(0) scale(1)' },
        },
      }}
    >
      <Box sx={{ color: config.color, display: 'flex', alignItems: 'center', mt: 0.25, flexShrink: 0 }}>
        <Icon size={16} strokeWidth={2.25} />
      </Box>

      <Box sx={{ flex: 1, minWidth: 0 }}>
        {title && (
          <Typography
            sx={{
              fontSize: '13px',
              fontWeight: 600,
              color: 'text.primary',
              lineHeight: 1.3,
              mb: 0.25,
            }}
          >
            {title}
          </Typography>
        )}
        <Typography
          sx={{
            fontSize: '12px',
            color: 'text.secondary',
            lineHeight: 1.45,
            wordBreak: 'break-word',
          }}
        >
          {message}
        </Typography>
      </Box>

      {onClose && (
        <IconButton
          size="small"
          onClick={() => onClose(id)}
          aria-label="關閉通知"
          sx={{
            p: 0.25,
            color: 'text.tertiary',
            '&:hover': { color: 'text.primary' },
          }}
        >
          <X size={14} />
        </IconButton>
      )}
    </Box>
  );
}

ToastItem.propTypes = {
  notification: PropTypes.shape({
    id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
    type: PropTypes.string,
    message: PropTypes.node.isRequired,
    title: PropTypes.node,
  }).isRequired,
  onClose: PropTypes.func,
};

/**
 * SnackbarHost — 全域通知容器 (design-system.md §5.22)
 */
export function SnackbarHost() {
  const { notifications = [], removeNotification } = useApp();

  if (!notifications || notifications.length === 0) {
    return null;
  }

  return (
    <Box
      sx={{
        position: 'fixed',
        bottom: 40,
        right: 24,
        zIndex: 120, // --z-snackbar
        display: 'flex',
        flexDirection: 'column',
        gap: 1,
        pointerEvents: 'none',
        '& > *': {
          pointerEvents: 'auto',
        },
      }}
    >
      {notifications.map((n) => (
        <ToastItem key={n.id} notification={n} onClose={removeNotification} />
      ))}
    </Box>
  );
}

export default SnackbarHost;
