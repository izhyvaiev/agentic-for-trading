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

  switch (permission) {
    case "bash":
      toolInput.command = patterns[0] ?? ""
      break
    case "edit":
    case "write":
    case "read":
    case "patch":
    case "multiedit":
      toolInput.file_path = patterns[0] ?? ""
      break
    case "glob":
    case "grep":
      toolInput.pattern = patterns[0] ?? ""
      break
    default:
      if (patterns.length > 0) toolInput.input = patterns[0]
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
    const toolName =
        req.permission.charAt(0).toUpperCase() + req.permission.slice(1)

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
