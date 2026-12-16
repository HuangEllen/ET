import React from 'react';
import PropTypes from 'prop-types';
import { useNavigate } from 'react-router-dom';
import { Box, Typography, Tooltip, ButtonBase } from '@mui/material';
import { useApp } from '../../context/AppContext';
import { STATUS_BAR_HEIGHT } from './layoutConstants';
import packageJson from '../../../package.json';

function StatusBar({ height = STATUS_BAR_HEIGHT }) {
  const navigate = useNavigate();
  const { runningProcesses = [], fileOrganizer } = useApp();
  const runningCount = runningProcesses.length;
  const organizerRunning = Boolean(fileOrganizer?.isRunning);

  return (
    <Box
      component="footer"
      sx={{
        height,
        minHeight: height,
        maxHeight: height,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        px: 2,
        backgroundColor: (t) =>
          t.palette.mode === 'light' ? '#E3E9EC' : '#0B121B',
        borderTop: '1px solid',
        borderColor: (t) =>
          t.palette.mode === 'light' ? '#D2DBE0' : 'rgba(255, 255, 255, 0.10)',
        userSelect: 'none',
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
        {runningCount > 0 ? (
          <Box
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 0.75,
              px: 1,
              py: 0.25,
              borderRadius: '999px',
              backgroundColor: 'primary.soft',
              color: 'primary.dark',
              fontSize: '12px',
              fontWeight: 500,
            }}
          >
            <Box
              sx={{
                width: 6,
                height: 6,
                borderRadius: '50%',
                backgroundColor: 'primary.main',
                animation: 'pulse 1.6s infinite ease-in-out',
                '@keyframes pulse': {
                  '0%': { opacity: 1, transform: 'scale(1)' },
                  '50%': { opacity: 0.4, transform: 'scale(0.85)' },
                  '100%': { opacity: 1, transform: 'scale(1)' },
                },
              }}
            />
            <span>{runningCount} 個程序執行中</span>
          </Box>
        ) : (
          <Typography
            sx={{
              fontSize: '11.5px',
              color: 'text.tertiary',
              display: 'flex',
              alignItems: 'center',
              gap: 0.75,
            }}
          >
            <Box
              component="span"
              sx={{
                width: 6,
                height: 6,
                borderRadius: '50%',
                backgroundColor: (t) =>
                  t.palette.mode === 'light' ? '#94A3B8' : '#475569',
              }}
            />
            就緒
          </Typography>
        )}

        {/* 分隔線 */}
        <Box
          sx={{
            width: '1px',
            height: 12,
            backgroundColor: 'divider',
          }}
        />

        {/* 下載自動分類器狀態與快速開關 */}
        <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
          <Tooltip title="點擊前往「設定 → 下載自動分類器」調整監控目錄與規則">
            <Typography
              onClick={() => navigate('/settings?section=file-organizer')}
              sx={{
                fontSize: '11.5px',
                color: organizerRunning ? 'text.primary' : 'text.tertiary',
                fontWeight: organizerRunning ? 500 : 400,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.6,
                cursor: 'pointer',
                '&:hover': {
                  color: 'text.primary',
                },
              }}
            >
              <Box
                component="span"
                sx={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  backgroundColor: organizerRunning
                    ? 'success.main'
                    : (t) => (t.palette.mode === 'light' ? '#CBD5E1' : '#475569'),
                  ...(organizerRunning && {
                    animation: 'organizerPulse 1.8s infinite ease-in-out',
                    '@keyframes organizerPulse': {
                      '0%': { opacity: 1 },
                      '50%': { opacity: 0.4 },
                      '100%': { opacity: 1 },
                    },
                  }),
                }}
              />
              下載自動分類器
            </Typography>
          </Tooltip>

          <Tooltip title={organizerRunning ? '點擊停止下載自動分類器' : '點擊啟動下載自動分類器'}>
            <ButtonBase
              role="switch"
              aria-checked={organizerRunning}
              aria-label="切換下載自動分類器"
              onClick={() => fileOrganizer?.toggle?.()}
              sx={{
                width: 28,
                height: 15,
                borderRadius: '999px',
                p: '2px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: organizerRunning ? 'flex-end' : 'flex-start',
                backgroundColor: organizerRunning
                  ? 'success.main'
                  : (t) => (t.palette.mode === 'light' ? '#CBD5E1' : 'rgba(255, 255, 255, 0.2)'),
                transition: 'background-color 150ms ease-out',
              }}
            >
              <Box
                sx={{
                  width: 11,
                  height: 11,
                  borderRadius: '50%',
                  backgroundColor: '#FFFFFF',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.25)',
                }}
              />
            </ButtonBase>
          </Tooltip>
        </Box>
      </Box>

      <Typography
        sx={{
          fontSize: '11px',
          fontFamily: 'var(--font-mono, monospace)',
          color: 'text.tertiary',
          letterSpacing: '0.02em',
        }}
      >
        ET Station v{packageJson.version}
      </Typography>
    </Box>
  );
}

StatusBar.propTypes = {
  height: PropTypes.number,
};

export default StatusBar;
