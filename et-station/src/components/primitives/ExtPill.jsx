import React from 'react';
import PropTypes from 'prop-types';
import { Box } from '@mui/material';

const EXT_COLORS = {
  pdf: { bg: 'rgba(220, 38, 38, 0.12)', color: '#DC2626' },
  xlsx: { bg: 'rgba(34, 197, 94, 0.14)', color: 'success.main' },
  xls: { bg: 'rgba(34, 197, 94, 0.14)', color: 'success.main' },
  csv: { bg: 'rgba(34, 197, 94, 0.14)', color: 'success.main' },
  docx: { bg: 'rgba(14, 165, 233, 0.14)', color: 'info.main' },
  doc: { bg: 'rgba(14, 165, 233, 0.14)', color: 'info.main' },
  txt: { bg: 'rgba(14, 165, 233, 0.14)', color: 'info.main' },
  md: { bg: 'rgba(14, 165, 233, 0.14)', color: 'info.main' },
  png: { bg: 'rgba(168, 85, 247, 0.14)', color: '#A855F7' },
  jpg: { bg: 'rgba(168, 85, 247, 0.14)', color: '#A855F7' },
  jpeg: { bg: 'rgba(168, 85, 247, 0.14)', color: '#A855F7' },
  gif: { bg: 'rgba(168, 85, 247, 0.14)', color: '#A855F7' },
  webp: { bg: 'rgba(168, 85, 247, 0.14)', color: '#A855F7' },
  svg: { bg: 'rgba(168, 85, 247, 0.14)', color: '#A855F7' },
  zip: { bg: 'rgba(245, 158, 11, 0.14)', color: 'warning.main' },
  rar: { bg: 'rgba(245, 158, 11, 0.14)', color: 'warning.main' },
  '7z': { bg: 'rgba(245, 158, 11, 0.14)', color: 'warning.main' },
  tar: { bg: 'rgba(245, 158, 11, 0.14)', color: 'warning.main' },
  gz: { bg: 'rgba(245, 158, 11, 0.14)', color: 'warning.main' },
  json: { bg: 'rgba(28, 200, 230, 0.14)', color: 'primary.main' },
  js: { bg: 'rgba(28, 200, 230, 0.14)', color: 'primary.main' },
  jsx: { bg: 'rgba(28, 200, 230, 0.14)', color: 'primary.main' },
  ts: { bg: 'rgba(28, 200, 230, 0.14)', color: 'primary.main' },
  tsx: { bg: 'rgba(28, 200, 230, 0.14)', color: 'primary.main' },
  py: { bg: 'rgba(28, 200, 230, 0.14)', color: 'primary.main' },
  sql: { bg: 'rgba(28, 200, 230, 0.14)', color: 'primary.main' },
};

/**
 * ExtPill — 副檔名色票標記 (design-system.md §5.10)
 */
export function ExtPill({ ext, sx = {} }) {
  const normalized = (ext || '').replace(/^\./, '').toLowerCase();
  const theme = EXT_COLORS[normalized] || {
    bg: (t) => (t.palette.mode === 'light' ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.08)'),
    color: 'text.secondary',
  };

  return (
    <Box
      component="span"
      data-mono="true"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        px: '6px',
        py: '1px',
        borderRadius: '4px',
        fontSize: '10px',
        fontWeight: 600,
        fontFamily: 'var(--font-mono, monospace)',
        textTransform: 'uppercase',
        letterSpacing: '0.03em',
        lineHeight: 1.4,
        backgroundColor: theme.bg,
        color: theme.color,
        userSelect: 'none',
        flexShrink: 0,
        ...sx,
      }}
    >
      {(normalized || 'FILE').toUpperCase()}
    </Box>
  );
}

ExtPill.propTypes = {
  ext: PropTypes.string,
  sx: PropTypes.object,
};

export default ExtPill;
