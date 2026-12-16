import React, { useState, useMemo, useCallback } from 'react';
import {
  Box,
  Typography,
  ButtonBase,
  InputBase,
  Chip,
  Tooltip,
} from '@mui/material';
import {
  GitCompare,
  Copy,
  Download,
  ArrowLeftRight,
  Trash2,
  Plus,
  Minus,
  Search,
  FileText,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  PageHeader,
  Panel,
  PanelHead,
  PanelBody,
  KpiCard,
  CheckRow,
  SegControl,
  Alert,
  EmptyState,
} from '../components/primitives';

/**
 * 預設測試範例資料
 */
const SAMPLE_PRESETS = {
  diffSample: {
    title: '經典範例（少了 2 個、多了 7 個）',
    text1: [
      'apple_service',
      'banana_gateway',
      'cherry_auth',
      'date_config',
      'elderberry_logger',
      'fig_cache',
      'grape_database',
      'honey_queue',
      'kiwi_notification',
    ].join('\n'),
    text2: [
      'apple_service',
      'banana_gateway',
      'cherry_auth',
      'elderberry_logger',
      'fig_cache',
      'grape_database',
      'honey_queue',
      'lemon_search',
      'mango_analytics',
      'nectarine_billing',
      'orange_storage',
      'papaya_metric',
      'quince_scheduler',
      'raspberry_webhook',
    ].join('\n'),
  },
  unorderedSample: {
    title: '亂序比對（內容相同、順序不同）',
    text1: ['Order_Service', 'User_Service', 'Payment_Service', 'Log_Service'].join('\n'),
    text2: ['Payment_Service', 'Log_Service', 'Order_Service', 'User_Service'].join('\n'),
  },
  dbColumnsSample: {
    title: '資料庫欄位比對',
    text1: ['id', 'user_name', 'email', 'created_at', 'updated_at', 'is_deleted'].join('\n'),
    text2: [
      'id',
      'user_name',
      'email',
      'phone_number',
      'avatar_url',
      'last_login_at',
      'status',
      'created_at',
      'updated_at',
    ].join('\n'),
  },
};

/**
 * 核心比對邏輯計算
 */
export function computeContentDiff(text1, text2, options = {}) {
  const {
    delimiterMode = 'line',
    customDelimiter = '',
    ignoreCase = false,
    trimWhitespace = true,
    ignoreEmpty = true,
    multisetMode = false,
  } = options;

  const split = (raw) => {
    if (!raw) {
      return [];
    }
    let parts = [];
    if (delimiterMode === 'line') {
      parts = raw.split(/\r?\n/);
    } else if (delimiterMode === 'comma') {
      parts = raw.split(/[,，]/);
    } else if (delimiterMode === 'space') {
      parts = raw.split(/\s+/);
    } else if (delimiterMode === 'custom' && customDelimiter) {
      parts = raw.split(customDelimiter);
    } else {
      parts = raw.split(/\r?\n/);
    }

    if (trimWhitespace) {
      parts = parts.map((s) => s.trim());
    }
    if (ignoreEmpty) {
      parts = parts.filter((s) => s.length > 0);
    }
    return parts;
  };

  const rawItems1 = split(text1);
  const rawItems2 = split(text2);

  const normalize = (s) => (ignoreCase ? s.toLowerCase() : s);

  if (!multisetMode) {
    // 集合去重比對 (Set Mode)
    const unique1 = [];
    const set1 = new Set();
    for (const item of rawItems1) {
      const key = normalize(item);
      if (!set1.has(key)) {
        set1.add(key);
        unique1.push(item);
      }
    }

    const unique2 = [];
    const set2 = new Set();
    for (const item of rawItems2) {
      const key = normalize(item);
      if (!set2.has(key)) {
        set2.add(key);
        unique2.push(item);
      }
    }

    // 第一段有但第二段缺少 (少了 N 個)
    const missing = unique1.filter((item) => !set2.has(normalize(item)));
    // 第二段有但第一段沒有 (多了 M 個)
    const extra = unique2.filter((item) => !set1.has(normalize(item)));
    // 兩者皆有 (相同)
    const same = unique2.filter((item) => set1.has(normalize(item)));

    // 構建以第二段為基準的統一 Git 風格記錄
    const missingBeforeCommon = new Map();
    missingBeforeCommon.set('__START__', []);

    let currentAnchor = '__START__';
    for (const item of unique1) {
      const key = normalize(item);
      if (set2.has(key)) {
        currentAnchor = key;
        if (!missingBeforeCommon.has(currentAnchor)) {
          missingBeforeCommon.set(currentAnchor, []);
        }
      } else {
        const list = missingBeforeCommon.get(currentAnchor) || [];
        list.push(item);
        missingBeforeCommon.set(currentAnchor, list);
      }
    }

    const unified = [];
    // 1. 先加入位於任何共同項之前的缺項
    const startMissing = missingBeforeCommon.get('__START__') || [];
    for (const m of startMissing) {
      unified.push({
        type: 'missing',
        text: m,
        prefix: '-',
        tag: '缺了',
      });
    }

    // 2. 依序遍歷第二段的項目
    const extraSet = new Set(extra.map(normalize));
    for (const item of unique2) {
      const key = normalize(item);
      if (extraSet.has(key)) {
        unified.push({
          type: 'extra',
          text: item,
          prefix: '+',
          tag: '多了',
        });
      } else {
        unified.push({
          type: 'same',
          text: item,
          prefix: ' ',
          tag: '相同',
        });
        // 插入在該共同項之後出現的缺項
        const afterList = missingBeforeCommon.get(key) || [];
        for (const m of afterList) {
          unified.push({
            type: 'missing',
            text: m,
            prefix: '-',
            tag: '缺了',
          });
        }
      }
    }

    return {
      totalText1: unique1.length,
      totalText2: unique2.length,
      missing,
      extra,
      same,
      missingCount: missing.length,
      extraCount: extra.length,
      sameCount: same.length,
      unified,
      rawItems1,
      rawItems2,
    };
  } else {
    // 計數比對 (Multiset Mode)
    const count1 = new Map();
    for (const item of rawItems1) {
      const key = normalize(item);
      count1.set(key, (count1.get(key) || 0) + 1);
    }

    const count2 = new Map();
    for (const item of rawItems2) {
      const key = normalize(item);
      count2.set(key, (count2.get(key) || 0) + 1);
    }

    const allKeys = new Set([...count1.keys(), ...count2.keys()]);
    const missing = [];
    const extra = [];
    const same = [];

    allKeys.forEach((key) => {
      const c1 = count1.get(key) || 0;
      const c2 = count2.get(key) || 0;
      if (c1 > c2) {
        for (let i = 0; i < c1 - c2; i++) {
          missing.push(key);
        }
      }
      if (c2 > c1) {
        for (let i = 0; i < c2 - c1; i++) {
          extra.push(key);
        }
      }
      const common = Math.min(c1, c2);
      for (let i = 0; i < common; i++) {
        same.push(key);
      }
    });

    const remainingCount1 = new Map(count1);
    const unified = [];

    for (const item of rawItems2) {
      const key = normalize(item);
      const c1 = remainingCount1.get(key) || 0;
      if (c1 > 0) {
        unified.push({ type: 'same', text: item, prefix: ' ', tag: '相同' });
        remainingCount1.set(key, c1 - 1);
      } else {
        unified.push({ type: 'extra', text: item, prefix: '+', tag: '多了' });
      }
    }

    remainingCount1.forEach((rem, key) => {
      for (let i = 0; i < rem; i++) {
        unified.push({ type: 'missing', text: key, prefix: '-', tag: '缺了' });
      }
    });

    return {
      totalText1: rawItems1.length,
      totalText2: rawItems2.length,
      missing,
      extra,
      same,
      missingCount: missing.length,
      extraCount: extra.length,
      sameCount: same.length,
      unified,
      rawItems1,
      rawItems2,
    };
  }
}

function TextDiff() {
  const { addNotification } = useApp();

  // 輸入欄位狀態
  const [text1, setText1] = useState('');
  const [text2, setText2] = useState('');

  // 比對設定
  const [delimiterMode, setDelimiterMode] = useState('line'); // 'line' | 'comma' | 'space' | 'custom'
  const [customDelimiter, setCustomDelimiter] = useState('');
  const [trimWhitespace, setTrimWhitespace] = useState(true);
  const [ignoreEmpty, setIgnoreEmpty] = useState(true);
  const [ignoreCase, setIgnoreCase] = useState(false);
  const [multisetMode, setMultisetMode] = useState(false);

  // 配色方案：'user' (多了紅色、缺的綠色) vs 'git' (多了綠色、缺的紅色)
  const [colorMode, setColorMode] = useState('user');

  // 檢視模式：'unified' | 'grouped' | 'sideBySide' | 'raw'
  const [viewMode, setViewMode] = useState('unified');

  // 篩選與搜尋
  const [filterType, setFilterType] = useState('all'); // 'all' | 'diff' | 'extra' | 'missing' | 'same'
  const [searchQuery, setSearchQuery] = useState('');

  // 即時計算比對結果
  const diffResult = useMemo(() => {
    if (!text1.trim() && !text2.trim()) {
      return null;
    }
    return computeContentDiff(text1, text2, {
      delimiterMode,
      customDelimiter,
      ignoreCase,
      trimWhitespace,
      ignoreEmpty,
      multisetMode,
    });
  }, [
    text1,
    text2,
    delimiterMode,
    customDelimiter,
    ignoreCase,
    trimWhitespace,
    ignoreEmpty,
    multisetMode,
  ]);

  // 取得樣式顏色對照
  const getColorStyles = useCallback(
    (type) => {
      // type: 'extra' (多了) | 'missing' (缺了) | 'same' (相同)
      const isUserMode = colorMode === 'user';
      if (type === 'extra') {
        // 多了：使用者模式為紅色，Git 模式為綠色
        const isRed = isUserMode;
        return {
          color: isRed ? '#EF4444' : '#10B981',
          bg: isRed ? 'rgba(239, 68, 68, 0.12)' : 'rgba(16, 185, 129, 0.12)',
          border: isRed ? '#EF4444' : '#10B981',
          chipBg: isRed ? 'rgba(239, 68, 68, 0.2)' : 'rgba(16, 185, 129, 0.2)',
          label: '多了',
          sign: '+',
        };
      }
      if (type === 'missing') {
        // 缺了：使用者模式為綠色，Git 模式為紅色
        const isGreen = isUserMode;
        return {
          color: isGreen ? '#10B981' : '#EF4444',
          bg: isGreen ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
          border: isGreen ? '#10B981' : '#EF4444',
          chipBg: isGreen ? 'rgba(16, 185, 129, 0.2)' : 'rgba(239, 68, 68, 0.2)',
          label: '缺了',
          sign: '-',
        };
      }
      return {
        color: 'text.primary',
        bg: 'transparent',
        border: 'transparent',
        chipBg: 'action.hover',
        label: '相同',
        sign: ' ',
      };
    },
    [colorMode]
  );

  // 載入預設範例
  const handleLoadPreset = (key) => {
    const preset = SAMPLE_PRESETS[key];
    if (preset) {
      setText1(preset.text1);
      setText2(preset.text2);
      addNotification({
        type: 'info',
        message: `已載入「${preset.title}」`,
      });
    }
  };

  // 交換第一段與第二段
  const handleSwap = () => {
    setText1(text2);
    setText2(text1);
    addNotification({
      type: 'info',
      message: '已交換第一段與第二段內容',
    });
  };

  // 清空所有內容
  const handleClear = () => {
    setText1('');
    setText2('');
    setSearchQuery('');
  };

  // 複製文字至剪貼簿
  const copyToClipboard = async (content, desc) => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(content);
        addNotification({
          type: 'success',
          message: `已複製${desc}至剪貼簿`,
        });
      }
    } catch {
      addNotification({
        type: 'error',
        message: '複製失敗，請手動複製',
      });
    }
  };

  // 匯出報表為 txt 檔案
  const handleExportTxt = () => {
    if (!diffResult) {
      return;
    }
    const report = [
      '# 文字內容比對結果報表',
      `比對時間：${new Date().toLocaleString()}`,
      `第一段總項目：${diffResult.totalText1} 項`,
      `第二段總項目：${diffResult.totalText2} 項`,
      `比對結果：第一段有（少了 ${diffResult.missingCount} 個），第二段有（多了 ${diffResult.extraCount} 個），相同 ${diffResult.sameCount} 個`,
      '',
      '=== 第二段統一比對記錄 (Git Diff 風格) ===',
      ...diffResult.unified.map((u) => `${u.prefix} ${u.text}`),
      '',
      '=== 缺少的項目清單 (第一段特有) ===',
      ...diffResult.missing.map((m) => `- ${m}`),
      '',
      '=== 多出的項目清單 (第二段特有) ===',
      ...diffResult.extra.map((e) => `+ ${e}`),
    ].join('\n');

    const blob = new Blob([report], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `diff-report-${Date.now()}.txt`;
    link.click();
    URL.revokeObjectURL(url);
    addNotification({ type: 'success', message: '比對報表已匯出下載' });
  };

  // 篩選統一檢視項目
  const filteredUnifiedItems = useMemo(() => {
    if (!diffResult) {
      return [];
    }
    return diffResult.unified.filter((item) => {
      // 搜尋關鍵字過濾
      if (searchQuery.trim()) {
        const query = searchQuery.trim().toLowerCase();
        if (!item.text.toLowerCase().includes(query)) {
          return false;
        }
      }
      // 類型篩選
      if (filterType === 'all') {
        return true;
      }
      if (filterType === 'diff') {
        return item.type === 'extra' || item.type === 'missing';
      }
      if (filterType === 'extra') {
        return item.type === 'extra';
      }
      if (filterType === 'missing') {
        return item.type === 'missing';
      }
      if (filterType === 'same') {
        return item.type === 'same';
      }
      return true;
    });
  }, [diffResult, filterType, searchQuery]);

  return (
    <Box sx={{ p: 3, maxWidth: 1400, mx: 'auto', display: 'flex', flexDirection: 'column', gap: 3 }}>
      {/* 頁面標題與快速操作列 */}
      <PageHeader
        title="文字內容比對"
        subtitle="非逐行位置比對工具：比對兩段內容資訊差異，統一以第二段為基準標註新增（紅色）與缺少（綠色）"
        actions={
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <ButtonBase
              onClick={() => handleLoadPreset('diffSample')}
              sx={{
                height: 32,
                px: 1.5,
                borderRadius: '6px',
                border: '1px solid',
                borderColor: 'divider',
                backgroundColor: 'background.paper',
                fontSize: '12px',
                fontWeight: 500,
                display: 'flex',
                alignItems: 'center',
                gap: 0.75,
                color: 'text.primary',
                '&:hover': { backgroundColor: 'action.hover' },
              }}
            >
              <Sparkles size={14} color="#EC4899" />
              載入範例 (少2/多7)
            </ButtonBase>

            <ButtonBase
              onClick={handleSwap}
              disabled={!text1 && !text2}
              sx={{
                height: 32,
                px: 1.5,
                borderRadius: '6px',
                border: '1px solid',
                borderColor: 'divider',
                backgroundColor: 'background.paper',
                fontSize: '12px',
                fontWeight: 500,
                display: 'flex',
                alignItems: 'center',
                gap: 0.75,
                color: 'text.primary',
                opacity: !text1 && !text2 ? 0.5 : 1,
                '&:hover': { backgroundColor: 'action.hover' },
              }}
            >
              <ArrowLeftRight size={14} />
              交換兩段
            </ButtonBase>

            <ButtonBase
              onClick={handleClear}
              disabled={!text1 && !text2}
              sx={{
                height: 32,
                px: 1.5,
                borderRadius: '6px',
                border: '1px solid',
                borderColor: 'divider',
                backgroundColor: 'background.paper',
                fontSize: '12px',
                fontWeight: 500,
                display: 'flex',
                alignItems: 'center',
                gap: 0.75,
                color: 'error.main',
                opacity: !text1 && !text2 ? 0.5 : 1,
                '&:hover': { backgroundColor: 'action.hover' },
              }}
            >
              <Trash2 size={14} />
              清空
            </ButtonBase>
          </Box>
        }
      />

      {/* 雙欄文字輸入面板 */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2.5 }}>
        {/* 第一段內容 (基準文字) */}
        <Panel>
          <PanelHead
            title="第一段內容 (基準文字 / 原始內容)"
            subtitle={`共 ${text1 ? text1.split(/\r?\n/).filter(Boolean).length : 0} 行`}
            actions={
              <Box sx={{ display: 'flex', gap: 1 }}>
                <ButtonBase
                  onClick={() => copyToClipboard(text1, '第一段內容')}
                  disabled={!text1}
                  sx={{
                    px: 1,
                    py: 0.25,
                    fontSize: '11px',
                    borderRadius: '4px',
                    color: 'text.secondary',
                    '&:hover': { color: 'text.primary' },
                  }}
                >
                  複製
                </ButtonBase>
                <ButtonBase
                  onClick={() => setText1('')}
                  disabled={!text1}
                  sx={{
                    px: 1,
                    py: 0.25,
                    fontSize: '11px',
                    borderRadius: '4px',
                    color: 'text.secondary',
                    '&:hover': { color: 'error.main' },
                  }}
                >
                  清空
                </ButtonBase>
              </Box>
            }
          />
          <PanelBody sx={{ p: 1.5 }}>
            <Box
              component="textarea"
              value={text1}
              onChange={(e) => setText1(e.target.value)}
              placeholder="請在此貼上第一段內容（例如基準名單、原始欄位清單、舊版設定等）..."
              rows={10}
              sx={{
                width: '100%',
                p: 1.5,
                fontFamily: `'JetBrains Mono', 'Fira Code', Consolas, monospace`,
                fontSize: '12.5px',
                lineHeight: 1.6,
                borderRadius: '8px',
                border: '1px solid',
                borderColor: 'divider',
                backgroundColor: (t) =>
                  t.palette.mode === 'light' ? 'rgba(0,0,0,0.02)' : 'rgba(255,255,255,0.02)',
                color: 'text.primary',
                resize: 'vertical',
                outline: 'none',
                boxSizing: 'border-box',
                '&:focus': {
                  borderColor: 'primary.main',
                },
              }}
            />
          </PanelBody>
        </Panel>

        {/* 第二段內容 (比對文字) */}
        <Panel>
          <PanelHead
            title="第二段內容 (比對文字 / 目標內容)"
            subtitle={`共 ${text2 ? text2.split(/\r?\n/).filter(Boolean).length : 0} 行`}
            actions={
              <Box sx={{ display: 'flex', gap: 1 }}>
                <ButtonBase
                  onClick={() => copyToClipboard(text2, '第二段內容')}
                  disabled={!text2}
                  sx={{
                    px: 1,
                    py: 0.25,
                    fontSize: '11px',
                    borderRadius: '4px',
                    color: 'text.secondary',
                    '&:hover': { color: 'text.primary' },
                  }}
                >
                  複製
                </ButtonBase>
                <ButtonBase
                  onClick={() => setText2('')}
                  disabled={!text2}
                  sx={{
                    px: 1,
                    py: 0.25,
                    fontSize: '11px',
                    borderRadius: '4px',
                    color: 'text.secondary',
                    '&:hover': { color: 'error.main' },
                  }}
                >
                  清空
                </ButtonBase>
              </Box>
            }
          />
          <PanelBody sx={{ p: 1.5 }}>
            <Box
              component="textarea"
              value={text2}
              onChange={(e) => setText2(e.target.value)}
              placeholder="請在此貼上第二段內容（比對結果將以這一段為主體標註新增與缺少）..."
              rows={10}
              sx={{
                width: '100%',
                p: 1.5,
                fontFamily: `'JetBrains Mono', 'Fira Code', Consolas, monospace`,
                fontSize: '12.5px',
                lineHeight: 1.6,
                borderRadius: '8px',
                border: '1px solid',
                borderColor: 'divider',
                backgroundColor: (t) =>
                  t.palette.mode === 'light' ? 'rgba(0,0,0,0.02)' : 'rgba(255,255,255,0.02)',
                color: 'text.primary',
                resize: 'vertical',
                outline: 'none',
                boxSizing: 'border-box',
                '&:focus': {
                  borderColor: 'primary.main',
                },
              }}
            />
          </PanelBody>
        </Panel>
      </Box>

      {/* 比對選項與配色設定工具列 */}
      <Panel>
        <PanelHead
          title="比對條件與選項"
          actions={
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <Typography sx={{ fontSize: '11.5px', color: 'text.secondary' }}>配色風格：</Typography>
              <SegControl
                size="small"
                value={colorMode}
                onChange={setColorMode}
                options={[
                  { value: 'user', label: '🔴 多的紅 / 🟢 缺的綠 (預設)' },
                  { value: 'git', label: '🟢 多的綠 / 🔴 缺的紅 (Git傳統)' },
                ]}
              />
            </Box>
          }
        />
        <PanelBody sx={{ p: 2 }}>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 3 }}>
            {/* 分隔依據 */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Typography sx={{ fontSize: '12px', fontWeight: 500, color: 'text.secondary' }}>
                分隔方式：
              </Typography>
              <SegControl
                size="small"
                value={delimiterMode}
                onChange={setDelimiterMode}
                options={[
                  { value: 'line', label: '逐行 (\\n)' },
                  { value: 'comma', label: '逗號 (,)' },
                  { value: 'space', label: '空格/Tab' },
                  { value: 'custom', label: '自訂' },
                ]}
              />
              {delimiterMode === 'custom' && (
                <InputBase
                  value={customDelimiter}
                  onChange={(e) => setCustomDelimiter(e.target.value)}
                  placeholder="自訂分隔符"
                  sx={{
                    px: 1,
                    py: 0.25,
                    fontSize: '12px',
                    border: '1px solid',
                    borderColor: 'divider',
                    borderRadius: '6px',
                    width: 100,
                  }}
                />
              )}
            </Box>

            {/* 核取選項 */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2.5, flexWrap: 'wrap' }}>
              <CheckRow
                label="忽略首尾空白"
                checked={trimWhitespace}
                onChange={setTrimWhitespace}
              />
              <CheckRow
                label="忽略空行/空項目"
                checked={ignoreEmpty}
                onChange={setIgnoreEmpty}
              />
              <CheckRow
                label="忽略英文大小寫"
                checked={ignoreCase}
                onChange={setIgnoreCase}
              />
              <CheckRow
                label="去重比對 (以項目集合比對)"
                checked={!multisetMode}
                onChange={(checked) => setMultisetMode(!checked)}
              />
            </Box>
          </Box>
        </PanelBody>
      </Panel>

      {/* 比對結果展示區 */}
      {diffResult ? (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          {/* KPI 指標摘要卡片 */}
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(5, 1fr)' }, gap: 2 }}>
            <KpiCard
              label="第一段總數"
              value={`${diffResult.totalText1} 項`}
              icon={<FileText size={16} />}
            />
            <KpiCard
              label="第二段總數"
              value={`${diffResult.totalText2} 項`}
              icon={<FileText size={16} />}
            />
            <KpiCard
              label="第一段有（少了）"
              value={`${diffResult.missingCount} 個`}
              icon={
                <Box
                  sx={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    backgroundColor: getColorStyles('missing').color,
                  }}
                />
              }
              sx={{
                borderLeft: `4px solid ${getColorStyles('missing').color}`,
              }}
            />
            <KpiCard
              label="第二段有（多了）"
              value={`${diffResult.extraCount} 個`}
              icon={
                <Box
                  sx={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    backgroundColor: getColorStyles('extra').color,
                  }}
                />
              }
              sx={{
                borderLeft: `4px solid ${getColorStyles('extra').color}`,
              }}
            />
            <KpiCard
              label="兩段完全相同"
              value={`${diffResult.sameCount} 個`}
              icon={<CheckCircle2 size={16} color="#10B981" />}
            />
          </Box>

          {/* 完全相符或差異摘要提示 */}
          {diffResult.missingCount === 0 && diffResult.extraCount === 0 ? (
            <Alert
              type="success"
              title="兩段文字內容完全相符！"
              message="第一段與第二段所包含的資訊完全相同，沒有任何新增或缺少項目。"
            />
          ) : (
            <Alert
              type="info"
              title={`比對結果：第一段有（少了 ${diffResult.missingCount} 個），第二段有（多了 ${diffResult.extraCount} 個）`}
              message={`第二段總計比對出 ${diffResult.sameCount} 個相符項目。所有差異已統一標註在第二段檢視中。`}
            />
          )}

          {/* 比對主檢視面板 */}
          <Panel>
            <PanelHead
              title="第二段統一比對檢視 (Unified Git Diff)"
              subtitle="以第二段內容為主體，完整標記出多出的項目（紅色）與缺少的項目（綠色）"
              actions={
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  {/* 檢視切換 */}
                  <SegControl
                    size="small"
                    value={viewMode}
                    onChange={setViewMode}
                    options={[
                      { value: 'unified', label: '統一檢視' },
                      { value: 'grouped', label: '差異分類' },
                      { value: 'sideBySide', label: '雙欄對照' },
                      { value: 'raw', label: '文字報表' },
                    ]}
                  />

                  {/* 複製與匯出動作 */}
                  {diffResult.missingCount > 0 && (
                    <Tooltip title="複製第一段有、第二段缺少的項目清單">
                      <ButtonBase
                        onClick={() =>
                          copyToClipboard(diffResult.missing.join('\n'), '少了的項目清單')
                        }
                        sx={{
                          height: 28,
                          px: 1.25,
                          borderRadius: '6px',
                          border: '1px solid',
                          borderColor: getColorStyles('missing').border,
                          backgroundColor: getColorStyles('missing').bg,
                          color: getColorStyles('missing').color,
                          fontSize: '11.5px',
                          fontWeight: 600,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 0.5,
                        }}
                      >
                        <Copy size={12} />
                        複製缺少的 ({diffResult.missingCount})
                      </ButtonBase>
                    </Tooltip>
                  )}

                  {diffResult.extraCount > 0 && (
                    <Tooltip title="複製第二段多出的項目清單">
                      <ButtonBase
                        onClick={() =>
                          copyToClipboard(diffResult.extra.join('\n'), '多了的項目清單')
                        }
                        sx={{
                          height: 28,
                          px: 1.25,
                          borderRadius: '6px',
                          border: '1px solid',
                          borderColor: getColorStyles('extra').border,
                          backgroundColor: getColorStyles('extra').bg,
                          color: getColorStyles('extra').color,
                          fontSize: '11.5px',
                          fontWeight: 600,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 0.5,
                        }}
                      >
                        <Copy size={12} />
                        複製多出的 ({diffResult.extraCount})
                      </ButtonBase>
                    </Tooltip>
                  )}

                  <Tooltip title="匯出完整比對文字檔">
                    <ButtonBase
                      onClick={handleExportTxt}
                      sx={{
                        height: 28,
                        px: 1.25,
                        borderRadius: '6px',
                        border: '1px solid',
                        borderColor: 'divider',
                        backgroundColor: 'background.paper',
                        fontSize: '11.5px',
                        fontWeight: 500,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 0.5,
                        color: 'text.primary',
                        '&:hover': { backgroundColor: 'action.hover' },
                      }}
                    >
                      <Download size={12} />
                      匯出報表
                    </ButtonBase>
                  </Tooltip>
                </Box>
              }
            />

            <PanelBody sx={{ p: 2 }}>
              {/* 篩選與搜尋列 */}
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 2,
                  mb: 2,
                  flexWrap: 'wrap',
                }}
              >
                {/* 篩選 Chip 組 */}
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Typography sx={{ fontSize: '11.5px', color: 'text.secondary' }}>過濾：</Typography>
                  <SegControl
                    size="small"
                    value={filterType}
                    onChange={setFilterType}
                    options={[
                      { value: 'all', label: `全部 (${diffResult.unified.length})` },
                      {
                        value: 'diff',
                        label: `僅看差異 (${diffResult.missingCount + diffResult.extraCount})`,
                      },
                      { value: 'extra', label: `多了 (+${diffResult.extraCount})` },
                      { value: 'missing', label: `缺了 (-${diffResult.missingCount})` },
                      { value: 'same', label: `相同 (${diffResult.sameCount})` },
                    ]}
                  />
                </Box>

                {/* 搜尋關鍵字 */}
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1,
                    px: 1.5,
                    py: 0.5,
                    border: '1px solid',
                    borderColor: 'divider',
                    borderRadius: '6px',
                    backgroundColor: 'background.paper',
                    minWidth: 220,
                  }}
                >
                  <Search size={14} color="gray" />
                  <InputBase
                    placeholder="搜尋比對項目..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    sx={{ fontSize: '12px', width: '100%' }}
                  />
                  {searchQuery && (
                    <ButtonBase onClick={() => setSearchQuery('')} sx={{ fontSize: '11px', color: 'text.secondary' }}>
                      ✕
                    </ButtonBase>
                  )}
                </Box>
              </Box>

              {/* 檢視模式 1：統一整合檢視 (Unified Diff View) */}
              {viewMode === 'unified' && (
                <Box
                  sx={{
                    borderRadius: '8px',
                    border: '1px solid',
                    borderColor: 'divider',
                    overflow: 'hidden',
                    backgroundColor: (t) =>
                      t.palette.mode === 'light' ? '#FFFFFF' : '#0B131B',
                    fontFamily: `'JetBrains Mono', 'Fira Code', Consolas, monospace`,
                    fontSize: '12.5px',
                  }}
                >
                  {/* 表頭 */}
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: '48px 40px 90px 1fr',
                      px: 2,
                      py: 1,
                      backgroundColor: (t) =>
                        t.palette.mode === 'light' ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.04)',
                      borderBottom: '1px solid',
                      borderColor: 'divider',
                      fontSize: '11px',
                      fontWeight: 600,
                      color: 'text.secondary',
                    }}
                  >
                    <Box>#</Box>
                    <Box>標記</Box>
                    <Box>狀態</Box>
                    <Box>內容資訊</Box>
                  </Box>

                  {/* 條列項目 */}
                  {filteredUnifiedItems.length === 0 ? (
                    <Box sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>
                      無符合條件的比對項目
                    </Box>
                  ) : (
                    filteredUnifiedItems.map((item, index) => {
                      const style = getColorStyles(item.type);
                      return (
                        <Box
                          key={`${item.type}-${item.text}-${index}`}
                          sx={{
                            display: 'grid',
                            gridTemplateColumns: '48px 40px 90px 1fr',
                            px: 2,
                            py: 0.75,
                            borderBottom: '1px solid',
                            borderColor: (t) =>
                              t.palette.mode === 'light'
                                ? 'rgba(0,0,0,0.03)'
                                : 'rgba(255,255,255,0.03)',
                            borderLeft: `4px solid ${style.border}`,
                            backgroundColor: style.bg,
                            transition: 'background-color 120ms ease-out',
                            '&:hover': {
                              backgroundColor: (t) =>
                                item.type === 'same'
                                  ? t.palette.mode === 'light'
                                    ? 'rgba(0,0,0,0.03)'
                                    : 'rgba(255,255,255,0.05)'
                                  : style.bg,
                            },
                          }}
                        >
                          {/* 行號 */}
                          <Box sx={{ color: 'text.disabled', fontSize: '11px', userSelect: 'none' }}>
                            {index + 1}
                          </Box>

                          {/* 標記符號 (+ / - / 空白) */}
                          <Box
                            sx={{
                              color: style.color,
                              fontWeight: 700,
                              userSelect: 'none',
                              fontSize: '13px',
                            }}
                          >
                            {item.prefix}
                          </Box>

                          {/* 狀態 Badge */}
                          <Box>
                            {item.type !== 'same' ? (
                              <Chip
                                label={style.label}
                                size="small"
                                sx={{
                                  height: 20,
                                  fontSize: '10.5px',
                                  fontWeight: 700,
                                  color: style.color,
                                  backgroundColor: style.chipBg,
                                  border: `1px solid ${style.border}`,
                                  borderRadius: '4px',
                                  px: 0.5,
                                }}
                              />
                            ) : (
                              <Typography sx={{ fontSize: '11px', color: 'text.disabled' }}>
                                相同
                              </Typography>
                            )}
                          </Box>

                          {/* 實際內容 */}
                          <Box
                            sx={{
                              color: item.type === 'same' ? 'text.primary' : style.color,
                              fontWeight: item.type === 'same' ? 400 : 600,
                              wordBreak: 'break-all',
                            }}
                          >
                            {item.text}
                          </Box>
                        </Box>
                      );
                    })
                  )}
                </Box>
              )}

              {/* 檢視模式 2：差異分類卡片 (Grouped Differences) */}
              {viewMode === 'grouped' && (
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2.5 }}>
                  {/* 缺少的項目清單 (第一段特有) */}
                  <Box
                    sx={{
                      p: 2,
                      borderRadius: '8px',
                      border: '1px solid',
                      borderColor: getColorStyles('missing').border,
                      backgroundColor: getColorStyles('missing').bg,
                    }}
                  >
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        mb: 1.5,
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Minus size={16} color={getColorStyles('missing').color} strokeWidth={3} />
                        <Typography sx={{ fontWeight: 700, color: getColorStyles('missing').color }}>
                          第一段有（少了 {diffResult.missingCount} 個）
                        </Typography>
                      </Box>
                      {diffResult.missingCount > 0 && (
                        <ButtonBase
                          onClick={() => copyToClipboard(diffResult.missing.join('\n'), '缺少的清單')}
                          sx={{ fontSize: '11px', color: getColorStyles('missing').color }}
                        >
                          全部複製
                        </ButtonBase>
                      )}
                    </Box>

                    {diffResult.missingCount === 0 ? (
                      <Typography sx={{ fontSize: '12px', color: 'text.secondary', py: 2 }}>
                        無任何缺少項目
                      </Typography>
                    ) : (
                      <Box
                        sx={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 0.75,
                          maxHeight: 400,
                          overflowY: 'auto',
                        }}
                      >
                        {diffResult.missing.map((item, idx) => (
                          <Box
                            key={`missing-${idx}`}
                            sx={{
                              p: 1,
                              borderRadius: '6px',
                              backgroundColor: 'background.paper',
                              border: '1px solid',
                              borderColor: 'divider',
                              fontSize: '12px',
                              fontFamily: 'monospace',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                            }}
                          >
                            <Box sx={{ color: getColorStyles('missing').color, fontWeight: 600 }}>
                              - {item}
                            </Box>
                            <ButtonBase
                              onClick={() => copyToClipboard(item, item)}
                              sx={{
                                fontSize: '10px',
                                color: 'text.secondary',
                                px: 0.5,
                                py: 0.2,
                                borderRadius: '3px',
                                '&:hover': { color: 'text.primary' },
                              }}
                            >
                              複製
                            </ButtonBase>
                          </Box>
                        ))}
                      </Box>
                    )}
                  </Box>

                  {/* 多出的項目清單 (第二段特有) */}
                  <Box
                    sx={{
                      p: 2,
                      borderRadius: '8px',
                      border: '1px solid',
                      borderColor: getColorStyles('extra').border,
                      backgroundColor: getColorStyles('extra').bg,
                    }}
                  >
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        mb: 1.5,
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Plus size={16} color={getColorStyles('extra').color} strokeWidth={3} />
                        <Typography sx={{ fontWeight: 700, color: getColorStyles('extra').color }}>
                          第二段有（多了 {diffResult.extraCount} 個）
                        </Typography>
                      </Box>
                      {diffResult.extraCount > 0 && (
                        <ButtonBase
                          onClick={() => copyToClipboard(diffResult.extra.join('\n'), '多出的清單')}
                          sx={{ fontSize: '11px', color: getColorStyles('extra').color }}
                        >
                          全部複製
                        </ButtonBase>
                      )}
                    </Box>

                    {diffResult.extraCount === 0 ? (
                      <Typography sx={{ fontSize: '12px', color: 'text.secondary', py: 2 }}>
                        無任何多出項目
                      </Typography>
                    ) : (
                      <Box
                        sx={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 0.75,
                          maxHeight: 400,
                          overflowY: 'auto',
                        }}
                      >
                        {diffResult.extra.map((item, idx) => (
                          <Box
                            key={`extra-${idx}`}
                            sx={{
                              p: 1,
                              borderRadius: '6px',
                              backgroundColor: 'background.paper',
                              border: '1px solid',
                              borderColor: 'divider',
                              fontSize: '12px',
                              fontFamily: 'monospace',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                            }}
                          >
                            <Box sx={{ color: getColorStyles('extra').color, fontWeight: 600 }}>
                              + {item}
                            </Box>
                            <ButtonBase
                              onClick={() => copyToClipboard(item, item)}
                              sx={{
                                fontSize: '10px',
                                color: 'text.secondary',
                                px: 0.5,
                                py: 0.2,
                                borderRadius: '3px',
                                '&:hover': { color: 'text.primary' },
                              }}
                            >
                              複製
                            </ButtonBase>
                          </Box>
                        ))}
                      </Box>
                    )}
                  </Box>
                </Box>
              )}

              {/* 檢視模式 3：雙欄對照 (Side-by-Side) */}
              {viewMode === 'sideBySide' && (
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2 }}>
                  {/* 左：第一段 */}
                  <Box
                    sx={{
                      border: '1px solid',
                      borderColor: 'divider',
                      borderRadius: '8px',
                      overflow: 'hidden',
                    }}
                  >
                    <Box
                      sx={{
                        p: 1.25,
                        backgroundColor: 'action.hover',
                        borderBottom: '1px solid',
                        borderColor: 'divider',
                        fontWeight: 600,
                        fontSize: '12px',
                      }}
                    >
                      第一段所有項目 ({diffResult.totalText1})
                    </Box>
                    <Box
                      sx={{
                        p: 1,
                        maxHeight: 450,
                        overflowY: 'auto',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 0.5,
                        fontFamily: 'monospace',
                        fontSize: '12px',
                      }}
                    >
                      {diffResult.rawItems1.map((item, idx) => {
                        const isMissing = diffResult.missing.includes(item);
                        return (
                          <Box
                            key={`sbs-t1-${idx}`}
                            sx={{
                              p: 0.75,
                              borderRadius: '4px',
                              backgroundColor: isMissing
                                ? getColorStyles('missing').bg
                                : 'transparent',
                              color: isMissing
                                ? getColorStyles('missing').color
                                : 'text.primary',
                              fontWeight: isMissing ? 600 : 400,
                              borderLeft: isMissing
                                ? `3px solid ${getColorStyles('missing').border}`
                                : '3px solid transparent',
                            }}
                          >
                            {isMissing ? `[-] ${item} (第二段缺少)` : item}
                          </Box>
                        );
                      })}
                    </Box>
                  </Box>

                  {/* 右：第二段 */}
                  <Box
                    sx={{
                      border: '1px solid',
                      borderColor: 'divider',
                      borderRadius: '8px',
                      overflow: 'hidden',
                    }}
                  >
                    <Box
                      sx={{
                        p: 1.25,
                        backgroundColor: 'action.hover',
                        borderBottom: '1px solid',
                        borderColor: 'divider',
                        fontWeight: 600,
                        fontSize: '12px',
                      }}
                    >
                      第二段所有項目 ({diffResult.totalText2})
                    </Box>
                    <Box
                      sx={{
                        p: 1,
                        maxHeight: 450,
                        overflowY: 'auto',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 0.5,
                        fontFamily: 'monospace',
                        fontSize: '12px',
                      }}
                    >
                      {diffResult.rawItems2.map((item, idx) => {
                        const isExtra = diffResult.extra.includes(item);
                        return (
                          <Box
                            key={`sbs-t2-${idx}`}
                            sx={{
                              p: 0.75,
                              borderRadius: '4px',
                              backgroundColor: isExtra
                                ? getColorStyles('extra').bg
                                : 'transparent',
                              color: isExtra
                                ? getColorStyles('extra').color
                                : 'text.primary',
                              fontWeight: isExtra ? 600 : 400,
                              borderLeft: isExtra
                                ? `3px solid ${getColorStyles('extra').border}`
                                : '3px solid transparent',
                            }}
                          >
                            {isExtra ? `[+] ${item} (多了)` : item}
                          </Box>
                        );
                      })}
                    </Box>
                  </Box>
                </Box>
              )}

              {/* 檢視模式 4：純文字 Git Diff 格式報表 */}
              {viewMode === 'raw' && (
                <Box sx={{ position: 'relative' }}>
                  <ButtonBase
                    onClick={() =>
                      copyToClipboard(
                        diffResult.unified.map((u) => `${u.prefix} ${u.text}`).join('\n'),
                        'Git Diff 格式文字'
                      )
                    }
                    sx={{
                      position: 'absolute',
                      top: 10,
                      right: 10,
                      px: 1.25,
                      py: 0.5,
                      borderRadius: '4px',
                      backgroundColor: 'rgba(255,255,255,0.1)',
                      color: '#FFF',
                      fontSize: '11px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 0.5,
                      zIndex: 1,
                      '&:hover': { backgroundColor: 'rgba(255,255,255,0.2)' },
                    }}
                  >
                    <Copy size={12} />
                    複製全部代碼
                  </ButtonBase>
                  <Box
                    component="pre"
                    sx={{
                      m: 0,
                      p: 2,
                      borderRadius: '8px',
                      backgroundColor: '#0F172A',
                      color: '#F8FAFC',
                      fontFamily: `'JetBrains Mono', Consolas, monospace`,
                      fontSize: '12px',
                      lineHeight: 1.6,
                      maxHeight: 500,
                      overflowY: 'auto',
                    }}
                  >
                    {diffResult.unified.map((u) => `${u.prefix} ${u.text}`).join('\n')}
                  </Box>
                </Box>
              )}
            </PanelBody>
          </Panel>
        </Box>
      ) : (
        <Panel>
          <PanelBody sx={{ p: 6 }}>
            <EmptyState
              icon={<GitCompare size={36} />}
              title="尚未輸入比對內容"
              description="請在上方兩欄分別輸入或貼上要比對的文字內容，系統將即時分析資訊差異並以第二段為主體標註。"
              action={
                <ButtonBase
                  onClick={() => handleLoadPreset('diffSample')}
                  sx={{
                    px: 2,
                    py: 1,
                    borderRadius: '6px',
                    backgroundColor: 'primary.main',
                    color: 'primary.contrastText',
                    fontSize: '12.5px',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1,
                  }}
                >
                  <Sparkles size={14} />
                  載入測試範例 (少2個/多7個)
                </ButtonBase>
              }
            />
          </PanelBody>
        </Panel>
      )}
    </Box>
  );
}

export default TextDiff;
