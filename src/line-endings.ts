import path from "node:path"

export const SUPPORTED_EXTENSIONS = [
  // Windows scripts
  ".cmd", ".bat", ".ps1",

  // C# / .NET
  ".cs", ".csproj", ".sln", ".slnx", ".props", ".targets",

  // SQL
  ".sql",

  // Docs / config / data
  ".md", ".json", ".jsonc", ".config", ".csv",
] as const

const SUPPORTED = new Set<string>(SUPPORTED_EXTENSIONS)

export function isSupportedFile(file: string): boolean {
  return SUPPORTED.has(path.extname(file).toLowerCase())
}

export function toCrlf(content: string): string {
  return content.replace(/\r?\n/g, "\r\n")
}
