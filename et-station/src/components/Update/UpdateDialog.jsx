import React from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Typography,
  Box,
  LinearProgress,
  IconButton,
  Chip,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Alert,
} from '@mui/material';
import {
  Close as CloseIcon,
  NewReleases as NewReleasesIcon,
  CheckCircle as CheckCircleIcon,
  Download as DownloadIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material';

// 更新模式常數
export const UPDATE_MODE = {
  GITHUB_FIRST: 'github-first',
  GITLAB_ONLY: 'gitlab-only',
  GITHUB_ONLY: 'github-only',
};

/**
 * 格式化檔案大小
 */
function formatBytes(bytes, decimals = 2) {
  if (bytes === 0) {
    return '0 Bytes';
  }
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

/**
 * 將純文字 / Markdown 行轉為結構化更新項目
 */
function parseMarkdownLines(text) {
  const items = [];
  const lines = text
    .split('\n')
    .map(line => line.trim())
    .filter(line => line.length > 0);

  for (const line of lines) {
    const headingMatch = line.match(/^#{1,6}\s+(.+)$/);
    if (headingMatch) {
      const heading = headingMatch[1].trim();
      if (heading && heading !== '更新內容') {
        items.push({ type: 'heading', text: heading });
      }
      continue;
    }

    const cleaned = line
      .replace(/^[-*•]\s*/, '')
      .replace(/\*\*(.+?)\*\*/g, '$1')
      .replace(/`(.+?)`/g, '$1')
      .trim();
    if (cleaned) {
      items.push({ type: 'item', text: cleaned });
    }
  }

  return items;
}

/**
 * 解析 Release Notes（支援 GitHub HTML、陣列格式與純文字/Markdown）
 */
export function parseReleaseNotes(notes) {
  if (!notes) {
    return [];
  }

  const raw = Array.isArray(notes)
    ? notes
        .map(entry => (typeof entry === 'string' ? entry : entry?.note || ''))
        .filter(Boolean)
        .join('\n')
    : typeof notes === 'string'
      ? notes
      : '';

  if (!raw.trim()) {
    return [];
  }

  const hasHtmlTags = /<\/?[a-z][\s\S]*?>/i.test(raw);
  if (!hasHtmlTags) {
    return parseMarkdownLines(raw);
  }

  // 使用 DOMParser 安全解析 HTML，僅擷取純文字內容（不使用 dangerouslySetInnerHTML）
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(raw, 'text/html');
    const items = [];
    const blockTags = new Set(['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'P', 'DIV', 'BLOCKQUOTE']);
    const normalizeText = str => str.replace(/\s+/g, ' ').trim();

    const walk = node => {
      if (node.nodeType === 3) {
        const text = normalizeText(node.textContent || '');
        if (text) {
          items.push({ type: 'item', text });
        }
        return;
      }
      if (node.nodeType !== 1) {
        return;
      }

      const tag = node.tagName;
      if (/^H[1-6]$/.test(tag)) {
        const text = normalizeText(node.textContent || '');
        if (text && text !== '更新內容') {
          items.push({ type: 'heading', text });
        }
        return;
      }

      if (tag === 'LI') {
        const text = normalizeText(node.textContent || '');
        if (text) {
          items.push({ type: 'item', text });
        }
        return;
      }

      const hasBlockChild = Array.from(node.children || []).some(
        child => blockTags.has(child.tagName) || child.tagName === 'UL' || child.tagName === 'OL'
      );

      if (hasBlockChild || tag === 'UL' || tag === 'OL') {
        Array.from(node.childNodes).forEach(walk);
      } else {
        const text = normalizeText(node.textContent || '');
        if (text) {
          items.push({ type: 'item', text });
        }
      }
    };

    Array.from(doc.body.childNodes).forEach(walk);
    if (items.length > 0) {
      return items;
    }
  }

  // Fallback：若無 DOMParser，移除 HTML 標籤後以純文字處理
  const stripped = raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(h[1-6]|li|p|div)>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  return parseMarkdownLines(stripped);
}

/**
 * 新版本可用對話框
 */
export function UpdateAvailableDialog({
  open,
  onClose,
  onDownload,
  updateInfo,
  source,
}) {
  const releaseNotes = parseReleaseNotes(updateInfo?.releaseNotes);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <NewReleasesIcon color="primary" />
        <Typography variant="h6" component="span">
          發現新版本
        </Typography>
        <Box sx={{ flexGrow: 1 }} />
        <IconButton size="small" onClick={onClose}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers>
        <Box sx={{ mb: 2 }}>
          <Typography variant="h5" gutterBottom color="primary">
            ET Station v{updateInfo?.version}
          </Typography>
          <Chip
            size="small"
            label={source === 'github' ? 'GitHub' : 'GitLab'}
            color={source === 'github' ? 'default' : 'secondary'}
            sx={{ mb: 2 }}
          />
        </Box>

        {releaseNotes.length > 0 && (
          <Box>
            <Typography variant="subtitle2" gutterBottom>
              更新內容：
            </Typography>
            <List dense sx={{ maxHeight: 260, overflowY: 'auto' }}>
              {releaseNotes.map((note, index) =>
                note.type === 'heading' ? (
                  <Typography
                    key={index}
                    variant="subtitle2"
                    sx={{ mt: index === 0 ? 0.5 : 1.5, mb: 0.5, fontWeight: 600 }}
                  >
                    {note.text}
                  </Typography>
                ) : (
                  <ListItem key={index} sx={{ py: 0.25 }}>
                    <ListItemIcon sx={{ minWidth: 24 }}>
                      <CheckCircleIcon fontSize="small" color="success" />
                    </ListItemIcon>
                    <ListItemText
                      primary={note.text}
                      primaryTypographyProps={{ variant: 'body2' }}
                    />
                  </ListItem>
                )
              )}
            </List>
          </Box>
        )}

        {updateInfo?.releaseDate && (
          <Typography variant="caption" color="text.secondary" sx={{ mt: 2, display: 'block' }}>
            發佈日期: {new Date(updateInfo.releaseDate).toLocaleDateString('zh-TW')}
          </Typography>
        )}
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose} color="inherit">
          稍後再說
        </Button>
        <Button
          onClick={onDownload}
          variant="contained"
          startIcon={<DownloadIcon />}
        >
          下載更新
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/**
 * 下載進度對話框
 */
export function DownloadProgressDialog({
  open,
  onCancel,
  progress,
}) {
  const percent = progress?.percent || 0;
  const transferred = progress?.transferred || 0;
  const total = progress?.total || 0;

  return (
    <Dialog open={open} maxWidth="sm" fullWidth disableEscapeKeyDown>
      <DialogTitle>
        <Typography variant="h6">
          下載更新中...
        </Typography>
      </DialogTitle>

      <DialogContent>
        <Box sx={{ width: '100%', mb: 2 }}>
          <LinearProgress
            variant="determinate"
            value={percent}
            sx={{ height: 10, borderRadius: 5 }}
          />
        </Box>

        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            {formatBytes(transferred)} / {formatBytes(total)}
          </Typography>
          <Typography variant="h6" color="primary">
            {percent.toFixed(1)}%
          </Typography>
        </Box>

        {progress?.bytesPerSecond && (
          <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
            下載速度: {formatBytes(progress.bytesPerSecond)}/s
          </Typography>
        )}
      </DialogContent>

      <DialogActions>
        <Button onClick={onCancel} color="error">
          取消
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/**
 * 更新已下載對話框
 */
export function UpdateReadyDialog({
  open,
  onClose,
  onInstall,
  updateInfo,
}) {
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <CheckCircleIcon color="success" />
        <Typography variant="h6" component="span">
          更新已準備就緒
        </Typography>
        <Box sx={{ flexGrow: 1 }} />
        <IconButton size="small" onClick={onClose}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <DialogContent>
        <Alert severity="success" sx={{ mb: 2 }}>
          ET Station v{updateInfo?.version} 已下載完成！
        </Alert>

        <Typography variant="body2" color="text.secondary">
          點擊「立即安裝」將會關閉應用程式並開始安裝更新。
          安裝完成後，應用程式將自動重新啟動。
        </Typography>
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose} color="inherit">
          稍後安裝
        </Button>
        <Button
          onClick={onInstall}
          variant="contained"
          color="success"
          startIcon={<RefreshIcon />}
        >
          立即安裝
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/**
 * 沒有更新對話框
 */
export function NoUpdateDialog({
  open,
  onClose,
  currentVersion,
  source,
}) {
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <CheckCircleIcon color="success" />
        <Typography variant="h6" component="span">
          已是最新版本
        </Typography>
      </DialogTitle>

      <DialogContent>
        <Typography variant="body1">
          目前版本 v{currentVersion} 已是最新版本。
        </Typography>
        {source && (
          <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
            檢查來源: {source === 'github' ? 'GitHub' : 'GitLab'}
          </Typography>
        )}
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose} variant="contained">
          確定
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/**
 * 更新錯誤對話框
 */
export function UpdateErrorDialog({
  open,
  onClose,
  onRetry,
  error,
  source,
}) {
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        <Typography variant="h6" color="error">
          更新檢查失敗
        </Typography>
      </DialogTitle>

      <DialogContent>
        <Alert severity="error" sx={{ mb: 2 }}>
          {error || '無法連接到更新伺服器'}
        </Alert>

        <Typography variant="body2" color="text.secondary">
          可能的原因：
        </Typography>
        <List dense>
          <ListItem sx={{ py: 0 }}>
            <ListItemText
              primary="• 網路連線問題"
              primaryTypographyProps={{ variant: 'body2' }}
            />
          </ListItem>
          <ListItem sx={{ py: 0 }}>
            <ListItemText
              primary="• 更新伺服器暫時無法使用"
              primaryTypographyProps={{ variant: 'body2' }}
            />
          </ListItem>
          <ListItem sx={{ py: 0 }}>
            <ListItemText
              primary="• 防火牆阻擋連線"
              primaryTypographyProps={{ variant: 'body2' }}
            />
          </ListItem>
        </List>

        {source && (
          <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
            嘗試的更新源: {source === 'github' ? 'GitHub' : 'GitLab'}
          </Typography>
        )}
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose} color="inherit">
          取消
        </Button>
        <Button onClick={onRetry} variant="contained">
          重試
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/**
 * 更新完成通知對話框（本地 Setup 安裝或線上更新重啟後顯示）
 */
export function UpdateSuccessDialog({
  open,
  onClose,
  notice,
}) {
  if (!notice) {
    return null;
  }
  const items = Array.isArray(notice.items) ? notice.items : [];

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <CheckCircleIcon color="success" />
          <Typography variant="h6" component="span">
            ET Station 已更新完成
          </Typography>
          <Chip
            label={`v${notice.version}`}
            color="success"
            size="small"
            sx={{ ml: 1 }}
          />
        </Box>
      </DialogTitle>

      <DialogContent>
        <Alert severity="success" sx={{ mb: 2 }}>
          {notice.previousVersion
            ? `已從 v${notice.previousVersion} 成功更新至 v${notice.version}`
            : `已成功更新至 v${notice.version}`}
        </Alert>

        {notice.title && (
          <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>
            本次更新摘要：{notice.title}
          </Typography>
        )}

        {items.length > 0 && (
          <List dense sx={{ bgcolor: 'action.hover', borderRadius: 1, py: 0.5 }}>
            {items.map((item, idx) => (
              <ListItem key={idx} sx={{ py: 0.25 }}>
                <ListItemText
                  primary={`• ${item}`}
                  primaryTypographyProps={{ variant: 'body2' }}
                />
              </ListItem>
            ))}
          </List>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} variant="contained" color="primary">
          開始使用
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default {
  UpdateAvailableDialog,
  DownloadProgressDialog,
  UpdateReadyDialog,
  NoUpdateDialog,
  UpdateErrorDialog,
  UpdateSuccessDialog,
  UPDATE_MODE,
};
