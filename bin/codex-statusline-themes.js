#!/usr/bin/env node
// @ts-check
// CLI 入口：不带参数时启动 stdio MCP server；`preview` 子命令输出画廊。
import { createHandler } from "../src/protocol.js";
import { runPreview } from "../src/preview/index.js";
import { serveStdio } from "../src/stdio.js";

const args = process.argv.slice(2);

if (args.length === 0) {
  await serveStdio(createHandler());
} else if (args[0] === "preview") {
  const { code, output } = runPreview(args.slice(1), { columns: process.stdout.columns });
  (code === 0 ? process.stdout : process.stderr).write(output);
  process.exitCode = code;
} else {
  console.error(
    `codex-statusline-themes: unknown command: ${args.join(" ")}\n` +
      "Usage: codex-statusline-themes            start the stdio MCP server\n" +
      "       codex-statusline-themes preview    render the theme gallery (see preview --help)",
  );
  process.exitCode = 2;
}
