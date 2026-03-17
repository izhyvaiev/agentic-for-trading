---
description: Orchestrate single ticket process for Jira Issue
agent: orchestrator
---

Orchestrate the updating process

Read the issue $1 in Jira, including all comments and references it has to other confluence documents.

1. Use `architecture-and-review-cycle` skill to suggest solution
2. Use the `code-and-review-cycle` skill to fix the bug and run review cycles
3. Prepare the PR message using the `generate-pr-message` skill and the Jira ticket number as an argument

Initial instruction for the architect agent:

```
Understand related code architecture using CodeGraphContext MCP and claude_context search_code tool
Most likely the issue will be in $2 service(s) logic

For code search in CodeGraphContext MCP to understand $2 logic, service endpoints and data types
Create worktree for the $2 service(s) using `create-git-worktree` skill and make your changes in the worktree directory.

```

$3
