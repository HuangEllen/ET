import React from 'react';
import PropTypes from 'prop-types';
import { Box, Typography } from '@mui/material';

/**
 * PageHeader — 全站統一頁首元件 (design-system.md §5.7)
 */
export function PageHeader({
  title,
  subtitle,
  actions,
  meta,
  live = false,
  liveText = '即時監控中',
}) {
  return (
    <Box sx={{ mb: 3 }}>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 2,
        }}
      >
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography
            variant="h2"
            component="h1"
            sx={{
              fontSize: 'calc(22px * var(--font-scale, 1))',
              fontWeight: 600,
              letterSpacing: '-0.02em',
              color: 'text.primary',
              lineHeight: 1.25,
            }}
          >
            {title}
          </Typography>
          {subtitle && (
            <Typography
              variant="subtitle1"
              sx={{
                fontSize: 'calc(13.5px * var(--font-scale, 1))',
                color: 'text.secondary',
                mt: 0.5,
              }}
            >
              {subtitle}
            </Typography>
          )}
        </Box>

        {actions && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0 }}>
            {actions}
          </Box>
        )}
      </Box>

      {(meta || live) && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, mt: 1.5, flexWrap: 'wrap' }}>
          {live && (
            <Box
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.75,
                px: 1,
                py: 0.25,
                borderRadius: 999,
                backgroundColor: 'rgba(34, 197, 94, 0.12)',
                color: 'success.main',
                fontSize: '11px',
                fontWeight: 500,
              }}
            >
              <Box
                sx={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  backgroundColor: 'success.main',
                  animation: 'pulse 2s infinite ease-in-out',
                  '@keyframes pulse': {
                    '0%': { opacity: 1, transform: 'scale(1)' },
                    '50%': { opacity: 0.4, transform: 'scale(0.85)' },
                    '100%': { opacity: 1, transform: 'scale(1)' },
                  },
                }}
              />
              <span>{liveText}</span>
            </Box>
          )}
          {meta}
        </Box>
      )}
    </Box>
  );
}

PageHeader.propTypes = {
  title: PropTypes.string.isRequired,
  subtitle: PropTypes.node,
  actions: PropTypes.node,
  meta: PropTypes.node,
  live: PropTypes.bool,
  liveText: PropTypes.string,
};

export default PageHeader;
