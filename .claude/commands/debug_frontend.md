---
description: Orchestrate frontend bugfixing for Jira Issue
agent: orchestrator
argument-hint: "[Jira Ticket] [Optional: Additional Instructions]"
---

Orchestrate the bugfixing process

1. Delegate the task to the agent with "debug subagent" subagent_type to diagnose and locate the bug
2. Use the `code-and-review-cycle` skill to fix the bug and run review cycles
3. Prepare the PR message using the `generate-pr-message` skill and the Jira ticket number as an argument

Initial instruction for the debug agent:
Read the bug $1 in Jira, including all comments and references it has to other jira tickets or confluence documents

If ticket has references to figma design - read the linked figma mock with figma MCP

Understand related code architecture using ckb MCP and claude_context search_code tool
Most likely the issue will be in dashboard service logic

For code search in ckb tool please use `dashboard`, `common` contexts to understand dashboard logic and user service endpoints and data types
while make your changes in the `dashbaords` directory
Create worktree for the dashboard service using `create-git-worktree` skill and make your changes in the worktree directory.

$2
