# Package Upgrade Workflow Rules

## Overview
This document defines the complete workflow for upgrading NestJS microservices packages with TypeScript and dependency updates.

## Package Upgrade Workflow Rules

### 1. Branch Setup & Code Preparation
- **Always start on `feature/maintenance-2026q2` branch**
- Pull latest changes: `git pull`
- Verify you're on the correct branch: `git status`
- Check current package version before making changes

### 2. Create Working Branch
- **Create new branch:** `git checkout -b cyn-14829/typescript-5.5.4-update`
- **NEVER push directly to `feature/maintenance-2026q2`**
- All work must be done on the feature branch

### 3. Update Dependencies
- Update version number (bump revision: `X.Y.Z-r.N` → `X.Y.Z-r.N+1`)
- Update all specified `@cynomi/*` dependencies in:
  - `dependencies` section
  - `peerDependencies` section
  - `devDependencies` section (if present)
- Update TypeScript version if specified
- **NEVER add new packages to devDependencies** unless explicitly instructed
- **NEVER modify existing devDependencies** except for version updates
- **NEVER modify tsconfig files** (tsconfig.json, tsconfig.build.json, etc.)


### 3.1. TypeScript 5.5.4 Compatibility: Jest Upgrade Requirement
When upgrading to TypeScript 5.5.4, you **MUST** also upgrade Jest from v27 to v29:
- **Required upgrades:**
  - `jest`: `^29.7.0`
  - `ts-jest`: `^29.4.6`
  - `@types/jest`: `^29.5.0`

**Why:** ts-jest@27.x only supports TypeScript up to 4.9.x. TypeScript 5.5.4 requires ts-jest@29.x.

**Handling lint errors after TypeScript upgrade:**
- If you encounter lint errors like "This assertion is unnecessary since it does not change the type of the expression"
- These are caused by stricter TypeScript 5.5.4 type checking
- Run `npm run lint:fix` to auto-fix these types of errors
- If lint:fix doesn't resolve all errors, ASK USER

**After Jest upgrade, if tests fail with module resolution errors:**
- Clean reinstall: `rm -rf node_modules package-lock.json && npm install`
- This resolves peer dependency conflicts between Jest v27 and v29

### 4. First Validation Cycle (Pre-Commit)
Run in this exact order:
```bash
source ~/.nvm/nvm.sh && nvm use
npm install
npm audit
npm run build
npm run lint
npm test  # if tests exist
```

**Validation Rules:**
- **Build/Lint/Test failures = STOP and ASK USER**
- **High/Critical audit vulnerabilities = STOP and FIX**
  - Try `npm audit fix` first (WITHOUT --legacy-peer-deps)
  - If high/critical remain after fix, analyze:
    - If it's `flatted`, `undici`, `serialize-javascript` → fixable, must fix
    - If it's `multer` → **Add override to package.json:** `"overrides": { "multer": "^2.1.1" }`
    - If it's `file-type` (moderate, via @nestjs/common) → acceptable, can proceed
- **DO NOT proceed to commit if validation fails**
- **DO NOT modify tsconfig files or add skipLibCheck**
- **DO NOT add packages to devDependencies as workarounds**

### 5. Fix Multer Vulnerabilities
If `npm audit` shows high vulnerabilities from `multer`:
1. Add or update `overrides` section in package.json:
```json
"overrides": {
  "multer": "^2.1.1"
}
```
2. Run `npm install` again to apply the override
3. Run `npm audit` to verify the vulnerability is fixed
4. Continue with build, lint, test validation

### 6. Final Sync Before Commit
**CRITICAL:** Before committing, run one more `npm install` to ensure package.json and package-lock.json are in perfect sync:
```bash
npm install
```

**Why this is important:**
- CI/CD pipelines use `npm ci` which requires exact sync between package.json and package-lock.json
- Manual edits or npm operations can sometimes leave them slightly out of sync
- This final install ensures Jenkins/CI won't fail with "Please update your lock file" errors

**Warning signs you need this:**
- If you manually edited package.json (added overrides, changed versions)
- If you ran multiple npm install/audit/fix operations
- If package-lock.json git diff shows unexpected changes

### 7. Commit and Push to Feature Branch
- Review changes: `git status` and `git diff`
- Add only necessary files: `git add package.json package-lock.json`
- **IGNORE untracked files** like `.ckb/` and `index.scip`
- **DO NOT add modified tsconfig files** - these should not be changed
- Commit with descriptive message including:
  - What was upgraded (version bump, TS version, dependency updates)
  - Validation results summary
  - Any fixes applied (e.g., multer override)
- Push to feature branch: `git push -u origin cyn-14829/typescript-5.5.4-update`
- **NEVER push to feature/maintenance-2026q2 directly**

### 8. Second Validation Cycle (Pre-Publish)
After push, run validation again to ensure nothing broke:
```bash
source ~/.nvm/nvm.sh && nvm use
npm install
npm run build
npm run lint
npm audit --json | jq '{high: .metadata.vulnerabilities.high, critical: .metadata.vulnerabilities.critical}'
npm test
```

**Publish Rules:**
- **MUST have 0 high/critical vulnerabilities** before publishing
- **DO NOT publish if any validation step fails**

### 9. Publish Package
- Publish with beta tag: `npm publish --tag beta`
- Verify publish success
- Confirm version is available: `npm view @cynomi/package-name@X.Y.Z-r.N version`

### 10. After Publishing
- User will create PR from `cyn-14829/typescript-5.5.4-update` to `feature/maintenance-2026q2` manually
- User will merge the PR
- Do not create PRs automatically

### 11. Error Handling Rules
- **If npm install fails:** Check if dependency version exists, ask user if needed
- **If build fails:** ASK USER (do not modify tsconfig or add skipLibCheck)
- **If tests fail:** ASK USER (do not add packages to devDependencies)
- **If audit shows `multer` high/critical:** Add override `"multer": "^2.1.1"`
- **If audit shows other high/critical:** Attempt `npm audit fix` (without --legacy-peer-deps), if that fails ASK USER
- **When unsure:** ALWAYS ASK instead of guessing or making assumptions

### 12. Node Version
- Each service has an `.nvmrc` file specifying the Node version
- Always activate the correct Node version: `source ~/.nvm/nvm.sh && nvm use`
- This should be run at the start of every command sequence
- The `.nvmrc` file will automatically specify the correct version

### 13. What NOT To Do
- ❌ Don't use `--legacy-peer-deps` flag
- ❌ Don't add packages to devDependencies without explicit instruction
- ❌ Don't modify tsconfig files (tsconfig.json, tsconfig.build.json, etc.)
- ❌ Don't add `skipLibCheck` or any other compiler options
- ❌ Don't skip validation steps
- ❌ Don't publish with high/critical vulnerabilities
- ❌ Don't commit broken code
- ❌ Don't use `npm audit fix --force` (causes breaking changes) without asking
- ❌ Don't modify package.json manually beyond specified dependency updates
- ❌ Don't track `.ckb/` or `index.scip` files
- ❌ Don't push directly to `feature/maintenance-2026q2` branch
- ❌ Don't create or merge PRs automatically

## Common Issues and Solutions

### Issue: TypeScript build fails with "Cannot find module '@cynomi/...'"
**Solution:** ASK USER - do not modify tsconfig or add skipLibCheck

### Issue: Tests fail with "Cannot find module '@nestjs/swagger'"
**Solution:** ASK USER - do not add to devDependencies

### Issue: npm install fails with peer dependency conflicts
**Solution:** ASK USER - do not use --legacy-peer-deps

### Issue: High vulnerabilities from `multer`
**Solution:** Add override to package.json:
```json
"overrides": {
  "multer": "^2.1.1"
}
```
Then run `npm install` and `npm audit` again.

### Issue: High vulnerabilities from `flatted`, `undici`, `serialize-javascript`
**Solution:** Run `npm audit fix` (without --legacy-peer-deps) - these are usually fixable.

## Version Tracking Template

Use this template to track progress during multi-package upgrades:

```markdown
### Successfully Published
1. ✅ package-name@X.Y.Z-r.N - Published
   - Updated dependencies...
   - Fixed issues...

### In Progress
- **package-name** - Status/blockers

### Pending
- package-name
- package-name
```

## Branch Strategy Summary

```
feature/maintenance-2026q2 (protected)
    ↓
    └── cyn-14829/typescript-5.5.4-update (work here)
            ↓
            └── Push changes
            └── Publish package
            └── User creates PR manually
            └── User merges PR
```

## Example: Handling Multer Vulnerability

**Before (package.json with multer vulnerability):**
```json
{
  "name": "@cynomi/example",
  "version": "1.0.0-r.2",
  "dependencies": {...},
  "devDependencies": {...}
}
```

**After (with multer override):**
```json
{
  "name": "@cynomi/example",
  "version": "1.0.0-r.2",
  "dependencies": {...},
  "devDependencies": {...},
  "overrides": {
    "multer": "^2.1.1"
  }
}
```

Then run `npm install` to apply the override and resolve the vulnerability.

## Command Pattern for All Operations

Always start commands with Node version setup:
```bash
source ~/.nvm/nvm.sh && nvm use && <your-command>
```

Example full validation sequence:
```bash
cd /path/to/package
source ~/.nvm/nvm.sh && nvm use
npm install
npm audit
npm run build
npm run lint
npm test
```
