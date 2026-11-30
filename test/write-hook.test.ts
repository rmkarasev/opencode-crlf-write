import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { SUPPORTED_EXTENSIONS } from "../src/line-endings.ts"
import { writeHook, type WriteHookEvent } from "../src/write-hook.ts"

function makeEvent(tool: string, input: unknown): WriteHookEvent {
  return { tool, sessionID: "ses_test", input }
}

describe("writeHook", () => {
  it("ignores tools other than write", () => {
    const input = { path: "notes.md", content: "one\ntwo" }
    writeHook(makeEvent("edit", input))
    assert.equal(input.content, "one\ntwo")
  })

  it("ignores unrecognized inputs without throwing", () => {
    const inputs = [null, undefined, "text", 42, []]
    for (const input of inputs) {
      assert.doesNotThrow(() => writeHook(makeEvent("write", input)))
    }
  })

  it("ignores partial inputs without throwing", () => {
    const inputs = [{}, { path: "notes.md" }, { content: "one\ntwo" }]
    for (const input of inputs) {
      assert.doesNotThrow(() => writeHook(makeEvent("write", input)))
    }
  })

  it("ignores non-string path or content", () => {
    const nonStringPath = { path: 42, content: "one\ntwo" }
    const nonStringContent = { path: "notes.md", content: 42 }
    writeHook(makeEvent("write", nonStringPath))
    writeHook(makeEvent("write", nonStringContent))
    assert.equal(nonStringPath.content, "one\ntwo")
    assert.equal(nonStringContent.content, 42)
  })

  it("ignores unsupported extensions", () => {
    const input = { path: "notes.txt", content: "one\ntwo" }
    writeHook(makeEvent("write", input))
    assert.equal(input.content, "one\ntwo")
  })

  for (const extension of SUPPORTED_EXTENSIONS) {
    it(`converts content for ${extension}`, () => {
      const input = { path: `file${extension}`, content: "one\ntwo" }
      writeHook(makeEvent("write", input))
      assert.equal(input.content, "one\r\ntwo")
    })
  }

  it("converts .config content", () => {
    const input = { path: "App.config", content: "one\ntwo" }
    writeHook(makeEvent("write", input))
    assert.equal(input.content, "one\r\ntwo")
  })

  it("converts .csv content including LF inside quoted fields", () => {
    const input = { path: "data.csv", content: 'id,text\n1,"line one\nline two"\n' }
    writeHook(makeEvent("write", input))
    assert.equal(input.content, 'id,text\r\n1,"line one\r\nline two"\r\n')
  })

  it("leaves NUL-containing content untouched", () => {
    const content = "one\ntwo\0three\nfour"
    const input = { path: "binary.md", content }
    writeHook(makeEvent("write", input))
    assert.equal(input.content, content)
  })

  it("leaves already-CRLF content unchanged", () => {
    const input = { path: "notes.md", content: "one\r\ntwo\r\n" }
    writeHook(makeEvent("write", input))
    assert.equal(input.content, "one\r\ntwo\r\n")
  })

  it("normalizes mixed line endings", () => {
    const input = { path: "notes.md", content: "one\r\ntwo\nthree\r\n" }
    writeHook(makeEvent("write", input))
    assert.equal(input.content, "one\r\ntwo\r\nthree\r\n")
  })

  it("handles uppercase extensions", () => {
    const input = { path: "NOTES.MD", content: "one\ntwo" }
    writeHook(makeEvent("write", input))
    assert.equal(input.content, "one\r\ntwo")
  })

  it("keeps empty content empty", () => {
    const input = { path: "empty.json", content: "" }
    writeHook(makeEvent("write", input))
    assert.equal(input.content, "")
  })

  it("mutates event.input.content in place", () => {
    const input = { path: "notes.md", content: "one\ntwo" }
    const event = makeEvent("write", input)
    writeHook(event)
    assert.equal(event.input, input)
    assert.equal(input.content, "one\r\ntwo")
  })
})
