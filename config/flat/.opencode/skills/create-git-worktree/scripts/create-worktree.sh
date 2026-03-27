#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 2 ]]; then
  echo "Usage: $(basename "$0") <directory> <JIRA-123>" >&2
  exit 1
fi

submodule_rel="$1"
jira="$2"

if ! [[ "$jira" =~ ^[A-Z]+-[0-9]+$ ]]; then
  echo "Invalid JIRA issue number: $jira. Expected format like CYN-12345." >&2
  exit 1
fi

project_root=$(pwd -P)
CYNOMISH_CONFIG="$project_root/cynomish.json"
NM_NATIVE_ROOT="$HOME/.node_modules_native"

setup_native_node_modules() {
  local wt_path="$1"
  local wt_name
  wt_name=$(basename "$wt_path")
  local native_nm="$NM_NATIVE_ROOT/$wt_name/node_modules"

  mkdir -p "$native_nm"
  ln -sfn "$native_nm" "$wt_path/node_modules"
  (cd "$wt_path" && npm i)
}

discard_worktree_unstaged_changes() {
  local wt_path="$1"

  git -C "$wt_path" restore --worktree -- .
  git -C "$wt_path" clean -fd
}

resolve_repo_path() {
  local input_path="$1"
  local is_monorepo
  local repo_type
  local repo_directory

  if [[ ! -f "$CYNOMISH_CONFIG" ]] || ! command -v jq >/dev/null 2>&1; then
    printf '%s\n' "$input_path"
    return
  fi

  is_monorepo=$(jq -r '.monorepo // false' "$CYNOMISH_CONFIG")

  if [[ "$is_monorepo" != "true" ]]; then
    printf '%s\n' "$input_path"
    return
  fi

  if jq -e --arg key "$input_path" '.repos[$key]' "$CYNOMISH_CONFIG" >/dev/null 2>&1; then
    repo_type=$(jq -r --arg key "$input_path" '.repos[$key].type' "$CYNOMISH_CONFIG")
    repo_directory=$(jq -r --arg key "$input_path" '.repos[$key].directory' "$CYNOMISH_CONFIG")
  else
    while IFS=$'\t' read -r name type directory; do
      if [[ "$directory" == "$input_path" ]]; then
        repo_type="$type"
        repo_directory="$directory"
        break
      fi
    done < <(jq -r '.repos | to_entries[] | [.key, .value.type, .value.directory] | @tsv' "$CYNOMISH_CONFIG")
  fi

  if [[ -z "${repo_directory:-}" ]]; then
    printf '%s\n' "$input_path"
    return
  fi

  case "$repo_type" in
    service) printf 'services/%s\n' "$repo_directory" ;;
    package) printf 'packages/%s\n' "$repo_directory" ;;
    infra) printf 'infra/%s\n' "$repo_directory" ;;
    *) printf '%s\n' "$repo_directory" ;;
  esac
}

submodule_rel=$(resolve_repo_path "$submodule_rel")

submodule_path="$project_root/$submodule_rel"
worktree_path="$project_root/${submodule_rel}.${jira}"

if [[ -d "$worktree_path" ]]; then
  if ! git -C "$worktree_path" rev-parse --git-dir >/dev/null 2>&1; then
    echo "Directory exists but is not a git worktree: $worktree_path" >&2
    exit 1
  fi
  current_branch=$(git -C "$worktree_path" rev-parse --abbrev-ref HEAD)
  if [[ "$current_branch" == "$jira" ]]; then
    echo "Worktree already exists at $worktree_path on branch $jira."
    exit 0
  fi
  echo "Directory exists at $worktree_path but is on branch $current_branch, expected $jira." >&2
  exit 1
fi

if [[ ! -d "$submodule_path" ]]; then
  echo "Directory not found: $submodule_path" >&2
  exit 1
fi

cd "$submodule_path"

if ! git rev-parse --git-dir >/dev/null 2>&1; then
  echo "Directory is not a git repository: $submodule_path" >&2
  exit 1
fi

branch_checked_out_path=""
current_worktree=""
while IFS= read -r line; do
  if [[ "$line" == "worktree "* ]]; then
    current_worktree="${line#worktree }"
  elif [[ "$line" == "branch refs/heads/"* ]]; then
    current_branch="${line#branch refs/heads/}"
    if [[ "$current_branch" == "$jira" ]]; then
      branch_checked_out_path="$current_worktree"
      break
    fi
  fi
done < <(git worktree list --porcelain)

if [[ -n "$branch_checked_out_path" ]]; then
  echo "Branch $jira is already checked out at $branch_checked_out_path." >&2
  exit 1
fi

if git show-ref --verify --quiet "refs/heads/$jira"; then
  git worktree add "$worktree_path" "$jira"
  discard_worktree_unstaged_changes "$worktree_path"
  setup_native_node_modules "$worktree_path"
  if [[ -f "$submodule_path/.env" ]]; then
    cp "$submodule_path/.env" "$worktree_path/.env"
  fi
  echo "Branch $jira already exists; created worktree at $worktree_path."
  exit 0
fi

git worktree add -b "$jira" "$worktree_path"
discard_worktree_unstaged_changes "$worktree_path"
setup_native_node_modules "$worktree_path"
if [[ -f "$submodule_path/.env" ]]; then
  cp "$submodule_path/.env" "$worktree_path/.env"
fi
echo "Created new branch $jira and worktree at $worktree_path."
