import React from 'react';
import PropTypes from 'prop-types';
import { useLocation, useNavigate } from 'react-router-dom';
import { Box, Typography, IconButton, Tooltip } from '@mui/material';
import {
  Brightness4 as DarkModeIcon,
  Brightness7 as LightModeIcon,
  HelpOutline as HelpIcon,
  MenuBookOutlined as MenuBookIcon,
  Settings as SettingsIcon,
} from '@mui/icons-material';
import { useApp } from '../../context/AppContext';
import { USER_GUIDE_URL, openExternalUrl } from '../../utils/links';
import { TOPBAR_HEIGHT } from './layoutConstants';

// 路由對照標題表 —— 單一來源
export const ROUTE_TITLES = {
  '/': '首頁',
  '/files-list': '檔案清單產生器',
  '/file-tools': '檔案管理工具',
  '/net-folder-mapper': '文采部署路徑',
  '/gitlab-diff': 'GitLab 異動抓取',
  '/source-extract': '版本原始碼擷取',
  '/file-organizer': '檔案自動分類器',
  '/text-diff': '文字內容比對',
  '/code-formatter': '程式碼排版工具',
  '/launcher': '快速啟動台 & SSH',
  '/feedback': '回報問題',
  '/history': '歷史紀錄',
  '/parameters': '參數維護',
  '/settings': '設定',
};

function Topbar({ height = TOPBAR_HEIGHT, onShowHelp }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useApp();

  const currentPath = location.pathname;
  const currentTitle = ROUTE_TITLES[currentPath] || '頁面';
  const isHome = currentPath === '/';

  return (
    <Box
      component="header"
      sx={{
        height,
        minHeight: height,
        maxHeight: height,
        position: 'sticky',
        top: 0,
        zIndex: (t) => t.zIndex?.appBar || 5,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        px: 3,
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        backgroundColor: (t) =>
          t.palette.mode === 'light'
            ? 'rgba(227, 233, 236, 0.86)'
            : 'rgba(15, 23, 34, 0.86)',
        borderBottom: '1px solid',
        borderColor: (t) =>
          t.palette.mode === 'light' ? '#D2DBE0' : 'rgba(255, 255, 255, 0.10)',
        transition: 'background-color 200ms ease-out, border-color 200ms ease-out',
      }}
    >
      {/* 麵包屑導覽 */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        {isHome ? (
          <Typography
            sx={{
              fontSize: '13.5px',
              fontWeight: 600,
              color: 'text.primary',
            }}
          >
            首頁
          </Typography>
        ) : (
          <>
            <Typography
              onClick={() => navigate('/')}
              sx={{
                fontSize: '13.5px',
                color: 'text.secondary',
                cursor: 'pointer',
                transition: 'color 150ms ease-out',
                '&:hover': {
                  color: 'text.primary',
                },
              }}
            >
              首頁
            </Typography>
            <Typography
              component="span"
              sx={{
                fontSize: '13px',
                color: 'text.tertiary',
                userSelect: 'none',
              }}
            >
              /
            </Typography>
            <Typography
              sx={{
                fontSize: '13.5px',
                fontWeight: 600,
                color: 'text.primary',
              }}
            >
              {currentTitle}
            </Typography>
          </>
        )}
      </Box>

      {/* 右側動作按鈕群 */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
        <Tooltip title="使用手冊（於 GitHub 開啟）">
          <IconButton
            size="small"
            onClick={() => openExternalUrl(USER_GUIDE_URL)}
            aria-label="開啟使用手冊"
            sx={{
              width: 30,
              height: 30,
              color: 'text.secondary',
              borderRadius: '6px',
              '&:hover': {
                backgroundColor: (t) =>
                  t.palette.mode === 'light' ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)',
                color: 'text.primary',
              },
            }}
          >
            <MenuBookIcon sx={{ fontSize: 18 }} />
          </IconButton>
        </Tooltip>

        {onShowHelp && (
          <Tooltip title="快捷鍵說明 (Ctrl+/)">
            <IconButton
              size="small"
              onClick={onShowHelp}
              aria-label="快捷鍵說明"
              sx={{
                width: 30,
                height: 30,
                color: 'text.secondary',
                borderRadius: '6px',
                '&:hover': {
                  backgroundColor: (t) =>
                    t.palette.mode === 'light' ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)',
                  color: 'text.primary',
                },
              }}
            >
              <HelpIcon sx={{ fontSize: 18 }} />
            </IconButton>
          </Tooltip>
        )}

        <Tooltip title={theme === 'dark' ? '切換淺色主題 (Ctrl+Shift+T)' : '切換深色主題 (Ctrl+Shift+T)'}>
          <IconButton
            size="small"
            onClick={toggleTheme}
            aria-label="切換深淺色主題"
            sx={{
              width: 30,
              height: 30,
              color: 'text.secondary',
              borderRadius: '6px',
              '&:hover': {
                backgroundColor: (t) =>
                  t.palette.mode === 'light' ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)',
                color: 'text.primary',
              },
            }}
          >
            {theme === 'dark' ? (
              <LightModeIcon sx={{ fontSize: 18 }} />
            ) : (
              <DarkModeIcon sx={{ fontSize: 18 }} />
            )}
          </IconButton>
        </Tooltip>

        <Tooltip title="設定 (Ctrl+7)">
          <IconButton
            size="small"
            onClick={() => navigate('/settings')}
            aria-label="前往設定"
            sx={{
              width: 30,
              height: 30,
              color: 'text.secondary',
              borderRadius: '6px',
              '&:hover': {
                backgroundColor: (t) =>
                  t.palette.mode === 'light' ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)',
                color: 'text.primary',
              },
            }}
          >
            <SettingsIcon sx={{ fontSize: 18 }} />
          </IconButton>
        </Tooltip>
      </Box>
    </Box>
  );
}

Topbar.propTypes = {
  height: PropTypes.number,
  onShowHelp: PropTypes.func,
};

export default Topbar;
