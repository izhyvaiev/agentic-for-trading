---
description: Create PR's from \$1 branch to main branch for all repo directories if PR's don't exist
agent: orchestrator
argument-hint: "[Branch] [PR Reviewer]"
---

Please go find the list of repo directories in the current monorepo. Repo directories are located under `services/`, `packages/`, and `infra/` subdirectories, as well as any git repositories at the root level (e.g. `agentic-development`, `docs`).
Then for every repo directory spawn a subagent, but not more than 8 at a time and tell it using github mcp check if there is a PR from $1 branch to main branch. If there is not such PR - it should create PR with title - first line of commit message of first commit that was done inside $1 branch and description - all other lines from same commit and Request review from $2.
Every worker should report back url of existing or created pr(if branch doesn't exist - no need to create it or do anything).
And you please return me back full list of existing and created PR's and repos that do not have branches.
$3
