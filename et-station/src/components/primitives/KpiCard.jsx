import React from 'react';
import PropTypes from 'prop-types';
import { Box, Typography } from '@mui/material';
import { ArrowUp, ArrowDown, Minus } from 'lucide-react';
import Sparkline from '../charts/Sparkline';

/**
 * KpiCard — 關鍵指標卡片 (design-system.md §5.8)
 */
export function KpiCard({
  label,
  value,
  icon = null,
  delta = null,
  deltaSuffix = 'vs 昨日',
  invertDelta = false,
  sparklineData = null,
  sparklineColor = 'var(--accent-500, #1CC8E6)',
  onClick = null,
  sx = {},
}) {
  const isPositive = delta !== null && delta > 0;
  const isNegative = delta !== null && delta < 0;

  // invertDelta: 降低反而是好事 (如錯誤率/失敗數)
  let deltaColor = 'text.tertiary';
  let DeltaIcon = Minus;

  if (isPositive) {
    deltaColor = invertDelta ? 'error.main' : 'success.main';
    DeltaIcon = ArrowUp;
  } else if (isNegative) {
    deltaColor = invertDelta ? 'success.main' : 'error.main';
    DeltaIcon = ArrowDown;
  }

  return (
    <Box
      onClick={onClick}
      sx={{
        backgroundColor: 'background.paper',
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: '12px',
        p: 2,
        position: 'relative',
        overflow: 'hidden',
        cursor: onClick ? 'pointer' : 'default',
        transition: 'border-color 150ms ease-out, transform 150ms ease-out',
        '&:hover': {
          borderColor: 'dividerStrong',
        },
        ...sx,
      }}
    >
      {/* 標籤列 */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1, color: 'text.secondary' }}>
        {icon && (
          <Box sx={{ display: 'flex', alignItems: 'center', fontSize: 14, color: 'text.secondary' }}>
            {icon}
          </Box>
        )}
        <Typography
          variant="subtitle2"
          sx={{
            fontSize: 'max(11px, calc(12px * var(--font-scale, 1)))',
            fontWeight: 500,
            color: 'text.secondary',
          }}
        >
          {label}
        </Typography>
      </Box>

      {/* 數值 */}
      <Typography
        variant="h1"
        sx={{
          fontSize: 'calc(28px * var(--font-scale, 1))',
          fontWeight: 600,
          letterSpacing: '-0.03em',
          lineHeight: 1.1,
          fontFeatureSettings: '"tnum", "cv11"',
          color: 'text.primary',
          mb: delta !== null ? 1 : 0,
        }}
      >
        {value}
      </Typography>

      {/* 變化率 Delta */}
      {delta !== null && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, fontSize: '11.5px', fontWeight: 500 }}>
          <Box
            component="span"
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              color: deltaColor,
              gap: 0.25,
            }}
          >
            <DeltaIcon size={12} strokeWidth={2.5} />
            <span>{Math.abs(delta)}%</span>
          </Box>
          {deltaSuffix && (
            <Typography
              component="span"
              sx={{
                fontSize: '11px',
                color: 'text.tertiary',
                fontWeight: 400,
              }}
            >
              {deltaSuffix}
            </Typography>
          )}
        </Box>
      )}

      {/* 背景微折線 Sparkline */}
      {sparklineData && sparklineData.length >= 2 && (
        <Box
          sx={{
            position: 'absolute',
            right: -6,
            bottom: -4,
            width: 90,
            height: 38,
            opacity: 0.85,
            pointerEvents: 'none',
          }}
        >
          <Sparkline data={sparklineData} width={90} height={38} color={sparklineColor} />
        </Box>
      )}
    </Box>
  );
}

KpiCard.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
  icon: PropTypes.node,
  delta: PropTypes.number,
  deltaSuffix: PropTypes.string,
  invertDelta: PropTypes.bool,
  sparklineData: PropTypes.arrayOf(PropTypes.number),
  sparklineColor: PropTypes.string,
  onClick: PropTypes.func,
  sx: PropTypes.object,
};

export default KpiCard;
