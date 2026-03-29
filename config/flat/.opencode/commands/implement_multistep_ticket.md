---
description: Orchestrate a multi-step implementation from architecture and steps markdown
agent: orchestrator
argument-hint: "[Task Directory] [Service(s)] [PR Reviewer] [Optional: Additional Instructions]"
---

Orchestrate the multi-step implementation process for the task described in $1.

1. Delegate the task for review to the agent with "architect" subagent_type to review the architecture and step markdown files and make any additions or recommendations to the implementation plan
2. After receiving response with recommendations from the architect do the following steps for every step markdown in the chain:
   - Read $1/ARCHITECTURE.md and the step markdown files under $1/stages/ or any other ordered step markdown files in $1 before starting work on each step.
   - Checkout from the current branch to the new branch with the name derived from the current step markdown file. Do not use git worktree for this, just regular git checkout and branch creation.
   - Run `code-and-review-cycle` skill to implement changes required for the current step and run review cycles 
   - Prepare the PR message using the `generate-pr-message` skill and the current step markdown file plus architecture context
   - Commit you changes with PR message as commit message and push the branch to the remote repository
   - Create a PR for the branch, target PR to the branch from which current branch was checked out, use generated PR message as PR message and request review from $3

Initial instruction for the architecture agent:
```
IMPORTANT! Neither you nor your subagents should make any changes to the codebase, your task is only to review the issue and subtasks and provide recommendations for implementation plan or approve it. DO NOT to implement it by yourself.

Read $1/ARCHITECTURE.md and all ordered step markdown files for this task, such as files in $1/stages/ or similarly named step files in $1.
Understand dependencies and ordering between the steps from those markdown files. If one step blocks another it should be done first.
Do not rely on Jira or Confluence for requirements gathering; the markdown files are the source of truth for the task.

Spawn up to 8 parralel subagents with "architecture" type to review the individual step markdown files and return recommendations about them. Do not allow subagents to read unrelated step files unless that context is needed for dependency analysis. Provide them with the relevant architecture context and any prerequisite step information they need for the analysis of their assigned step. For steps that are blocked by others, provide subagents the information of expected changes that will be done to the codebase before they start their work, so they can take it into account in their recommendations.

After you receive the recommendations from the subagents, make yourself the complex analysis of the proposed implementation plan and steps. If you generally agree with it or have just minor recommendations for improvement - approve the plan and provide your recommendations for the implementation. If you have major recommendations or don't agree with the proposed plan - ask the user input on how to proceed. Your subagents should not ask user input; it's strictly your privilege and responsibility to do so at most once after you collected all the information.

If ticket has references to figma design - read the linked figma mock with figma MCP

Heavily rely on the the CodeGraphContext MCP to plan the changes, and see any possible effects of planned changed. Rely onclaude_context search_code tool to search the code. Ask your subagents to do the same.
If issue requires introducing, replacing or upgrading version of the 3rd party library - use `ref` MCP to check the library documenation, check the differences between versions and understand what are the breaking changes and how they will affect the codebase. Also check if there are any known vulnerabilities in the versions of the library that you plan to use. Inform your subagents to do the same if they need to work with 3rd party libraries in their subtasks or provide your findings to them if you find it more context efficient.

Most likely the issue will be in $2 service(s) logic
```

Initial instruction for the code agent is below, but please also add any relevant context and information you received from the architect agent that can be useful for the implementation of the ticket.
```
Read $1/ARCHITECTURE.md and the current step markdown file that you are implementing. If needed, read only prerequisite step markdown files for dependency context, not unrelated future steps.

If ticket has references to figma design - read the linked figma mock with figma MCP

Heavily rely on the the CodeGraphContext MCP to plan the changes, and see any possible effects of planned changed. Rely onclaude_context search_code tool to search the code. Ask your subagents to do the same.
If issue requires introducing, replacing or upgrading version of the 3rd party library - use `ref` MCP to check the library documenation, check the differences between versions and understand what are the breaking changes and how they will affect the codebase.

Understand related code architecture using CodeGraphContext MCP and claude_context search_code tool
Most likely the issue will be in $2 service(s) logic
```

$4
