#!/bin/bash

# Script to initialize and index CKB for all submodule directories

# Get the script's directory to use as base path
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BASE_DIR="$(dirname "$SCRIPT_DIR")"

# Get list of git submodules dynamically
cd "$BASE_DIR" || exit 1

# Check if we're in a git repository with submodules
if ! git rev-parse --git-dir > /dev/null 2>&1; then
    echo "❌ Error: Not in a git repository"
    exit 1
fi

# Get submodule paths from .gitmodules or git config
directories=()
while IFS= read -r line; do
    # Extract the path from lines like "submodule.<name>.path <directory>"
    if [[ $line =~ ^submodule\.[^.]+\.path[[:space:]]+(.+)$ ]]; then
        directories+=("${BASH_REMATCH[1]}")
    fi
done < <(git config --file .gitmodules --get-regexp path 2>/dev/null || echo "")

# Fallback: try git submodule status if .gitmodules parsing fails
if [ ${#directories[@]} -eq 0 ]; then
    while IFS= read -r line; do
        # git submodule status output format: <status> <sha1> <path> <description>
        path=$(echo "$line" | awk '{print $3}')
        if [ -n "$path" ]; then
            directories+=("$path")
        fi
    done < <(git submodule status 2>/dev/null || echo "")
fi

if [ ${#directories[@]} -eq 0 ]; then
    echo "❌ Error: No submodules found"
    exit 1
fi

echo "Found ${#directories[@]} submodules:"

# Counter for tracking processed directories
processed=0
skipped=0
failed=0

echo "Starting submodule main checkout, pull and npm i for ${#directories[@]} submodules..."
echo "Base directory: $BASE_DIR"
echo "----------------------------------------"

# List all discovered submodules
for dir in "${directories[@]}"; do
    echo "  - $dir"
done
echo "----------------------------------------"

# Loop through each directory
for dir in "${directories[@]}"; do
    dir_path="$BASE_DIR/$dir"

    echo ""
    echo "[$((processed + skipped + failed + 1))/${#directories[@]}] Processing: $dir"

    # Check if directory exists
    if [ ! -d "$dir_path" ]; then
        echo "  ⚠️  Directory does not exist, skipping..."
        ((skipped++))
        continue
    fi

    echo "  📂 Path: $dir_path"
    echo "  🔧 Running: git checkout main && git pull && npm i"

    # Change to the directory and run commands
    if (cd "$dir_path" && git checkout main && git pull && npm i); then
        echo "  ✅ Successfully checked out and pulled latest changes, and installed dependencies"
        ((processed++))
    else
        echo "  ❌ Failed to initialize or index"
        ((failed++))
    fi
done

echo ""
echo "----------------------------------------"
echo "Git checkout complete!"
echo "Summary:"
echo "  ✅ Processed successfully: $processed"
echo "  ⚠️  Skipped: $skipped"
echo "  ❌ Failed: $failed"
echo "  📊 Total submodules: ${#directories[@]}"
echo "----------------------------------------"

# Exit with error code if any directories failed
if [ $failed -gt 0 ]; then
    exit 1
fi

exit 0
