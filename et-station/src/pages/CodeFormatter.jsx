import React, { useState, useMemo, useCallback } from 'react';
import {
  Box,
  Typography,
  ButtonBase,
  Chip,
  Tooltip,
} from '@mui/material';
import {
  AlignLeft,
  Copy,
  Download,
  Trash2,
  Play,
  Sparkles,
  ShieldCheck,
  Check,
  RotateCcw,
  AlertCircle,
  Wand2,
  WrapText,
  Minimize2,
  Clipboard,
  FileCode,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  PageHeader,
  Panel,
  PanelHead,
  PanelBody,
  KpiCard,
  SegControl,
  Alert,
} from '../components/primitives';
import {
  formatJson,
  minifyJson,
  formatSql,
  minifySql,
  extractLogSql,
  formatJs,
  minifyJs,
  formatCss,
  minifyCss,
} from '../utils/codeFormatters';

/**
 * 各語言預設範例資料 (用於快速體驗與測試)
 */
const SAMPLE_CODES = {
  json: JSON.stringify(
    {
      appName: 'ET Station',
      version: '1.2.2',
      features: ['FilesList', 'FileTools', 'GitLabDiff', 'TextDiff', 'CodeFormatter'],
      security: {
        isOffline: true,
        networkBlocked: true,
        dataUpload: false,
        encryption: 'Local Memory Only',
      },
      stats: {
        totalTools: 9,
        supportedLanguages: ['JSON', 'SQL', 'JavaScript', 'CSS'],
      },
    },
    null,
    0
  ),
  sql: [
    '==>  Preparing: SELECT u.user_id, u.user_name, u.email, d.dept_name, COUNT(o.order_id) AS total_orders, SUM(o.amount) AS total_amount FROM sys_user u INNER JOIN sys_dept d ON u.dept_id = d.dept_id LEFT JOIN biz_order o ON u.user_id = o.user_id AND o.status = ? WHERE u.status = ? AND u.del_flag = ? AND d.dept_id IN (SELECT dept_id FROM sys_dept WHERE parent_id = ?) GROUP BY u.user_id, u.user_name, u.email, d.dept_name HAVING COUNT(o.order_id) > ? ORDER BY total_amount DESC LIMIT 50;',
    "==> Parameters: 'COMPLETED'(String), 'ACTIVE'(String), '0'(String), 100(Integer), 5(Integer)",
  ].join('\n'),
  javascript:
    'async function fetchUserProfile(userId,options={}){const{includeOrders=true,timeout=5000}=options;try{const response=await apiClient.get(`/users/${userId}`,{timeout});const user=response.data;if(includeOrders){const orders=await apiClient.get(`/users/${userId}/orders`);return{...user,orders};}return user;}catch(error){logger.error(`Failed to fetch user ${userId}:`,error);throw new Error("UserFetchFailed");}}',
  css:
    '.card-container{display:flex;flex-direction:column;gap:16px;padding:24px;background:#ffffff;border-radius:8px;box-shadow:0 4px 12px rgba(0,0,0,0.08);transition:all 0.3s ease;}.card-container:hover{transform:translateY(-2px);box-shadow:0 6px 16px rgba(0,0,0,0.12);}@media (max-width:768px){.card-container{padding:16px;gap:12px;}}',
};

const LANGUAGE_OPTIONS = [
  { value: 'json', label: 'JSON' },
  { value: 'sql', label: 'SQL (支援日誌)' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'css', label: 'CSS' },
];

const INDENT_OPTIONS = [
  { value: 2, label: '2 空格' },
  { value: 4, label: '4 空格' },
  { value: '\t', label: 'Tab' },
];

const SQL_CASE_OPTIONS = [
  { value: 'upper', label: '大寫' },
  { value: 'lower', label: '小寫' },
  { value: 'preserve', label: '保留' },
];

function CodeFormatter() {
  const { addNotification } = useApp();

  // 狀態管理
  const [language, setLanguage] = useState('json');
  const [inputCode, setInputCode] = useState('');
  const [outputCode, setOutputCode] = useState('');
  const [indent, setIndent] = useState(2);
  const [wordWrap, setWordWrap] = useState(true);
  const [copied, setCopied] = useState(false);

  // SQL 專屬設定
  const [sqlKeywordCase, setSqlKeywordCase] = useState('upper');
  const [sqlCommaPosition, setSqlCommaPosition] = useState('after');
  const [sqlBindParams, setSqlBindParams] = useState(true);

  // JSON 專屬設定
  const [jsonSortKeys, setJsonSortKeys] = useState(false);
  const [jsonLenient, setJsonLenient] = useState(true);

  // 狀態回饋
  const [errorMessage, setErrorMessage] = useState(null);
  const [warningMessage, setWarningMessage] = useState(null);
  const [usedLenient, setUsedLenient] = useState(false);
  const [isFormatting, setIsFormatting] = useState(false);

  // 統計數據
  const inputStats = useMemo(() => {
    if (!inputCode) {
      return { lines: 0, chars: 0 };
    }
    return {
      lines: inputCode.split(/\r?\n/).length,
      chars: inputCode.length,
    };
  }, [inputCode]);

  const outputStats = useMemo(() => {
    if (!outputCode) {
      return { lines: 0, chars: 0, sizeKb: '0.00' };
    }
    return {
      lines: outputCode.split(/\r?\n/).length,
      chars: outputCode.length,
      sizeKb: (new Blob([outputCode]).size / 1024).toFixed(2),
    };
  }, [outputCode]);

  // 行號字串產生
  const inputLineNumbers = useMemo(() => {
    const count = Math.max(1, inputStats.lines);
    return Array.from({ length: count }, (_, i) => i + 1).join('\n');
  }, [inputStats.lines]);

  const outputLineNumbers = useMemo(() => {
    const count = Math.max(1, outputStats.lines);
    return Array.from({ length: count }, (_, i) => i + 1).join('\n');
  }, [outputStats.lines]);

  // 執行格式化排版
  const executeFormat = useCallback(
    async (codeToFormat = inputCode) => {
      const code = codeToFormat.trim();
      if (!code) {
        setOutputCode('');
        setErrorMessage(null);
        setWarningMessage(null);
        setUsedLenient(false);
        return;
      }

      setIsFormatting(true);
      setErrorMessage(null);
      setWarningMessage(null);
      setUsedLenient(false);

      try {
        if (language === 'json') {
          const res = formatJson(code, {
            indent,
            sortKeys: jsonSortKeys,
            lenient: jsonLenient,
          });
          if (res.success) {
            setOutputCode(res.result);
            if (res.usedLenient) {
              setUsedLenient(true);
              setWarningMessage('已自動修復單引號、末尾逗號或鍵名語法為標準 JSON');
            }
          } else {
            setErrorMessage(`JSON 語法錯誤：${res.error}`);
          }
        } else if (language === 'sql') {
          const res = formatSql(code, {
            indent,
            keywordCase: sqlKeywordCase,
            commaPosition: sqlCommaPosition,
          });
          if (res.success) {
            setOutputCode(res.result);
          } else {
            setErrorMessage(`SQL 排版錯誤：${res.error}`);
          }
        } else if (language === 'javascript') {
          const res = await formatJs(code, { indent });
          if (res.success) {
            setOutputCode(res.result);
            if (res.warning) {
              setWarningMessage(res.warning);
            }
          } else {
            setErrorMessage(`JavaScript 解析錯誤：${res.error}`);
          }
        } else if (language === 'css') {
          const res = await formatCss(code, { indent });
          if (res.success) {
            setOutputCode(res.result);
            if (res.warning) {
              setWarningMessage(res.warning);
            }
          } else {
            setErrorMessage(`CSS 解析錯誤：${res.error}`);
          }
        }
      } catch (err) {
        setErrorMessage(`格式化發生例外：${err.message}`);
      } finally {
        setIsFormatting(false);
      }
    },
    [
      inputCode,
      language,
      indent,
      jsonSortKeys,
      jsonLenient,
      sqlKeywordCase,
      sqlCommaPosition,
    ]
  );

  // 單行壓縮處理
  const handleMinify = useCallback(() => {
    const code = inputCode.trim();
    if (!code) {
      addNotification({ type: 'warning', message: '請先輸入欲壓縮的程式碼' });
      return;
    }

    setErrorMessage(null);
    setWarningMessage(null);
    setUsedLenient(false);

    let res;
    if (language === 'json') {
      res = minifyJson(code);
    } else if (language === 'sql') {
      res = minifySql(code);
    } else if (language === 'javascript') {
      res = minifyJs(code);
    } else if (language === 'css') {
      res = minifyCss(code);
    }

    if (res && res.success) {
      setOutputCode(res.result);
      addNotification({ type: 'success', message: '已完成單行壓縮' });
    } else {
      setErrorMessage(`壓縮失敗：${res ? res.error : '未知錯誤'}`);
    }
  }, [inputCode, language, addNotification]);

  // 日誌 SQL 智慧萃取
  const handleExtractLogSql = useCallback(() => {
    if (!inputCode.trim()) {
      addNotification({ type: 'warning', message: '請先貼上日誌內容' });
      return;
    }

    const extracted = extractLogSql(inputCode, sqlBindParams);
    if (!extracted) {
      addNotification({
        type: 'warning',
        message: '未從文字中辨識出 SQL 語句或日誌前綴',
      });
      return;
    }

    setInputCode(extracted);
    addNotification({
      type: 'success',
      message: '已成功萃取 SQL 語句' + (sqlBindParams ? ' 並自動填入參數' : ''),
    });
    // 自動直接排版萃取出來的 SQL
    executeFormat(extracted);
  }, [inputCode, sqlBindParams, executeFormat, addNotification]);

  // 載入範例
  const handleLoadSample = useCallback(() => {
    const sample = SAMPLE_CODES[language];
    if (sample) {
      setInputCode(sample);
      setErrorMessage(null);
      setWarningMessage(null);
      addNotification({
        type: 'info',
        message: `已載入 ${language.toUpperCase()} 測試範例`,
      });
      executeFormat(sample);
    }
  }, [language, executeFormat, addNotification]);

  // 清空
  const handleClear = useCallback(() => {
    setInputCode('');
    setOutputCode('');
    setErrorMessage(null);
    setWarningMessage(null);
    setUsedLenient(false);
  }, []);

  // 複製結果至剪貼簿
  const handleCopy = useCallback(async () => {
    if (!outputCode) {
      addNotification({ type: 'warning', message: '尚無格式化結果可複製' });
      return;
    }
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(outputCode);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
        addNotification({ type: 'success', message: '已複製排版結果至剪貼簿' });
      }
    } catch {
      addNotification({ type: 'error', message: '複製失敗，請手動複製' });
    }
  }, [outputCode, addNotification]);

  // 貼上剪貼簿內容至輸入框
  const handlePaste = useCallback(async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        const text = await navigator.clipboard.readText();
        if (text) {
          setInputCode(text);
          addNotification({ type: 'info', message: '已貼上剪貼簿內容' });
          executeFormat(text);
        } else {
          addNotification({ type: 'warning', message: '剪貼簿中無文字內容' });
        }
      }
    } catch {
      addNotification({ type: 'warning', message: '無法直接讀取剪貼簿，請使用 Ctrl+V 貼上' });
    }
  }, [executeFormat, addNotification]);

  // 匯出排版後檔案
  const handleDownload = useCallback(() => {
    if (!outputCode) {
      addNotification({ type: 'warning', message: '尚無結果可匯出' });
      return;
    }

    const extensions = {
      json: 'json',
      sql: 'sql',
      javascript: 'js',
      css: 'css',
    };
    const mimeTypes = {
      json: 'application/json',
      sql: 'application/sql',
      javascript: 'application/javascript',
      css: 'text/css',
    };

    const ext = extensions[language] || 'txt';
    const mime = mimeTypes[language] || 'text/plain';

    const blob = new Blob([outputCode], { type: `${mime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `formatted-${language}-${Date.now()}.${ext}`;
    link.click();
    URL.revokeObjectURL(url);
    addNotification({ type: 'success', message: `已匯出 formatted-${language}.${ext}` });
  }, [outputCode, language, addNotification]);

  // 將結果反向套用到輸入框
  const handleSwap = useCallback(() => {
    if (!outputCode) {
      return;
    }
    setInputCode(outputCode);
    addNotification({ type: 'info', message: '已將排版結果置入輸入框' });
  }, [outputCode, addNotification]);

  // 當切換語言時若有範例可自動更新
  const handleLanguageChange = (newLang) => {
    setLanguage(newLang);
    setErrorMessage(null);
    setWarningMessage(null);
    setUsedLenient(false);
  };

  return (
    <Box sx={{ p: { xs: 2, md: 3 }, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      {/* 頁面標題 */}
      <PageHeader
        title="程式碼排版工具"
        subtitle="100% 本地端純離線運算，支援 JSON、SQL (日誌萃取)、JavaScript、CSS，資料零上傳、保障資安與機密"
        actions={
          <Chip
            icon={<ShieldCheck size={14} color="#10B981" />}
            label="本地純離線模式 (零資料上傳)"
            size="small"
            sx={{
              backgroundColor: (t) =>
                t.palette.mode === 'light' ? 'rgba(16,185,129,0.1)' : 'rgba(16,185,129,0.15)',
              color: '#10B981',
              fontWeight: 600,
              border: '1px solid rgba(16,185,129,0.3)',
            }}
          />
        }
      />

      {/* 資安宣告橫幅 */}
      <Alert
        severity="info"
        icon={<ShieldCheck size={18} />}
        title="資安與隱私保證"
      >
        本工具所有代碼排版、語法修復與 SQL
        日誌解析皆在您的電腦本機瀏覽器環境完成，完全不發送任何網路請求，亦絕不傳送至外部伺服器或
        AI 模型，請放心輸入資料庫查詢、日誌紀錄與機密設定。
      </Alert>

      {/* KPI 統計卡片 */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
          gap: 1.5,
        }}
      >
        <KpiCard
          label="排版語言"
          value={language.toUpperCase()}
          icon={<FileCode size={20} />}
        />
        <KpiCard
          label="原始規模"
          value={`${inputStats.lines} 行`}
          icon={<AlignLeft size={20} />}
        />
        <KpiCard
          label="排版結果"
          value={`${outputStats.lines} 行`}
          icon={<Check size={20} />}
        />
        <KpiCard
          label="資安狀態"
          value="100% 離線"
          icon={<ShieldCheck size={20} />}
        />
      </Box>

      {/* 控制工具列 */}
      <Panel>
        <PanelBody sx={{ p: 2 }}>
          <Box
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 2,
            }}
          >
            {/* 語言選擇與縮排 */}
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Typography variant="body2" sx={{ fontWeight: 600, color: 'text.secondary' }}>
                  語言：
                </Typography>
                <SegControl
                  value={language}
                  onChange={handleLanguageChange}
                  options={LANGUAGE_OPTIONS}
                  size="small"
                />
              </Box>

              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Typography variant="body2" sx={{ fontWeight: 600, color: 'text.secondary' }}>
                  縮排：
                </Typography>
                <SegControl
                  value={indent}
                  onChange={(val) => setIndent(val)}
                  options={INDENT_OPTIONS}
                  size="small"
                />
              </Box>
            </Box>

            {/* 語言專屬快捷設定 */}
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5 }}>
              {language === 'sql' && (
                <>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Typography variant="body2" sx={{ fontSize: '12px', color: 'text.secondary' }}>
                      關鍵字：
                    </Typography>
                    <SegControl
                      value={sqlKeywordCase}
                      onChange={(v) => setSqlKeywordCase(v)}
                      options={SQL_CASE_OPTIONS}
                      size="small"
                    />
                  </Box>

                  <ButtonBase
                    onClick={() =>
                      setSqlCommaPosition(sqlCommaPosition === 'after' ? 'before' : 'after')
                    }
                    sx={{
                      px: 1.25,
                      py: 0.5,
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontWeight: 600,
                      border: '1px solid',
                      borderColor: 'divider',
                      backgroundColor: (t) =>
                        t.palette.mode === 'light' ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.05)',
                      color: 'text.secondary',
                      '&:hover': { color: 'text.primary', borderColor: 'text.secondary' },
                    }}
                  >
                    {sqlCommaPosition === 'after' ? '逗號後置' : '逗號前置'}
                  </ButtonBase>

                  <ButtonBase
                    onClick={() => setSqlBindParams(!sqlBindParams)}
                    sx={{
                      px: 1.25,
                      py: 0.5,
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontWeight: 600,
                      border: '1px solid',
                      borderColor: sqlBindParams ? 'info.main' : 'divider',
                      backgroundColor: sqlBindParams
                        ? (t) =>
                            t.palette.mode === 'light'
                              ? 'rgba(14,165,233,0.1)'
                              : 'rgba(14,165,233,0.2)'
                        : 'transparent',
                      color: sqlBindParams ? 'info.main' : 'text.secondary',
                      '&:hover': { borderColor: 'info.main', color: 'info.main' },
                    }}
                  >
                    代入日誌參數 {sqlBindParams ? '✓' : ''}
                  </ButtonBase>

                  <Tooltip title="一鍵清除日誌前綴（如 Hibernate/Spring 時間戳），並自動將 MyBatis 參數代入問號">
                    <ButtonBase
                      onClick={handleExtractLogSql}
                      sx={{
                        px: 1.5,
                        py: 0.6,
                        borderRadius: '6px',
                        fontSize: '12px',
                        fontWeight: 600,
                        backgroundColor: (t) =>
                          t.palette.mode === 'light'
                            ? 'rgba(14,165,233,0.1)'
                            : 'rgba(14,165,233,0.2)',
                        color: 'info.main',
                        border: '1px solid',
                        borderColor: 'info.main',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 0.75,
                        '&:hover': {
                          backgroundColor: 'info.main',
                          color: '#ffffff',
                        },
                      }}
                    >
                      <Wand2 size={14} />
                      萃取日誌 SQL
                    </ButtonBase>
                  </Tooltip>
                </>
              )}

              {language === 'json' && (
                <>
                  <ButtonBase
                    onClick={() => setJsonSortKeys(!jsonSortKeys)}
                    sx={{
                      px: 1.25,
                      py: 0.5,
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontWeight: 600,
                      border: '1px solid',
                      borderColor: jsonSortKeys ? 'primary.main' : 'divider',
                      backgroundColor: jsonSortKeys
                        ? (t) =>
                            t.palette.mode === 'light'
                              ? 'rgba(28,200,230,0.1)'
                              : 'rgba(28,200,230,0.2)'
                        : 'transparent',
                      color: jsonSortKeys ? 'primary.main' : 'text.secondary',
                      '&:hover': { borderColor: 'primary.main', color: 'primary.main' },
                    }}
                  >
                    排序鍵名 (A-Z) {jsonSortKeys ? '✓' : ''}
                  </ButtonBase>

                  <ButtonBase
                    onClick={() => setJsonLenient(!jsonLenient)}
                    sx={{
                      px: 1.25,
                      py: 0.5,
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontWeight: 600,
                      border: '1px solid',
                      borderColor: jsonLenient ? 'success.main' : 'divider',
                      backgroundColor: jsonLenient
                        ? (t) =>
                            t.palette.mode === 'light'
                              ? 'rgba(16,185,129,0.1)'
                              : 'rgba(16,185,129,0.2)'
                        : 'transparent',
                      color: jsonLenient ? 'success.main' : 'text.secondary',
                      '&:hover': { borderColor: 'success.main', color: 'success.main' },
                    }}
                  >
                    容錯修復 (單引號/尾逗號) {jsonLenient ? '✓' : ''}
                  </ButtonBase>
                </>
              )}

              {/* 自動換行開關 */}
              <Tooltip title={wordWrap ? '關閉自動換行' : '開啟自動換行'}>
                <ButtonBase
                  onClick={() => setWordWrap(!wordWrap)}
                  sx={{
                    px: 1,
                    py: 0.5,
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: wordWrap ? 'primary.main' : 'text.secondary',
                    border: '1px solid',
                    borderColor: wordWrap ? 'primary.main' : 'divider',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 0.5,
                  }}
                >
                  <WrapText size={14} />
                  換行
                </ButtonBase>
              </Tooltip>
            </Box>
          </Box>
        </PanelBody>
      </Panel>

      {/* 主要操作動作列 */}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5 }}>
        {/* 格式化排版 (主按鈕) */}
        <ButtonBase
          onClick={() => executeFormat()}
          disabled={isFormatting}
          sx={{
            px: 2.5,
            py: 1,
            borderRadius: '8px',
            fontSize: '14px',
            fontWeight: 700,
            backgroundColor: 'primary.main',
            color: '#ffffff',
            boxShadow: '0 2px 8px rgba(28,200,230,0.3)',
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            transition: 'all 150ms ease-in-out',
            '&:hover': {
              backgroundColor: 'primary.dark',
              transform: 'translateY(-1px)',
              boxShadow: '0 4px 12px rgba(28,200,230,0.4)',
            },
            '&:disabled': {
              opacity: 0.6,
              cursor: 'not-allowed',
            },
          }}
        >
          <Play size={16} />
          格式化排版
        </ButtonBase>

        {/* 單行壓縮 */}
        <ButtonBase
          onClick={handleMinify}
          sx={{
            px: 2,
            py: 1,
            borderRadius: '8px',
            fontSize: '13px',
            fontWeight: 600,
            border: '1px solid',
            borderColor: 'divider',
            backgroundColor: (t) =>
              t.palette.mode === 'light' ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.05)',
            color: 'text.primary',
            display: 'flex',
            alignItems: 'center',
            gap: 0.75,
            '&:hover': {
              borderColor: 'primary.main',
              color: 'primary.main',
            },
          }}
        >
          <Minimize2 size={15} />
          單行壓縮
        </ButtonBase>

        {/* 複製結果 */}
        <ButtonBase
          onClick={handleCopy}
          disabled={!outputCode}
          sx={{
            px: 2,
            py: 1,
            borderRadius: '8px',
            fontSize: '13px',
            fontWeight: 600,
            border: '1px solid',
            borderColor: copied ? 'success.main' : 'divider',
            backgroundColor: copied
              ? 'rgba(16,185,129,0.1)'
              : (t) => (t.palette.mode === 'light' ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.05)'),
            color: copied ? 'success.main' : 'text.primary',
            display: 'flex',
            alignItems: 'center',
            gap: 0.75,
            '&:hover': {
              borderColor: 'primary.main',
              color: 'primary.main',
            },
            '&:disabled': { opacity: 0.5, cursor: 'not-allowed' },
          }}
        >
          {copied ? <Check size={15} /> : <Copy size={15} />}
          {copied ? '已複製！' : '複製結果'}
        </ButtonBase>

        {/* 匯出檔案 */}
        <ButtonBase
          onClick={handleDownload}
          disabled={!outputCode}
          sx={{
            px: 2,
            py: 1,
            borderRadius: '8px',
            fontSize: '13px',
            fontWeight: 600,
            border: '1px solid',
            borderColor: 'divider',
            backgroundColor: (t) =>
              t.palette.mode === 'light' ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.05)',
            color: 'text.primary',
            display: 'flex',
            alignItems: 'center',
            gap: 0.75,
            '&:hover': {
              borderColor: 'primary.main',
              color: 'primary.main',
            },
            '&:disabled': { opacity: 0.5, cursor: 'not-allowed' },
          }}
        >
          <Download size={15} />
          匯出檔案
        </ButtonBase>

        {/* 結果套用至輸入 */}
        {outputCode && (
          <Tooltip title="將右側排版後的內容送回左側輸入框，方便再次編輯或微調">
            <ButtonBase
              onClick={handleSwap}
              sx={{
                px: 1.5,
                py: 1,
                borderRadius: '8px',
                fontSize: '13px',
                fontWeight: 600,
                border: '1px solid',
                borderColor: 'divider',
                color: 'text.secondary',
                display: 'flex',
                alignItems: 'center',
                gap: 0.75,
                '&:hover': { color: 'text.primary' },
              }}
            >
              <RotateCcw size={15} />
              套用至輸入框
            </ButtonBase>
          </Tooltip>
        )}

        <Box sx={{ flex: 1 }} />

        {/* 載入範例與清空 */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <ButtonBase
            onClick={handleLoadSample}
            sx={{
              px: 1.5,
              py: 0.8,
              borderRadius: '6px',
              fontSize: '12px',
              fontWeight: 600,
              color: 'text.secondary',
              display: 'flex',
              alignItems: 'center',
              gap: 0.5,
              '&:hover': { color: 'primary.main' },
            }}
          >
            <Sparkles size={14} />
            載入範例
          </ButtonBase>

          <ButtonBase
            onClick={handlePaste}
            sx={{
              px: 1.5,
              py: 0.8,
              borderRadius: '6px',
              fontSize: '12px',
              fontWeight: 600,
              color: 'text.secondary',
              display: 'flex',
              alignItems: 'center',
              gap: 0.5,
              '&:hover': { color: 'primary.main' },
            }}
          >
            <Clipboard size={14} />
            貼上內容
          </ButtonBase>

          <ButtonBase
            onClick={handleClear}
            sx={{
              px: 1.5,
              py: 0.8,
              borderRadius: '6px',
              fontSize: '12px',
              fontWeight: 600,
              color: 'text.secondary',
              display: 'flex',
              alignItems: 'center',
              gap: 0.5,
              '&:hover': { color: 'error.main' },
            }}
          >
            <Trash2 size={14} />
            清空全部
          </ButtonBase>
        </Box>
      </Box>

      {/* 雙欄編輯區 (原始碼 vs 排版結果) */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' },
          gap: 2,
          minHeight: '520px',
        }}
      >
        {/* 左側：原始輸入 */}
        <Panel sx={{ display: 'flex', flexDirection: 'column' }}>
          <PanelHead
            title="原始內容 (輸入)"
            subtitle={`共 ${inputStats.lines} 行、${inputStats.chars} 字元`}
            actions={
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <ButtonBase
                  onClick={() => setInputCode('')}
                  disabled={!inputCode}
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
          <PanelBody
            sx={{
              p: 0,
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              backgroundColor: (t) =>
                t.palette.mode === 'light' ? '#FAFAFA' : 'rgba(0,0,0,0.25)',
              position: 'relative',
            }}
          >
            <Box
              sx={{
                flex: 1,
                display: 'flex',
                minHeight: '480px',
                borderTop: '1px solid',
                borderColor: 'divider',
              }}
            >
              {/* 行號欄 */}
              <Box
                component="pre"
                sx={{
                  width: '46px',
                  m: 0,
                  py: 1.5,
                  px: 1,
                  textAlign: 'right',
                  fontFamily: `'JetBrains Mono', Consolas, monospace`,
                  fontSize: '12px',
                  lineHeight: '20px',
                  color: 'text.secondary',
                  opacity: 0.45,
                  userSelect: 'none',
                  borderRight: '1px solid',
                  borderColor: 'divider',
                  backgroundColor: (t) =>
                    t.palette.mode === 'light' ? 'rgba(0,0,0,0.02)' : 'rgba(255,255,255,0.02)',
                  overflow: 'hidden',
                }}
              >
                {inputLineNumbers}
              </Box>

              {/* 編輯輸入區 */}
              <Box
                component="textarea"
                value={inputCode}
                onChange={(e) => {
                  setInputCode(e.target.value);
                  if (errorMessage) {
                    setErrorMessage(null);
                  }
                }}
                placeholder={`在此貼上欲排版的 ${language.toUpperCase()} 程式碼、壓縮字串或 log 訊息...`}
                spellCheck={false}
                sx={{
                  flex: 1,
                  m: 0,
                  p: 1.5,
                  fontFamily: `'JetBrains Mono', Consolas, monospace`,
                  fontSize: '12px',
                  lineHeight: '20px',
                  border: 'none',
                  outline: 'none',
                  backgroundColor: 'transparent',
                  color: 'text.primary',
                  resize: 'none',
                  whiteSpace: wordWrap ? 'pre-wrap' : 'pre',
                  overflowX: wordWrap ? 'hidden' : 'auto',
                  overflowY: 'auto',
                  boxSizing: 'border-box',
                }}
              />
            </Box>
          </PanelBody>
        </Panel>

        {/* 右側：排版結果 */}
        <Panel sx={{ display: 'flex', flexDirection: 'column' }}>
          <PanelHead
            title="排版美化結果 (輸出)"
            subtitle={`共 ${outputStats.lines} 行、${outputStats.chars} 字元 (${outputStats.sizeKb} KB)`}
            actions={
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                {usedLenient && (
                  <Chip
                    label="容錯修復模式"
                    size="small"
                    sx={{
                      height: '20px',
                      fontSize: '10px',
                      backgroundColor: 'rgba(16,185,129,0.15)',
                      color: '#10B981',
                      fontWeight: 600,
                    }}
                  />
                )}
                <ButtonBase
                  onClick={handleCopy}
                  disabled={!outputCode}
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
              </Box>
            }
          />
          <PanelBody
            sx={{
              p: 0,
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              backgroundColor: (t) =>
                t.palette.mode === 'light' ? '#FAFAFA' : 'rgba(0,0,0,0.25)',
              position: 'relative',
            }}
          >
            {/* 錯誤或警告訊息橫幅 */}
            {errorMessage && (
              <Box
                sx={{
                  p: 1.25,
                  backgroundColor: 'rgba(239,68,68,0.1)',
                  borderBottom: '1px solid rgba(239,68,68,0.3)',
                  color: 'error.main',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1,
                  fontSize: '12px',
                  fontWeight: 600,
                }}
              >
                <AlertCircle size={16} />
                <Typography variant="caption" sx={{ color: 'error.main', fontWeight: 600 }}>
                  {errorMessage}
                </Typography>
              </Box>
            )}

            {warningMessage && !errorMessage && (
              <Box
                sx={{
                  p: 1,
                  backgroundColor: 'rgba(245,158,11,0.1)',
                  borderBottom: '1px solid rgba(245,158,11,0.3)',
                  color: 'warning.main',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1,
                  fontSize: '12px',
                }}
              >
                <Sparkles size={14} />
                <Typography variant="caption" sx={{ color: 'warning.main' }}>
                  {warningMessage}
                </Typography>
              </Box>
            )}

            <Box
              sx={{
                flex: 1,
                display: 'flex',
                minHeight: '480px',
                borderTop: '1px solid',
                borderColor: 'divider',
              }}
            >
              {/* 行號欄 */}
              <Box
                component="pre"
                sx={{
                  width: '46px',
                  m: 0,
                  py: 1.5,
                  px: 1,
                  textAlign: 'right',
                  fontFamily: `'JetBrains Mono', Consolas, monospace`,
                  fontSize: '12px',
                  lineHeight: '20px',
                  color: 'text.secondary',
                  opacity: 0.45,
                  userSelect: 'none',
                  borderRight: '1px solid',
                  borderColor: 'divider',
                  backgroundColor: (t) =>
                    t.palette.mode === 'light' ? 'rgba(0,0,0,0.02)' : 'rgba(255,255,255,0.02)',
                  overflow: 'hidden',
                }}
              >
                {outputLineNumbers}
              </Box>

              {/* 結果展示區 */}
              <Box
                component="textarea"
                value={outputCode}
                readOnly
                placeholder="點擊上方「格式化排版」按鈕後，此處將顯示美化後的成果..."
                spellCheck={false}
                sx={{
                  flex: 1,
                  m: 0,
                  p: 1.5,
                  fontFamily: `'JetBrains Mono', Consolas, monospace`,
                  fontSize: '12px',
                  lineHeight: '20px',
                  border: 'none',
                  outline: 'none',
                  backgroundColor: 'transparent',
                  color: 'text.primary',
                  resize: 'none',
                  whiteSpace: wordWrap ? 'pre-wrap' : 'pre',
                  overflowX: wordWrap ? 'hidden' : 'auto',
                  overflowY: 'auto',
                  boxSizing: 'border-box',
                }}
              />
            </Box>
          </PanelBody>
        </Panel>
      </Box>
    </Box>
  );
}

export default CodeFormatter;
