import path from "node:path"

export const SUPPORTED_EXTENSIONS = [".cmd", ".bat", ".ps1", ".cs", ".sql", ".md", ".json", ".jsonc"] as const

const SUPPORTED = new Set<string>(SUPPORTED_EXTENSIONS)

export function isSupportedFile(file: string): boolean {
  return SUPPORTED.has(path.extname(file).toLowerCase())
}

export function toCrlf(content: string): string {
  return content.replace(/\r?\n/g, "\r\n")
}
