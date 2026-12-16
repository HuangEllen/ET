/**
 * 本機程式碼排版與格式化核心模組 (100% 本地端純離線運算)
 * 支援 JSON、JavaScript、SQL、CSS 之格式化排版、單行壓縮、語法修復與日誌 SQL 擷取
 */

import * as prettier from 'prettier/standalone';
import * as parserBabel from 'prettier/plugins/babel';
import * as parserEstree from 'prettier/plugins/estree';
import * as parserPostcss from 'prettier/plugins/postcss';

// ==========================================
// 1. JSON 格式化與修復
// ==========================================

/**
 * 嘗試修復鬆散/非標準 JSON (包含單引號、末尾逗號、未加引號鍵名、註解等)
 * @param {string} text
 * @returns {string} 標準 JSON 字串
 */
export function sanitizeLenientJson(text) {
  if (!text || typeof text !== 'string') {
    return '';
  }
  let str = text.trim();

  // 1. 移除註解 (// 和 /* */) 但保留字串中的內容
  str = str.replace(/\/\*[\s\S]*?\*\/|([^:]|^)\/\/.*$/gm, '$1');

  // 2. 將物件鍵名補上雙引號 (例如 { name: 123 } -> { "name": 123 })
  str = str.replace(/([{,]\s*)([a-zA-Z_$][a-zA-Z0-9_$]*)\s*:/g, '$1"$2":');

  // 3. 處理單引號字串轉雙引號 (例如 'hello' -> "hello")
  str = str.replace(/'([^'\\]*(?:\\.[^'\\]*)*)'/g, (match, content) => {
    return '"' + content.replace(/"/g, '\\"').replace(/\\'/g, "'") + '"';
  });

  // 4. 移除陣列或物件末尾多餘的逗號 (例如 [1, 2,] -> [1, 2])
  str = str.replace(/,(\s*[}\]])/g, '$1');

  return str;
}

/**
 * 深度排序物件鍵名 (A-Z)
 */
function sortJsonKeys(obj) {
  if (Array.isArray(obj)) {
    return obj.map(sortJsonKeys);
  } else if (obj !== null && typeof obj === 'object') {
    const sorted = {};
    const keys = Object.keys(obj).sort((a, b) => a.localeCompare(b));
    for (const key of keys) {
      sorted[key] = sortJsonKeys(obj[key]);
    }
    return sorted;
  }
  return obj;
}

/**
 * 格式化 JSON
 * @param {string} text
 * @param {Object} options
 * @param {number|string} options.indent 縮排 (2, 4, 或 '\t')
 * @param {boolean} options.sortKeys 是否排序鍵名
 * @param {boolean} options.lenient 是否啟用鬆散語法修復
 */
export function formatJson(text, options = {}) {
  const { indent = 2, sortKeys = false, lenient = true } = options;
  if (!text || !text.trim()) {
    return { success: true, result: '', stats: { lines: 0, chars: 0, sizeKb: 0 } };
  }

  const raw = text.trim();
  let parsed;
  let usedLenient = false;

  try {
    parsed = JSON.parse(raw);
  } catch (initialErr) {
    if (lenient) {
      try {
        const sanitized = sanitizeLenientJson(raw);
        parsed = JSON.parse(sanitized);
        usedLenient = true;
      } catch {
        // 如果依然失敗，拋出原始錯誤資訊
        return {
          success: false,
          error: initialErr.message,
          rawError: initialErr,
        };
      }
    } else {
      return {
        success: false,
        error: initialErr.message,
        rawError: initialErr,
      };
    }
  }

  if (sortKeys) {
    parsed = sortJsonKeys(parsed);
  }

  const indentValue = indent === '\t' ? '\t' : Number(indent) || 2;
  const result = JSON.stringify(parsed, null, indentValue);

  return {
    success: true,
    result,
    usedLenient,
    stats: {
      lines: result.split('\n').length,
      chars: result.length,
      sizeKb: (new Blob([result]).size / 1024).toFixed(2),
    },
  };
}

/**
 * 壓縮 JSON 為單行
 */
export function minifyJson(text) {
  if (!text || !text.trim()) {
    return { success: true, result: '' };
  }
  try {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      const sanitized = sanitizeLenientJson(text);
      parsed = JSON.parse(sanitized);
    }
    const result = JSON.stringify(parsed);
    return {
      success: true,
      result,
      stats: {
        lines: 1,
        chars: result.length,
        sizeKb: (new Blob([result]).size / 1024).toFixed(2),
      },
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// ==========================================
// 2. SQL 格式化與日誌萃取
// ==========================================

const SQL_TOP_LEVEL_CLAUSES = [
  'SELECT DISTINCT',
  'SELECT',
  'FROM',
  'WHERE',
  'GROUP BY',
  'HAVING',
  'ORDER BY',
  'LIMIT',
  'OFFSET',
  'FETCH FIRST',
  'FETCH NEXT',
  'FOR UPDATE',
  'UNION ALL',
  'UNION',
  'INTERSECT',
  'EXCEPT',
  'MINUS',
  'INSERT INTO',
  'VALUES',
  'UPDATE',
  'SET',
  'DELETE FROM',
  'DELETE',
  'CREATE TABLE',
  'ALTER TABLE',
  'DROP TABLE',
  'TRUNCATE TABLE',
  'WITH RECURSIVE',
  'WITH',
];

const SQL_JOIN_CLAUSES = [
  'LEFT OUTER JOIN',
  'RIGHT OUTER JOIN',
  'FULL OUTER JOIN',
  'LEFT JOIN',
  'RIGHT JOIN',
  'FULL JOIN',
  'INNER JOIN',
  'CROSS JOIN',
  'NATURAL JOIN',
  'STRAIGHT_JOIN',
  'JOIN',
];

const SQL_SUB_CLAUSES = ['ON', 'USING'];

const SQL_LOGICAL_OPERATORS = ['AND', 'OR', 'XOR'];

const ALL_SQL_KEYWORDS = new Set([
  ...SQL_TOP_LEVEL_CLAUSES.flatMap((c) => c.split(' ')),
  ...SQL_JOIN_CLAUSES.flatMap((c) => c.split(' ')),
  ...SQL_SUB_CLAUSES,
  ...SQL_LOGICAL_OPERATORS,
  'AS',
  'ASC',
  'DESC',
  'NULLS',
  'FIRST',
  'LAST',
  'CASE',
  'WHEN',
  'THEN',
  'ELSE',
  'END',
  'IN',
  'IS',
  'NOT',
  'NULL',
  'LIKE',
  'ILIKE',
  'BETWEEN',
  'EXISTS',
  'ALL',
  'ANY',
  'SOME',
  'TRUE',
  'FALSE',
  'COUNT',
  'SUM',
  'AVG',
  'MIN',
  'MAX',
  'COALESCE',
  'DISTINCT',
  'BY',
  'OVER',
  'PARTITION',
  'ROW_NUMBER',
  'RANK',
  'DENSE_RANK',
  'CAST',
  'CONVERT',
  'EXTRACT',
  'NOW',
  'CURRENT_TIMESTAMP',
]);

/**
 * SQL Tokenizer
 */
function tokenizeSql(sql) {
  const tokens = [];
  let i = 0;
  const len = sql.length;

  while (i < len) {
    const ch = sql[i];

    // 空白
    if (/\s/.test(ch)) {
      let space = '';
      while (i < len && /\s/.test(sql[i])) {
        space += sql[i++];
      }
      tokens.push({ type: 'whitespace', value: space });
      continue;
    }

    // 單行註解 -- 或 #
    if ((ch === '-' && sql[i + 1] === '-') || ch === '#') {
      let comment = '';
      while (i < len && sql[i] !== '\n' && sql[i] !== '\r') {
        comment += sql[i++];
      }
      tokens.push({ type: 'comment', value: comment });
      continue;
    }

    // 多行註解 /* ... */
    if (ch === '/' && sql[i + 1] === '*') {
      let comment = '/*';
      i += 2;
      while (i < len && !(sql[i] === '*' && sql[i + 1] === '/')) {
        comment += sql[i++];
      }
      if (i < len) {
        comment += '*/';
        i += 2;
      }
      tokens.push({ type: 'comment', value: comment });
      continue;
    }

    // 字串 '...', "...", `...`
    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch;
      let str = quote;
      i++;
      while (i < len) {
        const c = sql[i++];
        str += c;
        if (c === quote) {
          if (quote === "'" && sql[i] === "'") {
            // SQL 轉義單引號 ''
            str += sql[i++];
          } else if (str[str.length - 2] !== '\\') {
            break;
          }
        }
      }
      tokens.push({ type: 'string', value: str });
      continue;
    }

    // 括號
    if (ch === '(' || ch === ')' || ch === '[' || ch === ']') {
      tokens.push({ type: 'paren', value: ch });
      i++;
      continue;
    }

    // 符號 , 或 ;
    if (ch === ',' || ch === ';') {
      tokens.push({ type: 'symbol', value: ch });
      i++;
      continue;
    }

    // 運算子 !=, <=, >=, <>, =, <, >, +, -, *, /, %, ||, ::
    if (/^[=<>!+*/%|:&^~]/.test(ch)) {
      let op = ch;
      i++;
      while (i < len && /^[=<>!+*/%|:&^~]/.test(sql[i])) {
        op += sql[i++];
      }
      tokens.push({ type: 'operator', value: op });
      continue;
    }

    // 單字或數值
    let word = '';
    while (i < len && !/[\s()[\];,=<>!+*/%|:&^~'"#-]/.test(sql[i])) {
      word += sql[i++];
    }
    tokens.push({ type: 'word', value: word });
  }

  return tokens;
}

/**
 * 從日誌文字中智慧擷取 SQL 語句 (支援 Hibernate、MyBatis、Spring、字串串接等)
 * @param {string} rawText
 * @param {boolean} bindParams 是否自動將 MyBatis 參數代入 ?
 */
export function extractLogSql(rawText, bindParams = true) {
  if (!rawText || typeof rawText !== 'string') {
    return '';
  }
  let text = rawText.trim();

  // 1. MyBatis 格式: ==> Preparing: ... \n ==> Parameters: ...
  const preparingMatch = text.match(/==>\s*Preparing:\s*([\s\S]+?)(?=\n\s*==>\s*Parameters:|$)/i);
  const parametersMatch = text.match(/==>\s*Parameters:\s*([^\n\r]*)/i);

  if (preparingMatch) {
    let sql = preparingMatch[1].trim();
    if (bindParams && parametersMatch) {
      const rawParams = parametersMatch[1].trim();
      if (rawParams && rawParams !== 'null') {
        const paramItems = [];
        const regex = /([^,()]+(?:\([^)]*\))?)(?:,\s*|$)/g;
        let match;
        while ((match = regex.exec(rawParams)) !== null) {
          let p = match[1].trim();
          if (p) {
            p = p.replace(/\([A-Za-z0-9_]+\)$/, '').trim();
            paramItems.push(p);
          }
        }

        let pIndex = 0;
        sql = sql.replace(/\?/g, () => {
          if (pIndex < paramItems.length) {
            const val = paramItems[pIndex++];
            if (val === 'null' || val === 'NULL') {
              return 'NULL';
            }
            if (
              /^\d+(\.\d+)?$/.test(val) ||
              /^true|false$/i.test(val) ||
              /^'.*'$/.test(val) ||
              /^".*"$/.test(val)
            ) {
              return val;
            }
            return `'${val}'`;
          }
          return '?';
        });
      }
    }
    return sql;
  }

  // 2. 程式碼字串串接 (.append("...") 或 "..." +)
  if (text.includes('"') && (text.includes('+') || text.includes('.append('))) {
    const lines = text.split(/\r?\n/);
    const extracted = [];
    for (const line of lines) {
      const strMatches = line.match(/"([^"\\]*(?:\\.[^"\\]*)*)"/g);
      if (strMatches) {
        for (const m of strMatches) {
          extracted.push(m.slice(1, -1).replace(/\\"/g, '"').trim());
        }
      }
    }
    if (extracted.length > 0) {
      return extracted.filter(Boolean).join(' ');
    }
  }

  // 3. 一般日誌前綴過濾 (Spring / Hibernate / Logback / Log4j 等)
  // 例如 "2026-11-17 10:15:20.123 [main] DEBUG org.hibernate.SQL - select ..."
  const logPrefixRegex =
    /^(?:\[?[\d\sT:.\-+]+\]?\s+)?(?:\[[^\]]+\]\s+)?(?:TRACE|DEBUG|INFO|WARN|ERROR)\s+[\w.$]+(?:\s*-\s*|\s*:\s*|\s+)(?:Executing SQL statement\s*:\s*|Hibernate\s*:\s*)?/i;

  const matchPrefix = text.match(logPrefixRegex);
  if (matchPrefix) {
    text = text.substring(matchPrefix[0].length).trim();
  } else {
    const lines = text.split(/\r?\n/);
    const cleanLines = lines.map((line) => {
      const m = line.match(
        /^(?:\[?[\d\sT:.\-+]+\]?\s+)?(?:\[[^\]]+\]\s+)?(?:TRACE|DEBUG|INFO|WARN|ERROR)\s+[\w.$]+(?:\s*-\s*|\s*:\s*|\s+)(?:Executing SQL statement\s*:\s*|Hibernate\s*:\s*)?/i
      );
      return m ? line.substring(m[0].length).trim() : line;
    });
    text = cleanLines.join(' ');
  }

  return text.trim();
}

/**
 * 格式化 SQL
 * @param {string} rawSql
 * @param {Object} options
 * @param {number|string} options.indent 縮排大小 (2, 4, 或 '\t')
 * @param {'upper'|'lower'|'preserve'} options.keywordCase 關鍵字大小寫
 * @param {'after'|'before'} options.commaPosition 逗號位置 ('after': 後置, 'before': 前置)
 */
export function formatSql(rawSql, options = {}) {
  const { indent = 2, keywordCase = 'upper', commaPosition = 'after' } = options;

  if (!rawSql || !rawSql.trim()) {
    return { success: true, result: '', stats: { lines: 0, chars: 0, sizeKb: 0 } };
  }

  const indentStr = indent === '\t' ? '\t' : ' '.repeat(Number(indent) || 2);
  const trimmed = rawSql.trim();
  const tokens = tokenizeSql(trimmed);

  const meaningful = [];
  for (const t of tokens) {
    if (t.type !== 'whitespace') {
      meaningful.push(t);
    }
  }

  let formatted = '';
  let indentLevel = 0;
  let inSelect = false;
  const parenStack = [];
  const caseStack = [];
  let betweenCount = 0;

  const getIndent = (lvl) => indentStr.repeat(Math.max(0, lvl));

  const formatWord = (word) => {
    const upper = word.toUpperCase();
    if (ALL_SQL_KEYWORDS.has(upper)) {
      if (keywordCase === 'upper') {
        return upper;
      }
      if (keywordCase === 'lower') {
        return upper.toLowerCase();
      }
    }
    return word;
  };

  let i = 0;

  while (i < meaningful.length) {
    const curr = meaningful[i];
    const upper = curr.value.toUpperCase();

    // 檢查多字關鍵字子句 (例如 "GROUP BY", "ORDER BY", "LEFT JOIN", "INSERT INTO" 等)
    let matchedClause = null;
    let matchedLen = 0;

    for (const clause of [...SQL_TOP_LEVEL_CLAUSES, ...SQL_JOIN_CLAUSES, ...SQL_SUB_CLAUSES]) {
      const parts = clause.split(' ');
      let match = true;
      for (let p = 0; p < parts.length; p++) {
        if (!meaningful[i + p] || meaningful[i + p].value.toUpperCase() !== parts[p]) {
          match = false;
          break;
        }
      }
      if (match && parts.length > matchedLen) {
        matchedClause = clause;
        matchedLen = parts.length;
      }
    }

    if (matchedClause) {
      const isTopLevel = SQL_TOP_LEVEL_CLAUSES.includes(matchedClause);
      const isJoin = SQL_JOIN_CLAUSES.includes(matchedClause);
      const isSub = SQL_SUB_CLAUSES.includes(matchedClause);

      if (isTopLevel) {
        inSelect = matchedClause === 'SELECT' || matchedClause === 'SELECT DISTINCT';
        if (formatted.length > 0 && !formatted.endsWith('\n')) {
          formatted += '\n';
        }
        formatted += getIndent(indentLevel);
        formatted += matchedClause.split(' ').map(formatWord).join(' ') + ' ';
        i += matchedLen;
        continue;
      }

      if (isJoin) {
        if (formatted.length > 0 && !formatted.endsWith('\n')) {
          formatted += '\n';
        }
        formatted += getIndent(indentLevel);
        formatted += matchedClause.split(' ').map(formatWord).join(' ') + ' ';
        i += matchedLen;
        continue;
      }

      if (isSub) {
        // ON 或 USING
        if (formatted.length > 0 && !formatted.endsWith('\n')) {
          formatted += '\n';
        }
        formatted += getIndent(indentLevel + 1);
        formatted += matchedClause.split(' ').map(formatWord).join(' ') + ' ';
        i += matchedLen;
        continue;
      }
    }

    // BETWEEN 關鍵字追蹤
    if (upper === 'BETWEEN') {
      betweenCount++;
    }

    // 邏輯運算子: AND / OR / XOR
    if (SQL_LOGICAL_OPERATORS.includes(upper)) {
      if (upper === 'AND' && betweenCount > 0) {
        betweenCount--;
        if (!formatted.endsWith(' ') && !formatted.endsWith('\n')) {
          formatted += ' ';
        }
        formatted += formatWord(curr.value) + ' ';
        i++;
        continue;
      }

      if (
        caseStack.length === 0 &&
        (parenStack.length === 0 || parenStack[parenStack.length - 1].type === 'subquery')
      ) {
        if (formatted.length > 0 && !formatted.endsWith('\n')) {
          formatted += '\n';
        }
        formatted += getIndent(indentLevel + 1);
        formatted += formatWord(curr.value) + ' ';
        i++;
        continue;
      }
    }

    // CASE 運算式
    if (upper === 'CASE') {
      if (!formatted.endsWith(' ') && !formatted.endsWith('\n') && formatted.length > 0) {
        formatted += ' ';
      }
      const baseIndent = inSelect ? indentLevel + 1 : indentLevel;
      caseStack.push({ baseIndent });
      formatted += formatWord(curr.value) + ' ';
      i++;
      continue;
    }
    if (upper === 'WHEN') {
      if (!formatted.endsWith('\n')) {
        formatted += '\n';
      }
      const baseIndent =
        caseStack.length > 0
          ? caseStack[caseStack.length - 1].baseIndent
          : inSelect
            ? indentLevel + 1
            : indentLevel;
      formatted += getIndent(baseIndent + 1) + formatWord(curr.value) + ' ';
      i++;
      continue;
    }
    if (upper === 'THEN') {
      if (!formatted.endsWith(' ') && !formatted.endsWith('\n')) {
        formatted += ' ';
      }
      formatted += formatWord(curr.value) + ' ';
      i++;
      continue;
    }
    if (upper === 'ELSE') {
      if (!formatted.endsWith('\n')) {
        formatted += '\n';
      }
      const baseIndent =
        caseStack.length > 0
          ? caseStack[caseStack.length - 1].baseIndent
          : inSelect
            ? indentLevel + 1
            : indentLevel;
      formatted += getIndent(baseIndent + 1) + formatWord(curr.value) + ' ';
      i++;
      continue;
    }
    if (upper === 'END') {
      const caseInfo = caseStack.pop();
      const baseIndent = caseInfo
        ? caseInfo.baseIndent
        : inSelect
          ? indentLevel + 1
          : indentLevel;
      if (!formatted.endsWith('\n')) {
        formatted += '\n';
      }
      formatted += getIndent(baseIndent) + formatWord(curr.value) + ' ';
      i++;
      continue;
    }

    // 左括號 (
    if (curr.value === '(') {
      const prevToken = meaningful[i - 1];
      const prevUpper = prevToken?.value?.toUpperCase();
      const needsSpaceBefore =
        prevToken &&
        (prevToken.type === 'operator' ||
          [
            'IN',
            'VALUES',
            'WHERE',
            'AND',
            'OR',
            'NOT',
            'ON',
            'OVER',
            'AS',
            'WHEN',
            'THEN',
            'ELSE',
            'LIKE',
            'ILIKE',
            'BETWEEN',
            'EXISTS',
            'JOIN',
            'FROM',
            'SELECT',
            'SET',
            'WITH',
            'BY',
          ].includes(prevUpper));
      if (needsSpaceBefore && !formatted.endsWith(' ') && !formatted.endsWith('\n')) {
        formatted += ' ';
      }

      const nextWord = meaningful[i + 1]?.value?.toUpperCase();
      const isSubquery = nextWord === 'SELECT' || nextWord === 'WITH';
      if (isSubquery) {
        parenStack.push({ type: 'subquery' });
        formatted += '(\n';
        indentLevel++;
        formatted += getIndent(indentLevel);
      } else {
        parenStack.push({ type: 'expr' });
        formatted += '(';
      }
      i++;
      continue;
    }

    // 右括號 )
    if (curr.value === ')') {
      const stackTop = parenStack.pop();
      if (stackTop && stackTop.type === 'subquery') {
        indentLevel = Math.max(0, indentLevel - 1);
        if (!formatted.endsWith('\n')) {
          formatted += '\n';
        }
        formatted += getIndent(indentLevel) + ')';
      } else {
        formatted += ')';
      }
      i++;
      if (meaningful[i] && (meaningful[i].type === 'word' || meaningful[i].type === 'string')) {
        formatted += ' ';
      }
      continue;
    }

    // 逗號 ,
    if (curr.value === ',') {
      const inSubqueryOrTop =
        parenStack.length === 0 || parenStack[parenStack.length - 1].type === 'subquery';
      if (commaPosition === 'after') {
        formatted = formatted.trimEnd() + ', ';
        if (inSubqueryOrTop && inSelect && caseStack.length === 0) {
          formatted += '\n' + getIndent(indentLevel + 1);
        }
      } else {
        // comma-first
        if (inSubqueryOrTop && inSelect && caseStack.length === 0) {
          formatted += '\n' + getIndent(indentLevel + 1) + ', ';
        } else {
          formatted = formatted.trimEnd() + ', ';
        }
      }
      i++;
      continue;
    }

    // 分號 ;
    if (curr.value === ';') {
      formatted = formatted.trimEnd() + ';\n';
      indentLevel = 0;
      inSelect = false;
      i++;
      continue;
    }

    // 註解
    if (curr.type === 'comment') {
      if (!formatted.endsWith('\n') && formatted.length > 0) {
        formatted += '\n';
      }
      formatted += getIndent(indentLevel) + curr.value + '\n';
      i++;
      continue;
    }

    // 運算子
    if (curr.type === 'operator') {
      if (curr.value === '.' || curr.value === '::') {
        formatted = formatted.trimEnd() + curr.value;
      } else {
        formatted = formatted.trimEnd() + ' ' + curr.value + ' ';
      }
      i++;
      continue;
    }

    // 單字與字串
    const wordText = curr.type === 'word' ? formatWord(curr.value) : curr.value;
    if (formatted.endsWith('.') || formatted.endsWith('::') || formatted.endsWith('(')) {
      formatted += wordText;
    } else if (formatted.endsWith(' ') || formatted.endsWith('\n') || formatted === '') {
      formatted += wordText;
    } else {
      formatted += ' ' + wordText;
    }

    i++;
  }

  const result = formatted.trim();
  return {
    success: true,
    result,
    stats: {
      lines: result ? result.split('\n').length : 0,
      chars: result.length,
      sizeKb: (new Blob([result]).size / 1024).toFixed(2),
    },
  };
}

/**
 * 壓縮 SQL 為單行
 */
export function minifySql(rawSql) {
  if (!rawSql || !rawSql.trim()) {
    return { success: true, result: '' };
  }
  // 移除單行與多行註解
  let text = rawSql.replace(/--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  // 合併空白
  text = text.replace(/\s+/g, ' ').trim();
  // 移除符號周圍不必要的空格
  text = text.replace(/\s*([,;()=<>])\s*/g, '$1');
  text = text.replace(/\s*(\+|-|\*|\/)\s*/g, ' $1 ');

  return {
    success: true,
    result: text,
    stats: {
      lines: 1,
      chars: text.length,
      sizeKb: (new Blob([text]).size / 1024).toFixed(2),
    },
  };
}

// ==========================================
// 3. JavaScript 格式化與備用美化
// ==========================================

/**
 * 簡易 JavaScript 備用美化器 (用於片段或 prettier 解析錯誤時)
 */
function beautifyJsFallback(code, indentStr = '  ') {
  const lines = code.split(/\r?\n/);
  let indent = 0;
  const resultLines = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      resultLines.push('');
      continue;
    }

    // 檢查閉括號減少縮排
    const closeCount = (line.match(/^[}\])]/g) || []).length;
    if (closeCount > 0) {
      indent = Math.max(0, indent - 1);
    }

    resultLines.push(indentStr.repeat(indent) + line);

    // 檢查開括號增加縮排 (簡單啟發式)
    const openMatches = line.match(/[{[(]$/g);
    if (openMatches) {
      indent++;
    }
  }

  return resultLines.join('\n');
}

/**
 * 格式化 JavaScript
 */
export async function formatJs(code, options = {}) {
  const { indent = 2 } = options;
  if (!code || !code.trim()) {
    return { success: true, result: '', stats: { lines: 0, chars: 0, sizeKb: 0 } };
  }

  const tabWidth = indent === '\t' ? 2 : Number(indent) || 2;
  const useTabs = indent === '\t';

  try {
    const result = await prettier.format(code, {
      parser: 'babel',
      plugins: [parserBabel, parserEstree],
      tabWidth,
      useTabs,
      semi: true,
      singleQuote: true,
      trailingComma: 'es5',
    });

    return {
      success: true,
      result: result.trimEnd(),
      stats: {
        lines: result.split('\n').length,
        chars: result.length,
        sizeKb: (new Blob([result]).size / 1024).toFixed(2),
      },
    };
  } catch (err) {
    // 降級為備用美化器
    const indentStr = useTabs ? '\t' : ' '.repeat(tabWidth);
    const fallback = beautifyJsFallback(code, indentStr);
    return {
      success: true,
      result: fallback,
      warning: `使用相容美化模式（${err.message.split('\n')[0]}）`,
      stats: {
        lines: fallback.split('\n').length,
        chars: fallback.length,
        sizeKb: (new Blob([fallback]).size / 1024).toFixed(2),
      },
    };
  }
}

/**
 * 壓縮 JavaScript
 */
export function minifyJs(code) {
  if (!code || !code.trim()) {
    return { success: true, result: '' };
  }
  // 移除註解
  let text = code.replace(/\/\*[\s\S]*?\*\/|([^:]|^)\/\/.*$/gm, '$1');
  // 合併空白
  text = text.replace(/\s+/g, ' ').trim();
  return {
    success: true,
    result: text,
    stats: {
      lines: 1,
      chars: text.length,
      sizeKb: (new Blob([text]).size / 1024).toFixed(2),
    },
  };
}

// ==========================================
// 4. CSS 格式化與備用美化
// ==========================================

/**
 * 簡易 CSS 備用美化器
 */
function beautifyCssFallback(code, indentStr = '  ') {
  let text = code.replace(/\s*\{\s*/g, ' {\n');
  text = text.replace(/\s*;\s*/g, ';\n');
  text = text.replace(/\s*\}\s*/g, '\n}\n');

  const lines = text.split(/\r?\n/);
  let indent = 0;
  const resultLines = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      continue;
    }

    if (line.startsWith('}')) {
      indent = Math.max(0, indent - 1);
    }

    resultLines.push(indentStr.repeat(indent) + line);

    if (line.endsWith('{')) {
      indent++;
    }
  }

  return resultLines.join('\n');
}

/**
 * 格式化 CSS
 */
export async function formatCss(code, options = {}) {
  const { indent = 2 } = options;
  if (!code || !code.trim()) {
    return { success: true, result: '', stats: { lines: 0, chars: 0, sizeKb: 0 } };
  }

  const tabWidth = indent === '\t' ? 2 : Number(indent) || 2;
  const useTabs = indent === '\t';

  try {
    const result = await prettier.format(code, {
      parser: 'css',
      plugins: [parserPostcss],
      tabWidth,
      useTabs,
    });

    return {
      success: true,
      result: result.trimEnd(),
      stats: {
        lines: result.split('\n').length,
        chars: result.length,
        sizeKb: (new Blob([result]).size / 1024).toFixed(2),
      },
    };
  } catch (err) {
    const indentStr = useTabs ? '\t' : ' '.repeat(tabWidth);
    const fallback = beautifyCssFallback(code, indentStr);
    return {
      success: true,
      result: fallback,
      warning: `使用相容美化模式（${err.message.split('\n')[0]}）`,
      stats: {
        lines: fallback.split('\n').length,
        chars: fallback.length,
        sizeKb: (new Blob([fallback]).size / 1024).toFixed(2),
      },
    };
  }
}

/**
 * 壓縮 CSS
 */
export function minifyCss(code) {
  if (!code || !code.trim()) {
    return { success: true, result: '' };
  }
  let text = code.replace(/\/\*[\s\S]*?\*\//g, '');
  text = text.replace(/\s+/g, ' ');
  text = text.replace(/\s*([:;{}])\s*/g, '$1');
  text = text.replace(/;}/g, '}');
  text = text.trim();

  return {
    success: true,
    result: text,
    stats: {
      lines: 1,
      chars: text.length,
      sizeKb: (new Blob([text]).size / 1024).toFixed(2),
    },
  };
}
