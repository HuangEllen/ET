import React, { useState } from 'react';
import PropTypes from 'prop-types';
import {
  Box,
  Typography,
  IconButton,
  Chip,
  Tooltip,
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
} from '@mui/material';
import {
  AppWindow,
  Folder,
  Globe,
  Code2,
  Blocks,
  FileCode2,
  Terminal,
  Coffee,
  Container,
  Server,
  Star,
  MoreVertical,
  Play,
  Pencil,
  Trash2,
  CopyPlus,
  Lock,
} from 'lucide-react';
import {
  getTypeMeta,
  buildItemSubtitle,
  buildItemTag,
  buildItemTooltip,
} from '../../utils/launcherHelpers';

function renderTypeIcon(type, size = 18) {
  switch (type) {
    case 'app':
      return <AppWindow size={size} />;
    case 'folder':
      return <Folder size={size} />;
    case 'url':
      return <Globe size={size} />;
    case 'vscode':
      return <Code2 size={size} />;
    case 'vs':
      return <Blocks size={size} />;
    case 'script':
      return <FileCode2 size={size} />;
    case 'terminal':
      return <Terminal size={size} />;
    case 'springboot':
      return <Coffee size={size} />;
    case 'compose':
      return <Container size={size} />;
    case 'ssh':
      return <Server size={size} />;
    default:
      return <AppWindow size={size} />;
  }
}

function LauncherCard({
  item,
  category,
  iconDataUrl,
  isFirstMatch,
  onLaunch,
  onEdit,
  onToggleFavorite,
  onRemove,
  onOverrideImported,
}) {
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [menuPosition, setMenuPosition] = useState(null);

  const meta = getTypeMeta(item.type);
  const subtitle = buildItemSubtitle(item);
  const tag = buildItemTag(item);
  const tooltip = buildItemTooltip(item);
  const isEditable = !item.isImported;

  const handleOpenMenu = (e) => {
    e.stopPropagation();
    setMenuPosition(null);
    setMenuAnchor(e.currentTarget);
  };

  const handleContextMenu = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setMenuAnchor(null);
    setMenuPosition({ top: e.clientY, left: e.clientX });
  };

  const handleCloseMenu = () => {
    setMenuAnchor(null);
    setMenuPosition(null);
  };

  const menuOpen = Boolean(menuAnchor) || Boolean(menuPosition);

  return (
    <>
      <Tooltip title={tooltip} placement="top" enterDelay={450} arrow>
        <Box
          role="button"
          tabIndex={0}
          onClick={() => onLaunch(item)}
          onContextMenu={handleContextMenu}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onLaunch(item);
            }
          }}
          sx={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            gap: 1.5,
            p: 1.5,
            borderRadius: '10px',
            cursor: 'pointer',
            bgcolor: 'background.paper',
            border: '1px solid',
            borderColor: item.isProd
              ? (t) =>
                  t.palette.mode === 'light'
                    ? 'rgba(196, 43, 28, 0.35)'
                    : 'rgba(239, 68, 68, 0.45)'
              : isFirstMatch
                ? 'primary.main'
                : 'divider',
            boxShadow: isFirstMatch
              ? (t) => `0 0 0 2px ${t.palette.primary.main}26`
              : 'none',
            transition:
              'transform 120ms ease-out, border-color 150ms ease-out, box-shadow 150ms ease-out, background-color 150ms ease-out',
            '&:hover': {
              borderColor: item.isProd ? '#C42B1C' : 'primary.main',
              transform: 'translateY(-1px)',
              boxShadow: (t) =>
                t.palette.mode === 'light'
                  ? '0 4px 12px rgba(15, 23, 42, 0.08)'
                  : '0 4px 16px rgba(0, 0, 0, 0.35)',
              '& .card-actions': {
                opacity: 1,
              },
            },
            '&:focus-visible': {
              outline: '2px solid',
              outlineColor: 'primary.main',
              outlineOffset: 1,
            },
          }}
        >
          {/* 左側原生圖示或類型徽章 */}
          <Box
            sx={{
              width: 48,
              height: 48,
              minWidth: 48,
              borderRadius: '10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              bgcolor: iconDataUrl
                ? 'transparent'
                : (t) => (t.palette.mode === 'light' ? meta.bgLight : meta.bgDark),
              color: meta.color,
              overflow: 'hidden',
            }}
          >
            {iconDataUrl ? (
              <Box
                component="img"
                src={iconDataUrl}
                alt={item.name}
                sx={{ width: 42, height: 42, objectFit: 'contain' }}
              />
            ) : (
              renderTypeIcon(item.type, 24)
            )}
          </Box>

          {/* 中央文字 */}
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, pr: 5 }}>
              <Typography
                noWrap
                sx={{
                  fontSize: '13.5px',
                  fontWeight: 600,
                  color: 'text.primary',
                  lineHeight: 1.3,
                }}
              >
                {item.name}
              </Typography>
              {tag && (
                <Chip
                  label={tag}
                  size="small"
                  sx={{
                    height: 18,
                    fontSize: '10.5px',
                    fontWeight: 700,
                    px: 0.25,
                    bgcolor: item.isProd
                      ? (t) => (t.palette.mode === 'light' ? '#FEE2E2' : 'rgba(196, 43, 28, 0.28)')
                      : (t) => (t.palette.mode === 'light' ? '#FEF3C7' : 'rgba(245, 158, 11, 0.22)'),
                    color: item.isProd
                      ? (t) => (t.palette.mode === 'light' ? '#B91C1C' : '#FCA5A5')
                      : (t) => (t.palette.mode === 'light' ? '#92400E' : '#FCD34D'),
                    '& .MuiChip-label': { px: 0.75 },
                  }}
                />
              )}
            </Box>

            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mt: 0.25 }}>
              <Typography
                noWrap
                sx={{
                  fontSize: '12px',
                  color: 'text.secondary',
                  lineHeight: 1.3,
                  fontFamily:
                    item.type === 'ssh' || item.type === 'url'
                      ? 'var(--font-mono, monospace)'
                      : 'inherit',
                }}
              >
                {subtitle}
              </Typography>
              {item.isImported && (
                <Chip
                  label="ssh-config"
                  size="small"
                  variant="outlined"
                  sx={{
                    height: 16,
                    fontSize: '9.5px',
                    color: 'text.tertiary',
                    borderColor: 'divider',
                    '& .MuiChip-label': { px: 0.5 },
                  }}
                />
              )}
            </Box>
          </Box>

          {/* 右上角星號與選單按鈕 */}
          <Box
            className="card-actions"
            sx={{
              position: 'absolute',
              top: 6,
              right: 6,
              display: 'flex',
              alignItems: 'center',
              gap: 0.25,
              opacity: item.isFavorite ? 1 : 0.4,
              transition: 'opacity 150ms ease-out',
            }}
          >
            {isEditable ? (
              <Tooltip title={item.isFavorite ? '移出常用' : '加入常用'}>
                <IconButton
                  size="small"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleFavorite(category, item);
                  }}
                  sx={{
                    p: 0.35,
                    color: item.isFavorite ? '#F59E0B' : 'text.tertiary',
                    '&:hover': { color: '#F59E0B' },
                  }}
                >
                  <Star size={14} fill={item.isFavorite ? '#F59E0B' : 'none'} />
                </IconButton>
              </Tooltip>
            ) : (
              <Tooltip title="自動匯入自 ~/.ssh/config，無法加星號或直接移除；可右鍵建立手動覆蓋項目">
                <Box
                  component="span"
                  sx={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    p: 0.35,
                    color: 'text.tertiary',
                  }}
                >
                  <Lock size={12} />
                </Box>
              </Tooltip>
            )}

            <IconButton
              size="small"
              onClick={handleOpenMenu}
              aria-label="更多操作"
              sx={{ p: 0.35, color: 'text.tertiary' }}
            >
              <MoreVertical size={14} />
            </IconButton>
          </Box>
        </Box>
      </Tooltip>

      <Menu
        open={menuOpen}
        onClose={handleCloseMenu}
        anchorEl={menuAnchor}
        anchorReference={menuPosition ? 'anchorPosition' : 'anchorEl'}
        anchorPosition={menuPosition || undefined}
      >
        <MenuItem
          onClick={() => {
            handleCloseMenu();
            onLaunch(item);
          }}
        >
          <ListItemIcon>
            <Play size={15} />
          </ListItemIcon>
          <ListItemText>{item.type === 'ssh' ? '連線至此主機' : '立即開啟'}</ListItemText>
        </MenuItem>

        {isEditable && (
          <MenuItem
            onClick={() => {
              handleCloseMenu();
              onEdit(category, item);
            }}
          >
            <ListItemIcon>
              <Pencil size={15} />
            </ListItemIcon>
            <ListItemText>編輯項目</ListItemText>
          </MenuItem>
        )}

        {isEditable && (
          <MenuItem
            onClick={() => {
              handleCloseMenu();
              onToggleFavorite(category, item);
            }}
          >
            <ListItemIcon>
              <Star size={15} />
            </ListItemIcon>
            <ListItemText>{item.isFavorite ? '移出「常用」' : '加入「常用」'}</ListItemText>
          </MenuItem>
        )}

        {isEditable && (
          <MenuItem
            onClick={() => {
              handleCloseMenu();
              onRemove(category, item);
            }}
            sx={{ color: 'error.main' }}
          >
            <ListItemIcon sx={{ color: 'error.main' }}>
              <Trash2 size={15} />
            </ListItemIcon>
            <ListItemText>從啟動台移除</ListItemText>
          </MenuItem>
        )}

        {!isEditable && item.type === 'ssh' && (
          <MenuItem
            onClick={() => {
              handleCloseMenu();
              onOverrideImported(category, item);
            }}
          >
            <ListItemIcon>
              <CopyPlus size={15} />
            </ListItemIcon>
            <ListItemText>建立手動覆蓋項目（可自訂 env / 常用）</ListItemText>
          </MenuItem>
        )}
      </Menu>
    </>
  );
}

LauncherCard.propTypes = {
  item: PropTypes.object.isRequired,
  category: PropTypes.string.isRequired,
  iconDataUrl: PropTypes.string,
  isFirstMatch: PropTypes.bool,
  onLaunch: PropTypes.func.isRequired,
  onEdit: PropTypes.func.isRequired,
  onToggleFavorite: PropTypes.func.isRequired,
  onRemove: PropTypes.func.isRequired,
  onOverrideImported: PropTypes.func.isRequired,
};

export default LauncherCard;
