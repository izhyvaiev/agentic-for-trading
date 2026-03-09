#!/bin/bash

mkdir ~/.codegraphcontext

cat > ~/.codegraphcontext/.env << 'EOF'
# CodeGraphContext Configuration

# ===== Database Credentials =====
NEO4J_PASSWORD=neo4j
NEO4J_URI=neo4j://localhost:7687
NEO4J_USERNAME=neo4j

# ===== Configuration Settings =====
# Allow full database deletion commands
ALLOW_DB_DELETION=false

# Enable caching for faster re-indexing
CACHE_ENABLED=true

# Cyclomatic complexity warning threshold
COMPLEXITY_THRESHOLD=10

DATABASE_TYPE=neo4j

# Enable debug logging (for development/troubleshooting)
DEBUG_LOGS=false

# Default database backend (neo4j|falkordb)
DEFAULT_DATABASE=neo4j

# Application log level (DEBUG|INFO|WARNING|ERROR|CRITICAL|DISABLED)
ENABLE_APP_LOGS=CRITICAL

# Automatically watch directory after indexing
ENABLE_AUTO_WATCH=false

# Comma-separated list of directory names to ignore during indexing
IGNORE_DIRS=node_modules,venv,.venv,env,.env,dist,build,target,out,.git,.idea,.vscode,__pycache__

# Skip hidden files/directories
IGNORE_HIDDEN_FILES=true

# Skip test files during indexing
IGNORE_TEST_FILES=false

# Store full source code in graph database (for faster indexing use false, for better performance use true)
INDEX_SOURCE=true

# Index variable nodes in the graph (lighter graph if false)
INDEX_VARIABLES=true

# Maximum directory depth for indexing (unlimited or number)
MAX_DEPTH=unlimited

# Maximum file size to index (in MB)
MAX_FILE_SIZE_MB=10

# Number of parallel indexing workers
PARALLEL_WORKERS=4
EOF

# Script to initialize and index CGC for all submodule directories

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
indexed_dirs=()

echo "Starting CGC initialization and indexing for ${#directories[@]} submodules..."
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
    echo "  🔧 Running: cgc index ."

    # Change to the directory and run commands
    if (uvx codegraphcontext index "$dir_path"); then
        echo "  ✅ Successfully indexed"
        indexed_dirs+=("$dir")
        ((processed++))
    else
        echo "  ❌ Failed to initialize or index"
        ((failed++))
    fi
done

echo ""
echo "----------------------------------------"
echo "CGC initialization and indexing complete!"
echo "Summary:"
echo "  ✅ Processed successfully: $processed"
echo "  ⚠️  Skipped: $skipped"
echo "  ❌ Failed: $failed"
echo "  📊 Total submodules: ${#directories[@]}"
echo "----------------------------------------"

uvx codegraphcontext list

# Generate ecosystem.config.cjs with watchers for all indexed directories
ECOSYSTEM_FILE="$BASE_DIR/agentic-mcp/code-graph-context/ecosystem.config.cjs"
echo ""
echo "Generating ecosystem.config.cjs with ${#indexed_dirs[@]} watchers..."

{
    echo "module.exports = {"
    echo "  apps: ["
    for i in "${!indexed_dirs[@]}"; do
        dir="${indexed_dirs[$i]}"
        echo "    {"
        echo "      name: '$dir cgc watcher',"
        echo "      script: 'uvx',"
        echo "      args: 'codegraphcontext watch ../../$dir',"
        echo "    },"
    done
    echo "  ],"
    echo "};"
} > "$ECOSYSTEM_FILE"

echo "  ✅ Written to: $ECOSYSTEM_FILE"

# Exit with error code if any directories failed
if [ $failed -gt 0 ]; then
    exit 1
fi

exit 0
