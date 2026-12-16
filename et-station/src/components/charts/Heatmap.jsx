import React from 'react';
import PropTypes from 'prop-types';
import { Box, Tooltip } from '@mui/material';

/**
 * Heatmap — 7x24 活動熱力圖 (最近 7 天，24 小時)
 */
export function Heatmap({ data = [], color = 'var(--accent-500, #1CC8E6)' }) {
  const flattened = data.flat();
  const max = Math.max(...flattened, 1);
  const days = ['一', '二', '三', '四', '五', '六', '日'];

  return (
    <Box sx={{ overflowX: 'auto' }}>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: '20px repeat(24, 1fr)',
          gap: '2px',
          minWidth: 480,
        }}
      >
        <Box />
        {Array.from({ length: 24 }, (_, h) => (
          <Box
            key={h}
            sx={{
              fontSize: '9px',
              color: 'text.tertiary',
              textAlign: 'center',
              fontFamily: 'var(--font-mono, monospace)',
            }}
          >
            {h % 4 === 0 ? h : ''}
          </Box>
        ))}
        {days.map((d, i) => (
          <React.Fragment key={d}>
            <Box
              sx={{
                fontSize: '10px',
                color: 'text.tertiary',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                pr: 0.5,
              }}
            >
              {d}
            </Box>
            {Array.from({ length: 24 }, (_, h) => {
              const v = (data[i] && data[i][h]) || 0;
              const intensity = v / max;
              const bg =
                v === 0
                  ? 'var(--surface-2, #1A2932)'
                  : `color-mix(in oklch, ${color} ${Math.round(15 + intensity * 85)}%, transparent)`;

              return (
                <Tooltip key={h} title={`${d} ${h}:00 — ${v} 次`} arrow placement="top">
                  <Box
                    sx={{
                      aspectRatio: '1',
                      borderRadius: '2px',
                      backgroundColor: bg,
                      cursor: 'pointer',
                      transition: 'transform 100ms ease',
                      '&:hover': {
                        transform: 'scale(1.2)',
                        zIndex: 1,
                      },
                    }}
                  />
                </Tooltip>
              );
            })}
          </React.Fragment>
        ))}
      </Box>
    </Box>
  );
}

Heatmap.propTypes = {
  data: PropTypes.arrayOf(PropTypes.arrayOf(PropTypes.number)),
  color: PropTypes.string,
};

export default Heatmap;
