#!/usr/bin/env bash
set -euo pipefail

NODE_VERSION="${1:?Usage: patch-npm-reify-symlink.sh <node-version>}"
NVM_DIR="${NVM_DIR:-/home/agent/.nvm}"
REIFY_JS="${NVM_DIR}/versions/node/v${NODE_VERSION}/lib/node_modules/npm/node_modules/@npmcli/arborist/lib/arborist/reify.js"

if [ ! -f "${REIFY_JS}" ]; then
  echo "reify.js not found at ${REIFY_JS}" >&2
  exit 1
fi

cp "${REIFY_JS}" "${REIFY_JS}.bak"

node - "${REIFY_JS}" <<'PATCH'
const fs = require("node:fs");
const filePath = process.argv[2];
let src = fs.readFileSync(filePath, "utf8");
let patchCount = 0;

// Patch 1: Add realpath to the fs/promises import
const importOriginal = "  symlink,\n} = require('node:fs/promises')";
const importPatched = "  symlink,\n  realpath,\n} = require('node:fs/promises')";
if (!src.includes(importOriginal)) {
  console.error("Could not find fs/promises import pattern to patch");
  process.exit(1);
}
src = src.replace(importOriginal, importPatched);
patchCount++;

// Patch 2: Allow symlinks-to-directories in #validateNodeModules
const validateOriginal = [
  "const st = await lstat(nm).catch(() => null)",
  "    if (!st || st.isDirectory()) {",
  "      this.#nmValidated.add(nm)",
  "      return",
  "    }",
  "    log.warn('reify', 'Removing non-directory', nm)",
  "    await rm(nm, { recursive: true, force: true })",
].join("\n");

const validatePatched = [
  "const st = await lstat(nm).catch(() => null)",
  "    if (!st || st.isDirectory()) {",
  "      this.#nmValidated.add(nm)",
  "      return",
  "    }",
  "    if (st.isSymbolicLink()) {",
  "      const target = await realpath(nm).catch(() => null)",
  "      if (target) {",
  "        const targetSt = await lstat(target).catch(() => null)",
  "        if (targetSt && targetSt.isDirectory()) {",
  "          this.#nmValidated.add(nm)",
  "          return",
  "        }",
  "      }",
  "    }",
  "    log.warn('reify', 'Removing non-directory', nm)",
  "    await rm(nm, { recursive: true, force: true })",
].join("\n");

if (!src.includes(validateOriginal)) {
  console.error("Could not find #validateNodeModules pattern to patch");
  process.exit(1);
}
src = src.replace(validateOriginal, validatePatched);
patchCount++;

// Patch 3: Skip retiring symlinks in _createSparseTree
const sparseOriginal = "if (st && !st.isDirectory()) {";
const sparsePatched = "if (st && !st.isDirectory() && !st.isSymbolicLink()) {";

if (!src.includes(sparseOriginal)) {
  console.error("Could not find _createSparseTree pattern to patch");
  process.exit(1);
}
src = src.replace(sparseOriginal, sparsePatched);
patchCount++;

fs.writeFileSync(filePath, src);
console.log(`Patched npm reify.js (${patchCount} patches applied) to allow symlinked node_modules`);
PATCH
