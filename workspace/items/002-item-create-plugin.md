# User Story

As a Windows OpenCode user, I want the built-in `write` tool to create new files with CRLF (`\r\n`) line endings for selected file types, so generated `.cmd`, `.bat`, `.ps1`, `.cs`, `.sql`, `.md`, `.json`, and `.jsonc` files match Windows tooling instead of being written with LF only.

# Task

Implement the `opencode-crlf-write` OpenCode V2 plugin in this repository, with a testable design and `node:test` coverage from the start.

## Decisions

- Windows only: on other platforms the plugin registers nothing and changes nothing.
- Only the built-in `write` tool.
- Only new files: if the target path already exists, leave the content untouched.
- Never modify existing files or whole-file line endings on overwrite. The `edit` and `patch` tools already preserve a file's existing endings and need no changes.
- Extensions are hardcoded, case-insensitive: `.cmd`, `.bat`, `.ps1`, `.cs`, `.sql`, `.md`, `.json`, `.jsonc`.
- No plugin options. Configuration stays a plain directory path in the user's global `opencode.json(c)`.
- Test runner: Node's built-in `node:test`; no Vitest/Jest/Bun.

## Testability-first design

Keep the plugin entry thin and put logic where it can be tested without the OpenCode runtime:

- `src/line-endings.ts` — pure functions only: extension matching, CRLF conversion, path resolution.
- `src/write-hook.ts` — `createWriteHook(deps)` with injected `exists`, `baseDirectory`, and optional `home`. No `node:fs` import and no plugin runtime import, so unit tests are deterministic.
- `src/index.ts` — `Plugin.define`, the Windows gate, and wiring of real dependencies (`existsSync`, session directory lookup). Export `register(ctx)` separately so the smoke test can exercise registration without touching `process.platform` when not needed.

Do not use module mocking. Dependency injection keeps tests simple and avoids Node's experimental `mock.module`.

## Package layout

The repository root is the plugin directory that OpenCode loads. `package.json` with `name` and `exports` allows the code to live in `src/`.

```text
package.json
tsconfig.json
src/index.ts
src/write-hook.ts
src/line-endings.ts
test/line-endings.test.ts
test/write-hook.test.ts
test/plugin.test.ts
opencode.jsonc        references only (no plugin self-reference)
```

`package.json` essentials:

```json
{
  "name": "opencode-crlf-write",
  "version": "0.1.0",
  "type": "module",
  "exports": { ".": "./src/index.ts" },
  "files": ["src"],
  "scripts": {
    "test": "node --test test/*.test.ts",
    "test:coverage": "node --test --experimental-test-coverage \"--test-coverage-include=src/**\" --test-coverage-lines=80 --test-coverage-functions=80 --test-coverage-branches=70 test/*.test.ts",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "@opencode/plugin": "^2.4.2"
  },
  "devDependencies": {
    "typescript": "latest",
    "@types/node": "latest"
  }
}
```

Notes:

- Node 24 strips TypeScript types, so `node --test` runs `.ts` tests without a build step.
- Relative imports inside `src` and `test` use explicit `.ts` extensions; `tsconfig.json` needs `allowImportingTsExtensions` and `noEmit`.
- Node expands the `test/*.test.ts` glob itself, so the script works in cmd.exe on Windows.
- The plugin is not built or bundled; OpenCode loads the TypeScript entry directly.

## Behavior

Hook: `ctx.tool.hook("execute.before", ...)` from `setup`. The event exposes `tool`, `sessionID`, and a mutable `input`.

For each event:

1. Ignore anything except `tool === "write"`.
2. Require `input.path` and `input.content` to be strings; otherwise ignore.
3. Ignore files whose lowercased `path.extname` is not in the hardcoded set.
4. Resolve the target path:
   - expand a leading `~` to the user's home directory;
   - if still relative, resolve against the session directory (`ctx.session.get({ sessionID })`), falling back to `ctx.location.directory`.
5. If the target exists, return without changes.
6. If the content contains a NUL byte, treat it as binary and return without changes.
7. Convert `/\r?\n/g` to `\r\n` and assign the result back to `input.content`.

Properties of the conversion:

- idempotent: existing CRLF is unchanged, no `\r\r\n`;
- mixed LF/CRLF input becomes consistently CRLF;
- lone `\r` (old Mac) is preserved;
- UTF-8 BOM, empty content, and the presence or absence of a final newline are preserved.

## Implementation sketch

`src/line-endings.ts`:

```ts
import { homedir } from "node:os"
import path from "node:path"

export const SUPPORTED_EXTENSIONS = [".cmd", ".bat", ".ps1", ".cs", ".sql", ".md", ".json", ".jsonc"] as const
const SUPPORTED = new Set<string>(SUPPORTED_EXTENSIONS)

export function isSupportedFile(file: string): boolean {
  return SUPPORTED.has(path.extname(file).toLowerCase())
}

export function toCrlf(content: string): string {
  return content.replace(/\r?\n/g, "\r\n")
}

export function resolveTargetPath(file: string, baseDirectory: string, home = homedir()): string {
  if (file === "~") return home
  const homeRelative = file.startsWith("~/") || (path.sep === "\\" && file.startsWith("~\\"))
  if (homeRelative) return path.resolve(home, file.slice(2))
  return path.resolve(baseDirectory, file)
}
```

`src/write-hook.ts`:

```ts
import { isSupportedFile, resolveTargetPath, toCrlf } from "./line-endings.ts"

export interface WriteHookEvent {
  readonly tool: string
  readonly sessionID: string
  readonly input: unknown
}

export interface WriteHookDeps {
  readonly exists: (file: string) => boolean
  readonly baseDirectory: (sessionID: string) => Promise<string>
  readonly home?: string
}

function isWriteInput(input: unknown): input is { path: string; content: string } {
  if (typeof input !== "object" || input === null) return false
  const value = input as Record<string, unknown>
  return typeof value.path === "string" && typeof value.content === "string"
}

export function createWriteHook(deps: WriteHookDeps) {
  return async (event: WriteHookEvent): Promise<void> => {
    if (event.tool !== "write") return
    if (!isWriteInput(event.input)) return
    if (!isSupportedFile(event.input.path)) return

    const base = await deps.baseDirectory(event.sessionID)
    const target = resolveTargetPath(event.input.path, base, deps.home)
    if (deps.exists(target)) return
    if (event.input.content.includes("\0")) return

    event.input.content = toCrlf(event.input.content)
  }
}
```

`src/index.ts`:

```ts
import { existsSync } from "node:fs"
import { Plugin } from "@opencode/plugin"
import type { Context } from "@opencode/plugin/promise/plugin"
import { createWriteHook } from "./write-hook.ts"

export const id = "crlf-write"

export async function register(ctx: Pick<Context, "location" | "session" | "tool">): Promise<void> {
  await ctx.tool.hook(
    "execute.before",
    createWriteHook({
      exists: existsSync,
      baseDirectory: async (sessionID) => {
        const session = await ctx.session.get({ sessionID })
        return session.directory ?? ctx.location.directory
      },
    }),
  )
}

export default Plugin.define({
  id,
  async setup(ctx) {
    if (process.platform !== "win32") return
    await register(ctx)
  },
})
```

## Test plan

### `test/line-endings.test.ts` (pure functions)

`toCrlf`:

- empty string unchanged;
- LF-only input converted;
- CRLF input unchanged;
- mixed CRLF/LF input normalized to CRLF;
- lone `\r` preserved;
- consecutive newlines and blank lines converted correctly;
- BOM preserved;
- missing final newline stays missing;
- idempotence: `toCrlf(toCrlf(x)) === toCrlf(x)`;
- tabs and surrounding whitespace untouched.

`isSupportedFile`:

- table test for all eight extensions;
- uppercase and mixed-case extensions (`.MD`, `.Cmd`, `.JSON`, `.Jsonc`);
- nested paths and multiple dots (`dir/foo.test.sql`);
- non-matching extensions (`.txt`, `.mdx`, `.cmd.bak`, `.json5`);
- file without extension;
- trailing dot.

`resolveTargetPath`:

- relative path resolved against the injected base directory;
- absolute path returned as-is;
- `~` resolves to the injected home;
- `~/file` resolves under home;
- `~\file` on Windows resolves under home (skip on other platforms);
- home expansion is not triggered by `~user` or a name that merely starts with `~` but is not a home path.

### `test/write-hook.test.ts` (hook logic with fake deps)

- non-`write` tool ignored; `baseDirectory`, `exists`, and content mutation are not reached;
- `null`, `undefined`, non-object, and partial inputs ignored without throwing;
- `path` or `content` of a non-string type ignored;
- unsupported extension ignored; `exists` is not called;
- new file with each supported extension gets CRLF (table test);
- existing file left untouched (`exists` returns `true`);
- NUL-containing content left untouched;
- already-CRLF content unchanged;
- mixed content normalized;
- uppercase extension handled;
- `baseDirectory` receives `event.sessionID`;
- relative path checked against the resolved path passed to `exists`;
- `~` path resolved with the injected `home`;
- empty content stays empty;
- mutation happens in place on `event.input.content`;
- a rejected `baseDirectory` promise propagates (no silent swallow).

### `test/plugin.test.ts` (smoke / integration in-process)

- `package.json` has `exports["."] === "./src/index.ts"` and that file exists;
- default export has `id === "crlf-write"` and a `setup` function;
- with `process.platform` temporarily set to `win32`, `setup(fakeCtx)` registers exactly one `execute.before` hook;
- invoking the registered hook for a new `.md` file in a temporary directory converts the content to CRLF;
- invoking the hook for an existing LF file in the temporary directory leaves it unchanged;
- with `process.platform` set to `linux`, `setup(fakeCtx)` registers no hook;
- restore `process.platform` in `finally` in every test that changes it.

The fake context only needs `location.directory`, `session.get`, and `tool.hook`; cast it to the `register` parameter type in the test.

### Coverage

- Target 100% lines/functions for `src/line-endings.ts` and `src/write-hook.ts`.
- Smoke tests cover both branches of the platform gate and the registration path in `src/index.ts`.
- `npm run test:coverage` enforces at least 80% lines, 80% functions, and 70% branches for `src/**`.
- Do not count test files in coverage (`--test-coverage-include=src/**`).

### Not automated

A true end-to-end smoke (OpenCode loads the plugin, the model calls `write`, bytes hit disk) requires a live OpenCode run and model credentials. Keep it as the manual checklist below rather than a flaky test.

## Manual verification

1. Add the plugin by absolute directory path to the global config:
   ```jsonc
   {
     "plugins": ["D:/Projects-opencode/opencode-crlf-write"]
   }
   ```
2. Ask OpenCode to create a new `sample.cmd` and inspect the bytes:
   ```powershell
   [BitConverter]::ToString([IO.File]::ReadAllBytes("D:\tmp\sample.cmd"))
   ```
   Expect `0D 0A` line endings and no lone `0A`.
3. Create an LF-only file manually, ask OpenCode to overwrite it with `write`, and confirm the bytes still contain `0A` without `0D`.
4. Repeat for `.md`, `.cs`, `.sql`, `.json`, and `.jsonc`.
5. Confirm a subsequent `edit` preserves CRLF.
6. Confirm a non-listed extension (for example `.txt`) is written with LF.

## Acceptance criteria

- New `.cmd`, `.bat`, `.ps1`, `.cs`, `.sql`, `.md`, `.json`, and `.jsonc` files written on Windows use CRLF.
- Overwriting an existing file does not change its line endings.
- Files with unlisted extensions and files with NUL bytes are untouched.
- The plugin does nothing on non-Windows platforms.
- `npm test`, `npm run test:coverage`, and `npm run typecheck` pass.
- `opencode.jsonc` contains no self-reference to the plugin.
