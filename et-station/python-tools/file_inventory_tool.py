#!/usr/bin/env python3
"""
文件清單工具 - File Inventory Tool
讀取包含文件和資料夾路徑的清單，掃描所有內容並生成詳細的 Excel 報告
"""

import os
import sys
import time
from datetime import datetime
from pathlib import Path
from typing import List, Tuple, Dict, Any
import pandas as pd
import openpyxl
from openpyxl.styles import Font, Alignment, PatternFill
from openpyxl.utils.dataframe import dataframe_to_rows


class FileInventoryTool:
    def __init__(self):
        self.results = []
        self.errors = []
        
    def read_input_file(self, file_path: str) -> Tuple[List[str], List[str], str]:
        """
        讀取輸入文件，分析並區分文件路徑和資料夾路徑
        支援 txt 和 excel 格式
        
        格式規則：
        1. 使用 [SOURCE], [FILES] 和 [FOLDERS] 作為區段標記
        2. 或者 FILE: 和 FOLDER: 作為行首標記
        3. 純路徑時自動判斷是文件還是資料夾
        4. 當有 [SOURCE] 時，[FOLDERS] 內容為要搜尋的資料夾名稱
        """
        files = []
        folders = []
        source_path = None
        
        if not os.path.exists(file_path):
            self.errors.append(f"輸入文件不存在: {file_path}")
            return files, folders, source_path
            
        try:
            # 判斷文件格式
            if file_path.lower().endswith(('.xlsx', '.xls')):
                df = pd.read_excel(file_path, dtype=str, engine='openpyxl')
                lines = df.iloc[:, 0].dropna().tolist()
            elif file_path.lower().endswith('.csv'):
                # 處理CSV文件，支援中文編碼
                try:
                    df = pd.read_csv(file_path, encoding='utf-8', dtype=str)
                    lines = df.iloc[:, 0].dropna().tolist()
                except UnicodeDecodeError:
                    # 如果UTF-8失敗，嘗試其他編碼
                    for encoding in ['utf-8-sig', 'gb2312', 'gbk', 'big5']:
                        try:
                            df = pd.read_csv(file_path, encoding=encoding, dtype=str)
                            lines = df.iloc[:, 0].dropna().tolist()
                            break
                        except UnicodeDecodeError:
                            continue
                    else:
                        raise UnicodeDecodeError("無法解析CSV文件編碼")
            else:
                with open(file_path, 'r', encoding='utf-8') as f:
                    lines = [line.strip() for line in f.readlines() if line.strip()]
                    
            current_section = None
            
            for line in lines:
                line = line.strip()
                if not line or line.startswith('#'):
                    continue
                    
                # 檢查區段標記
                if line.upper() == '[SOURCE]' or line.upper() == '[SOUECE]':  # 支援拼字錯誤
                    current_section = 'source'
                    continue
                elif line.upper() == '[FILES]':
                    current_section = 'files'
                    continue
                elif line.upper() == '[FOLDERS]':
                    current_section = 'folders'
                    continue
                    
                # 檢查行首標記
                if line.upper().startswith('FILE:'):
                    files.append(line[5:].strip())
                elif line.upper().startswith('FOLDER:'):
                    folders.append(line[7:].strip())
                else:
                    # 根據當前區段或自動判斷
                    if current_section == 'source':
                        if not source_path:  # 只取第一個 source 路徑
                            source_path = line
                    elif current_section == 'files':
                        files.append(line)
                    elif current_section == 'folders':
                        # 如果有分隔線或空行，跳過
                        if not line.startswith('---') and line.strip():
                            folders.append(line)
                    else:
                        # 自動判斷：如果存在且是目錄，加入資料夾；否則加入文件
                        if os.path.exists(line) and os.path.isdir(line):
                            folders.append(line)
                        else:
                            files.append(line)
                            
        except Exception as e:
            self.errors.append(f"讀取輸入文件錯誤: {str(e)}")
            
        return files, folders, source_path
    
    def check_file_exists(self, file_path: str) -> Dict[str, Any]:
        """檢查文件是否存在並收集信息"""
        result = {
            'Type': 'File',
            'Path': file_path,
            'Name': os.path.basename(file_path),
            'Exists': False,
            'Size': 0,
            'Modified': '',
            'Extension': '',
            'Status': 'Not Found'
        }
        
        try:
            if os.path.exists(file_path):
                result['Exists'] = True
                result['Status'] = 'Found'
                
                if os.path.isfile(file_path):
                    stat = os.stat(file_path)
                    result['Size'] = stat.st_size
                    result['Modified'] = datetime.fromtimestamp(stat.st_mtime).strftime('%Y-%m-%d %H:%M:%S')
                    result['Extension'] = os.path.splitext(file_path)[1].lower()
                else:
                    result['Status'] = 'Path exists but not a file'
            else:
                result['Status'] = 'File not found'
                
        except Exception as e:
            result['Status'] = f'Error: {str(e)}'
            
        return result
    
    def scan_folder(self, folder_path: str) -> List[Dict[str, Any]]:
        """遞歸掃描資料夾內容"""
        results = []
        
        # 先添加資料夾本身的信息
        folder_info = {
            'Type': 'Folder',
            'Path': folder_path,
            'Name': os.path.basename(folder_path),
            'Exists': False,
            'Size': 0,
            'Modified': '',
            'Extension': '',
            'Status': 'Not Found'
        }
        
        try:
            if os.path.exists(folder_path):
                folder_info['Exists'] = True
                folder_info['Status'] = 'Found'
                
                if os.path.isdir(folder_path):
                    stat = os.stat(folder_path)
                    folder_info['Modified'] = datetime.fromtimestamp(stat.st_mtime).strftime('%Y-%m-%d %H:%M:%S')
                    
                    # 遞歸掃描資料夾內容
                    try:
                        file_count = 0
                        for root, dirs, files in os.walk(folder_path):
                            # 每處理 100 個文件輸出一次進度
                            if file_count > 0 and file_count % 100 == 0:
                                print(f"   ... 已處理 {file_count} 個文件")
                                sys.stdout.flush()

                            # 添加子資料夾
                            for dir_name in dirs:
                                dir_path = os.path.join(root, dir_name)
                                try:
                                    dir_stat = os.stat(dir_path)
                                    results.append({
                                        'Type': 'Folder',
                                        'Path': dir_path,
                                        'Name': dir_name,
                                        'Exists': True,
                                        'Size': 0,
                                        'Modified': datetime.fromtimestamp(dir_stat.st_mtime).strftime('%Y-%m-%d %H:%M:%S'),
                                        'Extension': '',
                                        'Status': 'Found'
                                    })
                                except Exception as e:
                                    results.append({
                                        'Type': 'Folder',
                                        'Path': dir_path,
                                        'Name': dir_name,
                                        'Exists': True,
                                        'Size': 0,
                                        'Modified': '',
                                        'Extension': '',
                                        'Status': f'Error: {str(e)}'
                                    })
                            
                            # 添加文件
                            for file_name in files:
                                file_path = os.path.join(root, file_name)
                                file_count += 1
                                try:
                                    file_stat = os.stat(file_path)
                                    results.append({
                                        'Type': 'File',
                                        'Path': file_path,
                                        'Name': file_name,
                                        'Exists': True,
                                        'Size': file_stat.st_size,
                                        'Modified': datetime.fromtimestamp(file_stat.st_mtime).strftime('%Y-%m-%d %H:%M:%S'),
                                        'Extension': os.path.splitext(file_name)[1].lower(),
                                        'Status': 'Found'
                                    })
                                except Exception as e:
                                    results.append({
                                        'Type': 'File',
                                        'Path': file_path,
                                        'Name': file_name,
                                        'Exists': True,
                                        'Size': 0,
                                        'Modified': '',
                                        'Extension': os.path.splitext(file_name)[1].lower(),
                                        'Status': f'Error: {str(e)}'
                                    })
                    except Exception as e:
                        folder_info['Status'] = f'Scan error: {str(e)}'
                else:
                    folder_info['Status'] = 'Path exists but not a folder'
            else:
                folder_info['Status'] = 'Folder not found'
                
        except Exception as e:
            folder_info['Status'] = f'Error: {str(e)}'
            
        results.insert(0, folder_info)
        return results
    
    def normalize_path(self, path: str) -> str:
        """標準化路徑，處理 Windows/Linux/WSL 環境差異"""
        if not path:
            return path
            
        # 如果是 Windows 路徑格式 (如 D:\folder)
        if len(path) >= 3 and path[1:3] == ':\\':
            drive_letter = path[0].lower()
            rest_path = path[3:].replace('\\', '/')
            
            # 檢查是否在 WSL 環境
            if os.path.exists('/mnt'):
                wsl_path = f"/mnt/{drive_letter}/{rest_path}"
                if os.path.exists(wsl_path):
                    return wsl_path
            
            # 保持原 Windows 格式
            return path
        
        return path

    def search_folders_in_source(self, source_path: str, target_folder_names: List[str]) -> List[str]:
        """在指定的來源路徑下搜尋目標資料夾名稱"""
        found_folders = []

        # 標準化路徑
        normalized_path = self.normalize_path(source_path)

        if not os.path.exists(normalized_path):
            # 嘗試其他可能的路徑格式
            alternative_paths = []

            # 如果原始是 Windows 格式，嘗試 WSL 格式
            if len(source_path) >= 3 and source_path[1:3] == ':\\':
                drive_letter = source_path[0].lower()
                rest_path = source_path[3:].replace('\\', '/')
                alternative_paths.append(f"/mnt/{drive_letter}/{rest_path}")

            # 如果原始是 WSL 格式，嘗試 Windows 格式
            elif source_path.startswith('/mnt/'):
                parts = source_path.split('/', 3)
                if len(parts) >= 3:
                    drive_letter = parts[2].upper()
                    rest_path = parts[3] if len(parts) > 3 else ""
                    windows_path = rest_path.replace('/', '\\')
                    alternative_paths.append(f"{drive_letter}:\\{windows_path}")

            # 嘗試替代路徑
            for alt_path in alternative_paths:
                if os.path.exists(alt_path):
                    normalized_path = alt_path
                    print(f"[PATH] 路徑轉換: {source_path} -> {normalized_path}")
                    sys.stdout.flush()
                    break
            else:
                self.errors.append(f"來源路徑不存在: {source_path}")
                return found_folders

        source_path = normalized_path

        if not os.path.isdir(source_path):
            self.errors.append(f"來源路徑不是資料夾: {source_path}")
            return found_folders

        try:
            # 優化：先檢查直接子目錄（大多數情況）
            print(f"[SEARCH] 檢查來源路徑: {source_path}")
            sys.stdout.flush()

            for target_name in target_folder_names:
                direct_path = os.path.join(source_path, target_name)
                if os.path.isdir(direct_path):
                    found_folders.append(direct_path)
                    print(f"[OK] 直接找到資料夾: {target_name}")
                    sys.stdout.flush()

            # 如果直接子目錄沒找到所有目標，才遞歸搜尋
            remaining_targets = set(target_folder_names) - set(os.path.basename(f) for f in found_folders)

            if remaining_targets:
                print(f"[SEARCH] 搜尋剩餘 {len(remaining_targets)} 個資料夾...")
                sys.stdout.flush()

                # 遞歸搜尋，但限制深度避免卡住
                max_depth = 5
                for root, dirs, files in os.walk(source_path):
                    # 計算當前深度
                    depth = root.replace(source_path, '').count(os.sep)
                    if depth >= max_depth:
                        dirs[:] = []  # 不再深入
                        continue

                    for dir_name in dirs:
                        if dir_name in remaining_targets:
                            full_path = os.path.join(root, dir_name)
                            if full_path not in found_folders:
                                found_folders.append(full_path)
                                print(f"[OK] 找到匹配資料夾: {dir_name} -> {full_path}")
                                sys.stdout.flush()

        except Exception as e:
            self.errors.append(f"搜尋資料夾錯誤 {source_path}: {str(e)}")

        return found_folders
    
    def format_size(self, size_bytes: int) -> str:
        """格式化文件大小"""
        if size_bytes == 0:
            return "0 B"
        size_names = ["B", "KB", "MB", "GB", "TB"]
        i = 0
        size = float(size_bytes)
        while size >= 1024.0 and i < len(size_names) - 1:
            size /= 1024.0
            i += 1
        return f"{size:.1f} {size_names[i]}"
    
    def export_to_excel(self, output_path: str):
        """將結果導出為 Excel 文件"""
        try:
            # 準備數據 - 只包含文件，不包含資料夾
            df_data = []

            for item in self.results:
                if item['Type'] == 'File':  # 只處理文件
                    df_data.append({
                        '類型': item['Type'],
                        '路徑': item['Path'],
                        '名稱': item['Name'],
                        '大小': self.format_size(item['Size']),
                        '修改時間': item['Modified'],
                        '副檔名': item['Extension']
                    })

            # 創建 DataFrame
            df = pd.DataFrame(df_data)

            # 創建 Excel 文件，支持中文
            with pd.ExcelWriter(output_path, engine='openpyxl') as writer:
                # 主要結果工作表
                df.to_excel(writer, sheet_name='文件清單', index=False)

                # 統計工作表
                file_count = len(df_data)
                folder_count = len([x for x in self.results if x['Type'] == 'Folder'])
                error_count = len([x for x in self.results if 'Error:' in x['Status']])

                stats_data = {
                    '項目': ['掃描的資料夾數', '找到的文件數', '錯誤項目'],
                    '數量': [folder_count, file_count, error_count]
                }
                pd.DataFrame(stats_data).to_excel(writer, sheet_name='統計資訊', index=False)
                
                # 錯誤工作表
                if self.errors:
                    error_df = pd.DataFrame({'錯誤訊息': self.errors})
                    error_df.to_excel(writer, sheet_name='錯誤記錄', index=False)
            
            # 美化 Excel 格式
            self._format_excel(output_path)
            
        except Exception as e:
            self.errors.append(f"導出 Excel 錯誤: {str(e)}")
            raise
    
    def _format_excel(self, file_path: str):
        """美化 Excel 格式"""
        try:
            wb = openpyxl.load_workbook(file_path)
            
            # 格式化主工作表
            if '文件清單' in wb.sheetnames:
                ws = wb['文件清單']
                
                # 標題格式
                header_font = Font(bold=True, color="FFFFFF")
                header_fill = PatternFill(start_color="4472C4", end_color="4472C4", fill_type="solid")
                
                for col in range(1, 7):  # 現在只有6個欄位
                    cell = ws.cell(row=1, column=col)
                    cell.font = header_font
                    cell.fill = header_fill
                    cell.alignment = Alignment(horizontal='center')
                
                # 調整列寬
                column_widths = {'A': 8, 'B': 50, 'C': 30, 'D': 12, 'E': 20, 'F': 8}
                for col, width in column_widths.items():
                    ws.column_dimensions[col].width = width
            
            wb.save(file_path)
            
        except Exception as e:
            self.errors.append(f"格式化 Excel 錯誤: {str(e)}")
    
    def run(self, input_file: str, output_file: str = None):
        """主執行函數"""
        print(f"[DIR] 文件清單工具啟動")
        print(f"[FILE] 讀取輸入文件: {input_file}")
        sys.stdout.flush()

        # 讀取輸入文件
        files, folders, source_path = self.read_input_file(input_file)

        if source_path:
            print(f"[DIR] 來源路徑模式: {source_path}")
            print(f"[STAT] 要搜尋的資料夾: {len(folders)} 個")
        else:
            print(f"[STAT] 發現 {len(files)} 個文件路徑, {len(folders)} 個資料夾路徑")
        sys.stdout.flush()
        
        # 處理文件
        for i, file_path in enumerate(files, 1):
            print(f"[SEARCH] 檢查文件 ({i}/{len(files)}): {os.path.basename(file_path)}")
            result = self.check_file_exists(file_path)
            self.results.append(result)
        
        # 處理資料夾
        if source_path and folders:
            # 來源路徑模式：在指定路徑下搜尋資料夾
            print(f"[SEARCH] 在來源路徑下搜尋資料夾...")
            sys.stdout.flush()
            found_folder_paths = self.search_folders_in_source(source_path, folders)

            print(f"[FOLDER] 找到 {len(found_folder_paths)} 個匹配的資料夾")
            sys.stdout.flush()
            for i, folder_path in enumerate(found_folder_paths, 1):
                print(f"[FOLDER] 掃描資料夾 ({i}/{len(found_folder_paths)}): {folder_path}")
                sys.stdout.flush()
                folder_results = self.scan_folder(folder_path)
                self.results.extend(folder_results)
                print(f"   [DONE] 完成，找到 {len(folder_results)} 個項目")
                sys.stdout.flush()
        else:
            # 傳統模式：直接處理資料夾路徑
            for i, folder_path in enumerate(folders, 1):
                print(f"[FOLDER] 掃描資料夾 ({i}/{len(folders)}): {os.path.basename(folder_path)}")
                sys.stdout.flush()
                folder_results = self.scan_folder(folder_path)
                self.results.extend(folder_results)
                print(f"   [DONE] 完成，找到 {len(folder_results)} 個項目")
                sys.stdout.flush()
        
        # 生成輸出文件名
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        default_filename = f"file_inventory_{timestamp}.xlsx"

        if not output_file:
            # 沒有指定輸出路徑，使用當前目錄下的日期資料夾
            today = datetime.now().strftime("%Y%m%d")
            if not os.path.exists(today):
                os.makedirs(today)
                print(f"[DIR] 創建日期資料夾: {today}")
            output_file = os.path.join(today, default_filename)
        elif os.path.isdir(output_file):
            # 輸出路徑是資料夾，在該資料夾內生成檔案
            print(f"[INFO] 輸出路徑是資料夾，將在其中生成檔案")
            output_file = os.path.join(output_file, default_filename)
        elif not output_file.lower().endswith(('.xlsx', '.xls')):
            # 輸出路徑沒有副檔名，當作資料夾處理
            if not os.path.exists(output_file):
                os.makedirs(output_file)
                print(f"[DIR] 創建輸出資料夾: {output_file}")
            output_file = os.path.join(output_file, default_filename)
        # 否則 output_file 已經是完整的檔案路徑

        # 確保輸出目錄存在
        output_dir = os.path.dirname(output_file)
        if output_dir and not os.path.exists(output_dir):
            os.makedirs(output_dir)
            print(f"[DIR] 創建輸出目錄: {output_dir}")

        # 導出結果
        print(f"[STAT] 導出結果到: {output_file}")
        sys.stdout.flush()
        self.export_to_excel(output_file)

        # 顯示統計
        files_count = len([x for x in self.results if x['Type'] == 'File'])
        folders_count = len([x for x in self.results if x['Type'] == 'Folder'])

        print(f"\n[OK] 完成!")
        print(f"[REPORT] 掃描統計:")
        print(f"   [DIR] 掃描資料夾: {folders_count} 個")
        print(f"   [FILE] 找到文件數: {files_count} 個")

        if self.errors:
            print(f"   [WARN] 錯誤: {len(self.errors)} 個")

        print(f"[STAT] 結果已保存至: {os.path.abspath(output_file)}")
        sys.stdout.flush()


def create_sample_excel():
    """創建範例 Excel 文件"""
    from datetime import datetime
    
    # 準備範例數據
    sample_data = [
        {
            '類型': 'File',
            '路徑': 'D:\\Delivery\\ProjectA\\20260101_Batch\\ModuleA\\bin\\application.exe',
            '名稱': 'application.exe',
            '大小': '2.5 MB',
            '修改時間': '2024-04-24 10:30:15',
            '副檔名': '.exe'
        },
        {
            '類型': 'File', 
            '路徑': 'D:\\Delivery\\ProjectA\\20260101_Batch\\ModuleA\\bin\\config.xml',
            '名稱': 'config.xml',
            '大小': '15.2 KB',
            '修改時間': '2024-04-24 09:45:30',
            '副檔名': '.xml'
        },
        {
            '類型': 'File',
            '路徑': 'D:\\Delivery\\ProjectA\\20260101_Batch\\ModuleA\\data\\database.db',
            '名稱': 'database.db', 
            '大小': '125.7 MB',
            '修改時間': '2024-04-24 14:20:45',
            '副檔名': '.db'
        },
        {
            '類型': 'File',
            '路徑': 'D:\\Delivery\\ProjectA\\20260101_Batch\\ModuleA\\nw\\network_config.json',
            '名稱': 'network_config.json',
            '大小': '3.8 KB', 
            '修改時間': '2024-04-24 11:15:22',
            '副檔名': '.json'
        },
        {
            '類型': 'File',
            '路徑': 'D:\\Delivery\\ProjectA\\20260101_Batch\\ModuleA\\sys\\system.log',
            '名稱': 'system.log',
            '大小': '45.3 KB',
            '修改時間': '2024-04-24 16:30:10',
            '副檔名': '.log'
        }
    ]
    
    # 統計數據
    stats_data = {
        '項目': ['掃描的資料夾數', '找到的文件數', '錯誤項目'],
        '數量': [5, 5, 0]
    }
    
    # 生成輸出文件名
    today = datetime.now().strftime("%Y%m%d")
    date_folder = today
    
    # 創建日期資料夾（如果不存在）
    if not os.path.exists(date_folder):
        os.makedirs(date_folder)
        print(f"[DIR] 創建日期資料夾: {date_folder}")
    
    output_file = os.path.join(date_folder, f"範例_file_inventory_{datetime.now().strftime('%Y%m%d_%H%M%S')}.xlsx")
    
    try:
        # 創建 DataFrame
        df = pd.DataFrame(sample_data)
        
        # 創建 Excel 文件，支持中文
        with pd.ExcelWriter(output_file, engine='openpyxl') as writer:
            # 主要結果工作表
            df.to_excel(writer, sheet_name='文件清單', index=False)
            
            # 統計工作表
            pd.DataFrame(stats_data).to_excel(writer, sheet_name='統計資訊', index=False)
            
            # 範例說明工作表
            example_info = {
                '說明': [
                    '此為範例文件清單報告',
                    '實際使用時，請準備包含 [SOURCE] 和 [FOLDERS] 的輸入文件',
                    '範例格式如下：',
                    '[SOURCE]',
                    'D:\\Delivery\\ProjectA\\20260101_Batch',
                    '',
                    '[FOLDERS]', 
                    'ModuleA',
                    'bin',
                    'data',
                    'nw',
                    'sys'
                ]
            }
            pd.DataFrame(example_info).to_excel(writer, sheet_name='使用說明', index=False)
        
        # 美化 Excel 格式
        wb = openpyxl.load_workbook(output_file)
        
        # 格式化主工作表
        if '文件清單' in wb.sheetnames:
            ws = wb['文件清單']
            
            # 標題格式
            header_font = Font(bold=True, color="FFFFFF")
            header_fill = PatternFill(start_color="4472C4", end_color="4472C4", fill_type="solid")
            
            for col in range(1, 7):  # 6個欄位
                cell = ws.cell(row=1, column=col)
                cell.font = header_font
                cell.fill = header_fill
                cell.alignment = Alignment(horizontal='center')
            
            # 調整列寬
            column_widths = {'A': 8, 'B': 50, 'C': 30, 'D': 12, 'E': 20, 'F': 8}
            for col, width in column_widths.items():
                ws.column_dimensions[col].width = width
        
        wb.save(output_file)
        
        print(f"[OK] 範例 Excel 文件已創建: {os.path.abspath(output_file)}")
        return output_file
        
    except Exception as e:
        print(f"[ERROR] 創建範例 Excel 錯誤: {str(e)}")
        return None

def main():
    """主函數"""
    if len(sys.argv) < 2:
        print("[DIR] 文件清單工具")
        print("=" * 50)
        print("1. 請輸入要處理的檔案路徑")
        print("2. 輸入 'sample' 來生成範例 Excel 文件")
        print("3. 按 Enter 鍵結束程式")
        print("=" * 50)
        
        while True:
            try:
                user_input = input("\n請輸入檔案路徑或指令: ").strip()
                
                if not user_input:
                    print("[BYE] 程式結束")
                    sys.exit(0)
                elif user_input.lower() == 'sample':
                    print("[INFO] 正在生成範例 Excel 文件...")
                    create_sample_excel()
                    continue
                elif os.path.exists(user_input):
                    input_file = user_input
                    output_file = None
                    break
                else:
                    print(f"[ERROR] 檔案不存在: {user_input}")
                    print("請重新輸入有效的檔案路徑")
                    continue
            except (EOFError, KeyboardInterrupt):
                print("\n[BYE] 程式結束")
                sys.exit(0)
    else:
        input_file = sys.argv[1]
        output_file = sys.argv[2] if len(sys.argv) > 2 else None
    
    tool = FileInventoryTool()
    
    try:
        tool.run(input_file, output_file)
    except KeyboardInterrupt:
        print("\n[ERROR] 用戶中斷操作")
        sys.exit(1)
    except Exception as e:
        print(f"[ERROR] 執行錯誤: {str(e)}")
        sys.exit(1)


if __name__ == "__main__":
    main()