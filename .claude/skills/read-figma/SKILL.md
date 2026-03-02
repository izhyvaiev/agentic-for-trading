---
name: read-figma
description: Read a Figma design and return compact UI specs. Pass a Figma URL and optional task context.
---

Use the `figma` agent (subagent) to read the Figma design at URL `$1`.

Task context for the agent: `$2`

Launch the figma agent with this prompt:

```
Read the Figma design at this URL: $1

Task context: $2

Parse the URL to extract fileKey and nodeId, fetch the design data using `mcp__figma-mcp__get_figma_data`, and return a compact structured summary following your instructions. Focus only on what is relevant to the task context provided.
```

After the agent returns, present its findings to the user as-is — the agent's output is already in compact format.
