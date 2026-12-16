#!/usr/bin/env python
# -*-  核心處理邏輯coding: utf-8 -*-

import os
import re
import shutil
import datetime

def write_error_log(log_file, message):
    """寫入錯誤日誌的輔助函數"""
    timestamp = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    try:
        with open(log_file, "a", encoding="utf-8") as f:
            f.write(f"[{timestamp}] {message}\n")
        print(f"錯誤: {message}")
        print(f"錯誤已記錄到日誌: {os.path.abspath(log_file)}")
    except Exception as e:
        print(f"無法寫入日誌 {log_file}: {str(e)}")

def get_plugin_mapping_rule(plugin_subfolder, project_code):
    """
    根據 plugin 子資料夾決定映射規則
    
    參數:
        plugin_subfolder (str): plugin 的子資料夾名稱 (如 default, contextmenu, menu, lib)
        project_code (str): 專案代碼 (adm 或 admh)
    
    回傳:
        str: 映射後的目標路徑模板
    """
    # 根據 regular.json 的配置規則：
    # - plugin/lib 對應到 sys\self-sync\ws2_plugin\${project_code}\lib
    # - 其他所有 plugin 子資料夾都對應到 sys\self-sync\ws2_plugin\{subfolder}
    
    if plugin_subfolder == "lib":
        # 特殊處理 plugin/lib
        return f"sys\\self-sync\\ws2_plugin\\{project_code}\\lib"
    else:
        # 所有其他 plugin 子資料夾都放在 ws2_plugin\{project_code} 底下
        return f"sys\\self-sync\\ws2_plugin\\{project_code}\\{plugin_subfolder}"

def validate_checklist_format(checklist_items, log_file):
    """
    檢測清單格式是否正確
    
    參數:
        checklist_items (list): 清單項目列表
        log_file (str): 日誌文件路徑
    
    回傳:
        tuple: (是否有效, 有效項目列表, 錯誤項目列表)
    """
    if not checklist_items:
        error_msg = "清單為空，沒有任何項目"
        write_error_log(log_file, error_msg)
        return False, [], [error_msg]
    
    valid_items = []
    invalid_items = []
    
    for i, item in enumerate(checklist_items, 1):
        item = item.strip()
        if not item:
            continue  # 忽略空行
        
        # 檢查路徑格式
        issues = []
        
        # 檢查不允許的字符
        if re.search(r'[<>"|?*]', item):
            issues.append("包含不允許的字符 (<, >, \", |, ?, *)")
        
        # 檢查路徑是否過長 (Windows 路徑限制)
        if len(item) > 250:
            issues.append("路徑過長 (超過250字符)")
        
        # 檢查是否包含連續的路徑分隔符
        if '//' in item or '\\\\' in item:
            issues.append("包含連續的路徑分隔符")
        
        # 檢查是否以路徑分隔符開頭或結尾
        if item.startswith(('/', '\\')) or item.endswith(('/', '\\')):
            issues.append("不應以路徑分隔符開頭或結尾")
        
        if issues:
            error_entry = f"第 {i} 行 '{item}': {', '.join(issues)}"
            invalid_items.append(error_entry)
            write_error_log(log_file, f"格式錯誤 - {error_entry}")
        else:
            # 標準化路徑分隔符
            normalized_item = item.replace('\\', '/')
            valid_items.append(normalized_item)
    
    if invalid_items:
        print(f"發現 {len(invalid_items)} 個格式錯誤的項目:")
        for error in invalid_items:
            print(f"  - {error}")
    
    print(f"有效項目: {len(valid_items)} 個")
    return len(invalid_items) == 0, valid_items, invalid_items

def process_checklist(self, checklist_items):
    """處理清單項目並生成映射 - 完整修正版本"""
    if not checklist_items:
        self.write_log("清單項目為空，無法處理")
        return
    
    # 檢測清單格式
    is_valid, valid_items, invalid_items = validate_checklist_format(checklist_items, self.log_file)
    
    if not is_valid:
        print("清單格式檢測失敗，請修正上述錯誤後重試")
        return
    
    if not valid_items:
        self.write_log("沒有有效的清單項目可以處理")
        return
    
    # 取得當前專案代碼和前綴
    project_code = self.project_code  # adm 或 admh
    fs_prefix = f"fs-{project_code}"  # fs-adm 或 fs-admh
    
    # 設置輸出文件名到 fs-{project_code} 根目錄下
    fs_prefix_dir = os.path.join(self.base_dir, fs_prefix)
    # 確保目錄存在
    os.makedirs(fs_prefix_dir, exist_ok=True)
    self.output_file = os.path.join(fs_prefix_dir, "mapped_paths.txt")
    
    # 初始化成功計數
    success_count = 0
    copy_success = 0
    copy_failed = 0
    
    # 處理的路徑集合和映射字典
    processed_paths = []
    failed_paths = []  # 失敗的路徑記錄
    path_mapping_dict = {}  # 原始路徑 -> 新路徑的映射
    processing_details = []  # 詳細處理記錄
    failed_operations = []  # 記錄失敗的操作（包含複製失敗）
    
    # 取得源檔案路徑前綴
    source_paths = self.path_mappings.get("source_paths", {}).get(project_code, {})
    source_base_path = source_paths.get("base", "")
    source_resource_path = source_paths.get("resources", "")
    source_dll_path = source_paths.get("dll", "")
    source_proxy_path = source_paths.get("proxy", "")
    
    print(f"\n使用源路徑設定:")
    print(f"  基礎路徑: {source_base_path}")
    print(f"  資源路徑: {source_resource_path}")
    print(f"  DLL 路徑: {source_dll_path}")
    print(f"  代理 DLL 路徑: {source_proxy_path}")
    print("")
    
    for item in valid_items:
        # 去除前後空白
        item = item.strip()
        if not item:
            continue
            
        # 處理絕對路徑，移除盤符部分
        if re.match(r'^[A-Za-z]:', item):
            item = item[2:].lstrip('\\/')
        
        # 標準化清單項目路徑
        item = item.replace('\\', '/')
        
        # 設定源文件路徑和目標路徑
        src_path = ""
        dest_path = ""
        
        try:
            # 專門處理 DLL 檔案
            if item.endswith(".dll") and "jud-" in item:
                dll_name = os.path.basename(item)
                dest_path = f"{fs_prefix}\\sys\\sync\\jud3n\\bin\\dll\\{project_code}\\x86\\{dll_name}"
                
                # 根據 DLL 檔案名稱來決定源路徑
                if "proxy" in dll_name:
                    src_path = os.path.join(source_proxy_path, dll_name)
                else:
                    src_path = os.path.join(source_dll_path, dll_name)
                    
                processed_paths.append(dest_path)
                path_mapping_dict[src_path] = dest_path
                processing_details.append(("成功", item, dest_path, "DLL檔案"))
                success_count += 1
                print(f"處理 DLL 檔案: {dll_name} -> {dest_path}")
            
            # 特殊處理 resources/app/ 路徑
            elif "resources/app/" in item:
                dest_path = f"{fs_prefix}\\sys\\self-sync\\ws2\\{item.replace('/', '\\')}"
                src_path = os.path.join(source_resource_path, item)
                processed_paths.append(dest_path)
                path_mapping_dict[src_path] = dest_path
                processing_details.append(("成功", item, dest_path, "Resources檔案"))
                success_count += 1
                print(f"處理 resources 檔案: {item} -> {dest_path}")
            
            # 修正版：處理所有 plugin 子資料夾
            elif item.startswith("plugin/"):
                parts = item.split('/')
                if len(parts) >= 2:
                    plugin_subfolder = parts[1]  # 取得 plugin 後的子資料夾名稱
                    filename = os.path.basename(item)
                    
                    # 根據子資料夾決定映射規則：優先讀取 paths 設定，fallback 到預設規則
                    paths_config = self.path_mappings.get("paths", {})
                    plugin_key = f"plugin/{plugin_subfolder}"
                    target_dir = paths_config.get(plugin_key) or get_plugin_mapping_rule(plugin_subfolder, project_code)
                    dest_path = f"{fs_prefix}\\{target_dir}\\{filename}"
                    src_path = os.path.join(source_base_path, item)
                    
                    processed_paths.append(dest_path)
                    path_mapping_dict[src_path] = dest_path
                    processing_details.append(("成功", item, dest_path, f"Plugin/{plugin_subfolder}"))
                    success_count += 1
                    print(f"處理 plugin/{plugin_subfolder} 檔案: {filename} -> {dest_path}")
                else:
                    error_msg = f"plugin 路徑格式不正確: {item}"
                    self.write_log(error_msg)
                    failed_paths.append(item)
                    processing_details.append(("失敗", item, "", f"錯誤: {error_msg}"))
                    print(f"錯誤: {error_msg}")
            
            # 處理 profile 路徑
            elif "profile" in item:
                dest_path = f"{fs_prefix}\\nw\\G\\ws\\ws_profile\\a\\{item.split('/')[-1].replace('/', '\\')}"
                src_path = os.path.join(source_base_path, item)
                processed_paths.append(dest_path)
                path_mapping_dict[src_path] = dest_path
                processing_details.append(("成功", item, dest_path, "Profile檔案"))
                success_count += 1
                print(f"處理 profile 檔案: {item} -> {dest_path}")

            # 處理根目錄 context-menu 路徑（保留子目錄結構）
            elif item.startswith("context-menu/"):
                # 提取 context-menu/ 之後的完整路徑（包含子目錄）
                relative_path = item[len("context-menu/"):]  # 例: "A/contextMenu_ACXR22.js"
                # 將正斜線轉換為反斜線以符合 Windows 路徑格式
                relative_path_windows = relative_path.replace('/', '\\')
                # 構建目標路徑，保留子目錄結構
                dest_path = f"{fs_prefix}\\nw\\G\\ws\\ws_contextMenu\\{relative_path_windows}"
                src_path = os.path.join(source_base_path, item)
                processed_paths.append(dest_path)
                path_mapping_dict[src_path] = dest_path
                processing_details.append(("成功", item, dest_path, "Context-Menu檔案"))
                success_count += 1
                print(f"處理 context-menu 檔案: {item} -> {dest_path}")

            # 處理 dll.js 檔案的特殊邏輯
            elif "dll.js" in item:
                # 處理 lib_dll.js 檔案
                lib_path = f"{fs_prefix}\\sys\\self-sync\\ws2_plugin\\{project_code}\\lib\\{os.path.basename(item).replace('/', '\\')}"
                lib_src_path = os.path.join(source_base_path, item)
                processed_paths.append(lib_path)
                path_mapping_dict[lib_src_path] = lib_path
                processing_details.append(("成功", item, lib_path, "DLL.js檔案"))
                success_count += 1
                print(f"處理 dll.js 檔案: {item}")
                
                # 添加 DLL 和代理 DLL 檔案路徑
                dll_path = f"{fs_prefix}\\sys\\sync\\jud3n\\bin\\dll\\{project_code}\\x86\\jud-{project_code}.dll"
                proxy_path = f"{fs_prefix}\\sys\\sync\\jud3n\\bin\\dll\\{project_code}\\x86\\jud-{project_code}-proxy.dll"
                
                # 設置源檔案路徑
                dll_src_path = os.path.join(source_dll_path, f"jud-{project_code}.dll")
                proxy_src_path = os.path.join(source_proxy_path, f"jud-{project_code}-proxy.dll")
                
                # 檢查 DLL 和代理檔案是否都存在
                dll_exists = os.path.exists(dll_src_path)
                proxy_exists = os.path.exists(proxy_src_path)
                
                # 按照規則判斷使用哪個 DLL
                if proxy_exists and dll_exists:
                    # 如果兩者都存在，優先使用 proxy
                    processed_paths.append(proxy_path)
                    path_mapping_dict[proxy_src_path] = proxy_path
                    processing_details.append(("成功", f"jud-{project_code}-proxy.dll", proxy_path, "Proxy DLL (優先)"))
                    success_count += 1
                    print(f"發現 proxy DLL 和普通 DLL 同時存在，優先使用 proxy DLL")
                elif proxy_exists:
                    # 只有 proxy 存在
                    processed_paths.append(proxy_path)
                    path_mapping_dict[proxy_src_path] = proxy_path
                    processing_details.append(("成功", f"jud-{project_code}-proxy.dll", proxy_path, "Proxy DLL"))
                    success_count += 1
                    print(f"使用 proxy DLL")
                elif dll_exists:
                    # 只有普通 DLL 存在
                    processed_paths.append(dll_path)
                    path_mapping_dict[dll_src_path] = dll_path
                    processing_details.append(("成功", f"jud-{project_code}.dll", dll_path, "標準 DLL"))
                    success_count += 1
                    print(f"使用普通 DLL")
                else:
                    # 兩者都不存在，記錄為失敗
                    failed_paths.extend([f"jud-{project_code}.dll", f"jud-{project_code}-proxy.dll"])
                    processing_details.append(("失敗", f"jud-{project_code}.dll", "", "源檔案不存在"))
                    processing_details.append(("失敗", f"jud-{project_code}-proxy.dll", "", "源檔案不存在"))
                    warning_msg = f"警告: 無法找到 DLL 檔案"
                    self.write_log(warning_msg)
                    print(f"警告: {warning_msg}")
            
            else:
                # 嘗試一般映射
                mapped_path = self.map_path_smart(item)
                if mapped_path:
                    # 使用當前專案前綴
                    final_path = f"{fs_prefix}\\{mapped_path}"
                    # 嘗試決定源檔案路徑
                    if "resources" in item:
                        src_path = os.path.join(source_resource_path, item)
                    else:
                        src_path = os.path.join(source_base_path, item)
                    
                    processed_paths.append(final_path)
                    path_mapping_dict[src_path] = final_path
                    processing_details.append(("成功", item, final_path, "一般檔案"))
                    success_count += 1
                    print(f"處理一般檔案: {item} -> {final_path}")
                else:
                    # 無法映射的項目
                    error_msg = f"無法映射路徑: {item}"
                    self.write_log(error_msg)
                    failed_paths.append(item)
                    processing_details.append(("失敗", item, "", f"錯誤: {error_msg}"))
                    print(f"錯誤: {error_msg}")
        
        except Exception as e:
            error_msg = f"處理項目 '{item}' 時發生錯誤: {str(e)}"
            self.write_log(error_msg)
            failed_paths.append(item)
            processing_details.append(("失敗", item, "", f"錯誤: {error_msg}"))
            print(f"錯誤: {error_msg}")
    
    # 建立 .version 檔案（僅在清單有對應目錄的檔案時才建立）
    version_number = getattr(self, 'version_number', '')
    version_paths = self.path_mappings.get("version_paths", [])
    if version_number and version_paths:
        date_str = datetime.datetime.now().strftime("%y%m%d")
        version_content = f"[ws2-update]{date_str}-{version_number}"
        # 收集所有成功映射的目標路徑，用來判斷哪些 version_path 有被使用
        mapped_dest_paths = [dest.replace('/', '\\').lower() for dest in processed_paths]
        print(f"\n建立 .version 檔案: {version_content}")
        for vpath in version_paths:
            # 檢查是否有任何映射的目標路徑落在此 version_path 目錄下
            vpath_prefix = vpath.lower()
            has_files = any(vpath_prefix in dest for dest in mapped_dest_paths)
            if not has_files:
                print(f"  略過（無對應檔案）: {vpath}")
                continue
            version_file = os.path.join(self.base_dir, fs_prefix, vpath, ".version")
            try:
                os.makedirs(os.path.dirname(version_file), exist_ok=True)
                with open(version_file, 'w', encoding='utf-8') as f:
                    f.write(version_content)
                print(f"  已建立: {version_file}")
            except Exception as e:
                error_msg = f"建立 .version 檔案失敗 {version_file}: {str(e)}"
                self.write_log(error_msg)
                print(f"  錯誤: {error_msg}")

    # 詢問是否要建立資料夾和複製檔案
    # CLI 模式: 檢查是否有 _cli_do_copy 屬性（由 cli_path_mapper.py 設定）
    if hasattr(self, '_cli_do_copy'):
        create_folders = 'y' if self._cli_do_copy else 'n'
        print(f"\n[CLI Mode] {'建立資料夾並複製檔案' if create_folders == 'y' else '僅產生路徑映射'}")
    else:
        create_folders = input("\n是否要建立資料夾並複製檔案? (y/n): ").strip().lower()
    if create_folders == 'y':
        print("\n開始建立資料夾和複製檔案...")
        for src_path, dest_path in path_mapping_dict.items():
            try:
                # 檢查源文件是否存在
                if not os.path.exists(src_path):
                    error_msg = f"源文件不存在: {src_path}"
                    self.write_log(error_msg)
                    failed_operations.append(f"複製失敗 - 源文件不存在: {os.path.basename(src_path)} ({src_path})")
                    print(f"錯誤: {error_msg}")
                    copy_failed += 1
                    continue
                    
                # 構建完整目標路徑
                full_dest_path = os.path.join(self.base_dir, dest_path)
                
                # 創建目標目錄
                os.makedirs(os.path.dirname(full_dest_path), exist_ok=True)
                
                # 複製文件
                shutil.copy2(src_path, full_dest_path)
                print(f"成功複製: {os.path.basename(src_path)} -> {full_dest_path}")
                copy_success += 1
            except Exception as e:
                error_msg = f"複製文件失敗 {src_path} -> {dest_path}: {str(e)}"
                self.write_log(error_msg)
                failed_operations.append(f"複製失敗 - {error_msg}")
                print(f"錯誤: {error_msg}")
                copy_failed += 1
        
        # 顯示複製結果摘要
        print(f"\n複製檔案摘要:")
        print(f"成功複製: {copy_success} 個檔案")
        print(f"失敗: {copy_failed} 個檔案")
        
        if copy_failed > 0:
            print(f"請查看日誌文件以獲取錯誤詳情: {os.path.abspath(self.log_file)}")
        else:
            print("所有檔案都成功複製!")
    else:
        print("已略過建立資料夾和複製檔案步驟")
    
    # 寫入處理結果到輸出文件 - 分開成功和失敗清單
    try:
        with open(self.output_file, 'w', encoding='utf-8') as f:
            # 檔案標題和摘要
            timestamp = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            f.write("=" * 60 + "\n")
            f.write("路徑對應處理結果報告\n")
            f.write("=" * 60 + "\n")
            f.write(f"處理時間: {timestamp}\n")
            f.write(f"專案代碼: {project_code}\n")
            f.write(f"目標根目錄: {self.base_dir}\n")
            f.write(f"輸入項目總數: {len(checklist_items)}\n")
            f.write(f"有效項目: {len(valid_items)}\n")
            f.write(f"無效項目: {len(invalid_items)}\n")
            f.write(f"成功處理: {success_count} 個路徑\n")
            f.write(f"失敗項目: {len(failed_paths)} 個路徑\n")
            if create_folders == 'y':
                f.write(f"成功複製: {copy_success} 個檔案\n")
                f.write(f"複製失敗: {copy_failed} 個檔案\n")
            f.write("=" * 60 + "\n\n")
            
            # 成功清單區域
            f.write("成功映射清單\n")
            f.write("-" * 40 + "\n")
            f.write(f"共 {success_count} 個項目成功映射\n\n")
            
            # 按類別分組顯示成功項目
            success_by_category = {}
            for status, original, dest, category in processing_details:
                if status == "成功":
                    if category not in success_by_category:
                        success_by_category[category] = []
                    success_by_category[category].append((original, dest))
            
            for category, items in success_by_category.items():
                f.write(f"[{category}] - {len(items)} 個項目\n")
                f.write("-" * 30 + "\n")
                for i, (original, dest) in enumerate(items, 1):
                    f.write(f"{i:3d}. 原始: {original}\n")
                    f.write(f"     目標: {dest}\n")
                    f.write("\n")
                f.write("\n")
            
            # 失敗清單區域
            if failed_paths or invalid_items or failed_operations:
                f.write("失敗清單\n")
                f.write("-" * 40 + "\n")
                total_failed = len(failed_paths) + len(invalid_items) + len(failed_operations)
                f.write(f"共 {total_failed} 個項目處理失敗\n\n")
                
                # 格式錯誤項目
                if invalid_items:
                    f.write("[格式錯誤] - 以下項目格式不正確\n")
                    f.write("-" * 30 + "\n")
                    for i, error_item in enumerate(invalid_items, 1):
                        f.write(f"{i:3d}. {error_item}\n")
                    f.write("\n")
                
                # 映射失敗項目
                if failed_paths:
                    f.write("[映射失敗] - 以下項目無法映射\n")
                    f.write("-" * 30 + "\n")
                    for i, failed_item in enumerate(failed_paths, 1):
                        f.write(f"{i:3d}. {failed_item}\n")
                    f.write("\n")
                
                # 複製失敗項目
                if failed_operations:
                    f.write("[複製失敗] - 以下檔案複製失敗\n")
                    f.write("-" * 30 + "\n")
                    for i, failed_op in enumerate(failed_operations, 1):
                        f.write(f"{i:3d}. {failed_op}\n")
                    f.write("\n")
                
                # 詳細失敗原因
                f.write("[失敗詳情]\n")
                f.write("-" * 30 + "\n")
                for status, original, dest, reason in processing_details:
                    if status == "失敗":
                        f.write(f"{original}: {reason}\n")
                f.write("\n")
            else:
                f.write("所有項目都成功處理！\n")
                f.write("-" * 40 + "\n\n")
            
            # 結尾摘要
            f.write("處理完成摘要\n")
            f.write("-" * 40 + "\n")
            f.write(f"路徑映射 - 成功: {success_count} 個, 失敗: {len(failed_paths) + len(invalid_items)} 個\n")
            if create_folders == 'y':
                f.write(f"檔案複製 - 成功: {copy_success} 個, 失敗: {copy_failed} 個\n")
            f.write(f"日誌檔案: {os.path.abspath(self.log_file)}\n")
            
        print(f"\n成功處理 {success_count} 個路徑，結果已保存到 {self.output_file}")
        print(f"處理摘要: 成功 {success_count} 個, 失敗 {len(failed_paths) + len(invalid_items)} 個")
        if create_folders == 'y':
            print(f"複製摘要: 成功 {copy_success} 個, 失敗 {copy_failed} 個")
    except Exception as e:
        error_msg = f"寫入輸出文件失敗: {str(e)}"
        self.write_log(error_msg)
        print(f"錯誤: {error_msg}")
    
    # 最終摘要
    print(f"\n處理摘要:")
    print(f"輸入項目總數: {len(checklist_items)}")
    print(f"有效項目: {len(valid_items)}")
    print(f"無效項目: {len(invalid_items)}")
    print(f"成功映射: {success_count}")
    if copy_success > 0 or copy_failed > 0:
        print(f"複製成功: {copy_success}")
        print(f"複製失敗: {copy_failed}")
    
    if len(invalid_items) > 0 or copy_failed > 0:
        print(f"詳細錯誤記錄請查看: {os.path.abspath(self.log_file)}")