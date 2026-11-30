# User Story

As a Windows OpenCode user, I want the built-in `write` tool to also use CRLF for .NET project/build files, `.config`, and `.csv`, so files in my TS/C#/SQL projects match Windows tooling.

# Task

Add the new extensions to the hardcoded allowlist in `src/line-endings.ts`. Do not change the hook, conversion, or registration logic.

```ts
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
```

## Decisions

- Only the allowlist grows; existing behavior stays the same.
- Matching stays case-insensitive on the last extension. `.csproj` is not covered by `.cs`, and `.slnx` is not covered by `.sln`.
- `.config` matches any `*.config`. `.csv` is converted content-wide, including LF inside quoted fields.
- No `.ts` or `.tsx` in this task: TS repositories often use LF; revisit them after confirming the repository line-ending and formatter policy.
- No formatter changes. The existing Prettier/Biome caveat for `.md`, `.json`, and `.jsonc` remains.
- `AGENTS.md`: do not duplicate the full extension list. Keep the current examples and point to `src/line-endings.ts` as the source of truth, for example: "the extensions hardcoded in `src/line-endings.ts`, such as `.cmd`, `.bat`, `.ps1`, `.cs`, `.sql`, `.md`, `.json`, and `.jsonc`".

## Tests

- `test/line-endings.test.ts`: assert the exact 15-extension set; add mixed-case and near-miss cases.
- `test/write-hook.test.ts`: add explicit `.config` and `.csv` conversion cases; the existing table covers the rest.
- Update `AGENTS.md` as above.
- Run `npm test`, `npm run test:coverage`, and `npm run typecheck`.

## Acceptance

- Every full `write` of the 15 listed extensions uses CRLF, whether the file is new or already exists.
- Unlisted extensions and NUL-containing content stay untouched; `edit` and `patch` behavior is unchanged.
- Tests, coverage, and typecheck pass.
- `AGENTS.md` points to `src/line-endings.ts` instead of maintaining a duplicate list.
- Manual check: create or overwrite a `.csproj`, `.config`, and `.csv`; the bytes should contain `0D 0A`.
