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
