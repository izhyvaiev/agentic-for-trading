---
name: architect-and-review-cycle
description: Architect and review solution till it's good
---

1. Delegate architecture process to implement require solution as new functionality or fixing the bug to the agent with "architect" subagent_type
2. After solution is provided run a new agent with "architect" subagent_type to review uncommitted files in the $1 submodule
3. Run another with "architect" subagent_type to address the review
4. Run up to 2 cycles of review and fix in total if the architecture review agent isn't happy after the initial review, but do not run it more than twice
