# AGENTS.md

## Project

`opencode-crlf-write` is a server-side OpenCode V2 plugin. It makes the built-in `write` tool use CRLF (`\r\n`) line endings instead of LF for file write, new or existing files, for the extensions hardcoded in `src/line-endings.ts`, such as `.cmd`, `.bat`, `.ps1`, `.cs`, `.sql`, `.md`, `.json`, and `.jsonc`.



The plugin is installed only on Windows where the users prefer CRLF line endings.

## Loading

The plugin is connected by an absolute directory path from the user's global `opencode.jsonc`; the repository itself does not reference it.

```jsonc
{
  "plugins": ["<absolute-path-to-opencode-crlf-write>"]
}
```

## Development

- Use the built-in `opencode` skill for OpenCode V2 plugin, hook, and config questions; the official docs are the source of truth.
- Use the `opencode-source` reference (`anomalyco/opencode`, branch `dev`) for implementation details when the docs are not enough.
- Node 24 or newer runs the TypeScript sources and tests directly; there is no build step.
- Keep `src/line-endings.ts` pure and `src/write-hook.ts` free of `node:fs` and plugin runtime imports. `writeHook(event)` has no I/O or dependencies, so tests call it directly.

Run from the repository root:

```
npm install
npm run typecheck
npm test
npm run test:coverage
```
