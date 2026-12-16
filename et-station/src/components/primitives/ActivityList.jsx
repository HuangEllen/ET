import React from 'react';
import PropTypes from 'prop-types';
import { Box, Typography } from '@mui/material';
import { CheckCircle2, AlertCircle, AlertTriangle, Info } from 'lucide-react';

const iconMap = {
  success: {
    Icon: CheckCircle2,
    bg: 'rgba(34, 197, 94, 0.14)',
    color: 'success.main',
  },
  error: {
    Icon: AlertCircle,
    bg: 'rgba(239, 68, 68, 0.14)',
    color: 'error.main',
  },
  warn: {
    Icon: AlertTriangle,
    bg: 'rgba(245, 158, 11, 0.14)',
    color: 'warning.main',
  },
  info: {
    Icon: Info,
    bg: 'rgba(14, 165, 233, 0.14)',
    color: 'info.main',
  },
};

/**
 * ActivityItem — 活動記錄列
 */
export function ActivityItem({
  type = 'info',
  toolName,
  action,
  detail,
  time,
  isLast = false,
}) {
  const current = iconMap[type] || iconMap.info;
  const CurrentIcon = current.Icon;

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: '22px 1fr auto',
        gap: 1.5,
        alignItems: 'center',
        px: 2,
        py: 1.25,
        borderBottom: isLast ? 'none' : '1px solid',
        borderColor: 'divider',
        transition: 'background-color 120ms ease',
        '&:hover': {
          backgroundColor: (t) =>
            t.palette.mode === 'light' ? 'rgba(0,0,0,0.02)' : 'rgba(255,255,255,0.03)',
        },
      }}
    >
      {/* 語意圖示方塊 (22x22) */}
      <Box
        sx={{
          width: 22,
          height: 22,
          borderRadius: '6px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: current.bg,
          color: current.color,
          flexShrink: 0,
        }}
      >
        <CurrentIcon size={12} strokeWidth={2.5} />
      </Box>

      {/* 描述資訊 */}
      <Box sx={{ minWidth: 0 }}>
        <Typography
          sx={{
            fontSize: 'calc(12.5px * var(--font-scale, 1))',
            color: 'text.primary',
            lineHeight: 1.35,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {toolName && (
            <strong style={{ fontWeight: 600, marginRight: 6 }}>{toolName}</strong>
          )}
          {action}
        </Typography>
        {detail && (
          <Typography
            sx={{
              fontSize: '11px',
              fontFamily: 'var(--font-mono, monospace)',
              color: 'text.tertiary',
              lineHeight: 1.3,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              mt: 0.25,
            }}
          >
            {detail}
          </Typography>
        )}
      </Box>

      {/* 時間戳記 */}
      {time && (
        <Typography
          sx={{
            fontSize: '11px',
            color: 'text.tertiary',
            fontVariantNumeric: 'tabular-nums',
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          {time}
        </Typography>
      )}
    </Box>
  );
}

ActivityItem.propTypes = {
  type: PropTypes.oneOf(['success', 'error', 'warn', 'info']),
  toolName: PropTypes.node,
  action: PropTypes.node,
  detail: PropTypes.node,
  time: PropTypes.node,
  isLast: PropTypes.bool,
};

/**
 * ActivityList — 活動流容器 (design-system.md §5.12)
 */
export function ActivityList({ items = [], children, emptyText = '尚無最近活動', sx = {} }) {
  if (children) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', ...sx }}>
        {children}
      </Box>
    );
  }

  if (!items || items.length === 0) {
    return (
      <Box
        sx={{
          py: 3,
          textAlign: 'center',
          color: 'text.tertiary',
          fontSize: '12.5px',
          ...sx,
        }}
      >
        {emptyText}
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', ...sx }}>
      {items.map((item, index) => (
        <ActivityItem
          key={item.id || index}
          type={item.type}
          toolName={item.toolName}
          action={item.action}
          detail={item.detail}
          time={item.time}
          isLast={index === items.length - 1}
        />
      ))}
    </Box>
  );
}

ActivityList.propTypes = {
  items: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
      type: PropTypes.oneOf(['success', 'error', 'warn', 'info']),
      toolName: PropTypes.node,
      action: PropTypes.node,
      detail: PropTypes.node,
      time: PropTypes.node,
    })
  ),
  children: PropTypes.node,
  emptyText: PropTypes.string,
  sx: PropTypes.object,
};

export default ActivityList;
