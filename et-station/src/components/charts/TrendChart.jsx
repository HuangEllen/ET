import React, { useState, useRef, useEffect } from 'react';
import PropTypes from 'prop-types';
import { Box } from '@mui/material';

/**
 * TrendChart — 趨勢面積/折線圖
 */
export function TrendChart({
  data = [],
  height = 240,
  color = 'var(--accent-500, #1CC8E6)',
  showCompare = true,
}) {
  const padL = 38;
  const padR = 12;
  const padT = 16;
  const padB = 24;

  const [hover, setHover] = useState(null);
  const ref = useRef(null);
  const [w, setW] = useState(680);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') {
      return;
    }
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) {
        if (e.contentRect.width > 0) {
          setW(e.contentRect.width);
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (!data || data.length === 0) {
    return (
      <Box
        sx={{
          height,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'text.tertiary',
          fontSize: '12.5px',
        }}
      >
        無趨勢資料
      </Box>
    );
  }

  const max = Math.max(...data.map((d) => d.total || 0)) * 1.2 || 10;
  const stepX = data.length > 1 ? (w - padL - padR) / (data.length - 1) : 0;
  const yToPx = (v) => padT + (1 - v / max) * (height - padT - padB);

  const totalPts = data.map((d, i) => [padL + i * stepX, yToPx(d.total || 0)]);
  const successPts = data.map((d, i) => [padL + i * stepX, yToPx(d.success || 0)]);

  const totalLine = totalPts.map((p, i) => (i === 0 ? `M${p[0]},${p[1]}` : `L${p[0]},${p[1]}`)).join(' ');
  const successLine = successPts.map((p, i) => (i === 0 ? `M${p[0]},${p[1]}` : `L${p[0]},${p[1]}`)).join(' ');
  const totalArea = `${totalLine} L${padL + (data.length - 1) * stepX},${height - padB} L${padL},${height - padB} Z`;

  const yTicks = 4;
  const yLabels = Array.from({ length: yTicks + 1 }, (_, i) => Math.round((max * i) / yTicks));

  const handleMove = (e) => {
    if (data.length <= 1) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const idx = Math.max(0, Math.min(data.length - 1, Math.round((x - padL) / stepX)));
    setHover(idx);
  };

  return (
    <Box ref={ref} sx={{ width: '100%', position: 'relative' }}>
      <svg
        viewBox={`0 0 ${w} ${height}`}
        width="100%"
        height={height}
        onMouseMove={handleMove}
        onMouseLeave={() => setHover(null)}
        style={{ display: 'block', overflow: 'visible' }}
      >
        <defs>
          <linearGradient id="trend-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.22" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* 格線與 Y 軸標籤 */}
        {yLabels.map((label, i) => {
          const y = padT + (i * (height - padT - padB)) / yTicks;
          const v = yLabels[yTicks - i];
          return (
            <g key={i}>
              <line
                x1={padL}
                y1={y}
                x2={w - padR}
                y2={y}
                stroke="var(--grid-line, rgba(150,195,215,0.07))"
                strokeWidth="1"
              />
              <text
                x={padL - 8}
                y={y + 3}
                fontSize="10"
                textAnchor="end"
                fill="var(--text-tertiary, #647782)"
                fontFamily="var(--font-mono, monospace)"
              >
                {v}
              </text>
            </g>
          );
        })}

        {/* X 軸標籤 */}
        {data.map((d, i) => {
          if (data.length > 10 && i % Math.ceil(data.length / 7) !== 0 && i !== data.length - 1) {
            return null;
          }
          return (
            <text
              key={i}
              x={padL + i * stepX}
              y={height - 6}
              fontSize="10"
              textAnchor="middle"
              fill="var(--text-tertiary, #647782)"
              fontFamily="var(--font-mono, monospace)"
            >
              {d.date}
            </text>
          );
        })}

        {/* 總數面積與折線 */}
        <path d={totalArea} fill="url(#trend-grad)" />
        <path
          d={totalLine}
          fill="none"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* 成功率折線 */}
        {showCompare && (
          <path
            d={successLine}
            fill="none"
            stroke="var(--success, #10B981)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
            strokeLinecap="round"
          />
        )}

        {/* Hover 提示線與點 */}
        {hover !== null && data[hover] && (
          <g>
            <line
              x1={padL + hover * stepX}
              y1={padT}
              x2={padL + hover * stepX}
              y2={height - padB}
              stroke={color}
              strokeWidth="1"
              strokeDasharray="2 3"
              opacity="0.5"
            />
            <circle
              cx={padL + hover * stepX}
              cy={yToPx(data[hover].total || 0)}
              r="4"
              fill={color}
              stroke="var(--surface, #121E27)"
              strokeWidth="2"
            />
            {showCompare && (
              <circle
                cx={padL + hover * stepX}
                cy={yToPx(data[hover].success || 0)}
                r="3.5"
                fill="var(--success, #10B981)"
                stroke="var(--surface, #121E27)"
                strokeWidth="1.5"
              />
            )}
          </g>
        )}
      </svg>

      {/* Hover 資訊框 */}
      {hover !== null && data[hover] && (
        <Box
          sx={{
            display: 'flex',
            gap: 2,
            fontSize: '11.5px',
            color: 'text.secondary',
            pl: `${padL}px`,
            mt: -1,
          }}
        >
          <span>
            <strong style={{ color: 'var(--text, inherit)', fontFamily: 'var(--font-mono, monospace)' }}>
              {data[hover].date}
            </strong>
          </span>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <Box sx={{ width: 8, height: 2, bgcolor: color, borderRadius: 1 }} />
            總計 <strong>{data[hover].total}</strong>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <Box sx={{ width: 8, height: 2, bgcolor: 'var(--success, #10B981)', borderRadius: 1 }} />
            成功 <strong>{data[hover].success}</strong>
          </Box>
        </Box>
      )}
    </Box>
  );
}

TrendChart.propTypes = {
  data: PropTypes.arrayOf(
    PropTypes.shape({
      date: PropTypes.string,
      total: PropTypes.number,
      success: PropTypes.number,
    })
  ),
  height: PropTypes.number,
  color: PropTypes.string,
  showCompare: PropTypes.bool,
};

export default TrendChart;
