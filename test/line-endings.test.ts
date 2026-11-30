import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { isSupportedFile, SUPPORTED_EXTENSIONS, toCrlf } from "../src/line-endings.ts"

describe("toCrlf", () => {
  it("keeps empty content unchanged", () => {
    assert.equal(toCrlf(""), "")
  })

  it("converts LF-only content to CRLF", () => {
    assert.equal(toCrlf("one\ntwo\n"), "one\r\ntwo\r\n")
  })

  it("keeps CRLF content unchanged", () => {
    assert.equal(toCrlf("one\r\ntwo\r\n"), "one\r\ntwo\r\n")
  })

  it("normalizes mixed CRLF and LF line endings", () => {
    assert.equal(toCrlf("one\r\ntwo\nthree\r\nfour\n"), "one\r\ntwo\r\nthree\r\nfour\r\n")
  })

  it("preserves lone carriage returns", () => {
    assert.equal(toCrlf("one\rtwo\rthree"), "one\rtwo\rthree")
  })

  it("converts consecutive newlines and blank lines", () => {
    assert.equal(toCrlf("\n\none\n\n\ntwo\n\n"), "\r\n\r\none\r\n\r\n\r\ntwo\r\n\r\n")
  })

  it("preserves a UTF-8 BOM", () => {
    assert.equal(toCrlf("\uFEFFone\ntwo"), "\uFEFFone\r\ntwo")
  })

  it("keeps a missing final newline missing", () => {
    assert.equal(toCrlf("one\ntwo"), "one\r\ntwo")
  })

  it("is idempotent", () => {
    const input = "one\r\ntwo\nthree\rfour"
    const once = toCrlf(input)
    assert.equal(toCrlf(once), once)
  })

  it("leaves tabs and surrounding whitespace untouched", () => {
    assert.equal(toCrlf("\tindented \n  spaced  \n"), "\tindented \r\n  spaced  \r\n")
  })
})

describe("isSupportedFile", () => {
  it("defines exactly the supported extensions", () => {
    assert.deepEqual([...SUPPORTED_EXTENSIONS].sort(), [
      ".bat",
      ".cmd",
      ".config",
      ".cs",
      ".csproj",
      ".csv",
      ".json",
      ".jsonc",
      ".md",
      ".props",
      ".ps1",
      ".sln",
      ".slnx",
      ".sql",
      ".targets",
    ])
    assert.equal(new Set(SUPPORTED_EXTENSIONS).size, SUPPORTED_EXTENSIONS.length)
  })

  for (const extension of SUPPORTED_EXTENSIONS) {
    it(`supports ${extension}`, () => {
      assert.equal(isSupportedFile(`file${extension}`), true)
    })
  }

  it("matches extensions case-insensitively", () => {
    const files = [
      "FILE.MD",
      "script.Cmd",
      "data.JSON",
      "config.Jsonc",
      "query.SQL",
      "Program.CS",
      "setup.PS1",
      "run.BAT",
      "App.CSPROJ",
      "Solution.SLN",
      "Solution.SLNX",
      "Directory.Build.PROPS",
      "build.TARGETS",
      "App.CONFIG",
      "data.CSV",
    ]
    for (const file of files) {
      assert.equal(isSupportedFile(file), true, file)
    }
  })

  it("matches nested paths with multiple dots", () => {
    assert.equal(isSupportedFile("dir/foo.test.sql"), true)
    assert.equal(isSupportedFile("C:\\work\\src\\App.Config.json"), true)
    assert.equal(isSupportedFile("C:\\work\\src\\App.Config"), true)
    assert.equal(isSupportedFile("C:\\work\\data\\export.csv"), true)
  })

  it("rejects unlisted extensions", () => {
    const files = ["notes.txt", "page.mdx", "script.cmd.bak", "data.json5"]
    for (const file of files) {
      assert.equal(isSupportedFile(file), false, file)
    }
  })

  it("does not treat longer extensions as their prefixes", () => {
    const files = [
      "file.csprojx",
      "file.csproj.bak",
      "file.slnxx",
      "file.slnx.bak",
      "file.props.bak",
      "file.targets.bak",
      "file.config.bak",
      "file.csv.bak",
    ]
    for (const file of files) {
      assert.equal(isSupportedFile(file), false, file)
    }
  })

  it("rejects files without an extension", () => {
    assert.equal(isSupportedFile("README"), false)
    assert.equal(isSupportedFile("dir/Makefile"), false)
  })

  it("rejects a trailing dot", () => {
    assert.equal(isSupportedFile("file."), false)
  })
})
