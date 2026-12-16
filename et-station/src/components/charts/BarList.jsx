import React from 'react';
import PropTypes from 'prop-types';
import { Box, Typography } from '@mui/material';

/**
 * BarList — 水平佔比長條列表
 */
export function BarList({ data = [], color = 'var(--accent-500, #1CC8E6)' }) {
  const max = Math.max(...data.map((d) => d.value || 0)) || 1;

  if (!data || data.length === 0) {
    return (
      <Box sx={{ color: 'text.tertiary', fontSize: '12px', py: 2, textAlign: 'center' }}>
        無資料
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
      {data.map((d, i) => (
        <Box key={d.label || i}>
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: '12px',
              mb: 0.5,
              color: 'text.secondary',
            }}
          >
            <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: '12px' }}>
              {d.label}
            </Typography>
            <Typography
              variant="caption"
              sx={{
                fontFamily: 'var(--font-mono, monospace)',
                color: 'text.primary',
                fontWeight: 500,
                fontSize: '12px',
              }}
            >
              {d.value}
            </Typography>
          </Box>
          <Box
            sx={{
              height: 6,
              bgcolor: 'var(--surface-2, #1A2932)',
              borderRadius: 999,
              overflow: 'hidden',
            }}
          >
            <Box
              sx={{
                width: `${Math.min(100, Math.max(0, ((d.value || 0) / max) * 100))}%`,
                height: '100%',
                bgcolor: d.color || color,
                borderRadius: 999,
                transition: 'width 0.6s cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            />
          </Box>
        </Box>
      ))}
    </Box>
  );
}

BarList.propTypes = {
  data: PropTypes.arrayOf(
    PropTypes.shape({
      label: PropTypes.string,
      value: PropTypes.number,
      color: PropTypes.string,
    })
  ),
  color: PropTypes.string,
};

export default BarList;
