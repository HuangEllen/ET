import React from 'react';
import PropTypes from 'prop-types';
import { Box } from '@mui/material';

/**
 * DonutChart — 環圈圖
 */
export function DonutChart({
  segments = [],
  size = 180,
  thickness = 22,
  center = null,
}) {
  const total = segments.reduce((s, x) => s + (x.value || 0), 0) || 1;
  const r = size / 2 - thickness / 2;
  const cx = size / 2;
  const cy = size / 2;
  let angle = -Math.PI / 2;

  const arcs = segments.map((s) => {
    const val = s.value || 0;
    const portion = val / total;
    const sweep = portion * Math.PI * 2;
    const start = angle;
    const end = angle + sweep;
    angle = end + 0.02; // 區塊微間隙
    const x1 = cx + r * Math.cos(start);
    const y1 = cy + r * Math.sin(start);
    const x2 = cx + r * Math.cos(end);
    const y2 = cy + r * Math.sin(end);
    const large = sweep > Math.PI ? 1 : 0;
    const d = portion >= 0.999
      ? `M${cx},${cy - r} A${r},${r} 0 1 1 ${cx - 0.01},${cy - r}`
      : `M${x1},${y1} A${r},${r} 0 ${large} 1 ${x2},${y2}`;
    return { d, color: s.color, label: s.label, value: val, portion };
  });

  return (
    <Box sx={{ position: 'relative', width: size, height: size, margin: '0 auto' }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} style={{ display: 'block' }}>
        {/* 背景底軌 */}
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke="var(--surface-2, #1A2932)"
          strokeWidth={thickness}
        />
        {/* 扇形區段 */}
        {arcs.map((a, i) => (
          <path
            key={i}
            d={a.d}
            fill="none"
            stroke={a.color}
            strokeWidth={thickness}
            strokeLinecap="round"
          />
        ))}
      </svg>
      {center && (
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            pointerEvents: 'none',
          }}
        >
          {center}
        </Box>
      )}
    </Box>
  );
}

DonutChart.propTypes = {
  segments: PropTypes.arrayOf(
    PropTypes.shape({
      label: PropTypes.string,
      value: PropTypes.number,
      color: PropTypes.string,
    })
  ),
  size: PropTypes.number,
  thickness: PropTypes.number,
  center: PropTypes.node,
};

export default DonutChart;
