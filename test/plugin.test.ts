import assert from "node:assert/strict"
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, it } from "node:test"
import type { Context } from "@opencode/plugin/promise/plugin"
import plugin, { id, register } from "../src/index.ts"
import type { WriteHookEvent } from "../src/write-hook.ts"

type BeforeHook = (event: WriteHookEvent) => void | Promise<void>

function createFakeContext() {
  const hooks: { name: string; callback: BeforeHook }[] = []
  const context = {
    tool: {
      hook: async (name: string, callback: BeforeHook) => {
        hooks.push({ name, callback })
        return { dispose: async () => {} }
      },
    },
  }
  return { context, hooks }
}

describe("package", () => {
  it("exports src/index.ts as the plugin entry", () => {
    const packageJson = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
      exports?: Record<string, string>
    }
    assert.equal(packageJson.exports?.["."], "./src/index.ts")
    assert.equal(existsSync(new URL("../src/index.ts", import.meta.url)), true)
  })
})

describe("plugin", () => {
  it("exports the crlf-write definition with setup", () => {
    assert.equal(plugin.id, "crlf-write")
    assert.equal(id, "crlf-write")
    assert.equal(typeof plugin.setup, "function")
  })

  it("registers exactly one execute.before hook during setup", async () => {
    const fake = createFakeContext()
    await plugin.setup(fake.context as unknown as Context)
    assert.equal(fake.hooks.length, 1)
    assert.equal(fake.hooks[0]?.name, "execute.before")
  })

  it("registers through the exported register function", async () => {
    const fake = createFakeContext()
    await register(fake.context as unknown as Context)
    assert.equal(fake.hooks.length, 1)
    assert.equal(fake.hooks[0]?.name, "execute.before")
  })

  it("converts a new .md write through the registered hook", async () => {
    const fake = createFakeContext()
    await plugin.setup(fake.context as unknown as Context)
    const hook = fake.hooks[0]
    assert.ok(hook)

    const input = { path: "D:/tmp/new.md", content: "# Title\n\nBody\n" }
    await hook.callback({ tool: "write", sessionID: "ses_test", input })
    assert.equal(input.content, "# Title\r\n\r\nBody\r\n")
  })

  it("converts a write over an existing LF file in a temporary directory", async (t) => {
    const directory = mkdtempSync(join(tmpdir(), "opencode-crlf-write-"))
    t.after(() => rmSync(directory, { recursive: true, force: true }))
    const file = join(directory, "existing.md")
    writeFileSync(file, "old\ncontent\n")

    const fake = createFakeContext()
    await plugin.setup(fake.context as unknown as Context)
    const hook = fake.hooks[0]
    assert.ok(hook)

    const input = { path: file, content: "new\ncontent\n" }
    await hook.callback({ tool: "write", sessionID: "ses_test", input })
    assert.equal(input.content, "new\r\ncontent\r\n")
    assert.equal(readFileSync(file, "utf8"), "old\ncontent\n")
  })

  it("leaves an unlisted extension unchanged through the registered hook", async () => {
    const fake = createFakeContext()
    await plugin.setup(fake.context as unknown as Context)
    const hook = fake.hooks[0]
    assert.ok(hook)

    const input = { path: "D:/tmp/notes.txt", content: "one\ntwo" }
    await hook.callback({ tool: "write", sessionID: "ses_test", input })
    assert.equal(input.content, "one\ntwo")
  })
})
