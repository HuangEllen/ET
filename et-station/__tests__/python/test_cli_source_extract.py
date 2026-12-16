#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
單元測試：cli_source_extract.py 清單解析與路徑驗證（任務 1.2）
"""

import os
import sys
import json
import tempfile
import pytest

# 確保可以匯入 python-tools 內的目標模組
sys.path.insert(
    0,
    os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../python-tools")),
)

from cli_source_extract import (
    parse_file_list,
    validate_path_entry,
    validate_path_entries,
    parse_projects,
    get_project_id,
    fetch_file_by_path,
    write_to_temp,
    fetch_project_tree,
    find_file_in_tree,
    validate_target_dir,
    restore_to_target,
    cleanup_temp,
    gitlab_login,
    normalize_project_target,
)


# ===========================================================================
# parse_file_list 測試
# ===========================================================================

class TestParseFileList:
    """測試 parse_file_list：換行切分、trim、去空行。"""

    def test_basic_split(self):
        """基本換行切分。"""
        content = "src/main/App.java\nsrc/util/Helper.java"
        result = parse_file_list(list_content=content)
        assert result == ["src/main/App.java", "src/util/Helper.java"]

    def test_trim_whitespace(self):
        """每行前後空白應被移除。"""
        content = "  src/App.java  \n  src/Helper.java  "
        result = parse_file_list(list_content=content)
        assert result == ["src/App.java", "src/Helper.java"]

    def test_remove_empty_lines(self):
        """空白行應被過濾。"""
        content = "src/App.java\n\n\nsrc/Helper.java\n\n"
        result = parse_file_list(list_content=content)
        assert result == ["src/App.java", "src/Helper.java"]

    def test_mixed_empty_and_whitespace_lines(self):
        """混合空行與純空白行皆移除。"""
        content = "src/App.java\n   \n\t\nsrc/Helper.java"
        result = parse_file_list(list_content=content)
        assert result == ["src/App.java", "src/Helper.java"]

    def test_windows_line_endings(self):
        """Windows 換行符 (\\r\\n) 正確處理。"""
        content = "src/App.java\r\nsrc/Helper.java\r\n"
        result = parse_file_list(list_content=content)
        assert result == ["src/App.java", "src/Helper.java"]

    def test_single_entry(self):
        """單一項目（無換行）。"""
        content = "src/App.java"
        result = parse_file_list(list_content=content)
        assert result == ["src/App.java"]

    def test_read_from_file(self, tmp_path):
        """從檔案讀取清單。"""
        list_file = tmp_path / "list.txt"
        list_file.write_text("src/App.java\nsrc/Helper.java\n", encoding="utf-8")
        result = parse_file_list(list_file=str(list_file))
        assert result == ["src/App.java", "src/Helper.java"]

    def test_file_with_empty_lines(self, tmp_path):
        """從檔案讀取，包含空行。"""
        list_file = tmp_path / "list.txt"
        list_file.write_text("src/App.java\n\n\nsrc/Helper.java\n", encoding="utf-8")
        result = parse_file_list(list_file=str(list_file))
        assert result == ["src/App.java", "src/Helper.java"]

    def test_nonexistent_file_exits(self, tmp_path):
        """不存在的檔案應呼叫 output_error 結束程式。"""
        with pytest.raises(SystemExit):
            parse_file_list(list_file=str(tmp_path / "no_such_file.txt"))

    def test_no_input_exits(self):
        """未提供任何輸入應結束程式。"""
        with pytest.raises(SystemExit):
            parse_file_list(list_content=None, list_file=None)

    def test_pure_filenames(self):
        """純檔名（無路徑）也能正確解析。"""
        content = "App.java\nHelper.java"
        result = parse_file_list(list_content=content)
        assert result == ["App.java", "Helper.java"]


# ===========================================================================
# validate_path_entry 測試
# ===========================================================================

class TestValidatePathEntry:
    """測試 validate_path_entry：單一項目的路徑安全驗證。"""

    def test_valid_relative_path(self):
        """合法的相對路徑。"""
        is_valid, reason = validate_path_entry("src/main/App.java")
        assert is_valid is True
        assert reason is None

    def test_valid_filename_only(self):
        """純檔名合法。"""
        is_valid, reason = validate_path_entry("App.java")
        assert is_valid is True
        assert reason is None

    def test_valid_deep_path(self):
        """深層路徑合法。"""
        is_valid, reason = validate_path_entry("a/b/c/d/e/file.txt")
        assert is_valid is True
        assert reason is None

    def test_valid_with_dots_in_filename(self):
        """檔名含 . 但非 .. 應合法。"""
        is_valid, reason = validate_path_entry("src/my.config.json")
        assert is_valid is True
        assert reason is None

    def test_valid_hidden_file(self):
        """隱藏檔（.gitignore）合法。"""
        is_valid, reason = validate_path_entry("src/.gitignore")
        assert is_valid is True
        assert reason is None

    # --- 路徑遍歷 ---

    def test_reject_dotdot_at_start(self):
        """開頭 ../ 應被拒絕。"""
        is_valid, reason = validate_path_entry("../etc/passwd")
        assert is_valid is False
        assert ".." in reason

    def test_reject_dotdot_in_middle(self):
        """中間 /../ 應被拒絕。"""
        is_valid, reason = validate_path_entry("src/../../../etc/passwd")
        assert is_valid is False
        assert ".." in reason

    def test_reject_dotdot_at_end(self):
        """結尾 /.. 應被拒絕。"""
        is_valid, reason = validate_path_entry("src/..")
        assert is_valid is False
        assert ".." in reason

    def test_reject_standalone_dotdot(self):
        """獨立 .. 應被拒絕。"""
        is_valid, reason = validate_path_entry("..")
        assert is_valid is False
        assert ".." in reason

    def test_reject_dotdot_windows_backslash(self):
        """Windows 反斜線路徑遍歷應被拒絕。"""
        is_valid, reason = validate_path_entry("src\\..\\secret.txt")
        assert is_valid is False
        assert ".." in reason

    # --- 危險字元 ---

    def test_reject_null_byte(self):
        """null byte 應被拒絕。"""
        is_valid, reason = validate_path_entry("src/App\x00.java")
        assert is_valid is False
        assert "危險字元" in reason

    def test_reject_pipe(self):
        """管道字元 | 應被拒絕。"""
        is_valid, reason = validate_path_entry("src|file.txt")
        assert is_valid is False
        assert "危險字元" in reason

    def test_reject_semicolon(self):
        """分號 ; 應被拒絕。"""
        is_valid, reason = validate_path_entry("src;rm -rf /")
        assert is_valid is False
        assert "危險字元" in reason

    def test_reject_ampersand(self):
        """& 應被拒絕。"""
        is_valid, reason = validate_path_entry("src&cmd")
        assert is_valid is False
        assert "危險字元" in reason

    def test_reject_dollar(self):
        """$ 應被拒絕。"""
        is_valid, reason = validate_path_entry("src/$HOME/file")
        assert is_valid is False
        assert "危險字元" in reason

    def test_reject_backtick(self):
        """反引號 ` 應被拒絕。"""
        is_valid, reason = validate_path_entry("src/`whoami`.txt")
        assert is_valid is False
        assert "危險字元" in reason

    def test_reject_angle_brackets(self):
        """> 與 < 應被拒絕。"""
        is_valid, _ = validate_path_entry("src/>output")
        assert is_valid is False
        is_valid, _ = validate_path_entry("src/<input")
        assert is_valid is False

    def test_reject_exclamation(self):
        """! 應被拒絕。"""
        is_valid, reason = validate_path_entry("src/!danger")
        assert is_valid is False
        assert "危險字元" in reason

    def test_reject_braces(self):
        """{ 與 } 應被拒絕。"""
        is_valid, _ = validate_path_entry("src/{file}")
        assert is_valid is False

    # --- 合法但含特殊字元（不該被拒絕） ---

    def test_allow_forward_slash(self):
        """/ 是路徑分隔，應允許。"""
        is_valid, reason = validate_path_entry("src/main/file.java")
        assert is_valid is True

    def test_allow_hyphen_underscore(self):
        """- 和 _ 應允許。"""
        is_valid, reason = validate_path_entry("src/my-file_v2.java")
        assert is_valid is True

    def test_allow_spaces(self):
        """空格應允許（trim 後的路徑內空格是合法的）。"""
        is_valid, reason = validate_path_entry("src/my file.java")
        assert is_valid is True

    def test_allow_at_sign(self):
        """@ 應允許。"""
        is_valid, reason = validate_path_entry("src/@types/index.d.ts")
        assert is_valid is True

    def test_allow_parentheses(self):
        """( 和 ) 應允許（常見於某些檔案命名）。"""
        is_valid, reason = validate_path_entry("src/utils (copy).java")
        assert is_valid is True


# ===========================================================================
# validate_path_entries 測試
# ===========================================================================

class TestValidatePathEntries:
    """測試 validate_path_entries：批次驗證與結果分組。"""

    def test_all_valid(self):
        """全部合法。"""
        entries = ["src/App.java", "src/Helper.java", "config.xml"]
        valid, rejected = validate_path_entries(entries)
        assert valid == entries
        assert rejected == []

    def test_all_rejected(self):
        """全部非法。"""
        entries = ["../etc/passwd", "src|cmd", "file\x00.txt"]
        valid, rejected = validate_path_entries(entries)
        assert valid == []
        assert len(rejected) == 3

    def test_mixed(self):
        """混合合法與非法。"""
        entries = [
            "src/App.java",       # valid
            "../etc/passwd",      # rejected: ..
            "src/Helper.java",    # valid
            "file\x00.txt",       # rejected: null
        ]
        valid, rejected = validate_path_entries(entries)
        assert valid == ["src/App.java", "src/Helper.java"]
        assert len(rejected) == 2
        assert rejected[0]["entry"] == "../etc/passwd"
        assert rejected[1]["entry"] == "file\x00.txt"

    def test_rejected_contains_reason(self):
        """被排除項目應包含拒絕原因。"""
        entries = ["../hack"]
        valid, rejected = validate_path_entries(entries)
        assert rejected[0]["entry"] == "../hack"
        assert "reason" in rejected[0]
        assert ".." in rejected[0]["reason"]

    def test_empty_list(self):
        """空清單應回傳空結果。"""
        valid, rejected = validate_path_entries([])
        assert valid == []
        assert rejected == []


# ===========================================================================
# 整合測試：parse_file_list + validate_path_entries
# ===========================================================================

class TestIntegration:
    """端到端測試：從清單解析到路徑驗證。"""

    def test_full_flow_with_content(self):
        """從 --list 內容走完整流程。"""
        content = "src/App.java\n../etc/passwd\n\nsrc/Helper.java\n  \nfile|cmd"
        entries = parse_file_list(list_content=content)
        valid, rejected = validate_path_entries(entries)

        assert valid == ["src/App.java", "src/Helper.java"]
        assert len(rejected) == 2

    def test_full_flow_with_file(self, tmp_path):
        """從 --list_file 走完整流程。"""
        list_file = tmp_path / "input.txt"
        list_file.write_text(
            "src/main/App.java\nsrc/../secret.txt\nconfig.xml\n",
            encoding="utf-8",
        )
        entries = parse_file_list(list_file=str(list_file))
        valid, rejected = validate_path_entries(entries)

        assert valid == ["src/main/App.java", "config.xml"]
        assert len(rejected) == 1
        assert rejected[0]["entry"] == "src/../secret.txt"


# ===========================================================================
# parse_projects 測試（任務 1.4）
# ===========================================================================

class TestParseProjects:
    """測試 parse_projects：解析 --projects 參數。"""

    def test_single_project(self):
        """單一專案解析。"""
        result = parse_projects("frontend=group/frontend-app")
        assert result == [{"name": "frontend", "projectPath": "group/frontend-app"}]

    def test_multiple_projects(self):
        """多個專案解析。"""
        result = parse_projects("proj1=group/proj1,proj2=group/sub/proj2")
        assert result == [
            {"name": "proj1", "projectPath": "group/proj1"},
            {"name": "proj2", "projectPath": "group/sub/proj2"},
        ]

    def test_whitespace_trimmed(self):
        """前後空白應被移除。"""
        result = parse_projects(" proj1 = group/proj1 , proj2 = group/proj2 ")
        assert result == [
            {"name": "proj1", "projectPath": "group/proj1"},
            {"name": "proj2", "projectPath": "group/proj2"},
        ]

    def test_path_with_multiple_levels(self):
        """多層路徑正確解析。"""
        result = parse_projects("myapp=org/team/subteam/myapp")
        assert result == [{"name": "myapp", "projectPath": "org/team/subteam/myapp"}]

    def test_empty_string_exits(self):
        """空字串應結束程式。"""
        with pytest.raises(SystemExit):
            parse_projects("")

    def test_none_exits(self):
        """None 應結束程式。"""
        with pytest.raises(SystemExit):
            parse_projects(None)

    def test_missing_equals_exits(self):
        """缺少 '=' 應結束程式。"""
        with pytest.raises(SystemExit):
            parse_projects("proj1-group/proj1")

    def test_empty_name_exits(self):
        """名稱為空應結束程式。"""
        with pytest.raises(SystemExit):
            parse_projects("=group/proj1")

    def test_empty_path_exits(self):
        """路徑為空應結束程式。"""
        with pytest.raises(SystemExit):
            parse_projects("proj1=")

    def test_trailing_comma_ignored(self):
        """尾部逗號不應產生錯誤。"""
        result = parse_projects("proj1=group/proj1,")
        assert result == [{"name": "proj1", "projectPath": "group/proj1"}]

    def test_path_with_equals_sign(self):
        """path 中含 '=' 應只取第一個作為分隔。"""
        result = parse_projects("proj1=group/proj1=extra")
        assert result == [{"name": "proj1", "projectPath": "group/proj1=extra"}]


# ===========================================================================
# get_project_id 測試（任務 1.4）
# ===========================================================================

class TestGetProjectId:
    """測試 get_project_id：URL 編碼專案路徑。"""

    def test_simple_path(self):
        """簡單路徑的 / 應被編碼為 %2F。"""
        result = get_project_id("group/project")
        assert result == "group%2Fproject"

    def test_multi_level_path(self):
        """多層路徑的所有 / 都應被編碼。"""
        result = get_project_id("org/team/project")
        assert result == "org%2Fteam%2Fproject"

    def test_no_slash(self):
        """無 / 的路徑不需編碼。"""
        result = get_project_id("myproject")
        assert result == "myproject"

    def test_special_chars(self):
        """含特殊字元的路徑應被正確編碼。"""
        result = get_project_id("group/my project")
        assert "%20" in result  # space encoded


# ===========================================================================
# write_to_temp 測試（任務 1.4）
# ===========================================================================

class TestWriteToTemp:
    """測試 write_to_temp：暫存目錄寫入與路徑安全。"""

    def test_basic_write(self, tmp_path):
        """基本寫入：檔案內容正確。"""
        temp_dir = str(tmp_path)
        content = b"public class App {}"
        result = write_to_temp(temp_dir, "proj1", "src/main/App.java", content)

        expected = os.path.join(temp_dir, "proj1", "src", "main", "App.java")
        assert result == expected
        assert os.path.isfile(expected)
        with open(expected, "rb") as f:
            assert f.read() == content

    def test_directory_created(self, tmp_path):
        """中間目錄應自動建立。"""
        temp_dir = str(tmp_path)
        write_to_temp(temp_dir, "proj1", "a/b/c/d/file.txt", b"content")

        expected = os.path.join(temp_dir, "proj1", "a", "b", "c", "d", "file.txt")
        assert os.path.isfile(expected)

    def test_preserves_directory_structure(self, tmp_path):
        """目錄結構應完整保留。"""
        temp_dir = str(tmp_path)
        write_to_temp(temp_dir, "myapp", "src/main/java/com/example/App.java", b"code")

        expected = os.path.join(temp_dir, "myapp", "src", "main", "java", "com", "example", "App.java")
        assert os.path.isfile(expected)

    def test_path_traversal_blocked(self, tmp_path):
        """路徑遍歷 (..) 應被阻擋。"""
        temp_dir = str(tmp_path)
        with pytest.raises(SystemExit):
            write_to_temp(temp_dir, "proj1", "../../etc/passwd", b"malicious")

    def test_binary_content(self, tmp_path):
        """二進位內容應正確寫入。"""
        temp_dir = str(tmp_path)
        content = bytes(range(256))  # 0x00 - 0xFF
        write_to_temp(temp_dir, "proj1", "binary.bin", content)

        expected = os.path.join(temp_dir, "proj1", "binary.bin")
        with open(expected, "rb") as f:
            assert f.read() == content

    def test_empty_content(self, tmp_path):
        """空內容檔案應正確建立。"""
        temp_dir = str(tmp_path)
        write_to_temp(temp_dir, "proj1", "empty.txt", b"")

        expected = os.path.join(temp_dir, "proj1", "empty.txt")
        assert os.path.isfile(expected)
        assert os.path.getsize(expected) == 0


# ===========================================================================
# fetch_file_by_path 測試（任務 1.4）
# ===========================================================================

class TestFetchFileByPath:
    """測試 fetch_file_by_path：GitLab raw file API 呼叫。"""

    def test_success_returns_content(self, monkeypatch):
        """200 回應應回傳 bytes 內容。"""
        class MockResp:
            status_code = 200
            content = b"file content here"

        def mock_api_get(url, auth_info, verify_ssl):
            return MockResp()

        import cli_source_extract
        monkeypatch.setattr(cli_source_extract, "api_get", mock_api_get)

        auth = {"type": "private", "token": "test-token"}
        result = fetch_file_by_path(
            "http://gitlab.example.com", "group/project",
            "src/main/App.java", "v1.0", auth, False
        )
        assert result == b"file content here"

    def test_404_returns_none(self, monkeypatch):
        """404 回應應回傳 None。"""
        class MockResp:
            status_code = 404
            content = b""

        def mock_api_get(url, auth_info, verify_ssl):
            return MockResp()

        import cli_source_extract
        monkeypatch.setattr(cli_source_extract, "api_get", mock_api_get)

        auth = {"type": "oauth", "token": "test-token"}
        result = fetch_file_by_path(
            "http://gitlab.example.com", "group/project",
            "nonexistent.java", "v1.0", auth, False
        )
        assert result is None

    def test_exception_returns_none(self, monkeypatch):
        """例外應回傳 None。"""
        def mock_api_get(url, auth_info, verify_ssl):
            raise ConnectionError("Network error")

        import cli_source_extract
        monkeypatch.setattr(cli_source_extract, "api_get", mock_api_get)

        auth = {"type": "private", "token": "test-token"}
        result = fetch_file_by_path(
            "http://gitlab.example.com", "group/project",
            "src/App.java", "v1.0", auth, False
        )
        assert result is None

    def test_url_encoding_in_call(self, monkeypatch):
        """確認 URL 中專案路徑與檔案路徑都有正確編碼。"""
        captured_urls = []

        class MockResp:
            status_code = 200
            content = b"ok"

        def mock_api_get(url, auth_info, verify_ssl):
            captured_urls.append(url)
            return MockResp()

        import cli_source_extract
        monkeypatch.setattr(cli_source_extract, "api_get", mock_api_get)

        auth = {"type": "private", "token": "t"}
        fetch_file_by_path(
            "http://gitlab.example.com", "org/team/project",
            "src/main/App.java", "v1.0", auth, False
        )

        url = captured_urls[0]
        # 專案路徑中的 / 應被編碼
        assert "org%2Fteam%2Fproject" in url
        # 檔案路徑中的 / 應被編碼
        assert "src%2Fmain%2FApp.java" in url
        # ref 參數應存在
        assert "ref=v1.0" in url


# ===========================================================================
# fetch_project_tree 測試（任務 1.5）
# ===========================================================================

class TestFetchProjectTree:
    """測試 fetch_project_tree：專案 tree 抓取與分頁。"""

    def test_single_page_returns_blobs(self, monkeypatch):
        """單頁回傳，僅保留 type=blob 的項目。"""
        tree_data = [
            {"path": "src/App.java", "name": "App.java", "type": "blob"},
            {"path": "src", "name": "src", "type": "tree"},
            {"path": "src/Helper.java", "name": "Helper.java", "type": "blob"},
        ]

        class MockResp:
            status_code = 200
            headers = {}
            def json(self):
                return tree_data

        def mock_api_get(url, auth_info, verify_ssl):
            return MockResp()

        import cli_source_extract
        monkeypatch.setattr(cli_source_extract, "api_get", mock_api_get)

        auth = {"type": "private", "token": "t"}
        result = fetch_project_tree("http://gitlab.example.com", "group/proj", "v1.0", auth, False)

        assert len(result) == 2
        assert all(e["type"] == "blob" for e in result)
        assert result[0]["path"] == "src/App.java"
        assert result[1]["path"] == "src/Helper.java"

    def test_pagination_with_next_page_header(self, monkeypatch):
        """多頁分頁：透過 x-next-page header 繼續抓取。"""
        page1_data = [{"path": f"file{i}.java", "name": f"file{i}.java", "type": "blob"} for i in range(100)]
        page2_data = [{"path": "last.java", "name": "last.java", "type": "blob"}]

        call_count = [0]

        def mock_api_get(url, auth_info, verify_ssl):
            call_count[0] += 1

            class MockResp:
                status_code = 200

                def json(self_inner):
                    if call_count[0] == 1:
                        return page1_data
                    return page2_data

                @property
                def headers(self_inner):
                    if call_count[0] == 1:
                        return {"x-next-page": "2"}
                    return {}

            return MockResp()

        import cli_source_extract
        monkeypatch.setattr(cli_source_extract, "api_get", mock_api_get)

        auth = {"type": "private", "token": "t"}
        result = fetch_project_tree("http://gitlab.example.com", "group/proj", "v1.0", auth, False)

        assert len(result) == 101  # 100 from page 1 + 1 from page 2
        assert call_count[0] == 2

    def test_empty_response_stops_pagination(self, monkeypatch):
        """空回應表示已無更多資料。"""
        class MockResp:
            status_code = 200
            headers = {}
            def json(self):
                return []

        def mock_api_get(url, auth_info, verify_ssl):
            return MockResp()

        import cli_source_extract
        monkeypatch.setattr(cli_source_extract, "api_get", mock_api_get)

        auth = {"type": "private", "token": "t"}
        result = fetch_project_tree("http://gitlab.example.com", "group/proj", "v1.0", auth, False)

        assert result == []

    def test_http_error_returns_empty(self, monkeypatch):
        """HTTP 錯誤應回傳空清單。"""
        class MockResp:
            status_code = 404
            headers = {}

        def mock_api_get(url, auth_info, verify_ssl):
            return MockResp()

        import cli_source_extract
        monkeypatch.setattr(cli_source_extract, "api_get", mock_api_get)

        auth = {"type": "private", "token": "t"}
        result = fetch_project_tree("http://gitlab.example.com", "group/proj", "v1.0", auth, False)

        assert result == []

    def test_network_error_returns_empty(self, monkeypatch):
        """網路例外應回傳空清單。"""
        def mock_api_get(url, auth_info, verify_ssl):
            raise ConnectionError("No network")

        import cli_source_extract
        monkeypatch.setattr(cli_source_extract, "api_get", mock_api_get)

        auth = {"type": "private", "token": "t"}
        result = fetch_project_tree("http://gitlab.example.com", "group/proj", "v1.0", auth, False)

        assert result == []

    def test_url_contains_correct_params(self, monkeypatch):
        """確認 URL 包含正確的查詢參數。"""
        captured_urls = []

        class MockResp:
            status_code = 200
            headers = {}
            def json(self):
                return []

        def mock_api_get(url, auth_info, verify_ssl):
            captured_urls.append(url)
            return MockResp()

        import cli_source_extract
        monkeypatch.setattr(cli_source_extract, "api_get", mock_api_get)

        auth = {"type": "private", "token": "t"}
        fetch_project_tree("http://gitlab.example.com", "org/team/project", "release/v2.0", auth, False)

        url = captured_urls[0]
        assert "org%2Fteam%2Fproject" in url
        assert "recursive=true" in url
        assert "per_page=100" in url
        assert "page=1" in url

    def test_fallback_pagination_when_100_entries(self, monkeypatch):
        """無 x-next-page 但有 100 筆時，備援繼續下一頁。"""
        call_count = [0]
        page1_data = [{"path": f"f{i}.java", "name": f"f{i}.java", "type": "blob"} for i in range(100)]

        def mock_api_get(url, auth_info, verify_ssl):
            call_count[0] += 1

            class MockResp:
                status_code = 200
                headers = {}  # 無 x-next-page

                def json(self_inner):
                    if call_count[0] == 1:
                        return page1_data
                    return []  # 第二頁為空

            return MockResp()

        import cli_source_extract
        monkeypatch.setattr(cli_source_extract, "api_get", mock_api_get)

        auth = {"type": "private", "token": "t"}
        result = fetch_project_tree("http://gitlab.example.com", "group/proj", "v1.0", auth, False)

        assert len(result) == 100
        assert call_count[0] == 2  # 嘗試了第二頁


# ===========================================================================
# find_file_in_tree 測試（任務 1.5）
# ===========================================================================

class TestFindFileInTree:
    """測試 find_file_in_tree：檔名比對。"""

    def test_exact_filename_match(self):
        """精確檔名比對。"""
        tree = [
            {"path": "src/main/App.java", "name": "App.java", "type": "blob"},
            {"path": "src/util/Helper.java", "name": "Helper.java", "type": "blob"},
        ]
        result = find_file_in_tree("App.java", tree)
        assert len(result) == 1
        assert result[0]["path"] == "src/main/App.java"

    def test_no_match_returns_empty(self):
        """無比對結果回傳空清單。"""
        tree = [
            {"path": "src/main/App.java", "name": "App.java", "type": "blob"},
        ]
        result = find_file_in_tree("NotExist.java", tree)
        assert result == []

    def test_multiple_matches_same_filename(self):
        """同名檔案在不同目錄：回傳全部（歧義策略：全部收錄）。"""
        tree = [
            {"path": "module-a/src/Config.java", "name": "Config.java", "type": "blob"},
            {"path": "module-b/src/Config.java", "name": "Config.java", "type": "blob"},
            {"path": "core/Config.java", "name": "Config.java", "type": "blob"},
        ]
        result = find_file_in_tree("Config.java", tree)
        assert len(result) == 3

    def test_case_sensitive_match(self):
        """比對區分大小寫。"""
        tree = [
            {"path": "src/app.java", "name": "app.java", "type": "blob"},
            {"path": "src/App.java", "name": "App.java", "type": "blob"},
        ]
        result = find_file_in_tree("App.java", tree)
        assert len(result) == 1
        assert result[0]["path"] == "src/App.java"

    def test_empty_tree_returns_empty(self):
        """空 tree 回傳空清單。"""
        result = find_file_in_tree("App.java", [])
        assert result == []

    def test_basename_extraction(self):
        """深層路徑的 basename 正確提取。"""
        tree = [
            {"path": "a/b/c/d/e/Target.java", "name": "Target.java", "type": "blob"},
        ]
        result = find_file_in_tree("Target.java", tree)
        assert len(result) == 1
        assert result[0]["path"] == "a/b/c/d/e/Target.java"

    def test_partial_filename_no_match(self):
        """部分檔名不符合（App 不該比對到 App.java）。"""
        tree = [
            {"path": "src/App.java", "name": "App.java", "type": "blob"},
        ]
        result = find_file_in_tree("App", tree)
        assert result == []

    def test_filename_with_dots(self):
        """含多個 . 的檔名正確比對。"""
        tree = [
            {"path": "config/app.config.json", "name": "app.config.json", "type": "blob"},
            {"path": "other/config.json", "name": "config.json", "type": "blob"},
        ]
        result = find_file_in_tree("app.config.json", tree)
        assert len(result) == 1
        assert result[0]["path"] == "config/app.config.json"


# ===========================================================================
# 整合測試：tree fallback 流程（任務 1.5）
# ===========================================================================

class TestTreeFallbackIntegration:
    """測試 tree fallback 的整合邏輯：有 / 的失敗項視為不存在，純檔名做 tree 比對。"""

    def test_bare_filename_classified_for_tree_match(self):
        """純檔名（無 /）應被分類到 tree 比對候選。"""
        # 模擬 needs_tree_fallback 的分類邏輯
        fallback_items = ["App.java", "src/Missing.java", "Helper.java"]

        bare_filenames = [e for e in fallback_items if "/" not in e and "\\" not in e]
        path_not_found = [e for e in fallback_items if "/" in e or "\\" in e]

        assert bare_filenames == ["App.java", "Helper.java"]
        assert path_not_found == ["src/Missing.java"]

    def test_path_with_slash_not_retried(self):
        """有 / 的項目失敗後不重試 tree 比對。"""
        fallback_items = ["src/main/App.java", "lib/util/Helper.java"]

        bare_filenames = [e for e in fallback_items if "/" not in e and "\\" not in e]

        assert bare_filenames == []  # 不應有任何項目嘗試 tree 比對


# ===========================================================================
# validate_target_dir 測試（任務 1.6）
# ===========================================================================

class TestValidateTargetDir:
    """測試 validate_target_dir：目標目錄路徑安全驗證。"""

    def test_valid_absolute_path(self, tmp_path):
        """合法的絕對路徑應回傳 realpath。"""
        target = str(tmp_path / "output")
        result = validate_target_dir(target)
        assert os.path.isabs(result)

    def test_valid_relative_path(self):
        """合法的相對路徑應回傳絕對路徑。"""
        result = validate_target_dir("output/target")
        assert os.path.isabs(result)

    def test_reject_dotdot_in_path(self):
        """含 .. 的目標路徑應被拒絕。"""
        with pytest.raises(SystemExit):
            validate_target_dir("output/../../../etc")

    def test_reject_dotdot_at_start(self):
        """開頭 ../ 的目標路徑應被拒絕。"""
        with pytest.raises(SystemExit):
            validate_target_dir("../secret")

    def test_reject_dotdot_windows_backslash(self):
        """Windows 反斜線 .. 也應被拒絕。"""
        with pytest.raises(SystemExit):
            validate_target_dir("output\\..\\secret")

    def test_allow_dots_in_dirname(self):
        """目錄名含 . 但非 .. 應允許。"""
        result = validate_target_dir("output/.hidden/files")
        assert os.path.isabs(result)

    def test_allow_double_dots_in_name(self):
        """檔名中含 .. 但非獨立路徑元件（如 file..txt）應允許。"""
        # "my..dir" 不等於 ".."，不該被拒絕
        result = validate_target_dir("output/my..dir/files")
        assert os.path.isabs(result)


# ===========================================================================
# restore_to_target 測試（任務 1.6）
# ===========================================================================

class TestRestoreToTarget:
    """測試 restore_to_target：暫存目錄到目標目錄的還原。"""

    def test_basic_restore(self, tmp_path):
        """基本還原：暫存內容正確複製到目標目錄。"""
        # 建立暫存結構
        temp_dir = tmp_path / "temp"
        temp_dir.mkdir()
        proj_dir = temp_dir / "proj1" / "src" / "main"
        proj_dir.mkdir(parents=True)
        (proj_dir / "App.java").write_text("public class App {}")

        # 目標目錄
        target_dir = tmp_path / "target"

        result = restore_to_target(str(temp_dir), str(target_dir))

        # 驗證目標目錄已建立且檔案已複製
        expected_file = target_dir / "proj1" / "src" / "main" / "App.java"
        assert expected_file.exists()
        assert expected_file.read_text() == "public class App {}"
        assert os.path.isabs(result)

    def test_multiple_projects(self, tmp_path):
        """多專案還原：每個專案對應一個頂層資料夾。"""
        temp_dir = tmp_path / "temp"
        temp_dir.mkdir()

        # 專案 1
        (temp_dir / "projA" / "src").mkdir(parents=True)
        (temp_dir / "projA" / "src" / "FileA.java").write_bytes(b"A")

        # 專案 2
        (temp_dir / "projB" / "lib").mkdir(parents=True)
        (temp_dir / "projB" / "lib" / "FileB.java").write_bytes(b"B")

        target_dir = tmp_path / "target"
        restore_to_target(str(temp_dir), str(target_dir))

        assert (target_dir / "projA" / "src" / "FileA.java").read_bytes() == b"A"
        assert (target_dir / "projB" / "lib" / "FileB.java").read_bytes() == b"B"

    def test_overwrite_existing_files(self, tmp_path):
        """覆寫策略：已存在的同名檔案應被覆寫。"""
        temp_dir = tmp_path / "temp"
        (temp_dir / "proj1" / "src").mkdir(parents=True)
        (temp_dir / "proj1" / "src" / "App.java").write_text("NEW CONTENT")

        # 預先在目標目錄建立同名檔案
        target_dir = tmp_path / "target"
        (target_dir / "proj1" / "src").mkdir(parents=True)
        (target_dir / "proj1" / "src" / "App.java").write_text("OLD CONTENT")

        restore_to_target(str(temp_dir), str(target_dir))

        # 確認被覆寫
        assert (target_dir / "proj1" / "src" / "App.java").read_text() == "NEW CONTENT"

    def test_preserve_existing_unreleated_files(self, tmp_path):
        """目標目錄中不相關的檔案不應被刪除。"""
        temp_dir = tmp_path / "temp"
        (temp_dir / "proj1" / "src").mkdir(parents=True)
        (temp_dir / "proj1" / "src" / "New.java").write_text("new")

        # 目標目錄中已有其他檔案
        target_dir = tmp_path / "target"
        (target_dir / "proj1" / "src").mkdir(parents=True)
        (target_dir / "proj1" / "src" / "Existing.java").write_text("existing")

        restore_to_target(str(temp_dir), str(target_dir))

        # 新檔案存在
        assert (target_dir / "proj1" / "src" / "New.java").read_text() == "new"
        # 既有檔案未被刪除
        assert (target_dir / "proj1" / "src" / "Existing.java").read_text() == "existing"

    def test_target_dir_created_if_not_exists(self, tmp_path):
        """目標目錄不存在時應自動建立。"""
        temp_dir = tmp_path / "temp"
        (temp_dir / "proj1").mkdir(parents=True)
        (temp_dir / "proj1" / "file.txt").write_text("content")

        target_dir = tmp_path / "nonexistent" / "nested" / "target"
        assert not target_dir.exists()

        restore_to_target(str(temp_dir), str(target_dir))

        assert target_dir.exists()
        assert (target_dir / "proj1" / "file.txt").read_text() == "content"

    def test_reject_traversal_in_target(self, tmp_path):
        """目標目錄含 .. 應被拒絕。"""
        temp_dir = tmp_path / "temp"
        temp_dir.mkdir()

        with pytest.raises(SystemExit):
            restore_to_target(str(temp_dir), str(tmp_path / "output" / ".." / ".." / "escape"))

    def test_empty_temp_dir_no_error(self, tmp_path):
        """暫存目錄為空（無專案資料夾）不應報錯。"""
        temp_dir = tmp_path / "temp"
        temp_dir.mkdir()

        target_dir = tmp_path / "target"

        # 不應拋出例外
        result = restore_to_target(str(temp_dir), str(target_dir))
        assert os.path.isabs(result)

    def test_directory_structure_preserved(self, tmp_path):
        """深層目錄結構應完整保留。"""
        temp_dir = tmp_path / "temp"
        deep_path = temp_dir / "myapp" / "src" / "main" / "java" / "com" / "example"
        deep_path.mkdir(parents=True)
        (deep_path / "Service.java").write_text("service code")

        target_dir = tmp_path / "target"
        restore_to_target(str(temp_dir), str(target_dir))

        expected = target_dir / "myapp" / "src" / "main" / "java" / "com" / "example" / "Service.java"
        assert expected.exists()
        assert expected.read_text() == "service code"

    def test_returns_resolved_absolute_path(self, tmp_path):
        """回傳值應為絕對路徑。"""
        temp_dir = tmp_path / "temp"
        temp_dir.mkdir()

        target_dir = tmp_path / "target"

        result = restore_to_target(str(temp_dir), str(target_dir))
        assert os.path.isabs(result)

    def test_skips_non_directory_entries_in_temp(self, tmp_path):
        """暫存目錄頂層若有檔案（非目錄）應被跳過。"""
        temp_dir = tmp_path / "temp"
        temp_dir.mkdir()
        # 頂層的非目錄項目
        (temp_dir / "some_file.txt").write_text("should be skipped")
        # 正常的專案目錄
        (temp_dir / "proj1").mkdir()
        (temp_dir / "proj1" / "code.py").write_text("code")

        target_dir = tmp_path / "target"
        restore_to_target(str(temp_dir), str(target_dir))

        # 專案檔案正確複製
        assert (target_dir / "proj1" / "code.py").read_text() == "code"
        # 頂層檔案不應出現在目標
        assert not (target_dir / "some_file.txt").exists()


# ===========================================================================
# cleanup_temp 測試（任務 1.7）
# ===========================================================================

class TestCleanupTemp:
    """測試 cleanup_temp：暫存清理不變量（Property 7）。"""

    def test_deletes_existing_directory(self, tmp_path):
        """存在的暫存目錄應被完整刪除。"""
        temp_dir = tmp_path / "temp_work"
        temp_dir.mkdir()
        (temp_dir / "proj1" / "src").mkdir(parents=True)
        (temp_dir / "proj1" / "src" / "App.java").write_text("code")

        cleanup_temp(str(temp_dir))

        assert not temp_dir.exists()

    def test_nonexistent_directory_no_error(self, tmp_path):
        """不存在的路徑不應拋出錯誤。"""
        nonexistent = str(tmp_path / "does_not_exist")
        # 不應拋出任何例外
        cleanup_temp(nonexistent)

    def test_none_input_no_error(self):
        """None 輸入不應拋出錯誤。"""
        cleanup_temp(None)

    def test_empty_string_no_error(self):
        """空字串輸入不應拋出錯誤。"""
        cleanup_temp("")

    def test_nested_content_fully_removed(self, tmp_path):
        """深層巢狀結構應全部移除。"""
        temp_dir = tmp_path / "temp_deep"
        deep = temp_dir / "a" / "b" / "c" / "d"
        deep.mkdir(parents=True)
        (deep / "file.txt").write_text("deep")
        (temp_dir / "top.txt").write_text("top")

        cleanup_temp(str(temp_dir))

        assert not temp_dir.exists()


# ===========================================================================
# main() 暫存清理與結果輸出整合測試（任務 1.7）
# ===========================================================================

class TestMainOutputAndCleanup:
    """測試 main() 的暫存清理行為與最終輸出格式。"""

    def test_no_matches_outputs_error_json(self, monkeypatch, capsys):
        """所有檔案都未命中時，應輸出 success:false 且 error 為 '無可還原檔案'。"""
        import cli_source_extract

        # Mock api_get：所有 raw 回 404、tree 回空
        class MockResp404:
            status_code = 404
            content = b""
            headers = {}
            def json(self):
                return []

        monkeypatch.setattr(cli_source_extract, "api_get", lambda url, ai, vs: MockResp404())

        # Mock gitlab_login 成功
        monkeypatch.setattr(
            cli_source_extract, "gitlab_login",
            lambda h, u, p, v, **kw: {"type": "private", "token": "t"}
        )

        # 準備參數
        test_args = [
            "cli_source_extract.py",
            "--list", "nonexist.java",
            "--ref", "v1.0",
            "--projects", "proj1=group/proj1",
            "--target", "D:\\output",
            "--username", "user",
            "--password", "cGFzcw==",  # "pass" in base64
        ]
        monkeypatch.setattr("sys.argv", test_args)

        with pytest.raises(SystemExit) as exc_info:
            cli_source_extract.main()

        assert exc_info.value.code == 1

        captured = capsys.readouterr()
        output = json.loads(captured.out)
        assert output["success"] is False
        assert "無可還原檔案" in output["error"]

    def test_success_output_format(self, monkeypatch, capsys, tmp_path):
        """成功時輸出應包含 success/targetDir/totalMatched/notFound/perProject，無 debug 欄位。"""
        import cli_source_extract

        # Mock：第一個檔案成功，第二個失敗
        call_count = [0]

        def mock_api_get(url, auth_info, verify_ssl):
            call_count[0] += 1

            if "repository/files" in url and "App.java" in url:
                class MockResp200:
                    status_code = 200
                    content = b"public class App {}"
                    headers = {}
                return MockResp200()
            else:
                class MockResp404:
                    status_code = 404
                    content = b""
                    headers = {}
                    def json(self):
                        return []
                return MockResp404()

        monkeypatch.setattr(cli_source_extract, "api_get", mock_api_get)
        monkeypatch.setattr(
            cli_source_extract, "gitlab_login",
            lambda h, u, p, v, **kw: {"type": "private", "token": "t"}
        )

        target_dir = str(tmp_path / "output")
        test_args = [
            "cli_source_extract.py",
            "--list", "src/main/App.java\nsrc/Missing.java",
            "--ref", "v1.0",
            "--projects", "proj1=group/proj1",
            "--target", target_dir,
            "--username", "user",
            "--password", "cGFzcw==",
        ]
        monkeypatch.setattr("sys.argv", test_args)

        cli_source_extract.main()

        captured = capsys.readouterr()
        output = json.loads(captured.out)

        # 正確欄位
        assert output["success"] is True
        assert "targetDir" in output
        assert output["totalMatched"] == 1
        assert "src/Missing.java" in output["notFound"]
        assert "perProject" in output
        assert output["perProject"]["proj1"] == 1

        # 不應包含 debug 欄位
        assert "_tempDir" not in output
        assert "_rejectedEntries" not in output
        assert "_authType" not in output

    def test_temp_dir_cleaned_on_success(self, monkeypatch, tmp_path):
        """成功時暫存目錄應被清除。"""
        import cli_source_extract

        created_temp_dirs = []
        original_mkdtemp = tempfile.mkdtemp

        def track_mkdtemp(**kwargs):
            result = original_mkdtemp(**kwargs)
            created_temp_dirs.append(result)
            return result

        monkeypatch.setattr(tempfile, "mkdtemp", track_mkdtemp)

        def mock_api_get(url, auth_info, verify_ssl):
            class MockResp200:
                status_code = 200
                content = b"file content"
                headers = {}
            return MockResp200()

        monkeypatch.setattr(cli_source_extract, "api_get", mock_api_get)
        monkeypatch.setattr(
            cli_source_extract, "gitlab_login",
            lambda h, u, p, v, **kw: {"type": "private", "token": "t"}
        )

        target_dir = str(tmp_path / "output")
        test_args = [
            "cli_source_extract.py",
            "--list", "src/App.java",
            "--ref", "v1.0",
            "--projects", "proj1=group/proj1",
            "--target", target_dir,
            "--username", "user",
            "--password", "cGFzcw==",
        ]
        monkeypatch.setattr("sys.argv", test_args)

        cli_source_extract.main()

        # 暫存目錄應已被清除
        assert len(created_temp_dirs) == 1
        assert not os.path.exists(created_temp_dirs[0])

    def test_temp_dir_cleaned_on_failure(self, monkeypatch, tmp_path):
        """失敗時暫存目錄也應被清除（Property 7）。"""
        import cli_source_extract

        created_temp_dirs = []
        original_mkdtemp = tempfile.mkdtemp

        def track_mkdtemp(**kwargs):
            result = original_mkdtemp(**kwargs)
            created_temp_dirs.append(result)
            return result

        monkeypatch.setattr(tempfile, "mkdtemp", track_mkdtemp)

        # Mock：所有請求都失敗
        class MockResp404:
            status_code = 404
            content = b""
            headers = {}
            def json(self):
                return []

        monkeypatch.setattr(cli_source_extract, "api_get", lambda url, ai, vs: MockResp404())
        monkeypatch.setattr(
            cli_source_extract, "gitlab_login",
            lambda h, u, p, v, **kw: {"type": "private", "token": "t"}
        )

        target_dir = str(tmp_path / "output")
        test_args = [
            "cli_source_extract.py",
            "--list", "nonexist.java",
            "--ref", "v1.0",
            "--projects", "proj1=group/proj1",
            "--target", target_dir,
            "--username", "user",
            "--password", "cGFzcw==",
        ]
        monkeypatch.setattr("sys.argv", test_args)

        with pytest.raises(SystemExit):
            cli_source_extract.main()

        # 暫存目錄應已被清除
        assert len(created_temp_dirs) == 1
        assert not os.path.exists(created_temp_dirs[0])

    def test_no_empty_structure_in_target_on_zero_matches(self, monkeypatch, tmp_path):
        """零命中時不應在目標目錄留下空結構。"""
        import cli_source_extract

        class MockResp404:
            status_code = 404
            content = b""
            headers = {}
            def json(self):
                return []

        monkeypatch.setattr(cli_source_extract, "api_get", lambda url, ai, vs: MockResp404())
        monkeypatch.setattr(
            cli_source_extract, "gitlab_login",
            lambda h, u, p, v, **kw: {"type": "private", "token": "t"}
        )

        target_dir = tmp_path / "output"
        test_args = [
            "cli_source_extract.py",
            "--list", "nonexist.java",
            "--ref", "v1.0",
            "--projects", "proj1=group/proj1",
            "--target", str(target_dir),
            "--username", "user",
            "--password", "cGFzcw==",
        ]
        monkeypatch.setattr("sys.argv", test_args)

        with pytest.raises(SystemExit):
            cli_source_extract.main()

        # 目標目錄不應存在（未被建立）
        assert not target_dir.exists()


# ===========================================================================
# gitlab_login 測試（PAT / 細緻權限 / Session / OAuth / 錯誤診斷）
# ===========================================================================

class TestGitlabLogin:
    """測試 gitlab_login 與 cli_gitlab_diff 一致的三段式認證機制。"""

    def test_pat_valid_on_project_probe(self, monkeypatch):
        """細緻權限 PAT 僅對專案有權限時，探測目標專案 200 即成功。"""
        import cli_source_extract

        called_urls = []

        class MockResp:
            def __init__(self, status_code):
                self.status_code = status_code
                self.text = ""

            def json(self):
                return {}

        def mock_get(url, headers=None, verify=True, timeout=15):
            called_urls.append((url, headers))
            if "/projects/group%2Fproj1" in url:
                return MockResp(200)
            return MockResp(403)

        monkeypatch.setattr(cli_source_extract.requests, "get", mock_get)

        auth = gitlab_login(
            "http://gitlab.example.com",
            "user",
            "glpat-fine-grained",
            False,
            project_ids=["group%2Fproj1"],
        )
        assert auth == {"type": "private", "token": "glpat-fine-grained"}
        assert called_urls[0][1] == {"PRIVATE-TOKEN": "glpat-fine-grained"}

    def test_pat_valid_on_user_probe(self, monkeypatch):
        """一般 PAT 透過 /api/v4/user 回傳 200 成功。"""
        import cli_source_extract

        class MockResp:
            status_code = 200
            text = ""

            def json(self):
                return {"username": "ellen"}

        monkeypatch.setattr(
            cli_source_extract.requests, "get", lambda *a, **kw: MockResp()
        )

        auth = gitlab_login("http://gitlab.example.com", "ellen", "glpat-123", False)
        assert auth == {"type": "private", "token": "glpat-123"}

    def test_pat_403_accepted_for_precise_api_error(self, monkeypatch):
        """PAT 回傳 403 代表 Token 本身有效（非 401），放行讓後續 API 回報權限錯誤。"""
        import cli_source_extract

        class MockResp:
            status_code = 403
            text = '{"message":"403 Forbidden"}'

            def json(self):
                return {"message": "403 Forbidden"}

        monkeypatch.setattr(
            cli_source_extract.requests, "get", lambda *a, **kw: MockResp()
        )

        auth = gitlab_login(
            "http://gitlab.example.com", "ellen", "glpat-noscope", False, project_ids=["g%2Fp"]
        )
        assert auth == {"type": "private", "token": "glpat-noscope"}

    def test_fallback_to_session_api(self, monkeypatch):
        """PAT 回 401 時退回嘗試舊版 Session API。"""
        import cli_source_extract

        class Mock401:
            status_code = 401
            text = "Unauthorized"

            def json(self):
                return {"message": "401 Unauthorized"}

        class MockSession201:
            status_code = 201
            text = ""

            def json(self):
                return {"private_token": "legacy-private-token"}

        monkeypatch.setattr(
            cli_source_extract.requests, "get", lambda *a, **kw: Mock401()
        )
        monkeypatch.setattr(
            cli_source_extract.requests, "post", lambda *a, **kw: MockSession201()
        )

        auth = gitlab_login("http://gitlab.example.com", "ellen", "oldpass", False)
        assert auth == {"type": "private", "token": "legacy-private-token"}

    def test_fallback_to_oauth_token(self, monkeypatch):
        """PAT 與 Session API 都失敗時，退回 OAuth2 password grant。"""
        import cli_source_extract

        class MockResp:
            def __init__(self, status_code, data=None):
                self.status_code = status_code
                self._data = data or {}
                self.text = ""

            def json(self):
                return self._data

        monkeypatch.setattr(
            cli_source_extract.requests, "get", lambda *a, **kw: MockResp(401)
        )

        def mock_post(url, data=None, verify=True, timeout=15):
            if url.endswith("/api/v4/session"):
                return MockResp(404)
            return MockResp(200, {"access_token": "oauth-access-token"})

        monkeypatch.setattr(cli_source_extract.requests, "post", mock_post)

        auth = gitlab_login("http://gitlab.example.com", "ellen", "pass123", False)
        assert auth == {"type": "oauth", "token": "oauth-access-token"}

    def test_all_methods_fail_reports_detailed_diagnostics(self, monkeypatch, capsys):
        """三種方式都失敗時輸出詳細診斷與建立 PAT 建議。"""
        import cli_source_extract

        class MockResp:
            def __init__(self, status_code, msg):
                self.status_code = status_code
                self._msg = msg
                self.text = msg

            def json(self):
                return {"message": self._msg}

        monkeypatch.setattr(
            cli_source_extract.requests, "get", lambda *a, **kw: MockResp(401, "401 Unauthorized")
        )
        monkeypatch.setattr(
            cli_source_extract.requests,
            "post",
            lambda url, **kw: MockResp(404, "Not Found")
            if url.endswith("/api/v4/session")
            else MockResp(400, "invalid_grant"),
        )

        with pytest.raises(SystemExit) as exc_info:
            gitlab_login("http://gitlab.example.com", "ellen", "wrong", False)

        assert exc_info.value.code == 1
        output = json.loads(capsys.readouterr().out)
        assert output["success"] is False
        assert "三種認證方式" in output["error"]
        assert "Personal Access Token" in output["error"]

    def test_fetch_file_403_outputs_permission_error(self, monkeypatch, capsys):
        """抓檔遇到 403 時應明確報權限不足，而非默默當成檔案不存在。"""
        import cli_source_extract

        class MockResp403:
            status_code = 403
            content = b""
            text = '{"message":"403 Forbidden"}'

            def json(self):
                return {"message": "403 Forbidden"}

        monkeypatch.setattr(
            cli_source_extract, "api_get", lambda *a, **kw: MockResp403()
        )

        with pytest.raises(SystemExit) as exc_info:
            fetch_file_by_path(
                "http://gitlab.example.com",
                "group/proj",
                "src/App.java",
                "main",
                {"type": "private", "token": "t"},
                False,
            )

        assert exc_info.value.code == 1
        output = json.loads(capsys.readouterr().out)
        assert output["success"] is False
        assert "權限不足" in output["error"]


class TestNormalizeProjectTarget:
    """測試 normalize_project_target：支援完整 GitLab URL 與相對路徑。"""

    def test_full_http_url_with_port(self):
        host, path = normalize_project_target(
            "http://gitlab.example.com:8080/group/subgroup/my-app",
            "https://default.example.com",
        )
        assert host == "http://gitlab.example.com:8080"
        assert path == "group/subgroup/my-app"

    def test_full_url_strips_dot_git_and_trailing_slash(self):
        host, path = normalize_project_target(
            "https://gitlab.example.com/team/sub/repo.git/",
            "http://default.local",
        )
        assert host == "https://gitlab.example.com"
        assert path == "team/sub/repo"

    def test_full_url_strips_gitlab_subpage(self):
        host, path = normalize_project_target(
            "http://gitlab.example.com:8080/group/subgroup/my-app/-/tree/main?ref_type=heads",
            "http://default.local",
        )
        assert host == "http://gitlab.example.com:8080"
        assert path == "group/subgroup/my-app"

    def test_relative_path_uses_default_host(self):
        host, path = normalize_project_target(
            "group/subgroup/my-app",
            "http://gitlab.example.com:8080/",
        )
        assert host == "http://gitlab.example.com:8080"
        assert path == "group/subgroup/my-app"

    def test_relative_path_without_host_exits_with_error(self, monkeypatch, capsys):
        import cli_source_extract
        monkeypatch.setattr(cli_source_extract, "GITLAB_HOST", "")
        with pytest.raises(SystemExit) as exc_info:
            normalize_project_target("group/subgroup/my-app", "")
        assert exc_info.value.code == 1
        output = json.loads(capsys.readouterr().out)
        assert "未指定 GitLab 主機" in output["error"]

    def test_main_uses_host_from_full_project_url(self, monkeypatch, capsys, tmp_path):
        """專案設定為完整 URL 時，main() 應連向該 URL 的 host 與純專案路徑。"""
        import cli_source_extract

        login_calls = []
        api_urls = []

        def mock_login(host, username, password, verify_ssl, project_ids=None):
            login_calls.append((host, project_ids))
            return {"type": "private", "token": "t"}

        def mock_api_get(url, auth_info, verify_ssl):
            api_urls.append(url)
            class MockResp200:
                status_code = 200
                content = b"ok"
                headers = {}
            return MockResp200()

        monkeypatch.setattr(cli_source_extract, "gitlab_login", mock_login)
        monkeypatch.setattr(cli_source_extract, "api_get", mock_api_get)

        target_dir = str(tmp_path / "output")
        test_args = [
            "cli_source_extract.py",
            "--list", "src/App.java",
            "--ref", "main",
            "--projects", "my-app=http://gitlab.example.com:8080/group/subgroup/my-app",
            "--target", target_dir,
            "--username", "ellen",
            "--password", "cGFzcw==",
        ]
        monkeypatch.setattr("sys.argv", test_args)

        cli_source_extract.main()
        output = json.loads(capsys.readouterr().out)

        assert output["success"] is True
        assert login_calls == [("http://gitlab.example.com:8080", ["group%2Fsubgroup%2Fmy-app"])]
        assert api_urls[0].startswith(
            "http://gitlab.example.com:8080/api/v4/projects/group%2Fsubgroup%2Fmy-app/"
        )


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
