'use strict';

const fs = require('fs');
const yaml = require('js-yaml');

/**
 * 局部改寫 YAML 設定檔（對應 DevDock ConfigWriter.cs + ConfigWriter.Edit.cs）。
 * 採用文字行級別的局部插入與修改，保留使用者註解與排版；
 * 每次寫入磁碟前都會備份為 <config>.bak。
 */

const CATEGORIES_HEADER_RE = /^categories:\s*(\[\s*\])?\s*(#.*)?$/;
const CATEGORY_ENTRY_RE = /^(\s*)-\s+name:\s*(.+?)\s*$/;
const ITEMS_KEY_RE = /^\s*items:\s*(\[\s*\])?\s*(#.*)?$/;
const EMPTY_FLOW_ITEMS_RE = /^\s*items:\s*\[\s*\]\s*(#.*)?$/;
const FAVORITE_LINE_RE = /^(\s*favorite:\s*)([^#\s]*)(\s*#.*)?$/;
const DASH_FAVORITE_LINE_RE = /^(\s*-\s+favorite:\s*)([^#\s]*)(\s*#.*)?$/;
const FLOW_FAVORITE_RE = /[{,]\s*favorite\s*:\s*([A-Za-z]+)/;
const SSH_HEADER_RE = /^ssh:\s*(#.*)?$/;

class ConfigEditError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ConfigEditError';
  }
}

/** YAML 單引號字串：內容中的 ' 寫成 '' */
function quoteYaml(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function isContent(line) {
  const trimmed = line.trimStart();
  return trimmed.length > 0 && !trimmed.startsWith('#');
}

function indentOf(line) {
  let i = 0;
  while (i < line.length && line[i] === ' ') {
    i += 1;
  }
  return i;
}

function trailingComment(line) {
  let quote = null;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quote !== null) {
      if (ch === quote) {
        if (quote === "'" && i + 1 < line.length && line[i + 1] === "'") {
          i += 1;
        } else {
          quote = null;
        }
      }
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
    } else if (ch === '#' && (i === 0 || /\s/.test(line[i - 1]))) {
      return line.slice(i);
    }
  }
  return '';
}

function splitLines(text) {
  const newline = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.length === 0 ? [] : text.split(newline);
  while (lines.length > 0 && lines[lines.length - 1].length === 0) {
    lines.pop();
  }
  return { lines, newline };
}

function finish(lines, newline) {
  return lines.map((l) => l + newline).join('');
}

function parseScalar(raw) {
  const value = raw.trim();
  if (value.startsWith("'")) {
    let out = '';
    for (let i = 1; i < value.length; i += 1) {
      if (value[i] !== "'") {
        out += value[i];
      } else if (i + 1 < value.length && value[i + 1] === "'") {
        out += "'";
        i += 1;
      } else {
        break;
      }
    }
    return out;
  }

  if (value.startsWith('"')) {
    const close = value.indexOf('"', 1);
    return close > 0 ? value.slice(1, close) : value.replace(/^"+|"+$/g, '');
  }

  const hash = value.indexOf(' #');
  return hash >= 0 ? value.slice(0, hash).trimEnd() : value;
}

function findBlockEnd(lines, parentIndex, parentIndent) {
  for (let i = parentIndex + 1; i < lines.length; i += 1) {
    if (!isContent(lines[i])) {
      continue;
    }
    const indent = indentOf(lines[i]);
    const isSequenceItem = indent === parentIndent && lines[i].trimStart().startsWith('-');
    if (indent <= parentIndent && !isSequenceItem) {
      return i;
    }
  }
  return lines.length;
}

function lastContentLine(lines, start, end) {
  for (let i = end - 1; i > start; i -= 1) {
    if (isContent(lines[i])) {
      return i;
    }
  }
  return start;
}

function findCategories(lines, start, end) {
  const result = [];
  let dashIndent = null;

  for (let i = start; i < end; i += 1) {
    const match = lines[i].match(CATEGORY_ENTRY_RE);
    if (!match) {
      continue;
    }
    const indent = match[1].length;
    if (dashIndent === null) {
      dashIndent = indent;
    }
    if (indent !== dashIndent) {
      continue;
    }
    result.push({
      index: i,
      dashIndent: indent,
      name: parseScalar(match[2]),
      end: 0,
    });
  }

  for (let k = 0; k < result.length; k += 1) {
    result[k].end = k + 1 < result.length ? result[k + 1].index : end;
  }

  return result;
}

/**
 * 把項目轉成 YAML 區塊（只輸出有值的欄位，字串一律用單引號）
 */
function itemBlock(item, indent = 0) {
  const fields = [
    ['name', quoteYaml(item.name || '')],
    ['type', item.type || 'app'],
  ];

  const add = (key, value) => {
    if (typeof value === 'string' && value.trim().length > 0) {
      fields.push([key, quoteYaml(value.trim())]);
    }
  };

  add('description', item.description);
  add('path', item.path);
  add('url', item.url);
  add('file', item.file);
  add('workingDir', item.workingDir);
  add('args', item.args);
  add('browser', item.browser);
  add('profile', item.profile);
  add('shell', item.shell);
  add('jdk', item.jdk);
  add('command', item.command);
  add('host', item.host);
  add('user', item.user);
  add('identityFile', item.identityFile);
  add('env', item.env);

  if (item.terminal === false) {
    fields.push(['terminal', 'false']);
  }

  if (Array.isArray(item.profiles) && item.profiles.length > 0) {
    fields.push(['profiles', `[${item.profiles.map(quoteYaml).join(', ')}]`]);
  }

  add('defaultProfile', item.defaultProfile);

  if (Number.isInteger(item.port)) {
    fields.push(['port', String(item.port)]);
  }

  if (Number.isInteger(item.priority)) {
    fields.push(['priority', String(item.priority)]);
  }

  if (typeof item.favorite === 'boolean') {
    fields.push(['favorite', item.favorite ? 'true' : 'false']);
  }

  const pad = ' '.repeat(indent);
  const out = fields.map(([key, value], idx) => {
    const prefix = idx === 0 ? `${pad}- ` : `${pad}  `;
    return `${prefix}${key}: ${value}`;
  });

  // 若項目原本帶有腳本參數 params（例如編輯既有 script 項目），完整保留不遺失
  if (Array.isArray(item.params) && item.params.length > 0) {
    out.push(`${pad}  params:`);
    for (const p of item.params) {
      const pParts = [`name: ${quoteYaml(p.name)}`];
      if (p.label) {
        pParts.push(`label: ${quoteYaml(p.label)}`);
      }
      if (p.type) {
        pParts.push(`type: ${p.type}`);
      }
      if (p.required) {
        pParts.push('required: true');
      }
      if (p.default !== null && p.default !== undefined && p.default !== '') {
        pParts.push(`default: ${quoteYaml(p.default)}`);
      }
      if (Array.isArray(p.options) && p.options.length > 0) {
        pParts.push(`options: [${p.options.map(quoteYaml).join(', ')}]`);
      }
      if (p.sensitive) {
        pParts.push('sensitive: true');
      }
      out.push(`${pad}    - { ${pParts.join(', ')} }`);
    }
  }

  return out;
}

function categoryBlock(name, item, dashIndent) {
  const pad = ' '.repeat(dashIndent);
  return [
    `${pad}- name: ${quoteYaml(name.trim())}`,
    `${pad}  items:`,
    ...itemBlock(item, dashIndent + 4),
  ];
}

function insertIntoCategory(lines, category, item) {
  const keyIndent = category.dashIndent + 2;
  let itemsIndex = -1;
  for (let i = category.index + 1; i < category.end; i += 1) {
    if (indentOf(lines[i]) === keyIndent && ITEMS_KEY_RE.test(lines[i])) {
      itemsIndex = i;
      break;
    }
  }

  if (itemsIndex < 0) {
    const at = lastContentLine(lines, category.index, category.end) + 1;
    const block = [`${' '.repeat(keyIndent)}items:`, ...itemBlock(item, keyIndent + 2)];
    lines.splice(at, 0, ...block);
    return;
  }

  if (EMPTY_FLOW_ITEMS_RE.test(lines[itemsIndex])) {
    const comment = trailingComment(lines[itemsIndex]);
    lines[itemsIndex] = `${' '.repeat(keyIndent)}items:${comment ? `  ${comment}` : ''}`;
    lines.splice(itemsIndex + 1, 0, ...itemBlock(item, keyIndent + 2));
    return;
  }

  let itemIndent = keyIndent + 2;
  for (let i = itemsIndex + 1; i < category.end; i += 1) {
    const trimmed = lines[i].trimStart();
    if (trimmed.startsWith('- ') || trimmed === '-') {
      itemIndent = indentOf(lines[i]);
      break;
    }
  }

  const insertAt = lastContentLine(lines, itemsIndex, category.end) + 1;
  lines.splice(insertAt, 0, ...itemBlock(item, itemIndent));
}

/**
 * 在指定分類尾端加入項目；分類不存在時於 categories 尾端建立新分類。
 */
function addItemToYaml(yamlText, categoryName, item) {
  if (typeof categoryName !== 'string' || categoryName.trim().length === 0) {
    throw new ConfigEditError('分類名稱不可空白。');
  }

  const { lines, newline } = splitLines(yamlText);
  const categoriesIndex = lines.findIndex((l) => CATEGORIES_HEADER_RE.test(l));

  if (categoriesIndex < 0) {
    lines.push('categories:');
    lines.push(...categoryBlock(categoryName, item, 2));
    return finish(lines, newline);
  }

  if (/^categories:\s*\[\s*\]/.test(lines[categoriesIndex])) {
    lines[categoriesIndex] = 'categories:';
  }

  const blockEnd = findBlockEnd(lines, categoriesIndex, 0);
  const categories = findCategories(lines, categoriesIndex + 1, blockEnd);
  const dashIndent = categories.length > 0 ? categories[0].dashIndent : 2;
  const target = categories.find((c) => c.name === categoryName.trim());

  if (!target) {
    const insertAt = lastContentLine(lines, categoriesIndex, blockEnd) + 1;
    lines.splice(insertAt, 0, ...categoryBlock(categoryName, item, dashIndent));
    return finish(lines, newline);
  }

  insertIntoCategory(lines, target, item);
  return finish(lines, newline);
}

function readItemName(lines, start, last, indent) {
  const snippet = lines
    .slice(start, last + 1)
    .map((l) => (indentOf(l) >= indent ? l.slice(indent) : l.trimStart()))
    .join('\n');
  try {
    const parsed = yaml.load(snippet);
    if (Array.isArray(parsed) && parsed[0] && typeof parsed[0].name === 'string') {
      return parsed[0].name;
    }
    return null;
  } catch {
    return null;
  }
}

function locateItem(lines, categoryName, itemName, itemIndex = null) {
  const categoriesIndex = lines.findIndex((l) => CATEGORIES_HEADER_RE.test(l));
  if (categoriesIndex < 0) {
    throw new ConfigEditError('設定檔中找不到 categories。');
  }

  const blockEnd = findBlockEnd(lines, categoriesIndex, 0);
  const category = findCategories(lines, categoriesIndex + 1, blockEnd).find(
    (c) => c.name === categoryName
  );
  if (!category) {
    throw new ConfigEditError(`設定檔中找不到分類「${categoryName}」。`);
  }

  const keyIndent = category.dashIndent + 2;
  let itemsIndex = -1;
  for (let i = category.index + 1; i < category.end; i += 1) {
    if (indentOf(lines[i]) === keyIndent && ITEMS_KEY_RE.test(lines[i])) {
      itemsIndex = i;
      break;
    }
  }

  if (itemsIndex < 0) {
    throw new ConfigEditError(`分類「${categoryName}」的 items 格式無法自動修改，請直接編輯設定檔。`);
  }

  const starts = [];
  let itemIndent = null;
  let itemsEnd = category.end;

  for (let i = itemsIndex + 1; i < category.end; i += 1) {
    if (!isContent(lines[i])) {
      continue;
    }
    const indent = indentOf(lines[i]);
    const isDash = lines[i].trimStart().startsWith('-');
    if (itemIndent === null) {
      itemIndent = isDash ? indent : null;
    }
    if (itemIndent === null || indent < itemIndent || (indent === itemIndent && !isDash)) {
      itemsEnd = i;
      break;
    }
    if (indent === itemIndent) {
      starts.push(i);
    }
  }

  const allEntries = starts.map((startLine, k) => {
    const next = k + 1 < starts.length ? starts[k + 1] : itemsEnd;
    const last = lastContentLine(lines, startLine, next);
    return {
      itemsIndex,
      start: startLine,
      lastLine: last,
      itemIndent,
      siblingCount: starts.length,
      yamlIndex: k,
      name: readItemName(lines, startLine, last, itemIndent),
    };
  });

  // 優先以 yamlIndex + 名稱精準定位（解決同分類同名項無法刪除／編輯的問題）
  if (
    Number.isInteger(itemIndex) &&
    itemIndex >= 0 &&
    itemIndex < allEntries.length &&
    allEntries[itemIndex].name === itemName
  ) {
    return allEntries[itemIndex];
  }

  const matches = allEntries.filter((e) => e.name === itemName);
  if (matches.length === 1) {
    return matches[0];
  }
  if (matches.length === 0) {
    throw new ConfigEditError(`在分類「${categoryName}」中找不到「${itemName}」，可能已經在設定檔中被修改。`);
  }
  throw new ConfigEditError(`分類「${categoryName}」中有多個「${itemName}」，請直接編輯設定檔。`);
}

function childIndent(lines, item) {
  const dashLine = lines[item.start];
  const dashIndent = indentOf(dashLine);
  const afterDash = dashLine.slice(dashIndent + 1);
  if (afterDash.trim().length > 0) {
    return dashIndent + 1 + (afterDash.length - afterDash.replace(/^ +/, '').length);
  }
  for (let i = item.start + 1; i <= item.lastLine; i += 1) {
    if (isContent(lines[i])) {
      return indentOf(lines[i]);
    }
  }
  return dashIndent + 2;
}

function flowCloseIndex(line) {
  let result = -1;
  let quote = null;
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (quote !== null) {
      if (c === quote) {
        quote = null;
      }
      continue;
    }
    if (c === "'" || c === '"') {
      quote = c;
    } else if (c === '#' && i > 0 && line[i - 1] === ' ') {
      break;
    } else if (c === '}') {
      result = i;
    }
  }
  return result;
}

function setFlowField(line, value) {
  const close = flowCloseIndex(line);
  if (close < 0) {
    throw new ConfigEditError('這個項目跨多行的 { } 寫法無法自動修改，請直接編輯設定檔。');
  }
  const body = line.slice(0, close);
  const match = body.match(FLOW_FAVORITE_RE);
  if (match) {
    const fullStart = match.index;
    const valueOffset = match[0].lastIndexOf(match[1]);
    const valStart = fullStart + valueOffset;
    const valEnd = valStart + match[1].length;
    return body.slice(0, valStart) + value + body.slice(valEnd) + line.slice(close);
  }
  return `${body.trimEnd()}, favorite: ${value} ${line.slice(close)}`;
}

/**
 * 局部切換項目的 favorite 欄位（支援區塊與流式 - { ... } 寫法）
 */
function setFavoriteInYaml(yamlText, categoryName, itemName, favorite, itemIndex = null) {
  const { lines, newline } = splitLines(yamlText);
  const item = locateItem(lines, categoryName, itemName, itemIndex);
  const value = favorite ? 'true' : 'false';
  const dashLine = lines[item.start];
  const trimmedDash = dashLine.trimStart();

  if (trimmedDash.startsWith('- {') || trimmedDash.startsWith('-{')) {
    lines[item.start] = setFlowField(dashLine, value);
    return finish(lines, newline);
  }

  const cIndent = childIndent(lines, item);
  for (let i = item.start; i <= item.lastLine; i += 1) {
    const isDashLine = i === item.start;
    if (!isDashLine && indentOf(lines[i]) !== cIndent) {
      continue;
    }
    const match = lines[i].match(isDashLine ? DASH_FAVORITE_LINE_RE : FAVORITE_LINE_RE);
    if (match) {
      lines[i] = `${match[1]}${value}${match[3] || ''}`;
      return finish(lines, newline);
    }
  }

  lines.splice(item.lastLine + 1, 0, `${' '.repeat(cIndent)}favorite: ${value}`);
  return finish(lines, newline);
}

/**
 * 從分類移除項目；若為分類最後一筆則改成 items: []（保留分類與註解）
 */
function removeItemFromYaml(yamlText, categoryName, itemName, itemIndex = null) {
  const { lines, newline } = splitLines(yamlText);
  const item = locateItem(lines, categoryName, itemName, itemIndex);

  lines.splice(item.start, item.lastLine - item.start + 1);

  if (item.siblingCount === 1) {
    const itemsLine = lines[item.itemsIndex];
    const comment = trailingComment(itemsLine);
    lines[item.itemsIndex] = `${' '.repeat(indentOf(itemsLine))}items: []${
      comment ? `  ${comment}` : ''
    }`;
  }

  return finish(lines, newline);
}

/**
 * 局部編輯既有項目：同分類就地替換（保留其他註解），換分類則先移除再插入目標分類。
 */
function updateItemInYaml(
  yamlText,
  oldCategoryName,
  oldItemName,
  newCategoryName,
  newItem,
  itemIndex = null
) {
  if (typeof newCategoryName !== 'string' || newCategoryName.trim().length === 0) {
    throw new ConfigEditError('分類名稱不可空白。');
  }

  const targetCategory = newCategoryName.trim();
  if (oldCategoryName === targetCategory) {
    const { lines, newline } = splitLines(yamlText);
    const located = locateItem(lines, oldCategoryName, oldItemName, itemIndex);
    const replacement = itemBlock(newItem, located.itemIndent);
    lines.splice(located.start, located.lastLine - located.start + 1, ...replacement);
    return finish(lines, newline);
  }

  const withoutOld = removeItemFromYaml(yamlText, oldCategoryName, oldItemName, itemIndex);
  return addItemToYaml(withoutOld, targetCategory, newItem);
}

function categoryBlockLastLine(lines, category) {
  let last = lastContentLine(lines, category.index, category.end);
  for (let i = last + 1; i < category.end; i += 1) {
    const trimmed = lines[i].trimStart();
    if (trimmed.length === 0) {
      continue;
    }
    if (trimmed.startsWith('#') && indentOf(lines[i]) > category.dashIndent) {
      last = i;
    } else {
      break;
    }
  }
  return last;
}

function extractRawCategoryItems(lines, category) {
  const keyIndent = category.dashIndent + 2;
  let itemsIndex = -1;
  for (let i = category.index + 1; i < category.end; i += 1) {
    if (indentOf(lines[i]) === keyIndent && ITEMS_KEY_RE.test(lines[i])) {
      itemsIndex = i;
      break;
    }
  }
  if (itemsIndex < 0 || EMPTY_FLOW_ITEMS_RE.test(lines[itemsIndex])) {
    return { itemIndent: keyIndent + 2, rawLines: [] };
  }

  let itemIndent = null;
  let itemsEnd = category.end;
  for (let i = itemsIndex + 1; i < category.end; i += 1) {
    if (!isContent(lines[i])) {
      continue;
    }
    const indent = indentOf(lines[i]);
    const isDash = lines[i].trimStart().startsWith('-');
    if (itemIndent === null) {
      itemIndent = isDash ? indent : null;
    }
    if (itemIndent === null || indent < itemIndent || (indent === itemIndent && !isDash)) {
      itemsEnd = i;
      break;
    }
  }

  if (itemIndent === null) {
    return { itemIndent: keyIndent + 2, rawLines: [] };
  }

  const last = lastContentLine(lines, itemsIndex, itemsEnd);
  if (last <= itemsIndex) {
    return { itemIndent, rawLines: [] };
  }

  return {
    itemIndent,
    rawLines: lines.slice(itemsIndex + 1, last + 1),
  };
}

function insertRawItemsIntoCategory(lines, category, rawLines, sourceIndent) {
  if (!rawLines || rawLines.length === 0) {
    return;
  }

  const keyIndent = category.dashIndent + 2;
  let itemsIndex = -1;
  for (let i = category.index + 1; i < category.end; i += 1) {
    if (indentOf(lines[i]) === keyIndent && ITEMS_KEY_RE.test(lines[i])) {
      itemsIndex = i;
      break;
    }
  }

  const reindent = (targetIndent) =>
    rawLines.map((line) => {
      if (line.trim().length === 0) {
        return '';
      }
      const delta = targetIndent - sourceIndent;
      if (delta === 0) {
        return line;
      }
      if (delta > 0) {
        return `${' '.repeat(delta)}${line}`;
      }
      const removeCount = Math.min(-delta, indentOf(line));
      return line.slice(removeCount);
    });

  if (itemsIndex < 0) {
    const at = lastContentLine(lines, category.index, category.end) + 1;
    lines.splice(at, 0, `${' '.repeat(keyIndent)}items:`, ...reindent(keyIndent + 2));
    return;
  }

  if (EMPTY_FLOW_ITEMS_RE.test(lines[itemsIndex])) {
    const comment = trailingComment(lines[itemsIndex]);
    lines[itemsIndex] = `${' '.repeat(keyIndent)}items:${comment ? `  ${comment}` : ''}`;
    lines.splice(itemsIndex + 1, 0, ...reindent(keyIndent + 2));
    return;
  }

  let targetIndent = keyIndent + 2;
  for (let i = itemsIndex + 1; i < category.end; i += 1) {
    const trimmed = lines[i].trimStart();
    if (trimmed.startsWith('- ') || trimmed === '-') {
      targetIndent = indentOf(lines[i]);
      break;
    }
  }

  const insertAt = lastContentLine(lines, itemsIndex, category.end) + 1;
  lines.splice(insertAt, 0, ...reindent(targetIndent));
}

/**
 * 新增一個空白分類（items: []）於 categories 尾端
 */
function addCategoryToYaml(yamlText, categoryName) {
  if (typeof categoryName !== 'string' || categoryName.trim().length === 0) {
    throw new ConfigEditError('分類名稱不可空白。');
  }

  const trimmed = categoryName.trim();
  const { lines, newline } = splitLines(yamlText);
  const categoriesIndex = lines.findIndex((l) => CATEGORIES_HEADER_RE.test(l));

  const emptyBlock = (dashIndent) => {
    const pad = ' '.repeat(dashIndent);
    return [`${pad}- name: ${quoteYaml(trimmed)}`, `${pad}  items: []`];
  };

  if (categoriesIndex < 0) {
    if (lines.length > 0 && lines[lines.length - 1].trim().length > 0) {
      lines.push('');
    }
    lines.push('categories:');
    lines.push(...emptyBlock(2));
    return finish(lines, newline);
  }

  if (/^categories:\s*\[\s*\]/.test(lines[categoriesIndex])) {
    const comment = trailingComment(lines[categoriesIndex]);
    lines[categoriesIndex] = `categories:${comment ? `  ${comment}` : ''}`;
  }

  const blockEnd = findBlockEnd(lines, categoriesIndex, 0);
  const categories = findCategories(lines, categoriesIndex + 1, blockEnd);
  if (categories.some((c) => c.name === trimmed)) {
    throw new ConfigEditError(`分類「${trimmed}」已存在。`);
  }

  const dashIndent = categories.length > 0 ? categories[0].dashIndent : 2;
  const lastCat = categories.length > 0 ? categories[categories.length - 1] : null;
  const insertAt = lastCat
    ? categoryBlockLastLine(lines, lastCat) + 1
    : lastContentLine(lines, categoriesIndex, blockEnd) + 1;
  const prefixBlank = categories.length > 0 ? [''] : [];
  lines.splice(insertAt, 0, ...prefixBlank, ...emptyBlock(dashIndent));
  return finish(lines, newline);
}

/**
 * 原地重新命名既有分類（保留所有項目與註解）
 */
function renameCategoryInYaml(yamlText, oldName, newName) {
  if (typeof oldName !== 'string' || oldName.trim().length === 0) {
    throw new ConfigEditError('原分類名稱不可空白。');
  }
  if (typeof newName !== 'string' || newName.trim().length === 0) {
    throw new ConfigEditError('新分類名稱不可空白。');
  }

  const fromName = oldName.trim();
  const toName = newName.trim();
  if (fromName === toName) {
    return yamlText;
  }

  const { lines, newline } = splitLines(yamlText);
  const categoriesIndex = lines.findIndex((l) => CATEGORIES_HEADER_RE.test(l));
  if (categoriesIndex < 0) {
    throw new ConfigEditError('設定檔中找不到 categories。');
  }

  const blockEnd = findBlockEnd(lines, categoriesIndex, 0);
  const categories = findCategories(lines, categoriesIndex + 1, blockEnd);
  const target = categories.find((c) => c.name === fromName);
  if (!target) {
    throw new ConfigEditError(`設定檔中找不到分類「${fromName}」。`);
  }
  if (categories.some((c) => c.name === toName)) {
    throw new ConfigEditError(`分類「${toName}」已存在，請使用其他名稱。`);
  }

  const comment = trailingComment(lines[target.index]);
  lines[target.index] = `${' '.repeat(target.dashIndent)}- name: ${quoteYaml(toName)}${
    comment ? `  ${comment}` : ''
  }`;
  return finish(lines, newline);
}

/**
 * 刪除指定分類；可選擇透過 options.moveToCategory 先將該分類內的手動項目移轉到其他分類。
 */
function removeCategoryFromYaml(yamlText, categoryName, options = {}) {
  if (typeof categoryName !== 'string' || categoryName.trim().length === 0) {
    throw new ConfigEditError('分類名稱不可空白。');
  }

  const targetName = categoryName.trim();
  const moveTo =
    typeof options.moveToCategory === 'string' && options.moveToCategory.trim().length > 0
      ? options.moveToCategory.trim()
      : null;

  if (moveTo && moveTo === targetName) {
    throw new ConfigEditError('轉移目標分類不可與待刪除分類相同。');
  }

  let workingYaml = yamlText;
  const initial = splitLines(workingYaml);
  const initCatIdx = initial.lines.findIndex((l) => CATEGORIES_HEADER_RE.test(l));
  if (initCatIdx < 0) {
    throw new ConfigEditError('設定檔中找不到 categories。');
  }
  const initBlockEnd = findBlockEnd(initial.lines, initCatIdx, 0);
  const initCategories = findCategories(initial.lines, initCatIdx + 1, initBlockEnd);
  const initTarget = initCategories.find((c) => c.name === targetName);
  if (!initTarget) {
    throw new ConfigEditError(`設定檔中找不到分類「${targetName}」。`);
  }

  const extracted = extractRawCategoryItems(initial.lines, initTarget);

  if (moveTo && extracted.rawLines.length > 0) {
    if (!initCategories.some((c) => c.name === moveTo)) {
      workingYaml = addCategoryToYaml(workingYaml, moveTo);
    }
    const moveSplit = splitLines(workingYaml);
    const mCatIdx = moveSplit.lines.findIndex((l) => CATEGORIES_HEADER_RE.test(l));
    const mBlockEnd = findBlockEnd(moveSplit.lines, mCatIdx, 0);
    const mCategories = findCategories(moveSplit.lines, mCatIdx + 1, mBlockEnd);
    const destCat = mCategories.find((c) => c.name === moveTo);
    insertRawItemsIntoCategory(moveSplit.lines, destCat, extracted.rawLines, extracted.itemIndent);
    workingYaml = finish(moveSplit.lines, moveSplit.newline);
  }

  const { lines, newline } = splitLines(workingYaml);
  const categoriesIndex = lines.findIndex((l) => CATEGORIES_HEADER_RE.test(l));
  const blockEnd = findBlockEnd(lines, categoriesIndex, 0);
  const categories = findCategories(lines, categoriesIndex + 1, blockEnd);
  const target = categories.find((c) => c.name === targetName);
  if (!target) {
    throw new ConfigEditError(`設定檔中找不到分類「${targetName}」。`);
  }

  const lastLine = categoryBlockLastLine(lines, target);
  let deleteCount = lastLine - target.index + 1;
  if (target.index + deleteCount < lines.length && lines[target.index + deleteCount].trim() === '') {
    deleteCount += 1;
  }
  lines.splice(target.index, deleteCount);

  if (categories.length === 1) {
    const comment = trailingComment(lines[categoriesIndex]);
    lines[categoriesIndex] = `categories: []${comment ? `  ${comment}` : ''}`;
  }

  return finish(lines, newline);
}

/**
 * 依 orderedNames 重新排列 categories 區塊順序（未列入的既有分類保持原順序接在後方）
 */
function reorderCategoriesInYaml(yamlText, orderedNames) {
  if (!Array.isArray(orderedNames) || orderedNames.length === 0) {
    throw new ConfigEditError('排序清單不可為空。');
  }

  const { lines, newline } = splitLines(yamlText);
  const categoriesIndex = lines.findIndex((l) => CATEGORIES_HEADER_RE.test(l));
  if (categoriesIndex < 0) {
    throw new ConfigEditError('設定檔中找不到 categories。');
  }

  const blockEnd = findBlockEnd(lines, categoriesIndex, 0);
  const categories = findCategories(lines, categoriesIndex + 1, blockEnd);
  if (categories.length <= 1) {
    return yamlText;
  }

  const blockMap = new Map();
  for (const cat of categories) {
    const last = categoryBlockLastLine(lines, cat);
    blockMap.set(cat.name, lines.slice(cat.index, last + 1));
  }

  const seen = new Set();
  const finalOrder = [];
  for (const rawName of orderedNames) {
    const name = typeof rawName === 'string' ? rawName.trim() : '';
    if (name && blockMap.has(name) && !seen.has(name)) {
      seen.add(name);
      finalOrder.push(name);
    }
  }
  for (const cat of categories) {
    if (!seen.has(cat.name)) {
      seen.add(cat.name);
      finalOrder.push(cat.name);
    }
  }

  const replacement = [];
  finalOrder.forEach((name, idx) => {
    if (idx > 0) {
      replacement.push('');
    }
    replacement.push(...blockMap.get(name));
  });

  const firstStart = categories[0].index;
  const lastEnd = categoryBlockLastLine(lines, categories[categories.length - 1]);
  lines.splice(firstStart, lastEnd - firstStart + 1, ...replacement);
  return finish(lines, newline);
}

/**
 * 檢查 YAML categories 區段中是否已定義指定分類名稱
 */
function hasCategoryInYaml(yamlText, categoryName) {
  if (typeof categoryName !== 'string' || categoryName.trim().length === 0) {
    return false;
  }
  const { lines } = splitLines(yamlText);
  const categoriesIndex = lines.findIndex((l) => CATEGORIES_HEADER_RE.test(l));
  if (categoriesIndex < 0) {
    return false;
  }
  const blockEnd = findBlockEnd(lines, categoriesIndex, 0);
  const categories = findCategories(lines, categoriesIndex + 1, blockEnd);
  return categories.some((c) => c.name === categoryName.trim());
}

/**
 * 局部更新或插入 ssh: 區段
 */
function updateSshSettingsInYaml(yamlText, sshSettings) {
  const { lines, newline } = splitLines(yamlText);
  const formatList = (arr) =>
    Array.isArray(arr) && arr.length > 0
      ? `[${arr.map((s) => quoteYaml(String(s).trim())).join(', ')}]`
      : '[]';

  const sshBlock = [
    'ssh:',
    `  importConfig: ${sshSettings.importConfig ? 'true' : 'false'}`,
    `  configPath: ${quoteYaml(sshSettings.configPath || '%USERPROFILE%\\.ssh\\config')}`,
    `  category: ${quoteYaml((sshSettings.category || '主機連線').trim())}`,
    `  prodHosts: ${formatList(sshSettings.prodHosts)}`,
    `  exclude: ${formatList(sshSettings.exclude)}`,
  ];

  const sshIndex = lines.findIndex((l) => SSH_HEADER_RE.test(l));
  if (sshIndex >= 0) {
    const blockEnd = findBlockEnd(lines, sshIndex, 0);
    const lastLine = lastContentLine(lines, sshIndex, blockEnd);
    lines.splice(sshIndex, lastLine - sshIndex + 1, ...sshBlock);
    return finish(lines, newline);
  }

  const categoriesIndex = lines.findIndex((l) => CATEGORIES_HEADER_RE.test(l));
  if (categoriesIndex >= 0) {
    lines.splice(categoriesIndex, 0, ...sshBlock, '');
  } else {
    lines.push(...sshBlock);
  }
  return finish(lines, newline);
}

/**
 * 先備份成 <configPath>.bak 再寫入新內容
 */
function writeConfigSafely(configPath, newContent) {
  if (fs.existsSync(configPath)) {
    fs.copyFileSync(configPath, `${configPath}.bak`);
  }
  fs.writeFileSync(configPath, newContent, 'utf8');
}

module.exports = {
  ConfigEditError,
  quoteYaml,
  itemBlock,
  addItemToYaml,
  updateItemInYaml,
  setFavoriteInYaml,
  removeItemFromYaml,
  addCategoryToYaml,
  renameCategoryInYaml,
  removeCategoryFromYaml,
  reorderCategoriesInYaml,
  hasCategoryInYaml,
  updateSshSettingsInYaml,
  writeConfigSafely,
};
