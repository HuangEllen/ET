#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
CLI wrapper for path_mapper.py - Path Mapper Tool
Usage: python cli_path_mapper.py <project_code> <target_dir> <checklist_file> [--copy] [--no-copy]

Arguments:
    project_code    : adm, admh, or trans
    target_dir      : Target base directory for organized files
    checklist_file  : Path to the checklist file (.txt)
    --copy          : Copy files after mapping (default)
    --no-copy       : Only generate mapping without copying files
"""
import os
import sys
import datetime

# Add current directory to path for imports
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

def print_info(message):
    """Print info message"""
    print(f"[INFO] {message}")

def print_error(message):
    """Print error message"""
    print(f"[ERROR] {message}")

def print_success(message):
    """Print success message"""
    print(f"[SUCCESS] {message}")

def print_result(message):
    """Print result message"""
    print(f"[RESULT] {message}")

def main():
    print("[INFO] Path Mapper - CLI Mode")
    print("=" * 50)

    # Check arguments
    if len(sys.argv) < 4:
        print_error("Missing required arguments")
        print("Usage: python cli_path_mapper.py <project_code> <target_dir> <checklist_file> [--copy|--no-copy]")
        print("")
        print("Arguments:")
        print("  project_code   : adm, admh, or trans")
        print("  target_dir     : Target base directory")
        print("  checklist_file : Path to checklist file (.txt)")
        print("  --copy         : Copy files after mapping (default)")
        print("  --no-copy      : Only generate mapping")
        sys.exit(1)

    project_code = sys.argv[1].lower()
    target_dir = sys.argv[2]
    checklist_file = sys.argv[3]

    # Parse optional arguments
    do_copy = True  # Default: copy files
    version_number = ""
    log_dir = ""
    config_path = ""
    if len(sys.argv) > 4:
        if '--no-copy' in sys.argv:
            do_copy = False
        elif '--copy' in sys.argv:
            do_copy = True
        for i, arg in enumerate(sys.argv):
            if arg == '--version' and i + 1 < len(sys.argv):
                version_number = sys.argv[i + 1]
            elif arg == '--log-dir' and i + 1 < len(sys.argv):
                log_dir = sys.argv[i + 1]
            elif arg == '--config' and i + 1 < len(sys.argv):
                config_path = sys.argv[i + 1]

    # Validate project code
    if project_code not in ['adm', 'admh', 'trans']:
        print_error(f"Invalid project code: {project_code}")
        print("Valid options: adm, admh, trans")
        sys.exit(1)

    # Validate target directory
    if not os.path.exists(target_dir):
        print_info(f"Creating target directory: {target_dir}")
        try:
            os.makedirs(target_dir, exist_ok=True)
        except Exception as e:
            print_error(f"Failed to create directory: {str(e)}")
            sys.exit(1)

    if not os.path.isdir(target_dir):
        print_error(f"Path is not a directory: {target_dir}")
        sys.exit(1)

    # Validate checklist file
    if not os.path.exists(checklist_file):
        print_error(f"Checklist file not found: {checklist_file}")
        sys.exit(1)

    if not checklist_file.lower().endswith('.txt'):
        print_error("Checklist file must be a .txt file")
        sys.exit(1)

    print_info(f"Project code: {project_code}")
    print_info(f"Target directory: {os.path.abspath(target_dir)}")
    print_info(f"Checklist file: {os.path.abspath(checklist_file)}")
    print_info(f"Copy files: {'Yes' if do_copy else 'No (mapping only)'}")
    if version_number:
        print_info(f"Version number: {version_number}")
    print("-" * 50)

    try:
        # Import the PathMapper class
        from path_mapper import PathMapper

        # Create mapper instance
        mapper = PathMapper()
        mapper.project_code = project_code
        mapper.base_dir = os.path.abspath(target_dir)
        mapper.version_number = version_number
        if config_path and os.path.exists(config_path):
            mapper.config_path = config_path

        # 若設定了自訂 log 目錄，覆寫 log_file 路徑
        if log_dir:
            os.makedirs(log_dir, exist_ok=True)
            mapper.log_file = os.path.join(log_dir, "path_mapper.log")

        print_info("Generating path configuration...")

        # Generate JSON configuration
        json_path = mapper.generate_optimized_json()
        if not json_path:
            print_error("Failed to generate path configuration")
            sys.exit(1)

        print_info(f"Configuration generated: {json_path}")

        # Load configuration
        if not mapper.load_path_mappings(json_path):
            print_error("Failed to load path configuration")
            sys.exit(1)

        # Read checklist
        print_info("Reading checklist file...")
        checklist_items = mapper.read_checklist(checklist_file)
        if not checklist_items:
            print_error("No valid items in checklist")
            sys.exit(1)

        print_info(f"Found {len(checklist_items)} items in checklist")
        print("-" * 50)

        # Process checklist (this handles both mapping and copying)
        print_info("Processing checklist...")

        # Temporarily override the copy prompt by setting a flag
        # We'll modify process_checklist to accept a parameter
        mapper._cli_do_copy = do_copy
        mapper.process_checklist(checklist_items)

        print("-" * 50)
        print_success("Path mapping completed")

        # Show output file location
        output_file = os.path.join(mapper.base_dir, f"fs-{project_code}", "mapped_paths.txt")
        if os.path.exists(output_file):
            print_result(f"Output file: {output_file}")

        # Show error count
        if mapper.errors:
            print_result(f"Errors: {len(mapper.errors)}")
            print_result(f"Error log: {os.path.abspath(mapper.log_file)}")
        else:
            print_result("No errors occurred")

        # Clean up generated regular.json from target directory
        if json_path and os.path.exists(json_path):
            try:
                os.remove(json_path)
            except Exception:
                pass

        sys.exit(0)

    except ImportError as e:
        print_error(f"Failed to import path_mapper module: {str(e)}")
        print_info("Make sure all path_mapper_*.py files are in the same directory")
        sys.exit(1)
    except Exception as e:
        print_error(f"Execution failed: {str(e)}")
        import traceback
        traceback.print_exc()
        sys.exit(1)


if __name__ == "__main__":
    main()
