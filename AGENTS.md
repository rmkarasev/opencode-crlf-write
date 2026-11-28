# AGENTS.md

## Project

`opencode-crlf-write` is a server-side OpenCode V2 plugin for Windows. It makes the built-in `write` tool create **new** files with CRLF (`\r\n`) line endings instead of LF for these extensions:

`.cmd`, `.bat`, `.ps1`, `.cs`, `.sql`, `.md`, `.json`, `.jsonc`

The extension list is hardcoded and the plugin has no options. Existing files are not rewritten.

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
