#!/usr/bin/env python
# -*- coding: utf-8 -*-

import os
import re

def find_best_mapping(self, path):
    """尋找最佳路徑對應"""
    best_match = None
    longest_match = 0
    
    for prefix, target in self.path_mappings.items():
        parts = path.split('/')
        if prefix in parts:
            # 找到在路徑中的位置
            index = parts.index(prefix)
            prefix_parts = '/'.join(parts[:index+1])
            if len(prefix_parts) > longest_match:
                longest_match = len(prefix_parts)
                best_match = (prefix, target, parts[index+1:])
        elif path.startswith(prefix + '/'):
            # 直接前綴匹配
            if len(prefix) > longest_match:
                longest_match = len(prefix)
                best_match = (prefix, target, path[len(prefix)+1:].split('/'))
        elif '/' in prefix and any(part == prefix.split('/')[0] for part in parts):
            # 前綴的第一部分匹配
            prefix_first = prefix.split('/')[0]
            if prefix_first in parts:
                index = parts.index(prefix_first)
                if index + len(prefix.split('/')) <= len(parts):
                    match_parts = '/'.join(parts[index:index+len(prefix.split('/'))])
                    if match_parts == prefix and len(match_parts) > longest_match:
                        longest_match = len(match_parts)
                        best_match = (prefix, target, parts[index+len(prefix.split('/')):])
    
    return best_match

def map_target_path(self, path, target):
    """根據目標前綴映射路徑"""
    if path.startswith(target):
        return path
        
    if target == "fs-adm":
        return f"{target}\\sys\\self-sync\\ws2\\{path}"
    elif target == "fs-admh":
        if path.startswith("plugin/"):
            return f"{target}\\sys\\self-sync\\ws2_plugin\\{self.project_code}\\{path[len('plugin/'):]}"
        elif path.startswith("context-menu/"):
            return f"{target}\\nw\\G\\ws\\ws_contextMenu\\{path[len('context-menu/'):]}"
        elif path.startswith("resources/"):
            return f"{target}\\sys\\self-sync\\ws2\\{path}"
        else:
            # 嘗試其他可能的映射
            return f"{target}\\{path}"
    else:
        return f"{target}\\{path}"