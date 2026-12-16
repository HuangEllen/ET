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
} from '@mui/material';
import { ShieldAlert, Terminal } from 'lucide-react';
import { formatSshTarget } from '../../utils/launcherHelpers';

/**
 * 正式環境（PROD）SSH 連線防呆確認對話框
 */
function ProdConfirmDialog({ open, item, onCancel, onConfirm }) {
  if (!item) {
    return null;
  }

  return (
    <Dialog open={open} onClose={onCancel} maxWidth="xs" fullWidth>
      <DialogTitle
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          color: 'error.main',
          fontWeight: 700,
        }}
      >
        <ShieldAlert size={20} />
        正式環境連線確認
      </DialogTitle>

      <DialogContent dividers>
        <Box
          sx={{
            p: 1.5,
            mb: 2,
            borderRadius: '8px',
            bgcolor: (t) =>
              t.palette.mode === 'light' ? '#FEF2F2' : 'rgba(239, 68, 68, 0.14)',
            border: '1px solid',
            borderColor: (t) =>
              t.palette.mode === 'light' ? '#FECACA' : 'rgba(239, 68, 68, 0.4)',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.75 }}>
            <Chip
              label={(item.env || 'PROD').toUpperCase()}
              size="small"
              sx={{
                bgcolor: '#C42B1C',
                color: '#FFFFFF',
                fontWeight: 700,
                height: 20,
                fontSize: '11px',
              }}
            />
            <Typography sx={{ fontWeight: 700, fontSize: '14px' }}>{item.name}</Typography>
          </Box>
          <Typography
            sx={{
              fontSize: '12.5px',
              fontFamily: 'var(--font-mono, monospace)',
              color: 'text.secondary',
            }}
          >
            ssh {formatSshTarget(item)}
          </Typography>
        </Box>

        <Typography sx={{ fontSize: '13.5px', color: 'text.primary', lineHeight: 1.6 }}>
          此主機標記為<strong>正式環境</strong>。開啟 Windows Terminal 時將套用紅色分頁（
          <Box component="span" sx={{ fontFamily: 'var(--font-mono, monospace)' }}>
            #C42B1C
          </Box>
          ）並顯示紅色警告標語。確定要連線嗎？
        </Typography>
      </DialogContent>

      <DialogActions sx={{ px: 2.5, py: 1.5 }}>
        <Button onClick={onCancel} autoFocus>
          取消
        </Button>
        <Button
          variant="contained"
          color="error"
          startIcon={<Terminal size={15} />}
          onClick={() => onConfirm(item)}
        >
          確認連線至正式機
        </Button>
      </DialogActions>
    </Dialog>
  );
}

ProdConfirmDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  item: PropTypes.object,
  onCancel: PropTypes.func.isRequired,
  onConfirm: PropTypes.func.isRequired,
};

export default ProdConfirmDialog;
