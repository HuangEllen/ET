#!/usr/bin/env python
# -*- JSON配置生成coding: utf-8 -*-

import os
import json

def generate_optimized_json(self):
    """生成優化的JSON配置文件"""
    # 根據專案代碼設定正確的路徑
    project_suffix = self.project_code  # adm 或 admh
    fs_prefix = f"fs-{project_suffix}"   # fs-adm 或 fs-admh

    # 預設 source_paths（fallback，實際路徑由 regular.json / userData 注入）
    default_source_paths = {
        "adm": {
            "base": "",
            "resources": "",
            "dll": "",
            "proxy": ""
        },
        "admh": {
            "base": "",
            "resources": "",
            "dll": "",
            "proxy": ""
        }
    }

    # 從 regular.json 讀取使用者設定的 source_paths
    # 優先使用 Electron 傳入的設定路徑（打包模式 userData），否則從工具目錄讀取
    if getattr(self, 'config_path', None) and os.path.exists(self.config_path):
        saved_config_path = self.config_path
    else:
        tool_dir = os.path.dirname(os.path.abspath(__file__))
        saved_config_path = os.path.join(tool_dir, "regular.json")
    source_paths = default_source_paths
    if os.path.exists(saved_config_path):
        try:
            with open(saved_config_path, 'r', encoding='utf-8') as f:
                saved = json.load(f)
                if "source_paths" in saved:
                    source_paths = saved["source_paths"]
        except Exception:
            pass

    # 生成 JSON 配置
    optimized_json = {
        "roots": {
            "fs-adm": "fs-adm",
            "fs-admh": "fs-admh",
            "current": fs_prefix
        },
        "paths": {
            "resources": "sys\\self-sync\\ws2\\resources",
            "resources/app/build": "sys\\self-sync\\ws2\\resources\\app\\build",
            "plugin": f"sys\\self-sync\\ws2_plugin\\{project_suffix}",
            "plugin/lib": f"sys\\self-sync\\ws2_plugin\\{project_suffix}\\lib",
            "context-menu": "nw\\G\\ws\\ws_contextMenu",
            "profile": "nw\\G\\ws\\ws_profile\\a",
            "dll": f"sys\\sync\\jud3n\\bin\\dll\\{project_suffix}\\x86"
        },
        "project_code": project_suffix,
        "version_paths": [
            "sys\\self-sync\\ws2",
            f"sys\\self-sync\\ws2_plugin\\{project_suffix}",
            "sys\\sync\\jud3n\\bin\\dll"
        ],
        "source_paths": source_paths
    }
    
    # 保存優化的JSON
    json_path = os.path.join(self.base_dir, "regular.json")
    try:
        with open(json_path, 'w', encoding='utf-8') as f:
            json.dump(optimized_json, f, indent=4)
        print(f"已生成優化的配置文件: {json_path}")
        return json_path
    except Exception as e:
        self.write_log(f"生成優化的JSON配置失敗: {str(e)}")
        return None