#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
CLI wrapper for copyToTarget.py - File copy tool
Usage: python cli_file_copy.py <list_file> <source_folder> <target_folder>
"""
import os
import sys
import shutil


def read_file_paths(file_path):
    """Read file content and return path list"""
    try:
        with open(file_path, 'r', encoding='utf-8') as f:
            paths = [line.strip() for line in f.readlines()]
            paths = [p for p in paths if p]
            return paths
    except Exception as e:
        print(f"[ERROR] Cannot read file: {str(e)}")
        return None


def ensure_directory(path):
    """Ensure directory exists, create if not"""
    try:
        os.makedirs(path, exist_ok=True)
        return True
    except Exception as e:
        print(f"[ERROR] Cannot create directory {path}: {str(e)}")
        return False


def normalize_file_path(file_path, source_folder):
    """
    Normalize file path - convert absolute path to relative path if needed.
    If file_path is an absolute path under source_folder, extract the relative part.
    """
    # Normalize paths for comparison
    file_path_norm = os.path.normpath(file_path)
    source_folder_norm = os.path.normpath(source_folder)

    # Check if it's an absolute path
    if os.path.isabs(file_path_norm):
        # Check if it starts with source_folder
        if file_path_norm.lower().startswith(source_folder_norm.lower() + os.sep):
            # Extract relative path
            relative_path = file_path_norm[len(source_folder_norm) + 1:]
            return relative_path
        elif file_path_norm.lower().startswith(source_folder_norm.lower()):
            # Handle case where there's no separator (exact match)
            relative_path = file_path_norm[len(source_folder_norm):]
            if relative_path.startswith(os.sep):
                relative_path = relative_path[1:]
            return relative_path if relative_path else os.path.basename(file_path_norm)
        else:
            # Absolute path but not under source folder - use just the filename
            print(f"[WARNING] Path not under source folder, using filename only: {file_path}")
            return os.path.basename(file_path_norm)

    return file_path


def copy_files(file_paths, origin_path, target_path):
    """Copy files from source to target path"""
    success_count = 0
    fail_count = 0
    results = []

    total = len(file_paths)
    for idx, file_path in enumerate(file_paths, 1):
        try:
            # Normalize the file path (handle absolute paths)
            relative_path = normalize_file_path(file_path, origin_path)

            source_file = os.path.join(origin_path, relative_path)
            target_file = os.path.join(target_path, relative_path)

            target_dir = os.path.dirname(target_file)
            if not ensure_directory(target_dir):
                raise Exception(f"Cannot create target directory: {target_dir}")

            if not os.path.exists(source_file):
                raise Exception(f"Source file not found: {source_file}")

            # Check if source and target are the same file
            if os.path.normpath(source_file).lower() == os.path.normpath(target_file).lower():
                raise Exception(f"Source and target are the same file!")

            shutil.copy2(source_file, target_file)
            success_count += 1
            results.append((relative_path, True, "Copy success"))
            print(f"[{idx}/{total}] [OK] {relative_path}")

        except Exception as e:
            fail_count += 1
            results.append((relative_path, False, str(e)))
            print(f"[{idx}/{total}] [FAIL] {relative_path} - {str(e)}")

    return success_count, fail_count, results


def main():
    print("[INFO] File Copy Tool - CLI Mode")
    print("=" * 50)

    # Check arguments
    if len(sys.argv) < 4:
        print("[ERROR] Missing arguments")
        print("Usage: python cli_file_copy.py <list_file> <source_folder> <target_folder>")
        sys.exit(1)

    list_file = sys.argv[1]
    source_folder = sys.argv[2]
    target_folder = sys.argv[3]

    # Validate list file
    if not os.path.exists(list_file):
        print(f"[ERROR] List file does not exist: {list_file}")
        sys.exit(1)

    # Validate source folder
    if not os.path.exists(source_folder):
        print(f"[ERROR] Source folder does not exist: {source_folder}")
        sys.exit(1)

    if not os.path.isdir(source_folder):
        print(f"[ERROR] Source path is not a folder: {source_folder}")
        sys.exit(1)

    print(f"[INFO] List file: {os.path.abspath(list_file)}")
    print(f"[INFO] Source folder: {os.path.abspath(source_folder)}")
    print(f"[INFO] Target folder: {os.path.abspath(target_folder)}")
    print("-" * 50)

    # Read file list
    file_paths = read_file_paths(list_file)
    if not file_paths:
        print("[ERROR] File list is empty or cannot be read")
        sys.exit(1)

    print(f"[INFO] Found {len(file_paths)} files to copy")

    # Check if paths appear to be absolute
    abs_count = sum(1 for p in file_paths if os.path.isabs(p))
    if abs_count > 0:
        print(f"[INFO] Detected {abs_count} absolute path(s) - will convert to relative paths")
    print("-" * 50)
    print("[INFO] Starting copy...")

    # Execute copy
    success_count, fail_count, results = copy_files(file_paths, source_folder, target_folder)

    # Print summary
    print("-" * 50)
    print("[RESULT] Copy completed")
    print(f"[RESULT] Success: {success_count}")
    print(f"[RESULT] Failed: {fail_count}")

    if fail_count > 0:
        print("-" * 50)
        print("[WARNING] Failed files:")
        for path, success, msg in results:
            if not success:
                print(f"  - {path}: {msg}")
        sys.exit(1)
    else:
        sys.exit(0)


if __name__ == "__main__":
    main()
