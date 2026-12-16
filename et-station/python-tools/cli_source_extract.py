#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Source Extract Tool - CLI
從 GitLab REST API 擷取指定版本的原始碼，依專案目錄結構還原到目標目錄。

Usage:
  python cli_source_extract.py --list <清單內容> --ref <tag/branch> \
    --projects <name1=path1,name2=path2> --target <目標目錄> \
    --username <user> --password <base64>

  或使用 --list_file 取代 --list：
  python cli_source_extract.py --list_file <清單檔路徑> --ref <tag/branch> \
    --projects <name1=path1,name2=path2> --target <目標目錄> \
    --username <user> --password <base64>

Parameters:
  --list       程式清單內容（換行分隔的檔案路徑/檔名）
  --list_file  程式清單檔案路徑（與 --list 二擇一）
  --ref        Git Tag 或分支名稱
  --projects   勾選的專案，name=path 以逗號分隔
  --target     目標目錄（還原後原始碼的存放位置）
  --username   GitLab 帳號
  --password   Base64 編碼後的 Personal Access Token（相容舊版 GitLab 密碼）

Output: JSON to stdout
  Success: {"success": true, "targetDir": "...", "totalMatched": N, "notFound": [...], "perProject": {...}}
  Error:   {"success": false, "error": "..."}
"""

import sys
import os
import json
import re
import base64
import argparse
import logging
import tempfile
import shutil
import urllib.parse

try:
    import requests  # noqa: F401
except ImportError:
    print(json.dumps({"success": False, "error": "requests 模組未安裝，請執行 pip install requests"}))
    sys.exit(1)

# 日誌設定（輸出至 stderr，不干擾 stdout JSON 輸出）
logging.basicConfig(
    level=logging.WARNING,
    format="%(levelname)s: %(message)s",
    stream=sys.stderr,
)
logger = logging.getLogger(__name__)


def output_error(message):
    """輸出錯誤 JSON 並以非 0 結束。"""
    print(json.dumps({"success": False, "error": message}, ensure_ascii=False))
    sys.exit(1)


class JsonArgumentParser(argparse.ArgumentParser):
    """自訂 ArgumentParser，錯誤時輸出 JSON 格式並以非 0 結束。"""

    def error(self, message):
        output_error(f"參數錯誤：{message}")


def parse_args():
    """解析命令列參數。"""
    parser = JsonArgumentParser(
        description="從 GitLab REST API 擷取指定版本的原始碼",
        add_help=False,
    )

    # 清單輸入（二擇一）
    list_group = parser.add_mutually_exclusive_group()
    list_group.add_argument("--list", type=str, default=None,
                            help="程式清單內容（換行分隔）")
    list_group.add_argument("--list_file", type=str, default=None,
                            help="程式清單檔案路徑")

    # 必填參數
    parser.add_argument("--ref", type=str, default=None,
                        help="Git Tag 或分支名稱")
    parser.add_argument("--projects", type=str, default=None,
                        help="勾選的專案，name=path 以逗號分隔")
    parser.add_argument("--target", type=str, default=None,
                        help="目標目錄（還原後原始碼的存放位置）")
    parser.add_argument("--username", type=str, default=None,
                        help="GitLab 帳號")
    parser.add_argument("--password", type=str, default=None,
                        help="Base64 編碼後的 Personal Access Token（相容舊版密碼）")
    parser.add_argument("--host", type=str, default=None,
                        help="預設 GitLab 主機 URL（當專案路徑不含主機時使用）")

    args, _ = parser.parse_known_args()
    return args


def validate_args(args):
    """驗證必填參數，缺少時輸出錯誤 JSON 並結束。"""
    missing = []

    if not args.list and not args.list_file:
        missing.append("--list 或 --list_file（程式清單）")

    if not args.ref:
        missing.append("--ref（Git Tag 或分支）")

    if not args.projects:
        missing.append("--projects（專案清單）")

    if not args.target:
        missing.append("--target（目標目錄）")

    if not args.username:
        missing.append("--username（GitLab 帳號）")

    if not args.password:
        missing.append("--password（GitLab Access Token / 密碼）")

    if missing:
        output_error(f"缺少必填參數：{', '.join(missing)}")


# ---------------------------------------------------------------------------
# 清單解析與路徑驗證（任務 1.2）
# ---------------------------------------------------------------------------

# 危險字元正規式：null byte、shell 元字元（不含 / 因為路徑需要）
# 排除：\x00（null）、|、;、&、$、`、>、<、!、{、}
_DANGEROUS_CHARS_RE = re.compile(r'[\x00|;&$`><!\{\}]')


def parse_file_list(list_content=None, list_file=None):
    """讀取清單內容，以換行切分、trim、去空白行。

    Args:
        list_content: --list 參數的字串內容（換行分隔）
        list_file: --list_file 參數的檔案路徑

    Returns:
        list[str]: 去空白行後的清單項目

    Raises:
        呼叫 output_error 結束程式（檔案讀取失敗時）
    """
    raw_content = None

    if list_file:
        # 從檔案讀取
        if not os.path.isfile(list_file):
            output_error(f"清單檔案不存在：{list_file}")
        try:
            with open(list_file, "r", encoding="utf-8") as f:
                raw_content = f.read()
        except (IOError, OSError) as e:
            output_error(f"無法讀取清單檔案：{e}")
    elif list_content:
        raw_content = list_content
    else:
        output_error("未提供程式清單（--list 或 --list_file）")

    # 以換行切分、trim 每行、過濾空行
    lines = raw_content.splitlines()
    entries = [line.strip() for line in lines]
    entries = [entry for entry in entries if entry]

    return entries


def validate_path_entry(entry):
    """驗證單一清單路徑項目是否安全。

    檢查項目：
    - 路徑遍歷：包含 '..'
    - 危險字元：null bytes、shell 元字元

    Args:
        entry: 清單中的一行（已 trim）

    Returns:
        tuple(bool, str|None): (是否合法, 拒絕原因或 None)
    """
    # 檢查路徑遍歷 ..（可能出現在開頭、中間、結尾）
    # 匹配 standalone .. 作為路徑元件：開頭 ../ 或 /../ 或 /.. 結尾 或 獨立 ..
    if '..' in entry.split('/') or '..' in entry.split('\\'):
        return False, "包含路徑遍歷 '..'"

    # 檢查危險字元
    match = _DANGEROUS_CHARS_RE.search(entry)
    if match:
        char_repr = repr(match.group(0))
        return False, f"包含危險字元 {char_repr}"

    return True, None


def validate_path_entries(entries):
    """驗證清單中所有路徑項目，排除不合法的並記錄警告。

    Args:
        entries: parse_file_list 回傳的清單項目

    Returns:
        tuple(list[str], list[dict]): (合法項目清單, 被排除項目清單)
        被排除項目格式：{"entry": "...", "reason": "..."}
    """
    valid = []
    rejected = []

    for entry in entries:
        is_valid, reason = validate_path_entry(entry)
        if is_valid:
            valid.append(entry)
        else:
            logger.warning("清單項目被排除：'%s' - %s", entry, reason)
            rejected.append({"entry": entry, "reason": reason})

    return valid, rejected


# ---------------------------------------------------------------------------
# 檔案樹抓取與檔名比對（任務 1.5）
# ---------------------------------------------------------------------------


def fetch_project_tree(host, project_path, ref, auth_info, verify_ssl):
    """抓取專案的完整檔案樹（recursive），處理 API 分頁。

    使用 GitLab REST API：
    GET /api/v4/projects/{encoded}/repository/tree?ref={ref}&recursive=true&per_page=100

    僅回傳 type == "blob" 的項目（檔案，不含目錄）。
    每專案在單次執行中僅呼叫一次（由呼叫端快取）。

    Args:
        host: GitLab 主機 URL
        project_path: GitLab 專案路徑（如 group/subgroup/project）
        ref: Git Tag 或分支名稱
        auth_info: gitlab_login 回傳的 dict（含 type 與 token）
        verify_ssl: 是否驗證 SSL 憑證

    Returns:
        list[dict]: 檔案項目清單，每項含至少 path、name、type 欄位。
                    失敗時回傳空清單。
    """
    encoded_project = get_project_id(project_path)
    all_entries = []
    page = 1

    while True:
        url = (
            f"{host}/api/v4/projects/{encoded_project}/repository/tree"
            f"?ref={urllib.parse.quote(ref, safe='')}"
            f"&recursive=true&per_page=100&page={page}"
        )

        try:
            resp = api_get(url, auth_info, verify_ssl)
        except Exception:
            logger.warning("抓取專案 tree 失敗（網路錯誤）：%s", project_path)
            break

        if resp.status_code == 401:
            output_error(
                f"認證失敗：{describe_response(resp)}（Token 已失效，請重新建立）"
            )
        if resp.status_code == 403:
            output_error(
                f"權限不足（專案 {project_path}）：{describe_response(resp)}"
                "（Token scope 需包含 read_api，或此帳號沒有該專案的讀取權限）"
            )
        if resp.status_code != 200:
            logger.warning(
                "抓取專案 tree 失敗（HTTP %d）：%s", resp.status_code, project_path
            )
            break

        try:
            entries = resp.json()
        except Exception:
            logger.warning("抓取專案 tree 回應非 JSON：%s", project_path)
            break

        if not entries:
            # 空頁表示已無更多資料
            break

        # 僅保留 blob（檔案），過濾掉 tree（目錄）
        blobs = [e for e in entries if e.get("type") == "blob"]
        all_entries.extend(blobs)

        # 檢查分頁：使用 x-next-page header
        next_page = resp.headers.get("x-next-page", "").strip()
        if next_page and next_page.isdigit() and int(next_page) > page:
            page = int(next_page)
        else:
            # 無 x-next-page 或已是最後一頁
            # 備援：若本頁回傳 100 筆，可能還有下一頁
            if len(entries) >= 100:
                page += 1
            else:
                break

    return all_entries


def find_file_in_tree(filename, tree_entries):
    """在檔案樹中以檔名（basename）比對找出符合的項目。

    Args:
        filename: 要搜尋的檔名（純檔名，不含目錄）
        tree_entries: fetch_project_tree 回傳的 blob 項目清單

    Returns:
        list[dict]: 符合的項目（可能多筆，同名不同目錄）
    """
    matches = []
    for entry in tree_entries:
        entry_basename = os.path.basename(entry.get("path", ""))
        if entry_basename == filename:
            matches.append(entry)
    return matches


# ---------------------------------------------------------------------------
# 還原輸出到目標目錄（任務 1.6）
# ---------------------------------------------------------------------------


def validate_target_dir(target_dir):
    """驗證目標目錄路徑是否安全（不含路徑遍歷）。

    Args:
        target_dir: 使用者指定的目標目錄路徑

    Returns:
        str: 解析後的絕對路徑

    Raises:
        呼叫 output_error 結束程式（路徑不安全時）
    """
    # 檢查路徑中是否含有 .. 作為路徑元件
    parts = target_dir.replace("\\", "/").split("/")
    if ".." in parts:
        output_error(f"目標目錄包含路徑遍歷 '..'：{target_dir}")

    return os.path.realpath(target_dir)


def cleanup_temp(temp_dir):
    """刪除暫存工作目錄（成功與失敗皆執行）。

    Property 7：暫存清理不變量 — 對任意執行結果，暫存工作目錄皆被清除。

    Args:
        temp_dir: 暫存工作目錄的路徑
    """
    if temp_dir and os.path.exists(temp_dir):
        shutil.rmtree(temp_dir, ignore_errors=True)


def restore_to_target(temp_dir, target_dir):
    """將暫存工作目錄下各專案內容複製 / 還原到目標目錄。

    策略：覆寫（overwrite）已存在的同名檔案。
    使用 shutil.copytree 搭配 dirs_exist_ok=True（Python 3.8+）。

    結構：
        temp_dir/{project_name}/...files...
        → target_dir/{project_name}/...files...

    路徑安全：複製前驗證所有寫入路徑不逸出 target_dir。

    Args:
        temp_dir: 暫存工作目錄的根路徑
        target_dir: 使用者指定的目標目錄路徑

    Returns:
        str: 目標目錄的絕對路徑

    Raises:
        呼叫 output_error 結束程式（路徑安全違規或複製失敗時）
    """
    # 驗證目標目錄路徑安全性
    resolved_target = validate_target_dir(target_dir)

    # 建立目標目錄（若不存在）
    os.makedirs(resolved_target, exist_ok=True)

    # 列出暫存目錄下的頂層專案資料夾
    resolved_temp = os.path.realpath(temp_dir)

    try:
        entries = os.listdir(resolved_temp)
    except OSError as e:
        output_error(f"無法讀取暫存目錄：{e}")

    for project_name in entries:
        src_project_dir = os.path.join(resolved_temp, project_name)

        # 僅處理目錄（跳過可能的暫存檔案）
        if not os.path.isdir(src_project_dir):
            continue

        # 組合目標路徑並做安全驗證
        dst_project_dir = os.path.join(resolved_target, project_name)
        resolved_dst = os.path.realpath(dst_project_dir)

        # 路徑安全驗證：確保目標不逸出 resolved_target
        if not resolved_dst.startswith(resolved_target + os.sep) and resolved_dst != resolved_target:
            output_error(f"路徑安全違規：專案目錄逸出目標目錄（{project_name}）")

        # 使用 shutil.copytree 搭配 dirs_exist_ok=True 進行覆寫式複製
        shutil.copytree(src_project_dir, dst_project_dir, dirs_exist_ok=True)

    return resolved_target


# ---------------------------------------------------------------------------
# 專案解析（任務 1.4）
# ---------------------------------------------------------------------------


def parse_projects(projects_str):
    """解析 --projects 參數字串為專案清單。

    格式：name1=path1,name2=path2
    每對以逗號分隔，name 為顯示名稱（目標目錄下的頂層資料夾），path 為 GitLab 專案路徑。

    Args:
        projects_str: --projects 參數的字串內容

    Returns:
        list[dict]: [{"name": "...", "projectPath": "..."}]

    Raises:
        呼叫 output_error 結束程式（格式無效時）
    """
    if not projects_str or not projects_str.strip():
        output_error("--projects 參數為空")

    projects = []
    pairs = projects_str.split(",")

    for pair in pairs:
        pair = pair.strip()
        if not pair:
            continue

        if "=" not in pair:
            output_error(f"專案格式錯誤（缺少 '='）：'{pair}'，正確格式為 name=path")

        # 只取第一個 '='，允許 path 中包含 '='（雖然不常見）
        name, path = pair.split("=", 1)
        name = name.strip()
        path = path.strip()

        if not name:
            output_error(f"專案名稱為空：'{pair}'")
        if not path:
            output_error(f"專案路徑為空：'{pair}'")

        projects.append({"name": name, "projectPath": path})

    if not projects:
        output_error("--projects 解析後無有效專案")

    return projects


def normalize_project_target(raw_path, default_host):
    """解析專案路徑，同時支援「完整 GitLab 專案 URL」與「相對專案路徑」。

    範例：
      - "https://gitlab.example.com/group/subgroup/project"
        → ("https://gitlab.example.com", "group/subgroup/project")
      - "https://gitlab.example.com/group/subgroup/project.git"
        → ("https://gitlab.example.com", "group/subgroup/project")
      - "https://gitlab.example.com/group/subgroup/project/-/tree/main"
        → ("https://gitlab.example.com", "group/subgroup/project")
      - "group/subgroup/project"
        → (default_host.rstrip("/"), "group/subgroup/project")

    Args:
        raw_path: 專案設定中的路徑或完整 URL
        default_host: 預設 GitLab 主機 URL

    Returns:
        tuple(str, str): (host, normalized_project_path)
    """
    cleaned = (raw_path or "").strip()
    if not cleaned:
        output_error("專案路徑為空")

    # 去除查詢字串與 fragment
    cleaned = cleaned.split("?", 1)[0].split("#", 1)[0].strip()

    if re.match(r"^https?://", cleaned, re.IGNORECASE):
        parsed = urllib.parse.urlparse(cleaned)
        if not parsed.scheme or not parsed.netloc:
            output_error(f"無效的專案 URL：{raw_path}")
        host = f"{parsed.scheme}://{parsed.netloc}"
        path = parsed.path
    else:
        host = (default_host or GITLAB_HOST).strip().rstrip("/")
        if not host:
            output_error("未指定 GitLab 主機，請透過 --host、GITLAB_HOST 環境變數或完整專案 URL 設定")
        path = cleaned

    # 若貼成 GitLab 子頁面（如 /-/tree/main、/-/commits/main），截斷 /-/ 之後
    if "/-/" in path:
        path = path.split("/-/", 1)[0]

    path = path.strip("/")
    if path.endswith(".git"):
        path = path[:-4]
    path = path.strip("/")

    if not path:
        output_error(f"無法從專案設定解析出專案路徑：{raw_path}")

    return host, path


# ---------------------------------------------------------------------------
# GitLab 檔案抓取（任務 1.4）
# ---------------------------------------------------------------------------


def get_project_id(project_path):
    """URL 編碼專案路徑，用於 GitLab API URL。

    Args:
        project_path: GitLab 專案路徑（如 group/subgroup/project）

    Returns:
        str: URL 編碼後的專案路徑（/ 也會被編碼）
    """
    return urllib.parse.quote(project_path, safe="")


def fetch_file_by_path(host, project_path, file_path, ref, auth_info, verify_ssl):
    """以完整路徑透過 GitLab raw file API 抓取單一檔案。

    API: GET /api/v4/projects/{encoded_project_path}/repository/files/{encoded_file_path}/raw?ref={ref}

    Args:
        host: GitLab 主機 URL
        project_path: GitLab 專案路徑（如 group/subgroup/project）
        file_path: 檔案在 repo 中的完整路徑（如 src/main/App.java）
        ref: Git Tag 或分支名稱
        auth_info: gitlab_login 回傳的 dict（含 type 與 token）
        verify_ssl: 是否驗證 SSL 憑證

    Returns:
        bytes: 檔案內容（成功時），None（失敗時，如 404）
    """
    encoded_project = get_project_id(project_path)
    encoded_file = urllib.parse.quote(file_path, safe="")

    url = f"{host}/api/v4/projects/{encoded_project}/repository/files/{encoded_file}/raw?ref={ref}"

    try:
        resp = api_get(url, auth_info, verify_ssl)
        if resp.status_code == 200:
            return resp.content
        if resp.status_code == 401:
            output_error(
                f"認證失敗：{describe_response(resp)}（Token 已失效，請重新建立）"
            )
        if resp.status_code == 403:
            output_error(
                f"權限不足（專案 {project_path}）：{describe_response(resp)}"
                "（Token scope 需包含 read_api，或此帳號沒有該專案的讀取權限）"
            )
        return None
    except SystemExit:
        raise
    except Exception:
        return None


def write_to_temp(temp_dir, project_name, file_path, content):
    """將檔案內容寫入暫存工作目錄，保留完整目錄結構。

    寫入路徑：{temp_dir}/{project_name}/{file_path}

    Args:
        temp_dir: 暫存工作目錄的根路徑
        project_name: 專案顯示名稱（頂層資料夾）
        file_path: 檔案在 repo 中的完整路徑
        content: 檔案內容（bytes）

    Returns:
        str: 寫入的完整檔案路徑

    Raises:
        呼叫 output_error 結束程式（路徑安全驗證失敗時）
    """
    # 組合目標路徑
    target_path = os.path.join(temp_dir, project_name, file_path)

    # 路徑安全驗證：確保解析後的路徑在 temp_dir 內
    resolved_target = os.path.realpath(target_path)
    resolved_temp = os.path.realpath(temp_dir)

    if not resolved_target.startswith(resolved_temp + os.sep) and resolved_target != resolved_temp:
        output_error(f"路徑安全違規：寫入路徑逸出暫存目錄（{file_path}）")

    # 建立中間目錄
    target_dir = os.path.dirname(target_path)
    os.makedirs(target_dir, exist_ok=True)

    # 寫入檔案內容
    with open(target_path, "wb") as f:
        f.write(content)

    return target_path


# ---------------------------------------------------------------------------
# GitLab 登入模組（任務 1.3）
# ---------------------------------------------------------------------------

# GitLab 預設主機（公開版為空，由 --host 或環境變數 GITLAB_HOST 注入）
GITLAB_HOST = os.environ.get("GITLAB_HOST", "")


def decode_password(password_b64):
    """解碼 Base64 Token / 密碼，僅存於記憶體、不寫入 log。

    Args:
        password_b64: Base64 編碼後的 Token / 密碼字串

    Returns:
        str: 明文 Token / 密碼

    Raises:
        呼叫 output_error 結束程式（解碼失敗時）
    """
    try:
        password = base64.b64decode(password_b64).decode("utf-8")
        return password
    except Exception:
        output_error("Token / 密碼解碼失敗（Base64 格式無效）")


def describe_response(resp):
    """摘要非預期的 HTTP 回應：狀態碼 + 伺服器訊息。"""
    msg = ""
    try:
        body = resp.json()
        if isinstance(body, dict):
            msg = (
                body.get("message")
                or body.get("error_description")
                or body.get("error")
                or ""
            )
            if not isinstance(msg, str):
                msg = json.dumps(msg, ensure_ascii=False)
    except Exception:
        msg = ""
    if not msg:
        msg = " ".join((getattr(resp, "text", "") or "").split())[:120]
    return f"HTTP {resp.status_code}" + (f" / {msg}" if msg else "")


def determine_verify_ssl(host):
    """根據主機 URL 判斷是否驗證 SSL 憑證。

    內網 http:// 主機不驗證 SSL；https:// 主機驗證 SSL。

    Args:
        host: GitLab 主機 URL（含 protocol）

    Returns:
        bool: 是否驗證 SSL
    """
    return not host.startswith("http://")


def gitlab_login(host, username, password, verify_ssl, project_ids=None):
    """認證 GitLab 並回傳存取權杖（與 cli_gitlab_diff.py 一致）。

    依序嘗試三種方式，並記錄每種方式的真實 HTTP 狀態以便診斷：
    0. Personal Access Token（新版 GitLab，支援細緻權限 Token 專案探測）
    1. Session API（POST /api/v4/session，GitLab < 10.2）
    2. OAuth2 password grant（POST /oauth/token）

    Args:
        host: GitLab 主機 URL
        username: GitLab 帳號
        password: 明文 Personal Access Token 或密碼（僅存於記憶體）
        verify_ssl: 是否驗證 SSL 憑證
        project_ids: 選填，URL 編碼後的目標專案 ID 清單，用於細緻權限 Token 探測

    Returns:
        dict: {"type": "private"|"oauth", "token": "..."}

    Raises:
        呼叫 output_error 結束程式（登入失敗或伺服器無法連線時）
    """
    attempts = []
    looks_like_pat = bool(re.match(r"^gl[a-z]{0,8}-", password))

    # Method 0: Personal Access Token（新版 GitLab 不再允許帳密 API 登入）
    # 先探測目標專案：細緻權限 Token（GitLab 18+）可能只授權特定專案而無法存取 /api/v4/user。
    probes = []
    if project_ids:
        for pid in project_ids:
            probes.append(("專案存取", f"{host}/api/v4/projects/{pid}"))
    probes.append(("Token 有效性", f"{host}/api/v4/user"))

    token_accepted = False
    try:
        for probe_name, probe_url in probes:
            resp = requests.get(
                probe_url,
                headers={"PRIVATE-TOKEN": password},
                verify=verify_ssl,
                timeout=15,
            )
            if resp.status_code == 200:
                return {"type": "private", "token": password}
            detail = describe_response(resp)
            if resp.status_code == 401:
                detail += (
                    "（Token 無效或已過期）"
                    if looks_like_pat
                    else "（Token 無效、已過期，或此欄位填的是登入密碼而非 PAT）"
                )
            elif resp.status_code in (403, 404):
                # 無效 Token 會在授權檢查前就被 401 拒掉，因此 403/404 代表 Token 本身有效
                token_accepted = True
                detail += "（Token 本身有效，但權限不足或看不到此資源）"
            attempts.append(
                f"PAT {probe_name} GET {probe_url.split('/api/v4')[-1]} → {detail}"
            )
        if token_accepted:
            # 讓後續實際抓檔 API 回報精確的權限/路徑原因
            return {"type": "private", "token": password}
    except requests.exceptions.RequestException as e:
        # 主機無法連線 / TLS / 逾時：其他方式也會同樣失敗，立即回報
        output_error(
            f"無法連線到 GitLab 伺服器 {host}："
            f"{type(e).__name__} / {' '.join(str(e).split())[:180]}。"
            "請確認網路、VPN 或伺服器位址與通訊埠是否正確。"
        )

    # Method 1: Session API (older GitLab)
    label = "Session API POST /api/v4/session"
    try:
        resp = requests.post(
            f"{host}/api/v4/session",
            data={"login": username, "password": password},
            verify=verify_ssl,
            timeout=15,
        )
        if resp.status_code == 201:
            data = resp.json()
            token = data.get("private_token")
            if token:
                return {"type": "private", "token": token}
            attempts.append(f"{label} → HTTP 201 但回應中沒有 private_token")
        else:
            detail = describe_response(resp)
            if resp.status_code == 404:
                detail += "（此 GitLab 版本已移除 Session API）"
            attempts.append(f"{label} → {detail}")
    except requests.exceptions.RequestException as e:
        attempts.append(f"{label} → 連線錯誤 {type(e).__name__} / {e}")

    # Method 2: OAuth2 password grant
    label = "OAuth 密碼授權 POST /oauth/token"
    try:
        resp = requests.post(
            f"{host}/oauth/token",
            data={
                "grant_type": "password",
                "username": username,
                "password": password,
            },
            verify=verify_ssl,
            timeout=15,
        )
        if resp.status_code == 200:
            data = resp.json()
            token = data.get("access_token")
            if token:
                return {"type": "oauth", "token": token}
            attempts.append(f"{label} → HTTP 200 但回應中沒有 access_token")
        else:
            detail = describe_response(resp)
            if resp.status_code == 400:
                detail += "（伺服器未啟用密碼授權）"
            attempts.append(f"{label} → {detail}")
    except requests.exceptions.RequestException as e:
        attempts.append(f"{label} → 連線錯誤 {type(e).__name__} / {e}")

    detail_lines = "\n".join(f"  • {a}" for a in attempts)
    output_error(
        "登入失敗，三種認證方式的實際結果如下：\n"
        + detail_lines
        + "\n建議：新版 GitLab 僅支援 Personal Access Token。請至 GitLab 的 "
        "User settings → Access → Personal access tokens 建立 token，"
        "舊介面請勾 scope read_api；新介面（細緻權限）請在 Group and project "
        "加入該專案或其群組，並勾選 Repository 的讀取權限，"
        "再把產生的 token 貼入「Access Token」欄位。"
    )


def make_headers(auth_info):
    """依驗證類型組建 HTTP 請求標頭。

    Args:
        auth_info: gitlab_login 回傳的 dict（含 type 與 token）

    Returns:
        dict: 含認證資訊的 HTTP headers
    """
    if auth_info["type"] == "private":
        return {"PRIVATE-TOKEN": auth_info["token"]}
    else:
        return {"Authorization": f"Bearer {auth_info['token']}"}


def api_get(url, auth_info, verify_ssl):
    """發送已認證的 GET 請求。

    Args:
        url: 完整 API URL
        auth_info: gitlab_login 回傳的 dict
        verify_ssl: 是否驗證 SSL 憑證

    Returns:
        requests.Response 物件
    """
    headers = make_headers(auth_info)
    return requests.get(url, headers=headers, verify=verify_ssl, timeout=30)


def main():
    args = parse_args()
    # 優先從一次性環境變數讀取 Token / 密碼並立即移除，避免留在子行程環境中
    env_token_b64 = os.environ.pop("ET_GITLAB_TOKEN_B64", None)
    if not args.password and env_token_b64:
        args.password = env_token_b64
    del env_token_b64
    validate_args(args)

    # 任務 1.2：清單解析與路徑驗證
    entries = parse_file_list(list_content=args.list, list_file=args.list_file)

    if not entries:
        output_error("程式清單為空（清單內無有效項目）")

    valid_entries, rejected_entries = validate_path_entries(entries)

    if not valid_entries:
        output_error("程式清單中所有項目皆因路徑安全驗證被排除")

    # 任務 1.4：解析專案並正規化每個專案的 host 與路徑（支援完整 URL 或相對路徑）
    default_host = (args.host or GITLAB_HOST).strip().rstrip("/")
    raw_projects = parse_projects(args.projects)
    projects = []
    for p in raw_projects:
        proj_host, proj_path = normalize_project_target(p["projectPath"], default_host)
        projects.append({
            "name": p["name"],
            "host": proj_host,
            "projectPath": proj_path,
        })

    # 任務 1.3：GitLab 登入（依專案所屬主機分組，每台主機只登入一次）
    # 解碼 Token / 密碼（僅存於區域變數，不寫 log）
    password = decode_password(args.password)
    args.password = None

    host_projects_map = {}
    for p in projects:
        host_projects_map.setdefault(p["host"], []).append(get_project_id(p["projectPath"]))

    auth_by_host = {}
    verify_by_host = {}
    for host, project_ids in host_projects_map.items():
        verify_ssl = determine_verify_ssl(host)
        verify_by_host[host] = verify_ssl
        auth_by_host[host] = gitlab_login(
            host, args.username, password, verify_ssl, project_ids=project_ids
        )

    # 登入成功後立即清除明文密碼變數（最小化存活範圍）
    del password

    # 建立暫存工作目錄
    temp_dir = tempfile.mkdtemp(prefix="ellen_source_extract_")

    try:
        # 追蹤統計：每專案命中數、需退回 tree 比對的項目
        per_project = {}  # {project_name: matched_count}
        needs_tree_fallback = {}  # {project_name: [file_path, ...]}
        matched_files = set()  # 已成功抓取的清單項目

        for project in projects:
            proj_name = project["name"]
            proj_host = project["host"]
            proj_path = project["projectPath"]
            proj_auth = auth_by_host[proj_host]
            proj_verify = verify_by_host[proj_host]
            per_project[proj_name] = 0
            needs_tree_fallback[proj_name] = []

            for entry in valid_entries:
                # 先以完整路徑嘗試 raw API
                content = fetch_file_by_path(
                    proj_host, proj_path, entry, args.ref, proj_auth, proj_verify
                )

                if content is not None:
                    # 成功：寫入暫存目錄
                    write_to_temp(temp_dir, proj_name, entry, content)
                    per_project[proj_name] += 1
                    matched_files.add(entry)
                else:
                    # 失敗：標記為需要 tree fallback（任務 1.5 處理）
                    needs_tree_fallback[proj_name].append(entry)

        # ----- 任務 1.5：退回檔名比對（tree fallback） -----
        # 每專案僅抓一次 tree（快取），Property 4：專案抓取唯一性
        project_tree_cache = {}  # {(host, projectPath): list[dict]}

        for project in projects:
            proj_name = project["name"]
            proj_host = project["host"]
            proj_path = project["projectPath"]
            proj_auth = auth_by_host[proj_host]
            proj_verify = verify_by_host[proj_host]
            fallback_items = needs_tree_fallback.get(proj_name, [])

            if not fallback_items:
                continue

            # 分類：有 '/' 的視為完整路徑（已確認不存在），純檔名才做 tree 比對
            bare_filenames = []  # 無 '/' 的項目（嘗試 tree 比對）

            for entry in fallback_items:
                if "/" in entry or "\\" in entry:
                    # 有路徑分隔符：完整路徑已失敗，代表該路徑不存在
                    pass
                else:
                    # 純檔名：嘗試 tree 比對
                    bare_filenames.append(entry)

            if not bare_filenames:
                continue

            # 抓取 tree（每專案僅一次，快取）
            cache_key = (proj_host, proj_path)
            if cache_key not in project_tree_cache:
                tree_entries = fetch_project_tree(
                    proj_host, proj_path, args.ref, proj_auth, proj_verify
                )
                project_tree_cache[cache_key] = tree_entries

            tree_entries = project_tree_cache[cache_key]

            if not tree_entries:
                # tree 抓取失敗或空專案，所有 bare_filenames 保持未命中
                continue

            # 逐檔名比對
            for filename in bare_filenames:
                if filename in matched_files:
                    # 已被其他專案命中，跳過
                    continue

                matches = find_file_in_tree(filename, tree_entries)

                if not matches:
                    # 在此專案的 tree 中找不到
                    continue

                # 同名檔案歧義策略：全部收錄（收錄所有同名不同路徑的檔案）
                if len(matches) > 1:
                    logger.warning(
                        "檔名 '%s' 在專案 '%s' 中有 %d 個同名檔案，全部收錄：%s",
                        filename,
                        proj_name,
                        len(matches),
                        ", ".join(m["path"] for m in matches),
                    )

                for match_entry in matches:
                    full_path = match_entry["path"]
                    # 以完整路徑抓取 raw 內容
                    content = fetch_file_by_path(
                        proj_host, proj_path, full_path, args.ref, proj_auth, proj_verify
                    )
                    if content is not None:
                        write_to_temp(temp_dir, proj_name, full_path, content)
                        per_project[proj_name] += 1
                        matched_files.add(filename)

        # ----- 計算最終統計 -----
        # 未命中清單：所有專案都沒抓到的項目
        not_found = [e for e in valid_entries if e not in matched_files]
        total_matched = sum(per_project.values())

        # 過濾掉命中數為 0 的專案（不在 perProject 回傳）
        per_project_output = {k: v for k, v in per_project.items() if v > 0}

        # ----- 無任何命中：不在目標目錄留空結構，直接回報錯誤 -----
        if total_matched == 0:
            output_error("無可還原檔案")

        # ----- 還原輸出到目標目錄 -----
        restored_target = restore_to_target(temp_dir, args.target)

        # ----- 成功輸出 JSON -----
        print(json.dumps({
            "success": True,
            "targetDir": restored_target,
            "totalMatched": total_matched,
            "notFound": not_found,
            "perProject": per_project_output,
        }, ensure_ascii=False))

    except SystemExit:
        # 讓 output_error 的 sys.exit(1) 正常傳播
        raise
    except Exception as e:
        output_error(f"擷取過程發生錯誤：{str(e)}")
    finally:
        # Property 7：暫存清理不變量 — 成功與失敗皆清除暫存工作目錄
        cleanup_temp(temp_dir)


if __name__ == "__main__":
    main()
