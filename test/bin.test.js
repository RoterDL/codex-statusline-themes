// @ts-check
// 安装后的 bin：npm pack 出本地 tarball，装到临时目录，按 bin 名称启动 stdio server。
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { validateUiTree } from "../src/validate.js";
import { fullSnapshot } from "./helpers.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const ZEN_URI = "ui://codex-statusline-themes/zen";

/** 打包并安装到临时目录，返回包含 bin 的 PATH */
function installPackedBin() {
  const dir = mkdtempSync(join(tmpdir(), "cst-bin-"));
  const npmOpts = { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] };
  const [packed] = JSON.parse(execFileSync("npm", ["pack", "--json", "--pack-destination", dir], npmOpts));
  const app = join(dir, "app");
  mkdirSync(app);
  writeFileSync(join(app, "package.json"), JSON.stringify({ name: "cst-smoke", private: true }));
  execFileSync("npm", ["install", "--no-audit", "--no-fund", "--ignore-scripts", join(dir, packed.filename)], {
    ...npmOpts,
    cwd: app,
  });
  return { dir, path: join(app, "node_modules", ".bin") + delimiter + process.env.PATH };
}

/**
 * 启动进程，逐行写入请求，收集全部响应行。
 * @param {string} path @param {string[]} lines
 * @returns {Promise<{ code: number, replies: any[] }>}
 */
function converse(path, lines) {
  return new Promise((resolve, reject) => {
    const child = spawn("codex-statusline-themes", [], { env: { ...process.env, PATH: path } });
    let out = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (/** @type {string} */ chunk) => (out += chunk));
    child.on("error", reject);
    child.on("close", (/** @type {number} */ code) => {
      const replies = out.split("\n").filter((l) => l !== "").map((l) => JSON.parse(l));
      resolve({ code, replies });
    });
    child.stdin.end(lines.join("\n") + "\n");
  });
}

test("按 bin 名称启动安装后的包：按换行分帧收发 initialize、tools/list、resources/read", { timeout: 120_000 }, async () => {
  const { dir, path } = installPackedBin();
  try {
    const { code, replies } = await converse(path, [
      JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }),
      JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
      "{not json",
      "[]",
      JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }),
      JSON.stringify({
        jsonrpc: "2.0",
        id: "r",
        method: "resources/read",
        params: { uri: ZEN_URI, _meta: { "com.openai/codex-statusline-state": fullSnapshot() } },
      }),
    ]);
    assert.equal(code, 0);
    assert.equal(replies.length, 5, "通知不产生响应，其余每条请求一行响应");
    const [init, parseError, invalid, tools, read] = replies;
    assert.equal(init.id, 1);
    assert.equal(init.result.serverInfo.name, "codex-statusline-themes");
    assert.deepEqual(parseError, { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
    assert.equal(invalid.error.code, -32600);
    assert.equal(tools.id, 2);
    assert.deepEqual(tools.result.tools.map((/** @type {any} */ t) => t.name), ["zen"]);
    assert.equal(read.id, "r");
    assert.equal(read.result.contents[0].uri, ZEN_URI);
    assert.ok(validateUiTree(JSON.parse(read.result.contents[0].text)).ok);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
