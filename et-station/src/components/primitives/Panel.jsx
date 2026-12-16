import React from 'react';
import PropTypes from 'prop-types';
import { Box, Typography } from '@mui/material';

/**
 * Panel — 面板外框元件 (design-system.md §5.6)
 */
export function Panel({ children, sx = {}, ...props }) {
  return (
    <Box
      sx={{
        backgroundColor: 'background.paper',
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: '12px',
        overflow: 'hidden',
        boxShadow: (t) =>
          t.palette.mode === 'dark'
            ? '0 1px 3px rgba(0,0,0,0.35)'
            : '0 1px 3px rgba(0,0,0,0.06)',
        ...sx,
      }}
      {...props}
    >
      {children}
    </Box>
  );
}

Panel.propTypes = {
  children: PropTypes.node,
  sx: PropTypes.object,
};

/**
 * PanelHead — 面板標題列
 */
export function PanelHead({ title, subtitle, actions, sx = {}, children, ...props }) {
  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        px: 2,
        py: 1.75,
        borderBottom: '1px solid',
        borderColor: 'divider',
        gap: 1.5,
        ...sx,
      }}
      {...props}
    >
      {children || (
        <>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            {title && (
              <Typography
                variant="h6"
                component="h2"
                sx={{
                  fontSize: 'calc(15px * var(--font-scale, 1))',
                  fontWeight: 600,
                  letterSpacing: '-0.01em',
                  color: 'text.primary',
                  lineHeight: 1.3,
                }}
              >
                {title}
              </Typography>
            )}
            {subtitle && (
              <Typography
                variant="caption"
                sx={{
                  fontSize: 'calc(13px * var(--font-scale, 1))',
                  color: 'text.secondary',
                  display: 'block',
                  mt: 0.25,
                }}
              >
                {subtitle}
              </Typography>
            )}
          </Box>
          {actions && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, ml: 'auto' }}>
              {actions}
            </Box>
          )}
        </>
      )}
    </Box>
  );
}

PanelHead.propTypes = {
  title: PropTypes.node,
  subtitle: PropTypes.node,
  actions: PropTypes.node,
  sx: PropTypes.object,
  children: PropTypes.node,
};

/**
 * PanelBody — 面板內容區
 */
export function PanelBody({ children, sx = {}, ...props }) {
  return (
    <Box
      sx={{
        p: 2,
        ...sx,
      }}
      {...props}
    >
      {children}
    </Box>
  );
}

PanelBody.propTypes = {
  children: PropTypes.node,
  sx: PropTypes.object,
};

/**
 * PanelFoot — 面板底欄
 */
export function PanelFoot({ children, sx = {}, ...props }) {
  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        px: 2,
        py: 1.25,
        borderTop: '1px solid',
        borderColor: 'divider',
        fontSize: '12px',
        color: 'text.secondary',
        ...sx,
      }}
      {...props}
    >
      {children}
    </Box>
  );
}

PanelFoot.propTypes = {
  children: PropTypes.node,
  sx: PropTypes.object,
};

export default Panel;
