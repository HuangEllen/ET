import React from 'react';
import PropTypes from 'prop-types';
import { Box } from '@mui/material';
import Header from './Header';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import StatusBar from './StatusBar';
import {
  DRAWER_WIDTH,
  DRAWER_COLLAPSED_WIDTH,
  HEADER_HEIGHT,
  STATUS_BAR_HEIGHT,
  TOPBAR_HEIGHT,
} from './layoutConstants';
import { useApp } from '../../context/AppContext';

function AppLayout({ children, onShowHelp }) {
  const { sidebarOpen } = useApp();

  return (
    <Box
      className="app-frame"
      sx={{
        display: 'flex',
        flexDirection: 'column',
        height: '100vh',
        width: '100vw',
        overflow: 'hidden',
        backgroundColor: 'background.default',
      }}
    >
      {/* App Header (48px) */}
      <Header height={HEADER_HEIGHT} />

      {/* App Body */}
      <Box sx={{ display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden' }}>
        {/* Sidebar (240px / 56px rail) */}
        <Sidebar
          open={sidebarOpen}
          width={DRAWER_WIDTH}
          collapsedWidth={DRAWER_COLLAPSED_WIDTH}
        />

        {/* Main Content Area */}
        <Box
          component="main"
          sx={{
            flexGrow: 1,
            display: 'flex',
            flexDirection: 'column',
            minWidth: 0,
            height: '100%',
            overflowY: 'auto',
            position: 'relative',
            backgroundColor: 'background.default',
          }}
        >
          {/* Topbar (52px sticky) */}
          <Topbar height={TOPBAR_HEIGHT} onShowHelp={onShowHelp} />

          {/* Centered Content Container */}
          <Box
            className="content"
            sx={{
              flex: 1,
              width: '100%',
              maxWidth: 1280,
              margin: '0 auto',
              p: { xs: 2, sm: 3, md: 3.5 },
              boxSizing: 'border-box',
            }}
          >
            {children}
          </Box>
        </Box>
      </Box>

      {/* Status Bar (28px) */}
      <StatusBar height={STATUS_BAR_HEIGHT} />
    </Box>
  );
}

AppLayout.propTypes = {
  children: PropTypes.node.isRequired,
  onShowHelp: PropTypes.func,
};

export default AppLayout;
