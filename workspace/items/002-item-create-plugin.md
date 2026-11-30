# User Story

As a Windows OpenCode user, I want the built-in `write` tool to write CRLF (`\r\n`) line endings for selected file types on every full-file write, so generated or fully replaced `.cmd`, `.bat`, `.ps1`, `.cs`, `.sql`, `.md`, `.json`, and `.jsonc` files match Windows tooling instead of being written with LF only.

# Task

Implement the `opencode-crlf-write` OpenCode V2 plugin in this repository, with a testable design and `node:test` coverage from the start.

## Decisions

- Only the built-in `write` tool. The `edit` and `patch` tools are not hooked and keep their existing behavior.
- Every full `write` of a supported file gets CRLF, whether the target file is new or already exists. `write` replaces the whole file, so applying CRLF on overwrite is intentional.
- `input.path` is used only for extension matching. The plugin does not resolve target paths and does not inspect the filesystem.
- Extensions are hardcoded, case-insensitive: `.cmd`, `.bat`, `.ps1`, `.cs`, `.sql`, `.md`, `.json`, `.jsonc`.
- No plugin options. Configuration stays a plain directory path in the user's global `opencode.json(c)`.
- No `process.platform` gate: the plugin is installed only on Windows, so the hook is registered unconditionally.
- Test runner: Node's built-in `node:test`; no Vitest/Jest/Bun.

## Testability-first design

Keep the plugin entry thin and put logic where it can be tested without the OpenCode runtime:

- `src/line-endings.ts` — pure functions only: extension matching and CRLF conversion.
- `src/write-hook.ts` — `writeHook(event)`, a plain synchronous function. It has no dependencies, no `node:fs` import, and no plugin runtime import, so unit tests call it directly.
- `src/index.ts` — `Plugin.define` and `ctx.tool.hook("execute.before", writeHook)`. Export `register(ctx)` separately so the smoke test can exercise registration without the plugin runtime.

Do not use module mocking. No dependency injection is needed because the hook has no I/O.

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

Hook: `ctx.tool.hook("execute.before", ...)` from `setup`. The event exposes `tool`, `sessionID`, and a mutable `input`; the plugin uses `tool` and `input`.

For each event:

1. Ignore anything except `tool === "write"`.
2. Require `input.path` and `input.content` to be strings; otherwise ignore.
3. Ignore files whose lowercased `path.extname` is not in the hardcoded set.
4. If the content contains a NUL byte, treat it as binary and return without changes.
5. Convert `/\r?\n/g` to `\r\n` and assign the result back to `input.content`.

The plugin does not resolve the target path and does not check whether the file exists. The `write` tool resolves the path and performs the write; the plugin only changes the content that the tool receives. A full write to an existing file is treated as new content and gets CRLF, because `write` replaces the whole file.

Properties of the conversion:

- idempotent: existing CRLF is unchanged, no `\r\r\n`;
- mixed LF/CRLF input becomes consistently CRLF;
- lone `\r` (old Mac) is preserved;
- UTF-8 BOM, empty content, and the presence or absence of a final newline are preserved.

## Implementation sketch

`src/line-endings.ts`:

```ts
import path from "node:path"

export const SUPPORTED_EXTENSIONS = [".cmd", ".bat", ".ps1", ".cs", ".sql", ".md", ".json", ".jsonc"] as const
const SUPPORTED = new Set<string>(SUPPORTED_EXTENSIONS)

export function isSupportedFile(file: string): boolean {
  return SUPPORTED.has(path.extname(file).toLowerCase())
}

export function toCrlf(content: string): string {
  return content.replace(/\r?\n/g, "\r\n")
}
```

`src/write-hook.ts`:

```ts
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
```

`src/index.ts`:

```ts
import { Plugin } from "@opencode/plugin"
import type { Context } from "@opencode/plugin/promise/plugin"
import { writeHook } from "./write-hook.ts"

export const id = "crlf-write"

export async function register(ctx: Pick<Context, "tool">): Promise<void> {
  await ctx.tool.hook("execute.before", writeHook)
}

export default Plugin.define({
  id,
  async setup(ctx) {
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

### `test/write-hook.test.ts` (hook logic)

- non-`write` tool ignored; content is not mutated;
- `null`, `undefined`, non-object, and partial inputs ignored without throwing;
- `path` or `content` of a non-string type ignored;
- unsupported extension ignored;
- every supported extension gets CRLF (table test);
- NUL-containing content left untouched;
- already-CRLF content unchanged;
- mixed content normalized;
- uppercase extension handled;
- empty content stays empty;
- mutation happens in place on `event.input.content`.

### `test/plugin.test.ts` (smoke / integration in-process)

- `package.json` has `exports["."] === "./src/index.ts"` and that file exists;
- default export has `id === "crlf-write"` and a `setup` function;
- `setup(fakeCtx)` registers exactly one `execute.before` hook;
- invoking the registered hook for a new `.md` file converts the content to CRLF;
- invoking the registered hook for a path whose LF file already exists in a temporary directory still converts the content;
- invoking the hook for an unlisted extension leaves the content unchanged.

The fake context only needs `tool.hook`; cast it to the `register` parameter type in the test.

### Coverage

- Target 100% lines/functions for `src/line-endings.ts` and `src/write-hook.ts`.
- Smoke tests cover the registration path in `src/index.ts`.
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
3. Create an LF-only file manually, ask OpenCode to overwrite it with `write`, and confirm the bytes now contain `0D 0A` and no lone `0A`. Every full `write` gets CRLF, including an overwrite.
4. Repeat for `.md`, `.cs`, `.sql`, `.json`, and `.jsonc`.
5. Confirm a subsequent `edit` preserves CRLF; the plugin does not handle `edit`.
6. Confirm a non-listed extension (for example `.txt`) is written with LF.
7. Optionally, change the session working directory with `cd`, write a relative path, and confirm the file still gets CRLF. The plugin does not resolve paths.

## Acceptance criteria

- Every full `write` of `.cmd`, `.bat`, `.ps1`, `.cs`, `.sql`, `.md`, `.json`, and `.jsonc` uses CRLF, whether the file is new or already exists.
- `edit` and `patch` behavior is not changed by the plugin.
- Files with unlisted extensions and files with NUL bytes are untouched.
- The plugin does not call the filesystem or session APIs and registers no `process.platform` gate.
- `npm test`, `npm run test:coverage`, and `npm run typecheck` pass.
- `opencode.jsonc` contains no self-reference to the plugin.
