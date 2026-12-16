import React, { useState, useEffect, useCallback } from 'react';
import {
  Box,
  Typography,
  Paper,
  TextField,
  Button,
  Chip,
  CircularProgress,
  Alert,
  AlertTitle,
  IconButton,
  Tooltip,
  Divider,
  Stack,
  Grid,
} from '@mui/material';
import {
  Send as SendIcon,
  AddPhotoAlternate as AddPhotoIcon,
  Close as CloseIcon,
  OpenInNew as OpenInNewIcon,
  Refresh as RefreshIcon,
  Label as LabelIcon,
} from '@mui/icons-material';
import { useApp } from '../context/AppContext';

const LABEL_ZH = {
  'bug':             '🐛 錯誤回報',
  'documentation':   '📝 文件',
  'duplicate':       '🔄 重複',
  'enhancement':     '✨ 功能建議',
  'good first issue':'👋 新手友善',
  'help wanted':     '🙏 需要協助',
  'invalid':         '❌ 無效',
  'question':        '❓ 問題諮詢',
  'wontfix':         '🚫 不修復',
};

function labelDisplay(name) {
  return LABEL_ZH[name] || name;
}

function Feedback() {
  const { addNotification } = useApp();

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [selectedLabels, setSelectedLabels] = useState([]);
  const [availableLabels, setAvailableLabels] = useState([]);
  const [labelsLoading, setLabelsLoading] = useState(false);
  const [labelsError, setLabelsError] = useState(null);
  const [images, setImages] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState(null);

  const fetchLabels = useCallback(async () => {
    setLabelsLoading(true);
    setLabelsError(null);
    try {
      const result = await window.electronAPI.githubGetLabels();
      if (result.success) {
        setAvailableLabels(result.labels);
      } else {
        setLabelsError(result.error);
      }
    } catch (error) {
      setLabelsError(error.message);
    } finally {
      setLabelsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLabels();
  }, [fetchLabels]);

  const toggleLabel = (labelName) => {
    setSelectedLabels(prev =>
      prev.includes(labelName)
        ? prev.filter(l => l !== labelName)
        : [...prev, labelName]
    );
  };

  const handleSelectImages = async () => {
    try {
      const result = await window.electronAPI.githubSelectImages();
      if (result.success && result.files.length > 0) {
        const newImages = result.files.map(f => ({
          path: f.path,
          name: f.name,
          status: 'pending',
          url: null,
          error: null,
        }));
        setImages(prev => [...prev, ...newImages]);
      }
    } catch (error) {
      addNotification({ type: 'error', message: `選取圖片失敗: ${error.message}` });
    }
  };

  const removeImage = (index) => {
    setImages(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    if (!title.trim()) {
      addNotification({ type: 'warning', message: '請填寫標題' });
      return;
    }

    setSubmitting(true);
    setSubmitResult(null);

    try {
      const now = new Date();
      const dateStr = now.toLocaleString('zh-TW', {
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hour12: false,
      });
      let bodyWithImages = body
        ? `${body}\n\n---\n\n> 📅 回報時間：${dateStr}`
        : `> 📅 回報時間：${dateStr}`;
      const updatedImages = images.map(img => ({ ...img }));

      if (updatedImages.length > 0) {
        bodyWithImages += '\n\n---\n\n**附件圖片：**';
        for (let i = 0; i < updatedImages.length; i++) {
          const img = updatedImages[i];
          if (img.status !== 'uploaded') {
            updatedImages[i] = { ...img, status: 'uploading' };
            setImages([...updatedImages]);

            const uploadResult = await window.electronAPI.githubUploadImage(img.path, img.name);
            if (uploadResult.success) {
              updatedImages[i] = { ...img, status: 'uploaded', url: uploadResult.url };
              bodyWithImages += `\n\n![${img.name}](${uploadResult.url})`;
            } else {
              updatedImages[i] = { ...img, status: 'error', error: uploadResult.error };
              bodyWithImages += `\n\n*（圖片上傳失敗：${img.name}）*`;
            }
            setImages([...updatedImages]);
          } else if (img.url) {
            bodyWithImages += `\n\n![${img.name}](${img.url})`;
          }
        }
      }

      const result = await window.electronAPI.githubCreateIssue({
        title: title.trim(),
        body: bodyWithImages,
        labels: selectedLabels,
      });

      setSubmitResult(result);

      if (result.success) {
        addNotification({ type: 'success', message: `Issue #${result.issue.number} 已建立成功！` });
        setTitle('');
        setBody('');
        setSelectedLabels([]);
        setImages([]);
      } else {
        addNotification({ type: 'error', message: `建立失敗: ${result.error}` });
      }
    } catch (error) {
      const errResult = { success: false, error: error.message };
      setSubmitResult(errResult);
      addNotification({ type: 'error', message: `建立失敗: ${error.message}` });
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenIssue = async () => {
    if (submitResult?.issue?.url) {
      await window.electronAPI.openExternal(submitResult.issue.url);
    }
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 3 }}>
        <Box>
          <Typography variant="h4" component="h1" gutterBottom>
            回報問題 / 意見反應
          </Typography>
          <Typography variant="body1" color="text.secondary">
            填寫表單後將直接在 GitHub 上建立 Issue。
          </Typography>
        </Box>
      </Box>

      {/* Success result */}
      {submitResult?.success && (
        <Alert
          severity="success"
          sx={{ mb: 3 }}
          action={
            <Button
              color="inherit"
              size="small"
              startIcon={<OpenInNewIcon />}
              onClick={handleOpenIssue}
            >
              在 GitHub 開啟
            </Button>
          }
          onClose={() => setSubmitResult(null)}
        >
          <AlertTitle>Issue #{submitResult.issue.number} 已建立！</AlertTitle>
          {submitResult.issue.title}
        </Alert>
      )}

      {/* Error result */}
      {submitResult && !submitResult.success && (
        <Alert severity="error" sx={{ mb: 3 }} onClose={() => setSubmitResult(null)}>
          <AlertTitle>建立失敗</AlertTitle>
          {submitResult.error}
        </Alert>
      )}

      <Grid container spacing={3}>
        {/* Left column: form */}
        <Grid item xs={12} lg={8}>
          <Stack spacing={3}>
            {/* Title */}
            <Paper sx={{ p: 3 }}>
              <Typography variant="subtitle1" fontWeight={600} gutterBottom>
                標題 *
              </Typography>
              <TextField
                fullWidth
                placeholder="簡短描述問題或建議"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                inputProps={{ maxLength: 256 }}
                helperText={`${title.length}/256`}
              />
            </Paper>

            {/* Labels */}
            <Paper sx={{ p: 3 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <LabelIcon fontSize="small" color="action" />
                  <Typography variant="subtitle1" fontWeight={600}>
                    標籤
                  </Typography>
                </Box>
                <Tooltip title="重新載入標籤">
                  <IconButton size="small" onClick={fetchLabels} disabled={labelsLoading}>
                    <RefreshIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Box>

              {labelsLoading && (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <CircularProgress size={16} />
                  <Typography variant="body2" color="text.secondary">載入標籤中...</Typography>
                </Box>
              )}

              {labelsError && !labelsLoading && (
                <Alert severity="warning" sx={{ mb: 1 }}>
                  無法載入標籤：{labelsError}
                </Alert>
              )}

              {!labelsLoading && availableLabels.length > 0 && (
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                  {availableLabels.map((label) => {
                    const isSelected = selectedLabels.includes(label.name);
                    const bgColor = `#${label.color}`;
                    return (
                      <Chip
                        key={label.id}
                        label={labelDisplay(label.name)}
                        onClick={() => toggleLabel(label.name)}
                        variant={isSelected ? 'filled' : 'outlined'}
                        sx={{
                          borderColor: bgColor,
                          color: isSelected ? '#fff' : bgColor,
                          backgroundColor: isSelected ? bgColor : 'transparent',
                          fontWeight: isSelected ? 600 : 400,
                          '&:hover': {
                            backgroundColor: isSelected ? bgColor : `${bgColor}22`,
                          },
                        }}
                        title={label.description || label.name}
                      />
                    );
                  })}
                </Box>
              )}

              {!labelsLoading && availableLabels.length === 0 && !labelsError && (
                <Typography variant="body2" color="text.secondary">
                  無標籤（選填）
                </Typography>
              )}
            </Paper>

            {/* Body */}
            <Paper sx={{ p: 3 }}>
              <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1, mb: 1 }}>
                <Typography variant="subtitle1" fontWeight={600}>
                  說明
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  支援 Markdown（在 GitHub 上會自動排版）
                </Typography>
              </Box>
              <TextField
                fullWidth
                multiline
                minRows={8}
                placeholder={'描述問題的詳細內容、重現步驟，或您的建議...\n\nMarkdown 語法提示：\n**粗體**　*斜體*　`程式碼`\n## 標題\n- 列點\n1. 編號清單\n> 引用文字'}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                helperText="內容會原樣送到 GitHub，Markdown 語法在 GitHub Issue 頁面查看時會自動渲染"
              />
            </Paper>

            {/* Images */}
            <Paper sx={{ p: 3 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
                <Typography variant="subtitle1" fontWeight={600}>
                  附件圖片
                </Typography>
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<AddPhotoIcon />}
                  onClick={handleSelectImages}
                  disabled={submitting}
                >
                  新增圖片
                </Button>
              </Box>

              {images.length === 0 && (
                <Typography variant="body2" color="text.secondary">
                  可附上截圖協助說明問題（最大 5MB/張）
                </Typography>
              )}

              {images.length > 0 && (
                <Stack spacing={1}>
                  {images.map((img, index) => (
                    <Box
                      key={index}
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1,
                        p: 1,
                        border: '1px solid',
                        borderColor: img.status === 'error' ? 'error.main' : 'divider',
                        borderRadius: 1,
                        backgroundColor: img.status === 'error' ? 'error.50' : 'background.default',
                      }}
                    >
                      <Box
                        component="img"
                        src={`file:///${img.path.replace(/\\/g, '/')}`}
                        alt={img.name}
                        sx={{
                          width: 48,
                          height: 48,
                          objectFit: 'cover',
                          borderRadius: 0.5,
                          flexShrink: 0,
                          backgroundColor: 'action.hover',
                        }}
                        onError={(e) => { e.target.style.display = 'none'; }}
                      />
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography variant="body2" noWrap title={img.name}>
                          {img.name}
                        </Typography>
                        {img.status === 'uploading' && (
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.5 }}>
                            <CircularProgress size={12} />
                            <Typography variant="caption" color="text.secondary">上傳中...</Typography>
                          </Box>
                        )}
                        {img.status === 'uploaded' && (
                          <Typography variant="caption" color="success.main">已上傳</Typography>
                        )}
                        {img.status === 'error' && (
                          <Typography variant="caption" color="error.main" noWrap title={img.error}>
                            上傳失敗：{img.error}
                          </Typography>
                        )}
                      </Box>
                      <IconButton
                        size="small"
                        onClick={() => removeImage(index)}
                        disabled={img.status === 'uploading' || submitting}
                      >
                        <CloseIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  ))}
                </Stack>
              )}
            </Paper>
          </Stack>
        </Grid>

        {/* Right column: summary & submit */}
        <Grid item xs={12} lg={4}>
          <Paper sx={{ p: 3, position: 'sticky', top: 16 }}>
            <Typography variant="subtitle1" fontWeight={600} gutterBottom>
              送出前確認
            </Typography>
            <Divider sx={{ mb: 2 }} />

            <Stack spacing={1.5} sx={{ mb: 3 }}>
              <Box>
                <Typography variant="caption" color="text.secondary">標題</Typography>
                <Typography variant="body2" sx={{ wordBreak: 'break-word' }}>
                  {title.trim() || <em style={{ color: '#999' }}>（未填寫）</em>}
                </Typography>
              </Box>

              <Box>
                <Typography variant="caption" color="text.secondary">標籤</Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 0.5 }}>
                  {selectedLabels.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">無</Typography>
                  ) : selectedLabels.map(l => (
                    <Chip key={l} label={labelDisplay(l)} size="small" />
                  ))}
                </Box>
              </Box>

              <Box>
                <Typography variant="caption" color="text.secondary">圖片</Typography>
                <Typography variant="body2">
                  {images.length === 0 ? '無' : `${images.length} 張`}
                </Typography>
              </Box>

              <Box>
                <Typography variant="caption" color="text.secondary">目標 Repo</Typography>
                <Typography variant="body2">HuangEllen/ellen-tools</Typography>
              </Box>
            </Stack>

            <Button
              fullWidth
              variant="contained"
              size="large"
              startIcon={submitting ? <CircularProgress size={18} color="inherit" /> : <SendIcon />}
              onClick={handleSubmit}
              disabled={submitting || !title.trim()}
            >
              {submitting ? '處理中...' : '送出 Issue'}
            </Button>

            {!title.trim() && (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1, textAlign: 'center' }}>
                請填寫標題才能送出
              </Typography>
            )}
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
}

export default Feedback;
