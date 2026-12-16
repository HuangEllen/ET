import React from 'react';
import PropTypes from 'prop-types';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Drawer,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  IconButton,
  Divider,
  Typography,
  Tooltip,
  Box,
} from '@mui/material';
import {
  Dashboard as DashboardIcon,
  FormatListBulleted as ListIcon,
  Construction as ToolsIcon,
  SwapHoriz as MapperIcon,
  CompareArrows as CompareArrowsIcon,
  Code as CodeIcon,
  History as HistoryIcon,
  Settings as SettingsIcon,
  PushPin as PinIcon,
  PushPinOutlined as PinOutlinedIcon,
  BugReport as BugReportIcon,
  Tune as TuneIcon,
  Difference as DifferenceIcon,
  FormatAlignLeft as FormatAlignLeftIcon,
  RocketLaunch as RocketLaunchIcon,
} from '@mui/icons-material';
import { useApp } from '../../context/AppContext';
import {
  DRAWER_WIDTH,
  DRAWER_COLLAPSED_WIDTH,
  HEADER_HEIGHT,
  STATUS_BAR_HEIGHT,
} from './layoutConstants';

const homeMenuItem = {
  id: 'dashboard',
  path: '/',
  label: '首頁',
  icon: <DashboardIcon sx={{ fontSize: 18 }} />,
  kbd: 'Ctrl+1',
};

const toolMenuItems = [
  { id: 'files-list', path: '/files-list', label: '檔案清單產生器', icon: <ListIcon sx={{ fontSize: 18 }} />, kbd: 'Ctrl+2' },
  { id: 'file-tools', path: '/file-tools', label: '檔案管理工具', icon: <ToolsIcon sx={{ fontSize: 18 }} />, kbd: 'Ctrl+3' },
  { id: 'net-folder-mapper', path: '/net-folder-mapper', label: '文采部署路徑', icon: <MapperIcon sx={{ fontSize: 18 }} />, kbd: 'Ctrl+4' },
  { id: 'gitlab-diff', path: '/gitlab-diff', label: 'GitLab 異動抓取', icon: <CompareArrowsIcon sx={{ fontSize: 18 }} />, kbd: 'Ctrl+5' },
  { id: 'source-extract', path: '/source-extract', label: '版本原始碼擷取', icon: <CodeIcon sx={{ fontSize: 18 }} />, kbd: 'Ctrl+Shift+E' },
  { id: 'text-diff', path: '/text-diff', label: '文字內容比對', icon: <DifferenceIcon sx={{ fontSize: 18 }} />, kbd: 'Ctrl+Shift+D' },
  { id: 'code-formatter', path: '/code-formatter', label: '程式碼排版工具', icon: <FormatAlignLeftIcon sx={{ fontSize: 18 }} />, kbd: 'Ctrl+Shift+F' },
  { id: 'launcher', path: '/launcher', label: '快速啟動台 & SSH', icon: <RocketLaunchIcon sx={{ fontSize: 18 }} />, kbd: 'Ctrl+Shift+L' },
  { id: 'feedback', path: '/feedback', label: '回報問題', icon: <BugReportIcon sx={{ fontSize: 18 }} />, kbd: 'Ctrl+9' },
];

const systemMenuItems = [
  { id: 'history', path: '/history', label: '歷史紀錄', icon: <HistoryIcon sx={{ fontSize: 18 }} />, kbd: 'Ctrl+6' },
  { id: 'parameters', path: '/parameters', label: '參數維護', icon: <TuneIcon sx={{ fontSize: 18 }} />, kbd: 'Ctrl+0' },
  { id: 'settings', path: '/settings', label: '設定', icon: <SettingsIcon sx={{ fontSize: 18 }} />, kbd: 'Ctrl+7' },
];

function Sidebar({ open, width = DRAWER_WIDTH, collapsedWidth = DRAWER_COLLAPSED_WIDTH }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { pinnedTools = [], togglePinTool } = useApp();

  const currentWidth = open ? width : collapsedWidth;
  const pinnedMenuItems = toolMenuItems.filter((item) => pinnedTools.includes(item.id));
  const unpinnedToolMenuItems = toolMenuItems.filter((item) => !pinnedTools.includes(item.id));

  const sectionTitleSx = {
    fontSize: 'calc(12px * var(--font-scale, 1))',
    fontWeight: 600,
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    color: 'text.secondary',
    px: 2.25,
    pt: 0.5,
    pb: 0.5,
  };

  const dividerSx = {
    my: 1,
    mx: open ? 1.5 : 1,
    borderColor: (t) =>
      t.palette.mode === 'light' ? '#D2DBE0' : 'rgba(255, 255, 255, 0.10)',
  };

  const renderMenuItem = (item, keyPrefix = '') => {
    const isSelected = location.pathname === item.path;
    const isPinnable = item.id !== 'dashboard' && item.id !== 'settings' && item.id !== 'history' && item.id !== 'parameters';
    const isPinned = isPinnable && pinnedTools.includes(item.id);

    const buttonContent = (
      <ListItemButton
        selected={isSelected}
        onClick={() => navigate(item.path)}
        sx={{
          minHeight: 36,
          px: open ? 1.25 : 0,
          py: 0.75,
          mx: open ? 1 : 0.75,
          borderRadius: '6px',
          justifyContent: open ? 'initial' : 'center',
          transition: 'background-color 150ms ease-out, color 150ms ease-out',
          '& .pin-action': {
            opacity: isPinned ? 1 : 0,
            transition: 'opacity 150ms ease-out',
          },
          '&:hover .pin-action': {
            opacity: 1,
          },
          '& .kbd-hint': {
            opacity: 0,
            transition: 'opacity 150ms ease-out',
          },
          '&:hover .kbd-hint': {
            opacity: 0.85,
          },
        }}
      >
        <ListItemIcon
          sx={{
            minWidth: open ? 28 : 'unset',
            color: isSelected ? 'inherit' : 'text.secondary',
            justifyContent: 'center',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          {item.icon}
        </ListItemIcon>

        {open && (
          <ListItemText
            primary={item.label}
            primaryTypographyProps={{
              fontSize: 'calc(13.5px * var(--font-scale, 1))',
              fontWeight: isSelected ? 600 : 400,
              noWrap: true,
            }}
            sx={{ my: 0 }}
          />
        )}

        {open && item.kbd && (
          <Box
            component="span"
            className="kbd-hint"
            sx={{
              display: isPinnable ? 'none' : 'inline-block',
              fontSize: '11px',
              fontFamily: 'var(--font-mono, monospace)',
              px: 0.6,
              py: 0.25,
              borderRadius: '4px',
              backgroundColor: (t) =>
                t.palette.mode === 'light' ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.08)',
              color: 'text.tertiary',
              ml: 'auto',
              lineHeight: 1,
            }}
          >
            {item.kbd}
          </Box>
        )}

        {open && isPinnable && (
          <Box
            className="pin-action"
            sx={{
              ml: 'auto',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <IconButton
              size="small"
              onClick={(e) => {
                e.stopPropagation();
                togglePinTool(item.id);
              }}
              sx={{
                p: 0.25,
                color: isPinned ? 'primary.main' : 'text.tertiary',
                '&:hover': {
                  color: isPinned ? 'primary.dark' : 'text.primary',
                },
              }}
              title={isPinned ? '取消釘選' : '釘選工具'}
            >
              {isPinned ? (
                <PinIcon sx={{ fontSize: 15 }} />
              ) : (
                <PinOutlinedIcon sx={{ fontSize: 15 }} />
              )}
            </IconButton>
          </Box>
        )}
      </ListItemButton>
    );

    return (
      <ListItem key={`${keyPrefix}${item.path}`} disablePadding sx={{ display: 'block', mb: 0.25 }}>
        {!open ? (
          <Tooltip title={`${item.label} (${item.kbd})`} placement="right" arrow>
            {buttonContent}
          </Tooltip>
        ) : (
          buttonContent
        )}
      </ListItem>
    );
  };

  return (
    <Drawer
      variant="permanent"
      anchor="left"
      sx={{
        width: currentWidth,
        flexShrink: 0,
        whiteSpace: 'nowrap',
        boxSizing: 'border-box',
        '& .MuiDrawer-paper': {
          width: currentWidth,
          overflowX: 'hidden',
          boxSizing: 'border-box',
          top: HEADER_HEIGHT,
          height: `calc(100% - ${HEADER_HEIGHT}px - ${STATUS_BAR_HEIGHT}px)`,
          backgroundColor: (t) =>
            t.palette.mode === 'light' ? '#E3E9EC' : '#0D141F',
          borderRight: '1px solid',
          borderColor: (t) =>
            t.palette.mode === 'light' ? '#D2DBE0' : 'rgba(255, 255, 255, 0.10)',
          transition: (t) =>
            t.transitions.create('width', {
              easing: t.transitions.easing.sharp,
              duration: t.transitions.duration.enteringScreen,
            }),
          display: 'flex',
          flexDirection: 'column',
          py: 1,
        },
      }}
    >
      {/* 頂部固定: 首頁 */}
      <List disablePadding sx={{ px: 0.25 }}>
        {renderMenuItem(homeMenuItem, 'home-')}
      </List>

      <Divider sx={dividerSx} />

      {/* 分組 1: 釘選工具（有釘選項目時才顯示） */}
      {pinnedMenuItems.length > 0 && (
        <>
          {open && <Typography sx={sectionTitleSx}>釘選工具</Typography>}
          <List disablePadding sx={{ px: 0.25 }}>
            {pinnedMenuItems.map((item) => renderMenuItem(item, 'pinned-'))}
          </List>
          <Divider sx={dividerSx} />
        </>
      )}

      {/* 分組 2: 主要工具（尚有未釘選工具時才顯示） */}
      {unpinnedToolMenuItems.length > 0 && (
        <>
          {open && <Typography sx={sectionTitleSx}>主要工具</Typography>}
          <List disablePadding sx={{ px: 0.25 }}>
            {unpinnedToolMenuItems.map((item) => renderMenuItem(item, 'main-'))}
          </List>
          <Divider sx={dividerSx} />
        </>
      )}

      {/* 分組 3: 系統 */}
      {open && <Typography sx={sectionTitleSx}>系統</Typography>}
      <List disablePadding sx={{ px: 0.25 }}>
        {systemMenuItems.map((item) => renderMenuItem(item, 'sys-'))}
      </List>

      {/* 底部留白 */}
      <Box sx={{ mt: 'auto', p: 0.5 }} />
    </Drawer>
  );
}

Sidebar.propTypes = {
  open: PropTypes.bool.isRequired,
  width: PropTypes.number,
  collapsedWidth: PropTypes.number,
};

export default Sidebar;
