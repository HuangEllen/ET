#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
CLI wrapper for createAndOpen.py - Folder create tool
Usage: python cli_folder_create.py <path1> [path2] [path3] ... [--no-open]
"""
import os
import sys
import subprocess


def normalize_path(path):
    """Normalize path format"""
    try:
        normalized_path = os.path.normpath(path.strip())
        return normalized_path
    except Exception as e:
        print(f"[ERROR] Path format error: {str(e)}")
        return path


def validate_path(path):
    """Validate if path is legal"""
    try:
        if sys.platform == 'win32':
            illegal_chars = '<>"|?*'
            if any(char in path for char in illegal_chars):
                print(f"[ERROR] Path contains illegal characters: {illegal_chars}")
                return False
        else:
            illegal_chars = '<>"|?*:'
            if any(char in path for char in illegal_chars):
                print(f"[ERROR] Path contains illegal characters: {illegal_chars}")
                return False

        if len(path) > 260:
            print("[ERROR] Path too long!")
            return False

        return True
    except Exception as e:
        print(f"[ERROR] Path validation failed: {str(e)}")
        return False


def create_directory(path):
    """Create directory, show notice if exists"""
    try:
        if os.path.exists(path):
            print(f"[EXISTS] Folder already exists: {path}")
            return True

        os.makedirs(path)
        print(f"[CREATED] Folder created: {path}")
        return True
    except Exception as e:
        print(f"[ERROR] Cannot create folder: {str(e)}")
        return False


def open_directory(path):
    """Open folder with file explorer"""
    try:
        if sys.platform == 'win32':
            os.startfile(path)
        elif sys.platform == 'darwin':
            subprocess.run(['open', path])
        else:
            subprocess.run(['xdg-open', path])
        print(f"[OPENED] Folder opened: {path}")
        return True
    except Exception as e:
        print(f"[ERROR] Cannot open folder: {str(e)}")
        return False


def main():
    print("[INFO] Folder Create Tool - CLI Mode")
    print("=" * 50)

    # Check arguments
    if len(sys.argv) < 2:
        print("[ERROR] Missing path argument")
        print("Usage: python cli_folder_create.py <path1> [path2] ... [--no-open]")
        sys.exit(1)

    # Parse arguments
    paths = []
    auto_open = True

    for arg in sys.argv[1:]:
        if arg == '--no-open':
            auto_open = False
        else:
            paths.append(arg)

    if not paths:
        print("[ERROR] No paths provided")
        sys.exit(1)

    print(f"[INFO] Folders to create: {len(paths)}")
    print(f"[INFO] Auto open: {'Yes' if auto_open else 'No'}")
    print("-" * 50)

    success_count = 0
    fail_count = 0
    created_paths = []

    for idx, path in enumerate(paths, 1):
        print(f"\n[{idx}/{len(paths)}] Processing: {path}")

        # Normalize path
        normalized_path = normalize_path(path)
        abs_path = os.path.abspath(normalized_path)

        # Validate path
        if not validate_path(abs_path):
            fail_count += 1
            continue

        # Create folder
        if create_directory(abs_path):
            success_count += 1
            created_paths.append(abs_path)

            # Open folder if enabled
            if auto_open:
                open_directory(abs_path)
        else:
            fail_count += 1

    # Print summary
    print("\n" + "=" * 50)
    print("[RESULT] Creation completed")
    print(f"[RESULT] Success: {success_count}")
    print(f"[RESULT] Failed: {fail_count}")

    if created_paths:
        print("-" * 50)
        print("[RESULT] Created folders:")
        for p in created_paths:
            print(f"  - {p}")

    if fail_count > 0:
        sys.exit(1)
    else:
        sys.exit(0)


if __name__ == "__main__":
    main()
