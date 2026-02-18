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

repo_root=$(git rev-parse --show-toplevel 2>/dev/null) || {
  echo "Not inside a git repository." >&2
  exit 1
}

submodule_path="$repo_root/$submodule_rel"
worktree_path="$repo_root/${submodule_rel}.${jira}"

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
  (cd "$worktree_path" && npm i)
  if [[ -f "$submodule_path/.env" ]]; then
    cp "$submodule_path/.env" "$worktree_path/.env"
  fi
  echo "Branch $jira already exists; created worktree at $worktree_path."
  exit 0
fi

git worktree add -b "$jira" "$worktree_path"
(cd "$worktree_path" && npm i)
if [[ -f "$submodule_path/.env" ]]; then
  cp "$submodule_path/.env" "$worktree_path/.env"
fi
echo "Created new branch $jira and worktree at $worktree_path."
