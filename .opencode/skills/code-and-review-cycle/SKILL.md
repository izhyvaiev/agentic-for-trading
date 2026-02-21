---
name: code-and-review-cycle
description: Writes and review code till it's good
---

1. Delegate code writing to implement require changes as new functionality or fixing the bug to the agent with "code" subagent_type
2. After code is written run agent with "review" subagent_type to review uncommitted files in the dashboard submodule
3. Run agent with code subagent_type to address the review
4. Run up to 2 cycles of review and fix in total if the review agent isn't happy after the initial review, but do not run it more than twice
