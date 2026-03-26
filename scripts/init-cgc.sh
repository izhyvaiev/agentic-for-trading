#!/bin/bash

mkdir -p ~/.codegraphcontext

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

DATABASE_TYPE=falkordb

# Enable debug logging (for development/troubleshooting)
DEBUG_LOGS=false

# Default database backend (neo4j|falkordb)
DEFAULT_DATABASE=falkordb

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

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AGENTIC_DIR="$(dirname "$SCRIPT_DIR")"
PROJECT_DIR="$(dirname "$AGENTIC_DIR")"
CYNOMISH_CONFIG="$PROJECT_DIR/cynomish.json"

if [ ! -f "$CYNOMISH_CONFIG" ]; then
    echo "cynomish.json not found at $CYNOMISH_CONFIG. Run cynomish init first."
    exit 1
fi

if ! command -v jq &> /dev/null; then
    echo "jq is required. Install with: brew install jq"
    exit 1
fi

is_monorepo=$(jq -r '.monorepo' "$CYNOMISH_CONFIG")

repo_names=()
repo_paths=()
repo_rel_paths=()

while IFS=$'\t' read -r name type directory; do
    if [ "$is_monorepo" = "true" ]; then
        case "$type" in
            service) rel_path="services/$directory" ;;
            package) rel_path="packages/$directory" ;;
            infra) rel_path="infra/$directory" ;;
            *) rel_path="$directory" ;;
        esac
    else
        rel_path="$directory"
    fi

    repo_names+=("$name")
    repo_paths+=("$PROJECT_DIR/$rel_path")
    repo_rel_paths+=("$rel_path")
done < <(jq -r '.repos | to_entries[] | [.key, .value.type, .value.directory] | @tsv' "$CYNOMISH_CONFIG")

if [ ${#repo_names[@]} -eq 0 ]; then
    echo "No repos found in cynomish.json"
    exit 1
fi

echo "Found ${#repo_names[@]} repos in cynomish.json"

processed=0
skipped=0
failed=0
indexed_names=()
indexed_rel_paths=()

echo "Starting CGC initialization and indexing..."
echo "Project directory: $PROJECT_DIR"
echo "Monorepo: $is_monorepo"
echo "----------------------------------------"

for name in "${repo_names[@]}"; do
    echo "  - $name"
done
echo "----------------------------------------"

for i in "${!repo_names[@]}"; do
    name="${repo_names[$i]}"
    dir_path="${repo_paths[$i]}"
    rel_path="${repo_rel_paths[$i]}"

    echo ""
    echo "[$((processed + skipped + failed + 1))/${#repo_names[@]}] Processing: $name"

    if [ ! -d "$dir_path" ]; then
        echo "  Directory does not exist, skipping..."
        ((skipped++))
        continue
    fi

    echo "  Path: $dir_path"

    if (uvx --with 'tree-sitter-language-pack>=0.6.0,<1.0.0' codegraphcontext index "$dir_path"); then
        echo "  Successfully indexed"
        indexed_names+=("$name")
        indexed_rel_paths+=("$rel_path")
        ((processed++))
    else
        echo "  Failed to initialize or index"
        ((failed++))
    fi
done

echo ""
echo "----------------------------------------"
echo "CGC initialization and indexing complete!"
echo "Summary:"
echo "  Processed successfully: $processed"
echo "  Skipped: $skipped"
echo "  Failed: $failed"
echo "  Total repos: ${#repo_names[@]}"
echo "----------------------------------------"

uvx --with 'tree-sitter-language-pack>=0.6.0,<1.0.0' codegraphcontext list

ECOSYSTEM_FILE="$AGENTIC_DIR/agentic-mcp/code-graph-context/ecosystem.config.cjs"
echo ""
echo "Generating ecosystem.config.cjs with ${#indexed_names[@]} watchers..."

{
    echo "module.exports = {"
    echo "  apps: ["
    for i in "${!indexed_names[@]}"; do
        name="${indexed_names[$i]}"
        rel_path="${indexed_rel_paths[$i]}"
        echo "    {"
        echo "      name: '$name cgc watcher',"
        echo "      script: 'uvx',"
        echo "      args: 'codegraphcontext watch ../../../$rel_path',"
        echo "    },"
    done
    echo "  ],"
    echo "};"
} > "$ECOSYSTEM_FILE"

echo "  Written to: $ECOSYSTEM_FILE"

if [ $failed -gt 0 ]; then
    exit 1
fi

exit 0
