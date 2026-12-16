import React from 'react';
import PropTypes from 'prop-types';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Typography,
  Box,
  Chip,
  Divider,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Paper,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  IconButton,
  Tooltip,
  Alert,
} from '@mui/material';
import {
  BugReport as BugReportIcon,
  Folder as FolderIcon,
  Code as CodeIcon,
  Extension as ExtensionIcon,
  AccountTree as AccountTreeIcon,
  Widgets as WidgetsIcon,
  ExpandMore as ExpandMoreIcon,
  Close as CloseIcon,
  ContentCopy as CopyIcon,
  Layers as LayersIcon,
  Route as RouteIcon,
} from '@mui/icons-material';

/**
 * DevInspector Component
 * Displays component hierarchy and file information for the current page
 *
 * 開發者檢查器組件
 * 顯示當前頁面的組件層級和檔案資訊
 */
function DevInspector({
  open,
  onClose,
  componentInfo,
  currentPath,
  hoveredElement,
  isInspectorMode,
}) {
  // Copy text to clipboard
  const handleCopy = (text) => {
    navigator.clipboard.writeText(text);
  };

  // Render file path with copy button
  const renderFilePath = (path, _label) => (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        bgcolor: 'action.hover',
        px: 1.5,
        py: 0.75,
        borderRadius: 1,
        fontFamily: 'monospace',
        fontSize: '0.85rem',
      }}
    >
      <FolderIcon fontSize="small" color="primary" />
      <Typography
        variant="body2"
        sx={{ fontFamily: 'monospace', flex: 1 }}
        noWrap
      >
        {path}
      </Typography>
      <Tooltip title="複製路徑">
        <IconButton size="small" onClick={() => handleCopy(path)}>
          <CopyIcon fontSize="small" />
        </IconButton>
      </Tooltip>
    </Box>
  );

  if (!componentInfo) {
    return (
      <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <BugReportIcon color="warning" />
          開發者檢查器
        </DialogTitle>
        <DialogContent>
          <Alert severity="warning">
            找不到路由 &ldquo;{currentPath}&rdquo; 的組件映射資訊。
            <br />
            請在 src/config/componentMap.js 中添加此路由的配置。
          </Alert>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>關閉</Button>
        </DialogActions>
      </Dialog>
    );
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      PaperProps={{
        sx: {
          maxHeight: '85vh',
        },
      }}
    >
      <DialogTitle
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          pb: 1,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <BugReportIcon color="primary" />
          <Typography variant="h6">開發者檢查器</Typography>
          {isInspectorMode && (
            <Chip
              label="檢查模式"
              size="small"
              color="success"
              sx={{ ml: 1 }}
            />
          )}
        </Box>
        <IconButton onClick={onClose} size="small">
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers>
        {/* Current Route Info */}
        <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
            <RouteIcon color="primary" />
            <Typography variant="subtitle1" fontWeight="bold">
              當前路由
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mb: 1 }}>
            {/* 路由是技術標記 → mono。任務 1.2:theme 不再強制 mono,改呼叫端 opt-in;
                原本的 sx fontFamily: 'monospace' 會被 MUI 解成 theme.typography.monospace
                物件而靜默失效,不能當成 opt-in 用。頁面名稱是中文,維持 sans。 */}
            <Chip
              label={currentPath}
              color="primary"
              variant="outlined"
              data-mono="true"
            />
            <Chip label={componentInfo.page} color="secondary" />
          </Box>
          <Typography variant="body2" color="text.secondary">
            {componentInfo.description}
          </Typography>
        </Paper>

        {/* Page File */}
        <Accordion defaultExpanded>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <CodeIcon color="primary" />
              <Typography fontWeight="medium">頁面檔案</Typography>
            </Box>
          </AccordionSummary>
          <AccordionDetails>
            {renderFilePath(componentInfo.file, '頁面 JSX')}
          </AccordionDetails>
        </Accordion>

        {/* Used Components */}
        <Accordion defaultExpanded>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <AccountTreeIcon color="primary" />
              <Typography fontWeight="medium">
                使用的組件 ({componentInfo.components?.length || 0})
              </Typography>
            </Box>
          </AccordionSummary>
          <AccordionDetails>
            <List dense disablePadding>
              {componentInfo.components?.map((comp, index) => (
                <ListItem
                  key={index}
                  sx={{
                    flexDirection: 'column',
                    alignItems: 'stretch',
                    py: 1,
                    borderBottom:
                      index < componentInfo.components.length - 1
                        ? '1px solid'
                        : 'none',
                    borderColor: 'divider',
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                    <ExtensionIcon fontSize="small" color="secondary" />
                    <Typography variant="body1" fontWeight="medium">
                      {comp.name}
                    </Typography>
                  </Box>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ ml: 3.5, mb: 1 }}
                  >
                    {comp.description}
                  </Typography>
                  <Box sx={{ ml: 3.5 }}>
                    {renderFilePath(comp.file, comp.name)}
                  </Box>
                </ListItem>
              ))}
            </List>
          </AccordionDetails>
        </Accordion>

        {/* MUI Components */}
        <Accordion>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <WidgetsIcon color="primary" />
              <Typography fontWeight="medium">
                MUI 組件 ({componentInfo.muiComponents?.length || 0})
              </Typography>
            </Box>
          </AccordionSummary>
          <AccordionDetails>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
              {/* 元件名是程式碼識別字 → mono(任務 1.2) */}
              {componentInfo.muiComponents?.map((comp, index) => (
                <Chip
                  key={index}
                  label={comp}
                  size="small"
                  variant="outlined"
                  data-mono="true"
                />
              ))}
            </Box>
          </AccordionDetails>
        </Accordion>

        {/* Hooks */}
        <Accordion>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <LayersIcon color="primary" />
              <Typography fontWeight="medium">
                使用的 Hooks ({componentInfo.hooks?.length || 0})
              </Typography>
            </Box>
          </AccordionSummary>
          <AccordionDetails>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
              {/* hook 名是程式碼識別字 → mono(任務 1.2) */}
              {componentInfo.hooks?.map((hook, index) => (
                <Chip
                  key={index}
                  label={hook}
                  size="small"
                  color="info"
                  variant="outlined"
                  data-mono="true"
                />
              ))}
            </Box>
          </AccordionDetails>
        </Accordion>

        {/* Dialogs (if any) */}
        {componentInfo.dialogs && componentInfo.dialogs.length > 0 && (
          <Accordion>
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <WidgetsIcon color="primary" />
                <Typography fontWeight="medium">
                  對話框 ({componentInfo.dialogs.length})
                </Typography>
              </Box>
            </AccordionSummary>
            <AccordionDetails>
              <List dense disablePadding>
                {componentInfo.dialogs.map((dialog, index) => (
                  <ListItem key={index}>
                    <ListItemIcon sx={{ minWidth: 36 }}>
                      <ExtensionIcon fontSize="small" />
                    </ListItemIcon>
                    <ListItemText
                      primary={dialog.name}
                      secondary={dialog.description}
                    />
                  </ListItem>
                ))}
              </List>
            </AccordionDetails>
          </Accordion>
        )}

        {/* Sections (for Settings page) */}
        {componentInfo.sections && componentInfo.sections.length > 0 && (
          <Accordion>
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <LayersIcon color="primary" />
                <Typography fontWeight="medium">
                  設定區段 ({componentInfo.sections.length})
                </Typography>
              </Box>
            </AccordionSummary>
            <AccordionDetails>
              <List dense disablePadding>
                {componentInfo.sections.map((section, index) => (
                  <ListItem key={index}>
                    <ListItemText
                      primary={section.name}
                      secondary={section.description}
                    />
                  </ListItem>
                ))}
              </List>
            </AccordionDetails>
          </Accordion>
        )}

        {/* Hovered Element Info */}
        {hoveredElement && (
          <Paper
            variant="outlined"
            sx={{ p: 2, mt: 2, bgcolor: 'action.hover' }}
          >
            <Typography variant="subtitle2" gutterBottom>
              滑鼠懸停元素
            </Typography>
            {/* 標籤名 / class / id / 選擇器都是程式碼 → mono(任務 1.2) */}
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
              <Chip
                label={`<${hoveredElement.tagName}>`}
                size="small"
                color="default"
                data-mono="true"
              />
              {hoveredElement.muiClass && (
                <Chip
                  label={hoveredElement.muiClass}
                  size="small"
                  color="primary"
                  data-mono="true"
                />
              )}
              {hoveredElement.id && (
                <Chip
                  label={`#${hoveredElement.id}`}
                  size="small"
                  color="secondary"
                  data-mono="true"
                />
              )}
              {hoveredElement.dataTestId && (
                <Chip
                  label={`[data-testid="${hoveredElement.dataTestId}"]`}
                  size="small"
                  color="info"
                  data-mono="true"
                />
              )}
            </Box>
          </Paper>
        )}

        {/* Keyboard Shortcut Hint */}
        <Divider sx={{ my: 2 }} />
        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
          <Typography variant="caption" color="text.secondary">
            {/* 快捷鍵 → mono;「右鍵」是中文說明 → 維持 sans(任務 1.2) */}
            <Chip label="Ctrl+Alt+S" size="small" data-mono="true" sx={{ mr: 0.5 }} />
            開啟/關閉檢查模式
          </Typography>
          <Typography variant="caption" color="text.secondary">
            <Chip label="右鍵" size="small" sx={{ mr: 0.5 }} />
            (檢查模式) 顯示此視窗
          </Typography>
          <Typography variant="caption" color="text.secondary">
            <Chip label="Esc" size="small" data-mono="true" sx={{ mr: 0.5 }} />
            關閉
          </Typography>
        </Box>
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose}>關閉</Button>
      </DialogActions>
    </Dialog>
  );
}

DevInspector.propTypes = {
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  componentInfo: PropTypes.shape({
    page: PropTypes.string,
    file: PropTypes.string,
    description: PropTypes.string,
    components: PropTypes.arrayOf(
      PropTypes.shape({
        name: PropTypes.string,
        file: PropTypes.string,
        description: PropTypes.string,
      })
    ),
    muiComponents: PropTypes.arrayOf(PropTypes.string),
    hooks: PropTypes.arrayOf(PropTypes.string),
    dialogs: PropTypes.arrayOf(
      PropTypes.shape({
        name: PropTypes.string,
        description: PropTypes.string,
      })
    ),
    sections: PropTypes.arrayOf(
      PropTypes.shape({
        name: PropTypes.string,
        description: PropTypes.string,
      })
    ),
  }),
  currentPath: PropTypes.string,
  hoveredElement: PropTypes.shape({
    tagName: PropTypes.string,
    className: PropTypes.string,
    id: PropTypes.string,
    dataTestId: PropTypes.string,
    muiClass: PropTypes.string,
  }),
  isInspectorMode: PropTypes.bool,
};

DevInspector.defaultProps = {
  componentInfo: null,
  currentPath: '/',
  hoveredElement: null,
  isInspectorMode: false,
};

export default DevInspector;
