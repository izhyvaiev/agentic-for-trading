---
name: create-git-worktree
description: Creates git worktree of repo directory for the specific Jira ticket
---

Create git worktree of repo directory $1 for the specific Jira ticket $2. Using `create-worktree.sh` script, where first argument is the repo directory path (e.g. `services/backend` or `packages/common`) and the second argument is the Jira ticket number. Script needs up to 10 minutes to run, please run it with 600000ms timeout.
Script will create git worktree with the name `$1.$2` and branch with the name `$2` based on the current branch.
