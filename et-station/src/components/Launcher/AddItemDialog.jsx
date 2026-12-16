import React, { useState, useEffect, useMemo } from 'react';
import PropTypes from 'prop-types';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  MenuItem,
  Box,
  Typography,
  FormControlLabel,
  Checkbox,
  InputAdornment,
  IconButton,
  Tooltip,
  Divider,
} from '@mui/material';
import { FolderOpen, FileSearch, KeyRound, Plus, Pencil, Code2 } from 'lucide-react';
import {
  ITEM_TYPE_LIST,
  getTypeMeta,
  formatItemYamlPreview,
  suggestCategoryClient,
} from '../../utils/launcherHelpers';
import { Alert } from '../primitives';

const SSH_ENV_OPTIONS = [
  { value: '', label: '（不指定）' },
  { value: 'dev', label: 'dev（開發）' },
  { value: 'test', label: 'test（測試）' },
  { value: 'uat', label: 'uat（驗收）' },
  { value: 'prod', label: 'prod（正式環境・紅框防呆）' },
];

const BROWSER_OPTIONS = [
  { value: '', label: '沿用全域設定' },
  { value: 'default', label: '系統預設瀏覽器' },
  { value: 'edge', label: 'Microsoft Edge' },
];

function cleanStr(val) {
  if (typeof val !== 'string') {
    return null;
  }
  const cleaned = val.trim().replace(/^"+|"+$/g, '');
  return cleaned.length > 0 ? cleaned : null;
}

function AddItemDialog({
  open,
  onClose,
  onSave,
  draft,
  defaultCategory,
  categories,
  jdks,
  isFromDrop,
  isEditMode,
}) {
  const [type, setType] = useState('app');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [pathVal, setPathVal] = useState('');
  const [url, setUrl] = useState('');
  const [browser, setBrowser] = useState('');
  const [profile, setProfile] = useState('');
  const [jdk, setJdk] = useState('');
  const [command, setCommand] = useState('');
  const [profilesText, setProfilesText] = useState('');
  const [springPort, setSpringPort] = useState('');
  const [args, setArgs] = useState('');
  const [host, setHost] = useState('');
  const [user, setUser] = useState('');
  const [sshPort, setSshPort] = useState('22');
  const [identityFile, setIdentityFile] = useState('');
  const [env, setEnv] = useState('');
  const [priority, setPriority] = useState('');
  const [favorite, setFavorite] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    const initialType = draft?.type || 'app';
    const validDefault =
      defaultCategory && categories.includes(defaultCategory) ? defaultCategory : '';
    setType(initialType);
    setName(draft?.name || '');
    setCategory(validDefault || suggestCategoryClient(initialType, categories));
    setDescription(draft?.description || '');
    setPathVal(
      initialType === 'compose'
        ? draft?.file || draft?.path || ''
        : draft?.workingDir || draft?.path || ''
    );
    setUrl(draft?.url || '');
    setBrowser(draft?.browser || '');
    setProfile(draft?.profile || '');
    setJdk(draft?.jdk || '');
    setCommand(draft?.command || '');
    setProfilesText(Array.isArray(draft?.profiles) ? draft.profiles.join(', ') : '');
    setSpringPort(draft?.type === 'springboot' && draft?.port ? String(draft.port) : '');
    setArgs(draft?.args || '');
    setHost(draft?.host || '');
    setUser(draft?.user || '');
    setSshPort(draft?.type === 'ssh' && draft?.port ? String(draft.port) : '22');
    setIdentityFile(draft?.identityFile || '');
    setEnv(draft?.env || '');
    setPriority(draft?.priority ? String(draft.priority) : '');
    setFavorite(Boolean(draft?.favorite ?? draft?.isFavorite));
    setError('');
    setSaving(false);
  }, [open, draft, defaultCategory, categories]);

  const typeMeta = getTypeMeta(type);

  const builtItem = useMemo(() => {
    const cleanedPath = cleanStr(pathVal);
    const parsedPriority = Number.parseInt(priority.trim(), 10);
    const item = {
      name: name.trim(),
      type,
      description: cleanStr(description),
      priority: !Number.isNaN(parsedPriority) && parsedPriority > 0 ? parsedPriority : null,
      favorite: favorite ? true : isEditMode && draft?.favorite === true ? false : null,
      ...(isEditMode && Array.isArray(draft?.params) && draft.params.length > 0
        ? { params: draft.params }
        : {}),
      ...(isEditMode && draft?.shell ? { shell: draft.shell } : {}),
      ...(isEditMode && draft?.terminal === false ? { terminal: false } : {}),
      ...(isEditMode && draft?.defaultProfile ? { defaultProfile: draft.defaultProfile } : {}),
    };

    if (type === 'url') {
      item.url = cleanStr(url);
      item.browser = cleanStr(browser);
      item.profile = cleanStr(profile);
    } else if (type === 'terminal') {
      item.workingDir = cleanedPath;
      item.command = cleanStr(command);
    } else if (type === 'ssh') {
      item.host = cleanStr(host);
      item.user = cleanStr(user);
      const p = Number.parseInt(sshPort.trim(), 10);
      item.port = !Number.isNaN(p) && p !== 22 ? p : null;
      item.identityFile = cleanStr(identityFile);
      item.env = cleanStr(env);
    } else if (type === 'compose') {
      if (cleanedPath && /\.(ya?ml)$/i.test(cleanedPath)) {
        item.file = cleanedPath;
      } else {
        item.path = cleanedPath;
      }
    } else {
      item.path = cleanedPath;
    }

    if ((type === 'terminal' || type === 'springboot') && jdk) {
      item.jdk = jdk;
    }

    if (type === 'springboot') {
      item.profiles = profilesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const sp = Number.parseInt(springPort.trim(), 10);
      item.port = !Number.isNaN(sp) && sp > 0 && sp < 65536 ? sp : null;
    }

    if (type === 'app' || type === 'vscode' || type === 'script' || type === 'ssh') {
      item.args = cleanStr(args);
    }

    return item;
  }, [
    name,
    type,
    description,
    priority,
    favorite,
    pathVal,
    url,
    browser,
    profile,
    command,
    host,
    user,
    sshPort,
    identityFile,
    env,
    jdk,
    profilesText,
    springPort,
    args,
    isEditMode,
    draft,
  ]);

  const yamlPreview = useMemo(() => formatItemYamlPreview(builtItem), [builtItem]);

  const handleBrowse = async (mode) => {
    if (!window.electronAPI?.launcherBrowsePath) {
      return;
    }
    const res = await window.electronAPI.launcherBrowsePath({ mode, itemType: type });
    if (res?.success && res.path) {
      if (mode === 'ssh-key') {
        setIdentityFile(res.path);
        return;
      }
      setPathVal(res.path);
      if (!name.trim() && window.electronAPI.launcherDetectPath) {
        const detected = await window.electronAPI.launcherDetectPath(res.path);
        if (detected?.success && detected.draft?.name) {
          setName(detected.draft.name);
        }
      }
    }
  };

  const handleTypeChange = (nextType) => {
    setType(nextType);
    const hasValidDefault = defaultCategory && categories.includes(defaultCategory);
    if (!hasValidDefault) {
      setCategory(suggestCategoryClient(nextType, categories));
    }
    setError('');
  };

  const handleSubmit = async () => {
    setError('');
    if (!builtItem.name) {
      setError('請填寫項目名稱。');
      return;
    }
    if (!category.trim() || !categories.includes(category.trim())) {
      setError('請選擇有效的分類（若需新分類，請先從左側「管理」建立）。');
      return;
    }
    if (type === 'ssh') {
      const p = Number.parseInt(sshPort.trim(), 10);
      if (Number.isNaN(p) || p < 1 || p > 65535) {
        setError('SSH Port 必須是 1–65535 的數字。');
        return;
      }
      if (!builtItem.host) {
        setError('請填寫 SSH 主機（IP、主機名稱或 ssh config 別名）。');
        return;
      }
    }

    setSaving(true);
    try {
      const result = await onSave(category.trim(), builtItem);
      if (result?.error) {
        setError(result.error);
        setSaving(false);
        return;
      }
      onClose();
    } catch (err) {
      setError(err.message || '寫入設定檔失敗');
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1, pb: 1 }}>
        {isEditMode ? <Pencil size={18} /> : <Plus size={18} />}
        {isEditMode ? '編輯啟動項目' : '新增啟動項目'}
      </DialogTitle>

      <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {isFromDrop && (
          <Alert severity="info">
            已依拖放的檔案／資料夾自動辨識類型與推薦分類，確認後點擊「加入啟動台」。
          </Alert>
        )}

        {error && <Alert severity="error">{error}</Alert>}

        {/* 基本欄位：類型 + 分類 */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
          <TextField
            select
            size="small"
            label="項目類型"
            value={type}
            onChange={(e) => handleTypeChange(e.target.value)}
            fullWidth
          >
            {ITEM_TYPE_LIST.map((opt) => (
              <MenuItem key={opt.value} value={opt.value}>
                {opt.label}（{opt.value}）
              </MenuItem>
            ))}
          </TextField>

          <TextField
            select
            size="small"
            label="所屬分類"
            value={categories.includes(category) ? category : ''}
            onChange={(e) => setCategory(e.target.value)}
            disabled={categories.length === 0}
            helperText={
              categories.length === 0 ? '尚無分類，請先至左側「管理」建立分類' : undefined
            }
            fullWidth
          >
            {categories.map((catName) => (
              <MenuItem key={catName} value={catName}>
                {catName}
              </MenuItem>
            ))}
          </TextField>
        </Box>

        {/* 名稱 + 排序優先度 */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '2fr 1fr' }, gap: 2 }}>
          <TextField
            size="small"
            label="顯示名稱"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={type === 'ssh' ? '例如：測試機 web-01' : '例如：VS Code'}
            required
            autoFocus
            fullWidth
          />
          <TextField
            size="small"
            label="排序權重 priority（選填）"
            type="number"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            placeholder="數字越小越前面"
            inputProps={{ min: 1 }}
            fullWidth
          />
        </Box>

        {/* 路徑欄位（非 url / ssh 顯示） */}
        {type !== 'url' && type !== 'ssh' && (
          <TextField
            size="small"
            label={typeMeta.pathLabel || '路徑'}
            value={pathVal}
            onChange={(e) => setPathVal(e.target.value)}
            placeholder={
              type === 'app'
                ? 'C:\\Program Files\\...\\app.exe 或 shell:AppsFolder\\<AppID>'
                : '輸入路徑或點擊右側按鈕瀏覽'
            }
            fullWidth
            InputProps={{
              endAdornment: (typeMeta.browseFile || typeMeta.browseFolder) && (
                <InputAdornment position="end">
                  {typeMeta.browseFile && (
                    <Tooltip title="瀏覽檔案">
                      <IconButton size="small" onClick={() => handleBrowse('file')}>
                        <FileSearch size={16} />
                      </IconButton>
                    </Tooltip>
                  )}
                  {typeMeta.browseFolder && (
                    <Tooltip title="瀏覽資料夾">
                      <IconButton size="small" onClick={() => handleBrowse('folder')}>
                        <FolderOpen size={16} />
                      </IconButton>
                    </Tooltip>
                  )}
                </InputAdornment>
              ),
            }}
          />
        )}

        {/* URL 專屬欄位 */}
        {type === 'url' && (
          <>
            <TextField
              size="small"
              label="網址（http / https / 允許的協定）"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com"
              required
              fullWidth
            />
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
              <TextField
                select
                size="small"
                label="瀏覽器（選填）"
                value={browser}
                onChange={(e) => setBrowser(e.target.value)}
                fullWidth
              >
                {BROWSER_OPTIONS.map((opt) => (
                  <MenuItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                size="small"
                label="Edge Profile（選填）"
                value={profile}
                onChange={(e) => setProfile(e.target.value)}
                placeholder="例如：Default、Profile 1"
                disabled={browser === 'default'}
                fullWidth
              />
            </Box>
          </>
        )}

        {/* SSH 專屬欄位 */}
        {type === 'ssh' && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '2fr 1.2fr 0.8fr' },
                gap: 1.5,
              }}
            >
              <TextField
                size="small"
                label="主機 Host（IP／主機名／ssh config 別名）"
                value={host}
                onChange={(e) => setHost(e.target.value)}
                placeholder="例如：10.0.0.11 或 web-prod"
                required
                fullWidth
              />
              <TextField
                size="small"
                label="登入帳號 User（選填）"
                value={user}
                onChange={(e) => setUser(e.target.value)}
                placeholder="例如：deploy"
                fullWidth
              />
              <TextField
                size="small"
                label="Port"
                type="number"
                value={sshPort}
                onChange={(e) => setSshPort(e.target.value)}
                inputProps={{ min: 1, max: 65535 }}
                fullWidth
              />
            </Box>

            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1.5fr 1fr' }, gap: 1.5 }}>
              <TextField
                size="small"
                label="私鑰檔 IdentityFile（選填，對應 ssh -i）"
                value={identityFile}
                onChange={(e) => setIdentityFile(e.target.value)}
                placeholder="留空則使用 OpenSSH 預設金鑰"
                fullWidth
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <Tooltip title="瀏覽 ~/.ssh 選擇私鑰">
                        <IconButton size="small" onClick={() => handleBrowse('ssh-key')}>
                          <KeyRound size={16} />
                        </IconButton>
                      </Tooltip>
                    </InputAdornment>
                  ),
                }}
              />
              <TextField
                select
                size="small"
                label="環境標籤 Env（選填）"
                value={env}
                onChange={(e) => setEnv(e.target.value)}
                fullWidth
              >
                {SSH_ENV_OPTIONS.map((opt) => (
                  <MenuItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </MenuItem>
                ))}
              </TextField>
            </Box>

            <Typography sx={{ fontSize: '12px', color: 'text.secondary' }}>
              安全提醒：本工具不儲存密碼，建議搭配 SSH 金鑰登入；標記為 <strong>prod</strong>{' '}
              時連線前會跳出確認並以紅色分頁開啟。
            </Typography>
          </Box>
        )}

        {/* JDK 選擇（terminal / springboot） */}
        {(type === 'terminal' || type === 'springboot') && (
          <TextField
            select
            size="small"
            label="指定 JDK 版本（選填）"
            value={jdk}
            onChange={(e) => setJdk(e.target.value)}
            fullWidth
          >
            <MenuItem value="">（不指定）</MenuItem>
            {jdks.map((j) => (
              <MenuItem key={j.major} value={String(j.major)}>
                JDK {j.major}（{j.version}）
              </MenuItem>
            ))}
          </TextField>
        )}

        {/* Terminal 預先指令 */}
        {type === 'terminal' && (
          <TextField
            size="small"
            label="開啟後執行的 PowerShell 指令（選填）"
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            placeholder="例如：claude"
            fullWidth
          />
        )}

        {/* Spring Boot 專屬欄位 */}
        {type === 'springboot' && (
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '2fr 1fr' }, gap: 1.5 }}>
            <TextField
              size="small"
              label="可選 Profiles（選填，以逗號分隔）"
              value={profilesText}
              onChange={(e) => setProfilesText(e.target.value)}
              placeholder="例如：local, dev"
              fullWidth
            />
            <TextField
              size="small"
              label="Port（選填）"
              type="number"
              value={springPort}
              onChange={(e) => setSpringPort(e.target.value)}
              placeholder="例如：8080"
              fullWidth
            />
          </Box>
        )}

        {/* 附加參數 Args（app / vscode / script / ssh） */}
        {(type === 'app' || type === 'vscode' || type === 'script' || type === 'ssh') && (
          <TextField
            size="small"
            label={
              type === 'ssh'
                ? '其他 SSH 選項 Args（選填，例如 Port Forwarding）'
                : '附加參數 Args（選填）'
            }
            value={args}
            onChange={(e) => setArgs(e.target.value)}
            placeholder={
              type === 'ssh'
                ? '-L 5432:localhost:5432'
                : type === 'vscode'
                  ? '--new-window'
                  : '附加於指令後方的固定參數'
            }
            helperText={
              type === 'ssh'
                ? '支援 -L / -R / -D / -J / -v / -N / -o 等選項；禁止換行與 ; | & $ ` < > ( ) { } \' "'
                : type === 'script'
                  ? '禁止換行與 ; | & $ ` < > ( ) { } 等串接字元（.bat/.cmd 亦禁止 % ^ !）'
                  : undefined
            }
            fullWidth
          />
        )}

        {type === 'script' && (
          <Typography sx={{ fontSize: '12px', color: 'text.secondary' }}>
            提示：如需設定互動參數表單（params）或背景執行（terminal: false），加入後請點選「開啟設定檔」直接於 YAML 補寫。
          </Typography>
        )}

        {/* 說明 + 加入常用 */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
          <TextField
            size="small"
            label="說明備註（選填，顯示於卡片副標）"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            sx={{ flex: 1, minWidth: 220 }}
          />
          <FormControlLabel
            control={
              <Checkbox
                checked={favorite}
                onChange={(e) => setFavorite(e.target.checked)}
                size="small"
              />
            }
            label="加入「常用」"
          />
        </Box>

        <Divider />

        {/* 即時 YAML 預覽 */}
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.75 }}>
            <Code2 size={14} />
            <Typography sx={{ fontSize: '12px', fontWeight: 600, color: 'text.secondary' }}>
              將寫入設定檔的 YAML 區塊預覽（存檔前會自動備份為 .bak）
            </Typography>
          </Box>
          <Box
            component="pre"
            sx={{
              m: 0,
              p: 1.5,
              borderRadius: '6px',
              fontSize: '12px',
              lineHeight: 1.5,
              fontFamily: 'var(--font-mono, monospace)',
              overflowX: 'auto',
              bgcolor: (t) =>
                t.palette.mode === 'light' ? 'rgba(15, 23, 42, 0.04)' : 'rgba(255, 255, 255, 0.05)',
              border: '1px solid',
              borderColor: 'divider',
              color: 'text.primary',
            }}
          >
            {yamlPreview}
          </Box>
        </Box>
      </DialogContent>

      <DialogActions sx={{ px: 2.5, py: 1.5 }}>
        <Button onClick={onClose} disabled={saving}>
          取消
        </Button>
        <Button variant="contained" onClick={handleSubmit} disabled={saving}>
          {saving ? '寫入中…' : isEditMode ? '儲存變更' : '加入啟動台'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

AddItemDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
  draft: PropTypes.object,
  defaultCategory: PropTypes.string,
  categories: PropTypes.arrayOf(PropTypes.string).isRequired,
  jdks: PropTypes.arrayOf(PropTypes.object).isRequired,
  isFromDrop: PropTypes.bool,
  isEditMode: PropTypes.bool,
};

export default AddItemDialog;
