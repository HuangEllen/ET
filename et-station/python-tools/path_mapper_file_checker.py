#!/usr/bin/env python
# -*- 檔案格式檢查coding: utf-8 -*-

import os
import re

def check_file_format(file_path):
    """檢核檔案格式並讀取內容
    
    參數:
        file_path (str): 檔案路徑
        
    回傳:
        tuple: (是否成功, 檔案內容列表或錯誤訊息)
    """
    if not os.path.exists(file_path):
        return False, f"檔案不存在: {file_path}"
    
    # 檢查檔案副檔名
    file_ext = os.path.splitext(file_path)[1].lower()
    
    if file_ext != '.txt':
        return False, f"不支援的檔案格式: {file_ext}，僅支援 .txt 格式"
    
    try:
        # 讀取 txt 檔案
        with open(file_path, 'r', encoding='utf-8') as f:
            lines = [line.strip() for line in f.readlines()]
        return True, lines
    except Exception as e:
        return False, f"讀取檔案時發生錯誤: {str(e)}"

def detect_invalid_format(lines):
    """偵測清單是否為非路徑格式（如樹狀結構、表格等）

    參數:
        lines (list): 檔案內容列表

    回傳:
        tuple: (是否為無效格式, 格式類型描述)
    """
    non_empty_lines = [line for line in lines if line.strip()]
    if not non_empty_lines:
        return False, ""

    # 偵測樹狀格式：含有 |、+--、├──、└── 等樹狀繪圖字元
    tree_pattern = re.compile(r'[|├└─┌┐┘┤┬┴┼]|\+--|`--|\.--|---')
    tree_count = sum(1 for line in non_empty_lines if tree_pattern.search(line))
    tree_ratio = tree_count / len(non_empty_lines)

    if tree_ratio > 0.3:
        sample_lines = non_empty_lines[:3]
        sample_text = "\n".join(f"  > {line}" for line in sample_lines)
        return True, (
            f"清單檔案疑似為樹狀結構格式（偵測到 {tree_count}/{len(non_empty_lines)} 行含有樹狀字元）\n"
            f"前幾行內容:\n{sample_text}\n\n"
            f"清單檔案應為每行一個相對路徑的純文字格式，例如:\n"
            f"  resources/app/build/main.js\n"
            f"  plugin/lib/lib_dll.js\n"
            f"  plugin/default/config.js"
        )

    # 偵測含有大量特殊字元的格式（如 CSV、Markdown 表格等）
    special_pattern = re.compile(r'[|<>"?*]')
    special_count = sum(1 for line in non_empty_lines if special_pattern.search(line))
    special_ratio = special_count / len(non_empty_lines)

    if special_ratio > 0.5:
        sample_lines = non_empty_lines[:3]
        sample_text = "\n".join(f"  > {line}" for line in sample_lines)
        return True, (
            f"清單檔案格式異常（超過半數行含有特殊字元 |<>\"?*）\n"
            f"前幾行內容:\n{sample_text}\n\n"
            f"清單檔案應為每行一個相對路徑的純文字格式，例如:\n"
            f"  resources/app/build/main.js\n"
            f"  plugin/lib/lib_dll.js"
        )

    return False, ""

def validate_path_list(path_list):
    """驗證路徑列表格式

    參數:
        path_list (list): 路徑列表

    回傳:
        tuple: (是否成功, 有效路徑列表或錯誤訊息)
    """
    if not path_list:
        return False, "清單為空，沒有路徑項目"

    # 先偵測是否為非路徑格式
    is_invalid_format, format_reason = detect_invalid_format(path_list)
    if is_invalid_format:
        return False, format_reason

    valid_paths = []
    invalid_paths = []

    for path in path_list:
        path = path.strip()
        if not path:
            continue  # 忽略空行

        # 簡單檢查路徑格式
        if re.search(r'[<>"|?*]', path):  # 檢查不允許的字符
            invalid_paths.append((path, "包含不允許的字符 (<, >, \", |, ?, *)"))
            continue

        # 標準化路徑分隔符
        normalized_path = path.replace('\\', '/')
        valid_paths.append(normalized_path)

    if invalid_paths:
        error_msg = "以下路徑格式不正確:\n"
        for p, reason in invalid_paths:
            error_msg += f" - {p}: {reason}\n"
        return False, error_msg

    if not valid_paths:
        return False, "清單中沒有有效的路徑項目"

    return True, valid_paths

def read_checklist(self, file_path=None):
    """讀取並檢核清單文件
    
    參數:
        file_path (str, optional): 檔案路徑，若為 None 則提示用戶輸入
        
    回傳:
        list or None: 有效的路徑列表或 None (發生錯誤時)
    """
    if not file_path:
        file_path = input("請輸入清單文件路徑 (.txt): ").strip()
    
    # 檢核檔案格式並讀取內容
    success, result = check_file_format(file_path)
    if not success:
        self.write_log(result)  # 記錄錯誤
        print(f"錯誤: {result}")
        return None
    
    # 驗證路徑列表格式
    success, result = validate_path_list(result)
    if not success:
        self.write_log(result)  # 記錄錯誤
        print(f"錯誤: {result}")
        return None
    
    # 如果一切正常，返回有效路徑列表
    print(f"成功讀取清單，包含 {len(result)} 個有效路徑項目")
    return result