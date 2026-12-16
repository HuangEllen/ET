import {
  formatJson,
  minifyJson,
  sanitizeLenientJson,
  formatSql,
  minifySql,
  extractLogSql,
  formatJs,
  minifyJs,
  formatCss,
  minifyCss,
} from '../../src/utils/codeFormatters';

describe('codeFormatters — 本地程式碼格式化工具單元測試', () => {
  describe('1. JSON 格式化與壓縮', () => {
    test('標準 JSON 格式化', () => {
      const input = '{"name":"ellen","version":1,"tools":["json","sql"]}';
      const res = formatJson(input, { indent: 2 });
      expect(res.success).toBe(true);
      expect(res.result).toContain('  "name": "ellen"');
      expect(res.stats.lines).toBe(8);
    });

    test('鬆散 JSON (lenient) 語法自動修復', () => {
      // 包含單引號、末尾逗號、未加引號鍵名
      const input = "{ name: 'ellen', active: true, items: [1, 2,], }";
      const res = formatJson(input, { indent: 2, lenient: true });
      expect(res.success).toBe(true);
      expect(res.usedLenient).toBe(true);
      expect(res.result).toContain('"name": "ellen"');
    });

    test('鍵名排序 (sortKeys)', () => {
      const input = '{"z": 1, "a": 2, "m": 3}';
      const res = formatJson(input, { indent: 2, sortKeys: true });
      expect(res.success).toBe(true);
      const lines = res.result.split('\n');
      expect(lines[1]).toContain('"a": 2');
      expect(lines[2]).toContain('"m": 3');
      expect(lines[3]).toContain('"z": 1');
    });

    test('JSON 單行壓縮', () => {
      const input = `{\n  "name": "ellen",\n  "tools": [\n    "json"\n  ]\n}`;
      const res = minifyJson(input);
      expect(res.success).toBe(true);
      expect(res.result).toBe('{"name":"ellen","tools":["json"]}');
      expect(res.stats.lines).toBe(1);
    });

    test('無效 JSON 返回錯誤訊息', () => {
      const input = 'invalid { json';
      const res = formatJson(input, { lenient: false });
      expect(res.success).toBe(false);
      expect(res.error).toBeTruthy();
    });
  });

  describe('2. SQL 格式化與日誌擷取', () => {
    test('標準 SQL 格式化與關鍵字大寫', () => {
      const sql = "select u.id, u.name from users u left join orders o on u.id = o.user_id where u.status = 'ACTIVE' and o.amount > 100 group by u.id order by u.name desc limit 10;";
      const res = formatSql(sql, { indent: 2, keywordCase: 'upper' });
      expect(res.success).toBe(true);
      expect(res.result).toContain('SELECT u.id,');
      expect(res.result).toContain('FROM users u');
      expect(res.result).toContain('LEFT JOIN orders o');
      expect(res.result).toContain('  ON u.id = o.user_id');
      expect(res.result).toContain('WHERE u.status = \'ACTIVE\'');
      expect(res.result).toContain('  AND o.amount > 100');
      expect(res.result).toContain('GROUP BY u.id');
      expect(res.result).toContain('ORDER BY u.name DESC');
      expect(res.result).toContain('LIMIT 10;');
    });

    test('SQL 單行壓縮', () => {
      const sql = `
        SELECT u.id, u.name
        FROM users u
        WHERE u.status = 'ACTIVE';
      `;
      const res = minifySql(sql);
      expect(res.success).toBe(true);
      expect(res.result).toContain("SELECT u.id,u.name FROM users u WHERE u.status='ACTIVE';");
    });

    test('從 Hibernate 日誌中擷取 SQL', () => {
      const log = "2026-11-17 10:15:20.123 [main] DEBUG org.hibernate.SQL - select u.id, u.name from users u where u.id = 1";
      const extracted = extractLogSql(log);
      expect(extracted).toBe("select u.id, u.name from users u where u.id = 1");
    });

    test('從 MyBatis 日誌中擷取 SQL 並代入參數', () => {
      const mybatisLog = [
        '==>  Preparing: SELECT id, name FROM sys_user WHERE dept_id = ? AND status = ?',
        '==> Parameters: 101(Integer), 1(Integer)',
      ].join('\n');
      const extracted = extractLogSql(mybatisLog, true);
      expect(extracted).toBe('SELECT id, name FROM sys_user WHERE dept_id = 101 AND status = 1');
    });

    test('從程式碼字串串接擷取 SQL', () => {
      const codeStr = 'String sql = "SELECT id, name " +\n "FROM users " +\n "WHERE active = 1";';
      const extracted = extractLogSql(codeStr);
      expect(extracted).toBe('SELECT id, name FROM users WHERE active = 1');
    });

    test('CASE WHEN 運算式格式化（確保 THEN 與 ELSE 前後有空格）', () => {
      const sql = "SELECT CASE WHEN dfa.ROWID IS NULL THEN 'N' ELSE 'Y' END AS IS_ARCH FROM table1";
      const res = formatSql(sql, { indent: 2, keywordCase: 'upper' });
      expect(res.success).toBe(true);
      expect(res.result).not.toContain('NULLTHEN');
      expect(res.result).not.toContain("'N'ELSE");
      expect(res.result).toContain("NULL THEN 'N'");
      expect(res.result).toContain("ELSE 'Y'");
    });

    test('使用者實際截圖 SQL 查詢格式化（含 CASE WHEN IS NULL、JOIN、ON 等）', () => {
      const sql = `SELECT jm_file.FILERMK, jm_file.FILESIZE, jm_file.UPDDT, jm_file.UPDTM, jm_file.PAGECOUNT,
CASE WHEN dfa.ROWID IS NULL THEN 'N' ELSE 'Y' END AS IS_ARCH
FROM EI.JM_C65CRMKD2 jm_c65crmkd2
JOIN EI.JM_FILE jm_file
ON jm_c65crmkd2.MOJID = jm_file.MOJID
AND jm_c65crmkd2.SYS = jm_file.SYS
AND jm_c65crmkd2.ORYY = jm_file.ORYY
AND jm_c65crmkd2.ORID = jm_file.ORID
AND jm_c65crmkd2.ORNO = jm_file.ORNO
LEFT JOIN EI.DATA_FILE_ARCH dfa`;

      const res = formatSql(sql, { indent: 2, keywordCase: 'upper' });
      expect(res.success).toBe(true);
      expect(res.result).not.toContain('NULLTHEN');
      expect(res.result).not.toContain("'N'ELSE");
      expect(res.result).toContain("WHEN dfa.ROWID IS NULL THEN 'N'");
      expect(res.result).toContain("ELSE 'Y'");
      expect(res.result).toContain("END AS IS_ARCH");
      expect(res.result).toContain("JOIN EI.JM_FILE jm_file");
      expect(res.result).toContain("ON jm_c65crmkd2.MOJID = jm_file.MOJID");
    });
  });

  describe('3. JavaScript 格式化與壓縮', () => {
    test('JavaScript 格式化', async () => {
      const code = 'function calc(a,b){const c=a+b;return {result:c};}';
      const res = await formatJs(code, { indent: 2 });
      expect(res.success).toBe(true);
      expect(res.result).toContain('function calc(a, b) {');
      expect(res.result).toContain('return { result: c };');
    });

    test('JavaScript 壓縮', () => {
      const code = `
        // 計算總和
        function add(a, b) {
          return a + b;
        }
      `;
      const res = minifyJs(code);
      expect(res.success).toBe(true);
      expect(res.result).not.toContain('// 計算總和');
      expect(res.result).toContain('function add(a, b) { return a + b; }');
    });
  });

  describe('4. CSS 格式化與壓縮', () => {
    test('CSS 格式化', async () => {
      const css = '.btn{margin:0;padding:8px 16px;background-color:#1976d2;color:#fff;}';
      const res = await formatCss(css, { indent: 2 });
      expect(res.success).toBe(true);
      expect(res.result).toContain('.btn {');
      expect(res.result).toContain('  margin: 0;');
    });

    test('CSS 壓縮', () => {
      const css = `
        /* 按鈕樣式 */
        .btn {
          margin: 0;
          padding: 8px 16px;
        }
      `;
      const res = minifyCss(css);
      expect(res.success).toBe(true);
      expect(res.result).not.toContain('/* 按鈕樣式 */');
      expect(res.result).toBe('.btn{margin:0;padding:8px 16px}');
    });
  });
});
