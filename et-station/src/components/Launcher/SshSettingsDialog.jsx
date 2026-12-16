import React, { useState, useEffect } from 'react';
import PropTypes from 'prop-types';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  FormControlLabel,
  Switch,
  Box,
  Typography,
  Chip,
  MenuItem,
} from '@mui/material';
import { Server } from 'lucide-react';
import { Alert } from '../primitives';

/**
 * SSH 自動匯入設定對話框（對應 YAML 中的 ssh: 區段）
 */
function SshSettingsDialog({ open, sshSettings, categories = [], onClose, onSave }) {
  const [importConfig, setImportConfig] = useState(true);
  const [configPath, setConfigPath] = useState('%USERPROFILE%\\.ssh\\config');
  const [category, setCategory] = useState('主機連線');
  const [prodHostsText, setProdHostsText] = useState('');
  const [excludeText, setExcludeText] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !sshSettings) {
      return;
    }
    setImportConfig(sshSettings.importConfig !== false);
    setConfigPath(sshSettings.configPathRaw || sshSettings.configPath || '%USERPROFILE%\\.ssh\\config');
    const initialCat =
      sshSettings.category && categories.includes(sshSettings.category)
        ? sshSettings.category
        : categories[0] || '';
    setCategory(initialCat);
    setProdHostsText((sshSettings.prodHosts || []).join(', '));
    setExcludeText((sshSettings.exclude || []).join(', '));
    setError('');
    setSaving(false);
  }, [open, sshSettings, categories]);

  const parseList = (text) =>
    text
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter(Boolean);

  const handleSave = async () => {
    setError('');
    if (importConfig && (!category.trim() || !categories.includes(category.trim()))) {
      setError('請先選擇匯入目標分類（若無可用分類，請先從左側「管理」建立）。');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        importConfig,
        configPath: configPath.trim() || '%USERPROFILE%\\.ssh\\config',
        category: category.trim() || sshSettings?.category || '主機連線',
        prodHosts: parseList(prodHostsText),
        exclude: parseList(excludeText),
      };
      const res = await onSave(payload);
      if (res?.error) {
        setError(res.error);
        setSaving(false);
        return;
      }
      onClose();
    } catch (err) {
      setError(err.message || '儲存 SSH 設定失敗');
      setSaving(false);
    }
  };

  const prodPreview = parseList(prodHostsText);
  const excludePreview = parseList(excludeText);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Server size={18} />
        SSH 自動匯入與正式機規則
      </DialogTitle>

      <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {error && <Alert severity="error">{error}</Alert>}

        <Alert severity="info">
          匯入的 ~/.ssh/config 主機於每次載入時即時解析，不會寫回設定檔。若要覆蓋或加星號，可於啟動台手動建立相同 Host 的 SSH 項目（手動優先）。
        </Alert>

        <FormControlLabel
          control={
            <Switch
              checked={importConfig}
              onChange={(e) => setImportConfig(e.target.checked)}
            />
          }
          label="自動匯入 ~/.ssh/config 中的 Host（跳過 * ? ! 萬用字元）"
        />

        <TextField
          size="small"
          label="SSH Config 檔案路徑"
          value={configPath}
          onChange={(e) => setConfigPath(e.target.value)}
          disabled={!importConfig}
          helperText="支援環境變數，預設為 %USERPROFILE%\.ssh\config"
          fullWidth
        />

        <TextField
          select
          size="small"
          label="匯入目標分類"
          value={categories.includes(category) ? category : ''}
          onChange={(e) => setCategory(e.target.value)}
          disabled={!importConfig || categories.length === 0}
          helperText="僅可選擇現有分類；如需新分類請先從左側「管理」建立"
          fullWidth
        >
          {categories.map((catName) => (
            <MenuItem key={catName} value={catName}>
              {catName}
            </MenuItem>
          ))}
        </TextField>

        <Box>
          <TextField
            size="small"
            label="正式機樣式 prodHosts（以逗號分隔，支援 * 與 ?）"
            value={prodHostsText}
            onChange={(e) => setProdHostsText(e.target.value)}
            placeholder="例如：*-prod, erp-*, prod-??"
            helperText="符合此規則的匯入主機會自動標記 PROD、連線前確認並以紅色分頁開啟"
            fullWidth
          />
          {prodPreview.length > 0 && (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 1 }}>
              {prodPreview.map((p) => (
                <Chip
                  key={p}
                  label={p}
                  size="small"
                  color="error"
                  variant="outlined"
                  data-mono="true"
                />
              ))}
            </Box>
          )}
        </Box>

        <Box>
          <TextField
            size="small"
            label="排除清單 exclude（以逗號分隔，支援 * 與 ?）"
            value={excludeText}
            onChange={(e) => setExcludeText(e.target.value)}
            placeholder="例如：github.com, gitlab.*"
            helperText="符合此規則的 Host 不會出現在啟動台"
            fullWidth
          />
          {excludePreview.length > 0 && (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 1 }}>
              {excludePreview.map((p) => (
                <Chip key={p} label={p} size="small" variant="outlined" data-mono="true" />
              ))}
            </Box>
          )}
        </Box>

        <Typography sx={{ fontSize: '12px', color: 'text.tertiary' }}>
          目前僅支援 SSH（不含 RDP、FileZilla 與連通狀態檢測），且不解析 Include／Match 等進階 OpenSSH 語法。
        </Typography>
      </DialogContent>

      <DialogActions sx={{ px: 2.5, py: 1.5 }}>
        <Button onClick={onClose} disabled={saving}>
          取消
        </Button>
        <Button variant="contained" onClick={handleSave} disabled={saving}>
          {saving ? '儲存中…' : '儲存並套用'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

SshSettingsDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  sshSettings: PropTypes.object,
  categories: PropTypes.arrayOf(PropTypes.string),
  onClose: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
};

export default SshSettingsDialog;
