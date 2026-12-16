#!/usr/bin/env python
# -*- 主程式coding: utf-8 -*-

import os
import json
import re
import datetime
import shutil
import sys

class PathMapper:
    def __init__(self):
        self.base_dir = ""
        self.output_file = "mapped_paths.txt"
        # 將 log 檔案存放在程式所在目錄
        self.log_file = os.path.join(os.path.dirname(os.path.abspath(__file__)), "log.txt")
        self.errors = []
        self.path_mappings = {}
        self.project_code = ""  # 專案代碼：adm 或 admh
        self.version_number = ""  # 版本號：如 V11308
        
        # 動態載入外部模組的方法
        self._load_external_methods()
        
    def _load_external_methods(self):
        """動態載入外部模組的方法"""
        try:
            # 導入外部函數
            from path_mapper_fnc import find_best_mapping, map_target_path
            from path_mapper_json import generate_optimized_json
            from path_mapper_process import process_checklist
            from path_mapper_file_checker import read_checklist
            
            # 將外部函數綁定到類實例方法
            self.find_best_mapping = find_best_mapping.__get__(self, PathMapper)
            self.map_target_path = map_target_path.__get__(self, PathMapper)
            self.generate_optimized_json = generate_optimized_json.__get__(self, PathMapper)
            self.process_checklist = process_checklist.__get__(self, PathMapper)
            self.read_checklist = read_checklist.__get__(self, PathMapper)
        except Exception as e:
            print(f"載入外部模組失敗: {str(e)}")
            sys.exit(1)
        
    def write_log(self, message):
        """寫入日誌"""
        timestamp = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        # 確保使用絕對路徑
        log_path = self.log_file
        try:
            with open(log_path, "a", encoding="utf-8") as f:
                f.write(f"[{timestamp}] {message}\n")
            print(f"錯誤: {message}")
            print(f"錯誤訊息已記錄到: {os.path.abspath(log_path)}")
        except Exception as e:
            print(f"無法寫入日誌 {log_path}: {str(e)}")
        
        # 將錯誤訊息存入列表，以便之後查看
        self.errors.append(f"[{timestamp}] {message}")

    def set_base_directory(self):
        """設置基礎目錄"""
        while True:
            path = input("請輸入目標基礎目錄 (所有整理後的路徑都將基於此目錄): ").strip()
            if not path:
                print("路徑不能為空，請重新輸入。")
                continue

            if os.path.exists(path) and os.path.isdir(path):
                self.base_dir = path
                print(f"已設置基礎目錄: {self.base_dir}")
                return True
            else:
                choice = input(f"目錄 '{path}' 不存在，是否創建？(y/n): ").strip().lower()
                if choice == 'y':
                    try:
                        os.makedirs(path, exist_ok=True)
                        self.base_dir = path
                        print(f"已創建並設置基礎目錄: {self.base_dir}")
                        return True
                    except Exception as e:
                        self.write_log(f"創建目錄失敗: {str(e)}")
                        return False
                else:
                    print("請輸入有效的目錄路徑。")
                    
    def set_project_code(self):
        """設置專案代碼"""
        while True:
            code = input("請輸入專案代碼 (adm 或 admh): ").strip().lower()
            if code in ["adm", "admh"]:
                self.project_code = code
                print(f"已設置專案代碼: {self.project_code}")
                return True
            else:
                print("無效的專案代碼，請輸入 adm 或 admh")

    def load_path_mappings(self, file_path=None):
        """載入路徑對應配置"""
        if not file_path:
            file_path = input("請輸入 JSON 路徑配置文件路徑: ").strip()
        
        if not os.path.exists(file_path):
            self.write_log(f"配置文件不存在: {file_path}")
            return False
        
        try:
            with open(file_path, 'r', encoding='utf-8') as f:
                self.path_mappings = json.load(f)
            
            # 驗證 source_paths 部分是否存在並準備好專案代碼
            if "source_paths" in self.path_mappings and self.project_code in self.path_mappings["source_paths"]:
                print(f"成功載入路徑對應配置，包含源路徑設定")
            else:
                print(f"成功載入路徑對應配置，共 {len(self.path_mappings)} 個配置項")
            return True
        except json.JSONDecodeError as e:
            self.write_log(f"JSON 格式錯誤: {str(e)}")
            return False
        except Exception as e:
            self.write_log(f"讀取配置文件失敗: {str(e)}")
            return False

    def map_path_smart(self, path):
        """基於項目前綴智能映射路徑"""
        # 嘗試匹配已知的路徑模式
        path = path.replace('\\', '/')  # 統一用正斜線
        print(f"[FALLBACK] map_path_smart 被觸發，路徑未被標準規則匹配: {path}")
        self.write_log(f"[FALLBACK] map_path_smart 被觸發，路徑未被標準規則匹配: {path}")
        
        if "resources/app/build" in path:
            return f"sys\\self-sync\\ws2\\resources\\app\\build\\{os.path.basename(path)}"
        elif "resources/app" in path:
            return f"sys\\self-sync\\ws2\\resources\\app\\{path.split('resources/app/')[1].replace('/', '\\')}"
        elif "resources" in path:
            return f"sys\\self-sync\\ws2\\{path.replace('/', '\\')}"
        elif "plugin/lib" in path:
            return f"sys\\self-sync\\ws2_plugin\\{self.project_code}\\lib\\{os.path.basename(path)}"
        elif "plugin/contextmenu" in path:
            # plugin/contextmenu 應放在 ws2_plugin\{project_code} 下，不是 ws_contextMenu
            return f"sys\\self-sync\\ws2_plugin\\{self.project_code}\\contextmenu\\{os.path.basename(path)}"
        elif "plugin/menu" in path:
            return f"nw\\G\\ws\\ws_profile\\a\\{os.path.basename(path)}"
        elif "plugin/default" in path:
            return f"sys\\self-sync\\ws2_plugin\\{self.project_code}\\default\\{os.path.basename(path)}"
        elif "profile" in path:
            return f"nw\\G\\ws\\ws_profile\\a\\{os.path.basename(path)}"
        elif path.startswith("context-menu/"):
            # 處理 root-level context-menu，保留子目錄結構
            relative_path = path[len("context-menu/"):]
            return f"nw\\G\\ws\\ws_contextMenu\\{relative_path.replace('/', '\\')}"

        # 如果沒有匹配項，則返回 None
        return None

    def run(self):
        """執行主流程"""
        print("===== 路徑對應整理工具 =====")
        
        # 顯示日誌文件位置
        print(f"日誌文件位置: {os.path.abspath(self.log_file)}")
        
        # 設置專案代碼
        if not self.set_project_code():
            return
            
        # 設置基礎目錄
        if not self.set_base_directory():
            return

        # 輸入版本號（選填）
        version_input = input("請輸入版本號（如 V11308，可留空跳過）: ").strip()
        if version_input:
            self.version_number = version_input
            print(f"已設置版本號: {self.version_number}")

        # 生成優化的JSON配置
        json_path = self.generate_optimized_json()
        if not json_path:
            return
        
        # 載入生成的配置
        if not self.load_path_mappings(json_path):
            return
        
        # 獲取清單文件
        checklist_path = input("請輸入清單文件路徑: ").strip()
        checklist_items = self.read_checklist(checklist_path)
        if not checklist_items:
            return
        
        # 處理清單
        self.process_checklist(checklist_items)

        # 清理目標目錄中產生的暫存 regular.json
        if json_path and os.path.exists(json_path):
            try:
                os.remove(json_path)
            except Exception:
                pass

        # 顯示完成訊息
        if self.errors:
            print(f"\n處理過程中發生 {len(self.errors)} 個錯誤")
            print(f"錯誤日誌已寫入: {os.path.abspath(self.log_file)}")
        else:
            print("\n處理完成，未發生錯誤")

if __name__ == "__main__":
    mapper = PathMapper()
    mapper.run()