#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
CLI wrapper for filePathTools.py - Tree structure generator
Usage: python cli_tree_generator.py <input_folder> [output_file]
"""
import os
import sys
import time

def print_directory_tree_to_file(path, file, output_file_path, indent=""):
    """Recursively print directory tree to file"""
    try:
        items = os.listdir(path)
    except PermissionError:
        file.write(f"{indent}[Access denied]\n")
        return
    except Exception as e:
        file.write(f"{indent}[Error: {str(e)}]\n")
        return

    for index, item in enumerate(items):
        item_path = os.path.join(path, item)

        # Skip output file itself
        if item_path == output_file_path:
            continue

        if index == len(items) - 1:
            file.write(f"{indent}└── {item}\n")
            new_indent = indent + "    "
        else:
            file.write(f"{indent}├── {item}\n")
            new_indent = indent + "│   "

        # If it's a file, print modification date and size
        if os.path.isfile(item_path):
            try:
                mod_time = time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(os.path.getmtime(item_path)))
                size = os.path.getsize(item_path)
                file.write(f"{new_indent}  [Modified: {mod_time}, Size: {size} bytes]\n")
            except Exception:
                pass
        # If it's a directory, recursively print subdirectory contents
        elif os.path.isdir(item_path):
            print_directory_tree_to_file(item_path, file, output_file_path, new_indent)


def main():
    print("[INFO] Tree Structure Generator - CLI Mode")
    print("=" * 50)

    # Check arguments
    if len(sys.argv) < 2:
        print("[ERROR] Missing input folder argument")
        print("Usage: python cli_tree_generator.py <input_folder> [output_file]")
        sys.exit(1)

    input_folder = sys.argv[1]

    # Validate input folder
    if not os.path.exists(input_folder):
        print(f"[ERROR] Input folder does not exist: {input_folder}")
        sys.exit(1)

    if not os.path.isdir(input_folder):
        print(f"[ERROR] Path is not a folder: {input_folder}")
        sys.exit(1)

    # Determine output file
    if len(sys.argv) >= 3:
        output_file = sys.argv[2]
    else:
        # Default: create output file in input folder
        folder_name = os.path.basename(os.path.normpath(input_folder))
        timestamp = time.strftime('%Y%m%d_%H%M%S')
        output_file = os.path.join(input_folder, f"{folder_name}_tree_{timestamp}.txt")

    # Ensure .txt extension
    if not output_file.lower().endswith('.txt'):
        output_file += '.txt'

    # Ensure output directory exists
    output_dir = os.path.dirname(os.path.abspath(output_file))
    if output_dir and not os.path.exists(output_dir):
        os.makedirs(output_dir, exist_ok=True)

    output_file_path = os.path.abspath(output_file)

    print(f"[INFO] Input folder: {os.path.abspath(input_folder)}")
    print(f"[INFO] Output file: {output_file_path}")
    print("-" * 50)
    print("[INFO] Scanning folder structure...")

    try:
        with open(output_file_path, "w", encoding="utf-8") as f:
            # Write header
            f.write(f"Directory Tree: {os.path.abspath(input_folder)}\n")
            f.write(f"Generated: {time.strftime('%Y-%m-%d %H:%M:%S')}\n")
            f.write("=" * 60 + "\n\n")

            # Write tree structure
            print_directory_tree_to_file(input_folder, f, output_file_path)

        print("[SUCCESS] Tree structure generated successfully")
        print("-" * 50)
        print(f"[RESULT] Output file: {output_file_path}")

        # Count files and folders
        file_count = 0
        folder_count = 0
        for root, dirs, files in os.walk(input_folder):
            folder_count += len(dirs)
            file_count += len(files)

        print(f"[RESULT] Total folders: {folder_count}")
        print(f"[RESULT] Total files: {file_count}")
        sys.exit(0)

    except Exception as e:
        print(f"[ERROR] Failed to generate tree: {str(e)}")
        sys.exit(1)


if __name__ == "__main__":
    main()
