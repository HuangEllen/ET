import React from 'react';
import PropTypes from 'prop-types';
import { Box, Typography } from '@mui/material';

/**
 * SettingsRow — 設定列元件 (design-system.md §5.13)
 */
export function SettingsRow({
  label,
  description = null,
  control,
  isLast = false,
  sx = {},
}) {
  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 2,
        px: 2,
        py: 1.5,
        borderBottom: isLast ? 'none' : '1px solid',
        borderColor: 'divider',
        ...sx,
      }}
    >
      {/* 標籤與說明 */}
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography
          sx={{
            fontSize: 'calc(13px * var(--font-scale, 1))',
            fontWeight: 500,
            color: 'text.primary',
            lineHeight: 1.35,
          }}
        >
          {label}
        </Typography>
        {description && (
          <Typography
            sx={{
              fontSize: '11.5px',
              color: 'text.tertiary',
              lineHeight: 1.45,
              mt: 0.25,
            }}
          >
            {description}
          </Typography>
        )}
      </Box>

      {/* 右側控制項 */}
      {control && <Box sx={{ flexShrink: 0 }}>{control}</Box>}
    </Box>
  );
}

SettingsRow.propTypes = {
  label: PropTypes.node.isRequired,
  description: PropTypes.node,
  control: PropTypes.node,
  isLast: PropTypes.bool,
  sx: PropTypes.object,
};

export default SettingsRow;
