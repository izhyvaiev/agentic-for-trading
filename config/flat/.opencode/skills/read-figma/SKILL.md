---
name: read-figma
description: Read a Figma design and return compact UI specs. Pass a Figma URL and optional task context.
---

**Before proceeding, check whether you have access to the `Agent` tool (Claude Code) or `task` tool (OpenCode).**

- **If you do NOT have access to the `Agent` / `task` tool**: you are running inside a subagent and cannot spawn another subagent. Immediately stop and report back to your parent agent. Tell it you need the Figma design read before continuing, provide the Figma URL `$1` and task context `$2`, and ask the parent to run the `figma` subagent and pass its output back to you.

- **If you DO have access to the `Agent` / `task` tool**: proceed below.

---

Launch the `figma` subagent with this prompt:

```
Read the Figma design at this URL: $1

Task context: $2

Parse the URL to extract fileKey and nodeId, fetch the design data using `mcp__figma-mcp__get_figma_data`, and return a compact structured summary following your instructions. Focus only on what is relevant to the task context provided.
```

After the agent returns, present its findings to the user as-is — the agent's output is already in compact format.
