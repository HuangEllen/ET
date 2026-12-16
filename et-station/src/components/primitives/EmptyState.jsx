import React from 'react';
import PropTypes from 'prop-types';
import { Box, Typography } from '@mui/material';
import { Inbox } from 'lucide-react';

/**
 * EmptyState — 全站統一空狀態元件 (design-system.md §5.20)
 */
export function EmptyState({
  icon = null,
  title = '暫無資料',
  description = null,
  action = null,
  compact = false,
  sx = {},
}) {
  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        py: compact ? 3 : 5,
        px: 2,
        ...sx,
      }}
    >
      {/* 圖示圓圈 */}
      <Box
        sx={{
          width: compact ? 36 : 44,
          height: compact ? 36 : 44,
          borderRadius: '50%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: (t) =>
            t.palette.mode === 'light' ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)',
          color: 'text.tertiary',
          mb: 1.5,
        }}
      >
        {icon || <Inbox size={compact ? 18 : 22} />}
      </Box>

      {/* 標題 */}
      <Typography
        sx={{
          fontSize: 'calc(13.5px * var(--font-scale, 1))',
          fontWeight: 600,
          color: 'text.primary',
          lineHeight: 1.3,
          mb: description ? 0.5 : 0,
        }}
      >
        {title}
      </Typography>

      {/* 說明文字 */}
      {description && (
        <Typography
          sx={{
            fontSize: 'calc(12px * var(--font-scale, 1))',
            color: 'text.tertiary',
            maxWidth: 360,
            lineHeight: 1.5,
            mb: action ? 2 : 0,
          }}
        >
          {description}
        </Typography>
      )}

      {/* 動作按鈕 */}
      {action && <Box sx={{ mt: description ? 0 : 2 }}>{action}</Box>}
    </Box>
  );
}

EmptyState.propTypes = {
  icon: PropTypes.node,
  title: PropTypes.node,
  description: PropTypes.node,
  action: PropTypes.node,
  compact: PropTypes.bool,
  sx: PropTypes.object,
};

export default EmptyState;
