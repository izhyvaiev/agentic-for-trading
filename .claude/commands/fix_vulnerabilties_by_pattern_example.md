@summary.md please  apply the fix described in summary to the following directories: $ARGUMENTS
Use a single subagent per directory but no more than 8 at a same time.
Subagent should run `git pull && npm i` and then checkout the git branch in the directory to CYN-14994.
Please update use @cynomi package only for versions that are not backwards compatible with 10.2.1 and use original lib's version 10.2.1 for all other.
Please use original lib's version 10.2.1 as global override and @cynomi version
After finishing each subagent should  make a summary of changes like below but describing changes for specific directory and put it to the changes.md file in that directory.

```                                                                                          
 - Fixes CVE-2026-26996 (GHSA-3ppc-4f35-3m26) — High severity ReDoS vulnerability in minimatch < 10.2.1 affecting 11 copies across the dashboard's dependency tree
- Forks minimatch@10.2.1 as @cynomi/minimatch@10.2.1 with a v3-compatible CommonJS wrapper that bridges the breaking API change between v3 (module.exports = function) and v10 (named exports)
- Publishes @cynomi/minimatch@10.2.1 to AWS CodeArtifact following the same pattern as @cynomi/common
- Adds npm overrides in dashboard to redirect all minimatch v3 consumers (eslint ecosystem, test-exclude, vscode-languageclient) to @cynomi/minimatch@10.2.1
- Overrides minimatch v9 consumers (@typescript-eslint/typescript-estree) to upstream minimatch@10.2.1 directly since v9→v10 is API-compatible
- Verified: npm audit shows zero high/critical vulnerabilities, npm run build succeeds 
```
