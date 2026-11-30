import { isSupportedFile, toCrlf } from "./line-endings.ts"

export interface WriteHookEvent {
  readonly tool: string
  readonly sessionID: string
  readonly input: unknown
}

function isWriteInput(input: unknown): input is { path: string; content: string } {
  if (typeof input !== "object" || input === null) return false
  const value = input as Record<string, unknown>
  return typeof value.path === "string" && typeof value.content === "string"
}

export function writeHook(event: WriteHookEvent): void {
  if (event.tool !== "write") return
  if (!isWriteInput(event.input)) return
  if (!isSupportedFile(event.input.path)) return
  if (event.input.content.includes("\0")) return

  event.input.content = toCrlf(event.input.content)
}
