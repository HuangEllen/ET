import React, { useState, useEffect, useCallback } from 'react';
import PropTypes from 'prop-types';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  MenuItem,
  FormControlLabel,
  Checkbox,
  Box,
  Typography,
} from '@mui/material';
import { Play, Terminal } from 'lucide-react';
import { Alert } from '../primitives';

/**
 * 帶參數腳本 / Spring Boot profile / Docker Compose 動作選擇對話框
 */
function ParamDialog({ open, item, onClose, onConfirm }) {
  const [values, setValues] = useState({});
  const [previewCmd, setPreviewCmd] = useState('');
  const [error, setError] = useState('');
  const [running, setRunning] = useState(false);

  const parameters = item?.parameters || [];

  useEffect(() => {
    if (!open || !item) {
      return;
    }
    const init = {};
    for (const p of item.parameters || []) {
      if (p.type === 'switch') {
        init[p.name] = String(p.default || 'false').toLowerCase() === 'true' ? 'true' : 'false';
      } else {
        init[p.name] = p.default || (p.type === 'select' && p.options?.[0]) || '';
      }
    }
    setValues(init);
    setError('');
    setRunning(false);
  }, [open, item]);

  const refreshPreview = useCallback(
    async (currentValues) => {
      if (!item || !window.electronAPI?.launcherPreviewLaunch) {
        return;
      }
      const res = await window.electronAPI.launcherPreviewLaunch(item, currentValues);
      if (res?.success) {
        setPreviewCmd(res.displayCommand || '');
      } else if (res?.error) {
        setPreviewCmd(res.error);
      }
    },
    [item]
  );

  useEffect(() => {
    if (open && item) {
      refreshPreview(values);
    }
  }, [open, item, values, refreshPreview]);

  const handleFieldChange = (name, val) => {
    setValues((prev) => ({ ...prev, [name]: val }));
    setError('');
  };

  const handleRun = async () => {
    for (const p of parameters) {
      if (p.required && p.type !== 'switch' && !String(values[p.name] || '').trim()) {
        setError(`「${p.label || p.name}」為必填。`);
        return;
      }
    }

    setRunning(true);
    try {
      await onConfirm(item, values);
      onClose();
    } catch (err) {
      setError(err.message || '執行失敗');
      setRunning(false);
    }
  };

  if (!item) {
    return null;
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Terminal size={18} />
        {item.name}
      </DialogTitle>

      <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {error && <Alert severity="error">{error}</Alert>}

        {parameters.map((param) => {
          const label = `${param.label || param.name}${param.required ? ' *' : ''}`;
          if (param.type === 'switch') {
            return (
              <FormControlLabel
                key={param.name}
                control={
                  <Checkbox
                    checked={values[param.name] === 'true'}
                    onChange={(e) =>
                      handleFieldChange(param.name, e.target.checked ? 'true' : 'false')
                    }
                  />
                }
                label={label}
              />
            );
          }

          if (param.type === 'select') {
            return (
              <TextField
                key={param.name}
                select
                size="small"
                label={label}
                value={values[param.name] || ''}
                onChange={(e) => handleFieldChange(param.name, e.target.value)}
                fullWidth
              >
                {(param.options || []).map((opt) => (
                  <MenuItem key={opt} value={opt}>
                    {opt}
                  </MenuItem>
                ))}
              </TextField>
            );
          }

          return (
            <TextField
              key={param.name}
              size="small"
              label={label}
              type={param.sensitive ? 'password' : 'text'}
              value={values[param.name] || ''}
              onChange={(e) => handleFieldChange(param.name, e.target.value)}
              helperText={param.sensitive ? '機密參數：預覽與日誌中將自動遮罩為 ***' : undefined}
              fullWidth
            />
          );
        })}

        {previewCmd && (
          <Box>
            <Typography sx={{ fontSize: '12px', fontWeight: 600, color: 'text.secondary', mb: 0.5 }}>
              將執行的指令預覽
            </Typography>
            <Box
              component="pre"
              sx={{
                m: 0,
                p: 1.25,
                borderRadius: '6px',
                fontSize: '12px',
                fontFamily: 'var(--font-mono, monospace)',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-all',
                bgcolor: (t) =>
                  t.palette.mode === 'light'
                    ? 'rgba(15, 23, 42, 0.04)'
                    : 'rgba(255, 255, 255, 0.05)',
                border: '1px solid',
                borderColor: 'divider',
              }}
            >
              {previewCmd}
            </Box>
          </Box>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 2.5, py: 1.5 }}>
        <Button onClick={onClose} disabled={running}>
          取消
        </Button>
        <Button
          variant="contained"
          startIcon={<Play size={14} />}
          onClick={handleRun}
          disabled={running}
        >
          {running ? '啟動中…' : '執行'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

ParamDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  item: PropTypes.object,
  onClose: PropTypes.func.isRequired,
  onConfirm: PropTypes.func.isRequired,
};

export default ParamDialog;
