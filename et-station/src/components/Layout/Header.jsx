import React from 'react';
import PropTypes from 'prop-types';
import { AppBar, Toolbar, Typography, IconButton, Box, Chip } from '@mui/material';
import { Menu as MenuIcon } from '@mui/icons-material';
import { useApp } from '../../context/AppContext';
import { HEADER_HEIGHT } from './layoutConstants';
import etLogo from '../../assets/et-logo.png';
import packageJson from '../../../package.json';

function Header({ height = HEADER_HEIGHT }) {
  const { toggleSidebar } = useApp();

  return (
    <AppBar
      position="static"
      elevation={0}
      sx={{
        height,
        minHeight: height,
        maxHeight: height,
        zIndex: 6,
        color: 'text.primary',
        backgroundColor: (t) =>
          t.palette.mode === 'light' ? '#E3E9EC' : '#0B121B',
        borderBottom: '1px solid',
        borderColor: (t) =>
          t.palette.mode === 'light' ? '#D2DBE0' : 'rgba(255, 255, 255, 0.10)',
        backgroundImage: (t) =>
          t.palette.mode === 'dark'
            ? 'linear-gradient(to right, rgba(28, 200, 230, 0.06) 0%, transparent 40%)'
            : 'none',
      }}
    >
      <Toolbar
        variant="dense"
        disableGutters
        sx={{
          height,
          minHeight: height,
          px: 2,
          display: 'flex',
          alignItems: 'center',
          gap: 1.5,
        }}
      >
        {/* Hamburger Toggle */}
        <IconButton
          size="small"
          edge="start"
          color="inherit"
          aria-label="切換側邊欄"
          onClick={toggleSidebar}
          sx={{
            width: 32,
            height: 32,
            borderRadius: '6px',
            color: 'text.secondary',
            '&:hover': {
              backgroundColor: (t) =>
                t.palette.mode === 'light' ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)',
              color: 'text.primary',
            },
          }}
        >
          <MenuIcon sx={{ fontSize: 20 }} />
        </IconButton>

        {/* Brand Mark (真正的 ET Logo) */}
        <Box
          component="img"
          src={etLogo}
          alt="ET Station"
          sx={{
            width: 28,
            height: 28,
            borderRadius: '6px',
            objectFit: 'contain',
            userSelect: 'none',
            flexShrink: 0,
            filter: 'drop-shadow(0 1px 3px rgba(0, 0, 0, 0.25))',
          }}
        />

        {/* Brand Title */}
        <Typography
          variant="h6"
          component="div"
          sx={{
            fontWeight: 700,
            fontSize: '16px',
            letterSpacing: '-0.01em',
            background: (t) =>
              t.palette.mode === 'light'
                ? 'linear-gradient(135deg, var(--accent-500, #1CC8E6) 0%, var(--accent-700, #0D7F99) 100%)'
                : 'linear-gradient(135deg, var(--accent-300, #5FE0F4) 0%, var(--accent-500, #1CC8E6) 100%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            display: 'flex',
            alignItems: 'center',
            gap: 1,
          }}
        >
          ET Station
        </Typography>

        {/* Brand Tag (Version) */}
        <Chip
          label={`v${packageJson.version}`}
          size="small"
          data-mono="true"
          sx={{
            height: 18,
            fontSize: '10px',
            fontWeight: 500,
            backgroundColor: (t) =>
              t.palette.mode === 'light' ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.06)',
            color: 'text.secondary',
            border: 'none',
            '& .MuiChip-label': {
              px: 0.75,
              py: 0,
            },
          }}
        />
      </Toolbar>
    </AppBar>
  );
}

Header.propTypes = {
  height: PropTypes.number,
};

export default Header;
