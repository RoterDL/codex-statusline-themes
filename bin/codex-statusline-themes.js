#!/usr/bin/env node
// @ts-check
// CLI 入口：不带参数时启动 stdio MCP server。
import { createHandler } from "../src/protocol.js";
import { serveStdio } from "../src/stdio.js";

const args = process.argv.slice(2);

if (args.length === 0) {
  await serveStdio(createHandler());
} else {
  console.error(`codex-statusline-themes: unknown command: ${args.join(" ")}\nUsage: codex-statusline-themes`);
  process.exitCode = 2;
}
