import type { Plugin, PluginInput } from "@opencode-ai/plugin"
import { spawn } from "child_process"

// Runtime shape of the permission.ask input (PermissionNext.Request)
// The SDK types differ from what's actually passed at runtime via `as any`
type PermissionInput = {
  id: string
  sessionID: string
  permission: string
  patterns: string[]
  metadata: Record<string, any>
  always: string[]
  tool?: { messageID: string; callID: string }
}

const BUILTIN_TOOL_NAMES: Record<string, string> = {
  bash: "Bash",
  read: "Read",
  write: "Write",
  edit: "Edit",
  patch: "Patch",
  apply_patch: "Patch",
  multiedit: "MultiEdit",
  glob: "Glob",
  grep: "Grep",
  fetch: "WebFetch",
  web_fetch: "WebFetch",
  webfetch: "WebFetch",
  ls: "LS",
  task: "Task",
  todowrite: "TodoWrite",
  todo_write: "TodoWrite",
  notebookread: "NotebookRead",
  notebook_read: "NotebookRead",
  notebookedit: "NotebookEdit",
  notebook_edit: "NotebookEdit",
  bashoutput: "BashOutput",
  bash_output: "BashOutput",
  askuserquestion: "AskUserQuestion",
  ask_user_question: "AskUserQuestion",
}

const BUILTIN_PERMISSION_KEYS = new Set(Object.keys(BUILTIN_TOOL_NAMES))

function normalizeToolKey(value: string): string {
  return value.replace(/[^a-zA-Z0-9_]/g, "_").replace(/_+/g, "_").replace(/^_+|_+$/g, "").toLowerCase()
}

function isMcpPermissionKey(permission: string): boolean {
  if (permission.startsWith("mcp__")) return true
  if (permission.includes(":")) return true
  const normalized = normalizeToolKey(permission)
  if (BUILTIN_PERMISSION_KEYS.has(normalized)) return false
  return permission.includes("_")
}

function toClaudeMcpToolName(permission: string): string {
  if (permission.startsWith("mcp__")) return permission
  const normalized = permission.replace(/[^a-zA-Z0-9:_-]/g, "_").replace(/:/g, "_")
  const first = normalized.indexOf("_")
  if (first <= 0 || first >= normalized.length - 1) {
    return `mcp__${normalized}`
  }
  const client = normalized.slice(0, first)
  const tool = normalized.slice(first + 1)
  return `mcp__${client}__${tool}`
}

function toClaudeToolName(permission: string): string {
  const normalized = normalizeToolKey(permission)
  const mapped = BUILTIN_TOOL_NAMES[normalized]
  if (mapped) return mapped
  if (isMcpPermissionKey(permission)) return toClaudeMcpToolName(permission)
  return permission.charAt(0).toUpperCase() + permission.slice(1)
}

function callCfApprove(
    payload: object,
    timeoutMs = 10_000,
): Promise<{ behavior?: string; message?: string }> {
  return new Promise((resolve) => {
    let proc: ReturnType<typeof spawn>
    try {
      proc = spawn("cf-approve", ["permission"], {
        stdio: ["pipe", "pipe", "pipe"],
      })
    } catch {
      return resolve({})
    }

    let stdout = ""
    let stderr = ""
    let settled = false

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true
        proc.kill()
        resolve({})
      }
    }, timeoutMs)

    proc.stdout!.on("data", (chunk: Buffer) => {
      stdout += chunk.toString()
    })

    proc.stderr!.on("data", (chunk: Buffer) => {
      stderr += chunk.toString()
    })

    proc.on("close", (code) => {
      if (settled) return
      settled = true
      clearTimeout(timer)

      if (code === 2) {
        return resolve({ behavior: "deny", message: stderr || undefined })
      }

      try {
        const json = JSON.parse(stdout)
        const decision = json?.hookSpecificOutput?.decision
        resolve({
          behavior: decision?.behavior,
          message: decision?.message,
        })
      } catch {
        resolve({})
      }
    })

    proc.on("error", () => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve({})
    })

    proc.stdin!.write(JSON.stringify(payload))
    proc.stdin!.end()
  })
}

// Build tool_input in the shape cf-approve expects.
// In OpenCode, the primary value (command, file path, pattern) lives in
// `patterns`, while `metadata` may carry extra context.
function buildToolInput(
    permission: string,
    patterns: string[],
    metadata: Record<string, any>,
): Record<string, any> {
  const toolInput: Record<string, any> = { ...metadata }
  const pattern = patterns[0]
  const toolName = toClaudeToolName(permission)

  if (toolName.startsWith("mcp__")) {
    if (!("input" in toolInput) && pattern && pattern !== "*") toolInput.input = pattern
    if (!("patterns" in toolInput) && patterns.length > 0 && !(patterns.length === 1 && patterns[0] === "*")) {
      toolInput.patterns = patterns
    }
    return toolInput
  }

  switch (toolName) {
    case "Bash":
      toolInput.command = pattern ?? ""
      break
    case "Edit":
    case "Write":
    case "Read":
    case "Patch":
    case "MultiEdit":
      toolInput.file_path = pattern ?? ""
      break
    case "Glob":
    case "Grep":
      toolInput.pattern = pattern ?? ""
      break
    default:
      if (patterns.length > 0) toolInput.input = pattern
      break
  }

  return toolInput
}

const plugin: Plugin = async (ctx: PluginInput) => ({
  "permission.ask": async (
      input: any,
      output: { status: "ask" | "deny" | "allow" },
  ) => {
    const req = input as PermissionInput
    const toolName = toClaudeToolName(req.permission)

    const result = await callCfApprove({
      session_id: req.sessionID,
      cwd: ctx.directory + ctx.worktree,
      hook_event_name: "PermissionRequest",
      tool_name: toolName,
      tool_input: buildToolInput(req.permission, req.patterns, req.metadata),
    })

    if (result.behavior === "allow") output.status = "allow"
    if (result.behavior === "deny") output.status = "deny"
    // If no decision or parse error, output.status stays "ask" (fall through to UI)
  },
})

export default plugin
