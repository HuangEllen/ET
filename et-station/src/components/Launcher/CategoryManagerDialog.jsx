import React, { useState, useEffect } from 'react';
import PropTypes from 'prop-types';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Box,
  Typography,
  IconButton,
  Tooltip,
  Chip,
  Divider,
  RadioGroup,
  FormControlLabel,
  Radio,
  MenuItem,
} from '@mui/material';
import {
  FolderKanban,
  Server,
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { Alert } from '../primitives';

/**
 * 快速啟動台分類管理對話框（新增、重新命名、刪除／轉移項目、調整順序）
 */
function CategoryManagerDialog({
  open,
  categories,
  sshSettings,
  onClose,
  onAdd,
  onRename,
  onRemove,
  onReorder,
}) {
  const [newName, setNewName] = useState('');
  const [editingName, setEditingName] = useState(null);
  const [editDraft, setEditDraft] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteMode, setDeleteMode] = useState('move');
  const [moveTarget, setMoveTarget] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) {
      return;
    }
    setNewName('');
    setEditingName(null);
    setEditDraft('');
    setDeleteTarget(null);
    setDeleteMode('move');
    setMoveTarget('');
    setBusy(false);
    setError('');
  }, [open]);

  const sshImportEnabled = Boolean(sshSettings?.importConfig);
  const sshCategoryName = sshSettings?.category || '主機連線';

  const handleCreate = async () => {
    const trimmed = newName.trim();
    if (!trimmed) {
      setError('請輸入新分類名稱。');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const res = await onAdd(trimmed);
      if (res?.error) {
        setError(res.error);
      } else {
        setNewName('');
      }
    } catch (err) {
      setError(err.message || '新增分類失敗');
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (catName) => {
    setError('');
    setDeleteTarget(null);
    setEditingName(catName);
    setEditDraft(catName);
  };

  const cancelEdit = () => {
    setEditingName(null);
    setEditDraft('');
  };

  const confirmEdit = async () => {
    const trimmed = editDraft.trim();
    if (!trimmed) {
      setError('分類名稱不可空白。');
      return;
    }
    if (trimmed === editingName) {
      cancelEdit();
      return;
    }
    setError('');
    setBusy(true);
    try {
      const res = await onRename(editingName, trimmed);
      if (res?.error) {
        setError(res.error);
      } else {
        cancelEdit();
      }
    } catch (err) {
      setError(err.message || '重新命名分類失敗');
    } finally {
      setBusy(false);
    }
  };

  const startDelete = (cat) => {
    setError('');
    cancelEdit();
    const otherNames = categories.map((c) => c.name).filter((n) => n !== cat.name);
    const manualCount = (cat.items || []).filter((i) => !i.isImported).length;
    setDeleteTarget({ name: cat.name, manualCount });
    if (manualCount > 0 && otherNames.length > 0) {
      setDeleteMode('move');
      setMoveTarget(otherNames[0]);
    } else {
      setDeleteMode('delete');
      setMoveTarget('');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    setError('');
    setBusy(true);
    try {
      const options =
        deleteTarget.manualCount > 0 && deleteMode === 'move' && moveTarget
          ? { moveToCategory: moveTarget }
          : {};
      const res = await onRemove(deleteTarget.name, options);
      if (res?.error) {
        setError(res.error);
      } else {
        setDeleteTarget(null);
      }
    } catch (err) {
      setError(err.message || '刪除分類失敗');
    } finally {
      setBusy(false);
    }
  };

  const handleMoveOrder = async (index, delta) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= categories.length) {
      return;
    }
    const nextOrder = categories.map((c) => c.name);
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(targetIdx, 0, moved);

    setError('');
    setBusy(true);
    try {
      const res = await onReorder(nextOrder);
      if (res?.error) {
        setError(res.error);
      }
    } catch (err) {
      setError(err.message || '調整分類順序失敗');
    } finally {
      setBusy(false);
    }
  };

  const otherCategoriesForMove = deleteTarget
    ? categories.map((c) => c.name).filter((n) => n !== deleteTarget.name)
    : [];

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1, pb: 1 }}>
        <FolderKanban size={18} />
        管理分類
      </DialogTitle>

      <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {error && <Alert severity="error">{error}</Alert>}

        {/* 新增分類列 */}
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <TextField
            size="small"
            fullWidth
            label="新增自訂分類"
            placeholder="例如：AI 工具、公司專案、客戶主機"
            value={newName}
            disabled={busy}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleCreate();
              }
            }}
          />
          <Button
            variant="contained"
            size="small"
            startIcon={<Plus size={14} />}
            disabled={busy || !newName.trim()}
            onClick={handleCreate}
            sx={{ whiteSpace: 'nowrap', height: 40, px: 2 }}
          >
            新增
          </Button>
        </Box>

        <Divider />

        {/* 現有分類列表 */}
        {categories.length === 0 ? (
          <Typography sx={{ fontSize: '13px', color: 'text.secondary', textAlign: 'center', py: 2 }}>
            目前尚無任何分類，請於上方建立第一個分類。
          </Typography>
        ) : (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {categories.map((cat, idx) => {
              const isEditing = editingName === cat.name;
              const isSshTarget = cat.name === sshCategoryName;
              const isSshImportLocked = sshImportEnabled && isSshTarget;
              const totalCount = (cat.items || []).length;
              const isDeletingThis = deleteTarget?.name === cat.name;

              return (
                <Box
                  key={cat.name}
                  sx={{
                    border: '1px solid',
                    borderColor: isDeletingThis ? 'error.main' : 'divider',
                    borderRadius: '8px',
                    px: 1.5,
                    py: 1,
                    bgcolor: isDeletingThis ? 'action.hover' : 'transparent',
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Box sx={{ color: 'text.secondary', display: 'flex', alignItems: 'center' }}>
                      {isSshTarget ? <Server size={15} /> : <FolderKanban size={15} />}
                    </Box>

                    {isEditing ? (
                      <>
                        <TextField
                          size="small"
                          value={editDraft}
                          disabled={busy}
                          autoFocus
                          fullWidth
                          onChange={(e) => setEditDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              confirmEdit();
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              cancelEdit();
                            }
                          }}
                          helperText={
                            isSshTarget
                              ? '重新命名後會同步更新「SSH 設定」的匯入目標分類'
                              : undefined
                          }
                        />
                        <Tooltip title="儲存新名稱">
                          <span>
                            <IconButton
                              size="small"
                              color="primary"
                              disabled={busy || !editDraft.trim()}
                              onClick={confirmEdit}
                              aria-label="儲存新名稱"
                            >
                              <Check size={16} />
                            </IconButton>
                          </span>
                        </Tooltip>
                        <Tooltip title="取消">
                          <span>
                            <IconButton
                              size="small"
                              disabled={busy}
                              onClick={cancelEdit}
                              aria-label="取消編輯"
                            >
                              <X size={16} />
                            </IconButton>
                          </span>
                        </Tooltip>
                      </>
                    ) : (
                      <>
                        <Typography
                          sx={{
                            fontSize: '13.5px',
                            fontWeight: 600,
                            flex: 1,
                            minWidth: 0,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {cat.name}
                        </Typography>

                        {isSshTarget && (
                          <Chip
                            label="SSH 匯入"
                            size="small"
                            variant="outlined"
                            sx={{ height: 20, fontSize: '11px' }}
                          />
                        )}
                        <Chip
                          label={totalCount > 0 ? `${totalCount} 項` : '空'}
                          size="small"
                          sx={{ height: 20, fontSize: '11px' }}
                        />

                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}>
                          <Tooltip title="上移">
                            <span>
                              <IconButton
                                size="small"
                                disabled={busy || idx === 0}
                                onClick={() => handleMoveOrder(idx, -1)}
                                aria-label={`上移 ${cat.name}`}
                              >
                                <ArrowUp size={14} />
                              </IconButton>
                            </span>
                          </Tooltip>
                          <Tooltip title="下移">
                            <span>
                              <IconButton
                                size="small"
                                disabled={busy || idx === categories.length - 1}
                                onClick={() => handleMoveOrder(idx, 1)}
                                aria-label={`下移 ${cat.name}`}
                              >
                                <ArrowDown size={14} />
                              </IconButton>
                            </span>
                          </Tooltip>
                          <Tooltip title="重新命名">
                            <span>
                              <IconButton
                                size="small"
                                disabled={busy}
                                onClick={() => startEdit(cat.name)}
                                aria-label={`重新命名 ${cat.name}`}
                              >
                                <Pencil size={14} />
                              </IconButton>
                            </span>
                          </Tooltip>
                          <Tooltip
                            title={
                              isSshImportLocked
                                ? '目前為 SSH 自動匯入目標分類，請先於 SSH 設定更改目標或直接重新命名'
                                : '刪除分類'
                            }
                          >
                            <span>
                              <IconButton
                                size="small"
                                color="error"
                                disabled={busy || isSshImportLocked}
                                onClick={() => startDelete(cat)}
                                aria-label={`刪除 ${cat.name}`}
                              >
                                <Trash2 size={14} />
                              </IconButton>
                            </span>
                          </Tooltip>
                        </Box>
                      </>
                    )}
                  </Box>

                  {/* 內嵌刪除確認區 */}
                  {isDeletingThis && (
                    <Box
                      sx={{
                        mt: 1.25,
                        pt: 1.25,
                        borderTop: '1px dashed',
                        borderColor: 'divider',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 1,
                      }}
                    >
                      {deleteTarget.manualCount === 0 ? (
                        <Typography sx={{ fontSize: '12.5px', color: 'text.secondary' }}>
                          確定要刪除空分類「<strong>{deleteTarget.name}</strong>」嗎？
                        </Typography>
                      ) : (
                        <>
                          <Typography sx={{ fontSize: '12.5px' }}>
                            分類「<strong>{deleteTarget.name}</strong>」內有{' '}
                            <strong>{deleteTarget.manualCount}</strong> 個項目，請選擇處理方式：
                          </Typography>
                          <RadioGroup
                            value={deleteMode}
                            onChange={(e) => setDeleteMode(e.target.value)}
                          >
                            {otherCategoriesForMove.length > 0 && (
                              <FormControlLabel
                                value="move"
                                control={<Radio size="small" />}
                                label={
                                  <Typography sx={{ fontSize: '12.5px' }}>
                                    將項目移轉至其他分類後再刪除
                                  </Typography>
                                }
                              />
                            )}
                            <FormControlLabel
                              value="delete"
                              control={<Radio size="small" color="error" />}
                              label={
                                <Typography sx={{ fontSize: '12.5px', color: 'error.main' }}>
                                  連同這 {deleteTarget.manualCount} 個捷徑一併從設定檔移除（不刪本機檔案）
                                </Typography>
                              }
                            />
                          </RadioGroup>

                          {deleteMode === 'move' && otherCategoriesForMove.length > 0 && (
                            <TextField
                              select
                              size="small"
                              label="轉移目標分類"
                              value={moveTarget}
                              onChange={(e) => setMoveTarget(e.target.value)}
                              fullWidth
                            >
                              {otherCategoriesForMove.map((name) => (
                                <MenuItem key={name} value={name}>
                                  {name}
                                </MenuItem>
                              ))}
                            </TextField>
                          )}
                        </>
                      )}

                      <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
                        <Button
                          size="small"
                          disabled={busy}
                          onClick={() => setDeleteTarget(null)}
                        >
                          取消
                        </Button>
                        <Button
                          size="small"
                          variant="contained"
                          color="error"
                          disabled={
                            busy ||
                            (deleteTarget.manualCount > 0 && deleteMode === 'move' && !moveTarget)
                          }
                          onClick={confirmDelete}
                        >
                          {busy ? '處理中…' : '確認刪除'}
                        </Button>
                      </Box>
                    </Box>
                  )}
                </Box>
              );
            })}
          </Box>
        )}

        <Typography sx={{ fontSize: '12px', color: 'text.tertiary' }}>
          所有變更會直接更新 YAML 設定檔並自動備份為 .bak；重新命名 SSH 匯入目標分類時會同步更新 SSH 設定。
        </Typography>
      </DialogContent>

      <DialogActions sx={{ px: 2.5, py: 1.5 }}>
        <Button onClick={onClose} disabled={busy}>
          完成
        </Button>
      </DialogActions>
    </Dialog>
  );
}

CategoryManagerDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  categories: PropTypes.arrayOf(
    PropTypes.shape({
      name: PropTypes.string.isRequired,
      items: PropTypes.array,
    })
  ).isRequired,
  sshSettings: PropTypes.object,
  onClose: PropTypes.func.isRequired,
  onAdd: PropTypes.func.isRequired,
  onRename: PropTypes.func.isRequired,
  onRemove: PropTypes.func.isRequired,
  onReorder: PropTypes.func.isRequired,
};

export default CategoryManagerDialog;
