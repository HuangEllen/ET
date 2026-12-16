import React from 'react';
import PropTypes from 'prop-types';
import { Box, Typography } from '@mui/material';
import { ArrowRight } from 'lucide-react';

/**
 * ToolCard — 工具卡片 (design-system.md §5.9)
 */
export function ToolCard({
  icon,
  name,
  description,
  meta,
  accent = 'var(--accent-500, #1CC8E6)',
  onClick,
  sx = {},
}) {
  return (
    <Box
      onClick={onClick}
      sx={{
        backgroundColor: 'background.paper',
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: '12px',
        p: 2,
        display: 'flex',
        flexDirection: 'column',
        gap: 1.5,
        cursor: onClick ? 'pointer' : 'default',
        transition:
          'border-color 150ms ease-out, transform 150ms ease-out, box-shadow 150ms ease-out',
        '&:hover': {
          borderColor: accent,
          transform: 'translateY(-1px)',
          boxShadow: (t) =>
            t.palette.mode === 'light'
              ? '0 6px 16px rgba(18,38,50,.08), 0 2px 4px rgba(18,38,50,.05)'
              : '0 6px 18px rgba(0,0,0,.45)',
          '& .tool-arrow': {
            backgroundColor: accent,
            color: '#FFFFFF',
          },
        },
        ...sx,
      }}
    >
      {/* 工具圖示與名稱 */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
        <Box
          sx={{
            width: 36,
            height: 36,
            borderRadius: '9px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: (t) =>
              t.palette.mode === 'light'
                ? `color-mix(in oklch, ${accent} 14%, transparent)`
                : `color-mix(in oklch, ${accent} 20%, transparent)`,
            color: accent,
            flexShrink: 0,
          }}
        >
          {icon}
        </Box>
        <Typography
          variant="subtitle1"
          sx={{
            fontSize: 'calc(14px * var(--font-scale, 1))',
            fontWeight: 600,
            letterSpacing: '-0.01em',
            color: 'text.primary',
            lineHeight: 1.3,
          }}
        >
          {name}
        </Typography>
      </Box>

      {/* 工具說明 */}
      <Typography
        variant="body2"
        sx={{
          fontSize: 'calc(12.5px * var(--font-scale, 1))',
          color: 'text.secondary',
          lineHeight: 1.55,
          flex: 1,
        }}
      >
        {description}
      </Typography>

      {/* 底部 Meta 與箭頭 */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          pt: 1.25,
          borderTop: '1px solid',
          borderColor: 'divider',
          fontSize: '11.5px',
          color: 'text.tertiary',
        }}
      >
        <Box sx={{ minWidth: 0, flex: 1 }}>{meta}</Box>
        <Box
          className="tool-arrow"
          sx={{
            width: 22,
            height: 22,
            borderRadius: '4px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: (t) =>
              t.palette.mode === 'light' ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)',
            color: 'text.secondary',
            transition: 'background-color 150ms ease-out, color 150ms ease-out',
            flexShrink: 0,
            ml: 1,
          }}
        >
          <ArrowRight size={14} />
        </Box>
      </Box>
    </Box>
  );
}

ToolCard.propTypes = {
  icon: PropTypes.node.isRequired,
  name: PropTypes.string.isRequired,
  description: PropTypes.node.isRequired,
  meta: PropTypes.node,
  accent: PropTypes.string,
  onClick: PropTypes.func,
  sx: PropTypes.object,
};

export default ToolCard;
