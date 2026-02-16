Orchestrate the bugfixing process

1) Delegate the task to the agent with "debug subagent" subagent_type to diagnose and locate the bug
2) Delegate the bugfixing to the agent with "code" subagent_type or let the debug agent fix it
3) After bug is fixed run agent with "review" subagent_type to review uncommitted files in the dashboard submodule
4) Run agent with code subagent_type to address the review
5) Run up to 2 cycles of review and fix in total if the review agent isn't hapy after the initial review, but do not run it more than twice
6) Prepare the PR message in the format:


```
CYN-XXXXX Jira ticket Name

# Why
[CYN-XXXXX Jira ticket Name](https://cynomi.atlassian.net/browse/CYN-XXXXX)

# What is does
- list the items that was done to fix the issue
```

Initial instruction for the debug agent:
Read the bug CYN-XXXXX in Jira, including all comments and references it has to other jira tickets or confluence documents

If ticket has references to figma design - read the linked figma mock with figma MCP

Understand related code architecture using ckb MCP and claude_context search_code tool
Most likely the issue will be in dashbaord service logic

For code search in ckb tool please use `dashboard`, `common` contexts to understand dahsboard logic and user service enpoints and data types
while make your changes in the `dashbaord.CYN-XXXXX` which is git worktree created specifically for the bugfixing of this bug
