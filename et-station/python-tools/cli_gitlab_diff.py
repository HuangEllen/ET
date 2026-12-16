#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
GitLab Diff Tool - CLI
Usage: python cli_gitlab_diff.py <url> <username> <token_b64>

  token_b64: Base64-encoded Personal Access Token (avoids shell special chars)

Supported URL types:
  - /-/commit/<sha>         Single commit diff
  - /-/compare/<from>...<to>  Compare two refs
  - /-/commits/<branch>     Branch commits list (recent N)

Output: JSON to stdout
  Success: {"success": true, "files": [...], "total": N}
  Error:   {"success": false, "error": "..."}
"""

import sys
import os
import json
import re
import base64
import urllib.parse

try:
    import requests
except ImportError:
    print(json.dumps({"success": False, "error": "requests 模組未安裝，請執行 pip install requests"}))
    sys.exit(1)


def parse_gitlab_url(url):
    """Parse GitLab URL and extract type + parameters.

    Returns:
        dict with keys: host, project_path, url_type, params
    Raises:
        ValueError if URL format is not recognized
    """
    # Remove query string to avoid & issues
    url_clean = url.split("?")[0].rstrip("/")

    # Match: http(s)://host(:port)/group(/subgroup)/project/[-/]commit/<sha>
    # /-/ is optional (older GitLab versions don't have it)
    m = re.match(
        r"^(https?://[^/]+)/(.+?)/-/commit/([0-9a-fA-F]+)$", url_clean
    ) or re.match(
        r"^(https?://[^/]+)/(.+?)/commit/([0-9a-fA-F]+)$", url_clean
    )
    if m:
        return {
            "host": m.group(1),
            "project_path": m.group(2),
            "url_type": "commit",
            "params": {"sha": m.group(3)},
        }

    # Match: http(s)://host(:port)/group(/subgroup)/project/[-/]compare/<from>...<to>
    m = re.match(
        r"^(https?://[^/]+)/(.+?)/-/compare/(.+?)\.\.\.(.+)$", url_clean
    ) or re.match(
        r"^(https?://[^/]+)/(.+?)/compare/(.+?)\.\.\.(.+)$", url_clean
    )
    if m:
        return {
            "host": m.group(1),
            "project_path": m.group(2),
            "url_type": "compare",
            "params": {"from": m.group(3), "to": m.group(4)},
        }

    # Match: http(s)://host(:port)/group(/subgroup)/project/[-/]commits/<branch>
    m = re.match(
        r"^(https?://[^/]+)/(.+?)/-/commits/(.+)$", url_clean
    ) or re.match(
        r"^(https?://[^/]+)/(.+?)/commits/(.+)$", url_clean
    )
    if m:
        return {
            "host": m.group(1),
            "project_path": m.group(2),
            "url_type": "commits",
            "params": {"branch": m.group(3)},
        }

    raise ValueError(
        "不支援的 URL 格式。請提供 commit、compare 或 commits 頁面的 URL。"
    )


def get_project_id(project_path):
    """URL-encode the project path and use it as project ID."""
    return urllib.parse.quote(project_path, safe="")


def describe_response(resp):
    """Summarise an unexpected HTTP response: status code + server message."""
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
        msg = " ".join((resp.text or "").split())[:120]
    return f"HTTP {resp.status_code}" + (f" / {msg}" if msg else "")


def gitlab_login(host, username, password, verify_ssl, project_id=None):
    """Authenticate with GitLab and return a private token.

    Tries multiple methods and records the real HTTP status of each one so
    failures can be told apart (bad token vs. missing scope vs. removed API
    vs. unreachable host):
    0. Treat the secret as a Personal Access Token (modern GitLab)
    1. POST /api/v4/session (GitLab < 10.2)
    2. POST /oauth/token (OAuth2 password grant)
    """
    attempts = []
    looks_like_pat = bool(re.match(r"^gl[a-z]{0,8}-", password))

    # Method 0: Personal Access Token (modern GitLab no longer allows
    # username/password API login).
    #
    # Probe the target project first. A fine-grained token (GitLab 18+) can be
    # scoped to a single project and have no permission for /api/v4/user, so
    # /user on its own is not a valid liveness check for it.
    probes = []
    if project_id:
        probes.append(("專案存取", f"{host}/api/v4/projects/{project_id}"))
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
                # An invalid token is rejected with 401 before authorization is
                # even checked, so 403/404 means the token itself was accepted
                # and only the permission or the path is in question.
                token_accepted = True
                detail += "（Token 本身有效，但權限不足或看不到此資源）"
            attempts.append(f"PAT {probe_name} GET {probe_url.split('/api/v4')[-1]} → {detail}")
        if token_accepted:
            # Let the real API call report the precise reason instead of
            # failing here with a misleading "login failed".
            return {"type": "private", "token": password}
    except requests.exceptions.RequestException as e:
        # Host unreachable / TLS / timeout: the other methods would fail the
        # same way, so report it immediately instead of waiting 30s more.
        raise Exception(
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
    raise Exception(
        "登入失敗，三種認證方式的實際結果如下：\n"
        + detail_lines
        + "\n建議：新版 GitLab 僅支援 Personal Access Token。請至 GitLab 的 "
        "User settings → Access → Personal access tokens 建立 token，"
        "舊介面請勾 scope read_api；新介面（細緻權限）請在 Group and project "
        "加入該專案或其群組，並勾選 Repository 的讀取權限，"
        "再把產生的 token 貼入「Access Token」欄位。"
    )


def make_headers(auth_info):
    """Build request headers from auth info."""
    if auth_info["type"] == "private":
        return {"PRIVATE-TOKEN": auth_info["token"]}
    else:
        return {"Authorization": f"Bearer {auth_info['token']}"}


def check_response(resp, not_found_msg):
    """Raise a message carrying the real HTTP status for a failed API call."""
    if resp.status_code == 200:
        return
    info = describe_response(resp)
    if resp.status_code == 401:
        raise Exception(f"認證失敗：{info}（Token 已失效，請重新建立）")
    if resp.status_code == 403:
        raise Exception(
            f"權限不足：{info}（Token scope 需包含 read_api，"
            "或此帳號沒有該專案的讀取權限）"
        )
    if resp.status_code == 404:
        raise Exception(f"{not_found_msg}（{info}）")
    raise Exception(f"GitLab API 回應異常：{info}")


def api_get(url, auth_info, verify_ssl):
    """Make authenticated GET request."""
    headers = make_headers(auth_info)
    return requests.get(url, headers=headers, verify=verify_ssl, timeout=30)


def parse_diff_counts(diff_text):
    """Parse additions and deletions from a git diff patch."""
    additions = 0
    deletions = 0
    if diff_text:
        for line in diff_text.splitlines():
            if line.startswith("+") and not line.startswith("+++"):
                additions += 1
            elif line.startswith("-") and not line.startswith("---"):
                deletions += 1
    return additions, deletions


def parse_diff_entry(d):
    """Convert GitLab diff entry dict to standard file object."""
    path = d.get("new_path") or d.get("old_path", "")
    if not path:
        return None
    is_new = bool(d.get("new_file"))
    is_deleted = bool(d.get("deleted_file"))
    is_renamed = bool(d.get("renamed_file"))
    if is_new:
        file_type = "added"
    elif is_deleted:
        file_type = "deleted"
    else:
        file_type = "modified"
    additions, deletions = parse_diff_counts(d.get("diff", ""))
    return {
        "path": path,
        "type": file_type,
        "new_file": is_new,
        "deleted_file": is_deleted,
        "renamed_file": is_renamed,
        "additions": additions,
        "deletions": deletions,
    }


def fetch_diff_files(host, project_path, url_type, params, auth_info):
    """Call GitLab API and return list of changed file objects."""
    project_id = get_project_id(project_path)
    verify_ssl = not host.startswith("http://")

    if url_type == "commit":
        url = f"{host}/api/v4/projects/{project_id}/repository/commits/{params['sha']}/diff"
        resp = api_get(url, auth_info, verify_ssl)
        check_response(resp, "找不到此 Commit，請確認 URL 是否正確。")
        diffs = resp.json()
        files = []
        seen = set()
        for d in diffs:
            item = parse_diff_entry(d)
            if item and item["path"] not in seen:
                seen.add(item["path"])
                files.append(item)
        return files

    elif url_type == "compare":
        url = (
            f"{host}/api/v4/projects/{project_id}/repository/compare"
            f"?from={urllib.parse.quote(params['from'], safe='')}"
            f"&to={urllib.parse.quote(params['to'], safe='')}"
        )
        resp = api_get(url, auth_info, verify_ssl)
        check_response(resp, "找不到指定的分支或標籤，請確認 URL 是否正確。")
        data = resp.json()
        diffs = data.get("diffs", [])
        files = []
        seen = set()
        for d in diffs:
            item = parse_diff_entry(d)
            if item and item["path"] not in seen:
                seen.add(item["path"])
                files.append(item)
        return files

    elif url_type == "commits":
        per_page = 20
        commits_url = (
            f"{host}/api/v4/projects/{project_id}/repository/commits"
            f"?ref_name={urllib.parse.quote(params['branch'], safe='')}"
            f"&per_page={per_page}"
        )
        resp = api_get(commits_url, auth_info, verify_ssl)
        check_response(resp, "找不到指定的分支，請確認 URL 是否正確。")
        commits = resp.json()

        if not commits:
            return []

        files_map = {}
        for commit in commits:
            sha = commit.get("id", "")
            if not sha:
                continue
            diff_url = f"{host}/api/v4/projects/{project_id}/repository/commits/{sha}/diff"
            try:
                diff_resp = api_get(diff_url, auth_info, verify_ssl)
                diff_resp.raise_for_status()
                diffs = diff_resp.json()
                for d in diffs:
                    item = parse_diff_entry(d)
                    if not item:
                        continue
                    p = item["path"]
                    if p not in files_map:
                        files_map[p] = item
                    else:
                        files_map[p]["additions"] += item["additions"]
                        files_map[p]["deletions"] += item["deletions"]
                        if item["type"] == "deleted":
                            files_map[p]["type"] = "deleted"
                            files_map[p]["deleted_file"] = True
            except Exception:
                continue

        return list(files_map.values())

    else:
        raise Exception(f"不支援的 URL 類型: {url_type}")


def main():
    password_b64 = os.environ.pop("ET_GITLAB_TOKEN_B64", None)

    if len(sys.argv) < 3 or (not password_b64 and len(sys.argv) < 4):
        print(json.dumps({
            "success": False,
            "error": "用法: python cli_gitlab_diff.py <url> <username> [token_b64]（建議透過 ET_GITLAB_TOKEN_B64 環境變數傳入）"
        }))
        sys.exit(1)

    url = sys.argv[1]
    username = sys.argv[2]
    if not password_b64:
        password_b64 = sys.argv[3]

    try:
        password = base64.b64decode(password_b64).decode("utf-8")
    except Exception:
        print(json.dumps({"success": False, "error": "Token 解碼失敗"}))
        sys.exit(1)
    finally:
        del password_b64

    try:
        parsed = parse_gitlab_url(url)
    except ValueError as e:
        print(json.dumps({"success": False, "error": str(e)}))
        sys.exit(1)

    verify_ssl = not parsed["host"].startswith("http://")

    try:
        auth_info = gitlab_login(
            parsed["host"],
            username,
            password,
            verify_ssl,
            project_id=get_project_id(parsed["project_path"]),
        )
    except Exception as e:
        print(json.dumps({"success": False, "error": str(e)}))
        sys.exit(1)
    finally:
        del password

    try:
        files = fetch_diff_files(
            parsed["host"],
            parsed["project_path"],
            parsed["url_type"],
            parsed["params"],
            auth_info,
        )
        files.sort(key=lambda x: x["path"] if isinstance(x, dict) else str(x))
        print(json.dumps({
            "success": True,
            "files": files,
            "total": len(files),
            "url_type": parsed["url_type"],
        }))
    except Exception as e:
        print(json.dumps({"success": False, "error": str(e)}))
        sys.exit(1)


if __name__ == "__main__":
    main()
