import React from 'react';
import PropTypes from 'prop-types';
import { Box, Typography } from '@mui/material';

/**
 * TabBar — 頁面層級主分頁籤 (design-system.md §5.5)
 */
export function TabBar({
  tabs = [],
  value,
  onChange,
  disabled = false,
  sx = {},
}) {
  return (
    <Box
      role="tablist"
      sx={{
        display: 'flex',
        alignItems: 'center',
        borderBottom: '1px solid',
        borderColor: 'divider',
        gap: 0.5,
        mb: 2.5,
        userSelect: 'none',
        overflowX: 'auto',
        ...sx,
      }}
    >
      {tabs.map((tab) => {
        const isSelected = value === tab.value;
        const tabDisabled = disabled || tab.disabled;

        return (
          <Box
            key={tab.value}
            role="tab"
            aria-selected={isSelected}
            tabIndex={tabDisabled ? -1 : 0}
            onClick={() => {
              if (!tabDisabled) {
                onChange?.(tab.value);
              }
            }}
            onKeyDown={(e) => {
              if (tabDisabled) {
                return;
              }
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                onChange?.(tab.value);
              }
            }}
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              px: 1.75,
              py: 1.25,
              fontSize: 'calc(13px * var(--font-scale, 1))',
              fontWeight: isSelected ? 600 : 500,
              color: isSelected ? 'primary.main' : 'text.secondary',
              position: 'relative',
              cursor: tabDisabled ? 'not-allowed' : 'pointer',
              opacity: tabDisabled ? 0.5 : 1,
              transition: 'color 150ms ease-out',
              outline: 'none',
              mb: '-1px',
              borderBottom: '2px solid',
              borderColor: isSelected ? 'primary.main' : 'transparent',
              '&:hover': {
                color: isSelected ? 'primary.main' : 'text.primary',
              },
            }}
          >
            {tab.icon && (
              <Box sx={{ display: 'flex', alignItems: 'center', fontSize: 16 }}>{tab.icon}</Box>
            )}
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <Typography
                component="span"
                sx={{
                  fontSize: '11px',
                  fontFamily: 'var(--font-mono, monospace)',
                  px: 0.75,
                  py: 0.15,
                  borderRadius: 999,
                  backgroundColor: isSelected ? 'primary.soft' : 'rgba(0,0,0,0.06)',
                  color: isSelected ? 'primary.dark' : 'text.tertiary',
                }}
              >
                {tab.count}
              </Typography>
            )}
          </Box>
        );
      })}
    </Box>
  );
}

TabBar.propTypes = {
  tabs: PropTypes.arrayOf(
    PropTypes.shape({
      value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
      label: PropTypes.node.isRequired,
      count: PropTypes.number,
      icon: PropTypes.node,
      disabled: PropTypes.bool,
    })
  ).isRequired,
  value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  onChange: PropTypes.func,
  disabled: PropTypes.bool,
  sx: PropTypes.object,
};

export default TabBar;
