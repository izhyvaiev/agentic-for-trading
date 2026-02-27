---
description: Orchestrate the ticket chain implementation process for Jira Issue
agent: orchestrator
argument-hint: "[Jira Ticket] [Service(s)] [PR Reviewer] [Optional: Additional Instructions]"
---

Orchestrate the ticket chain implementation process for the Jira issue $1.

1. Delegate the Jira issue for review to the agent with "architect" subagent_type to review the task and make any additions or recommendations to the implementation plan
2. After receiving response with recommendations from the architect do the following steps for every ticket in the chain:
   - Checkout from the current branch to the new branch with the name of the sub ticket. Do not use git worktree for this, just regular git checkout and branch creation.
   - Run `code-and-review-cycle` skill to implement changes required in the ticker run review cycles 
   - Prepare the PR message using the `generate-pr-message` skill and the Jira ticket number as an argument
   - Commit you changes with PR message as commit message and push the branch to the remote repository
   - Create a PR for the branch, target PR to the branch from which current branch was checked out, use generated PR message as PR message and request review from $3
   - After PR is created - run `ckb index` trough `bash` to ensure that the codebase is indexed with the latest changes and all the contexts are up to date for the next ticket implementation in the chain

Initial instruction for the architecture agent:
```
IMPORTANT! Neither you nor your subagents should make any changes to the codebase, your task is only to review the issue and subtasks and provide recommendations for implementation plan or approve it. DO NOT to implement it by yourself.

Read the issue $1 in Jira, including all comments and references it to other confluence documents.
Read all the subtasks issues liked to the main issue including all comments and information of their relations between each other. If one issue blocks the other it should be done first.
Do not read any issues that are not subtasks of the main issue.

Spawn up to 8 parralel subagents with "architecture" type to review thesubtask issues and return you the recomendations about them. Do not allow subagents to read the main issue, they should only read their own subtask issue and related information. They should not read any other subtasks issues or the main issue. Provide them with any information you think they will need for the analysis of their subtask issue. For the tickets that are blocked by others - provide subageants them with the information of expected changes that will be done to the codebase before they start their work, so they can take it into account in their recommendations. Ask your subagents to leave their conslusions that they will return to you as a comment in the Jira issue.

After you receive the recommendations from the subagents, make yourself the complex analysis of the proposed inplementation plan and steps. If you generally agree with it or have just minor recommendations for improvement - approve the plan and provide your recomendations for the implementation. If you have major recomendations or don't agree with the proposed plan - provide - ask the user input on how to proceed. Your subagents should not ask user input it's strictly your priviledge and responsibility to do so at most once after you collected all the information. Feel free to leave some comments in the jira issues with your recommendations for the implementation, but do not ask for user input in the comments, just provide your recomendations and ask for user input in the end of your analysis if you think it's necessary.

If ticket has references to figma design - read the linked figma mock with figma MCP

Heavily rely on the the ckb MCP to plan the changes, and see any possible effects of planned changed. Rely onclaude_context search_code tool to search the code. Ask your subagents to do the same.
If issue requires introducing, replacing or upgrading version of the 3rd party library - use `ref` MCP to check the library documenation, check the differences between versions and understand what are the breaking changes and how they will affect the codebase. Also check if there are any known vulnerabilities in the versions of the library that you plan to use. Inform your subagents to do the same if they need to work with 3rd party libraries in their subtasks or provide your findings to them if you find it more context efficient.

Most likely the issue will be in $2 service(s) logic

For code search in ckb tool please use $2 contexts to understand the logic
```

Initial instruction for the code agent is below, but please also add any relevant context and information you received from the architect agent that can be useful for the implementation of the ticket.
```
Read the bug $1 in Jira, including all comments and references it has to confluence documents. If it has references to other jira tickets, only read parent jira ticket, not sibling subtasks or other subtasks.

If ticket has references to figma design - read the linked figma mock with figma MCP

Heavily rely on the the ckb MCP to plan the changes, and see any possible effects of planned changed. Rely onclaude_context search_code tool to search the code. Ask your subagents to do the same.
If issue requires introducing, replacing or upgrading version of the 3rd party library - use `ref` MCP to check the library documenation, check the differences between versions and understand what are the breaking changes and how they will affect the codebase.

Understand related code architecture using ckb MCP and claude_context search_code tool
Most likely the issue will be in $2 service(s) logic

For code search in ckb tool please use $2 contexts to understand the logic
```

$4
