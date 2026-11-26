// @ts-check
// 安装后的 bin：npm pack 出本地 tarball，装到临时目录，按 bin 名称启动 stdio server 和 preview。
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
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
  // `npm publish --dry-run` 触发 prepublishOnly 时会传下 npm_config_dry_run，子 npm 就不会真的打包和安装，所以去掉它
  const env = { ...process.env };
  delete env.npm_config_dry_run;
  const npmOpts = { cwd: ROOT, encoding: "utf8", env, stdio: ["ignore", "pipe", "pipe"] };
  const [packed] = JSON.parse(execFileSync("npm", ["pack", "--json", "--pack-destination", dir], npmOpts));
  const app = join(dir, "app");
  mkdirSync(app);
  writeFileSync(join(app, "package.json"), JSON.stringify({ name: "cst-smoke", private: true }));
  execFileSync("npm", ["install", "--no-audit", "--no-fund", "--ignore-scripts", join(dir, packed.filename)], {
    ...npmOpts,
    cwd: app,
  });
  const files = packed.files.map((/** @type {{ path: string }} */ f) => f.path);
  return { dir, files, path: join(app, "node_modules", ".bin") + delimiter + process.env.PATH };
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

/** @type {{ dir: string, files: string[], path: string }} */
let installed;
before(() => (installed = installPackedBin()), { timeout: 120_000 });
after(() => rmSync(installed.dir, { recursive: true, force: true }));

test("tarball 只包含运行需要的文件、两份 README 和 LICENSE，不包含 test/、.scratch/ 等开发文件", () => {
  const topLevel = [...new Set(installed.files.map((p) => p.split("/")[0]))].sort();
  assert.deepEqual(topLevel, ["LICENSE", "README.md", "README.zh-CN.md", "bin", "package.json", "src"]);
  assert.ok(installed.files.includes("bin/codex-statusline-themes.js"));
  assert.ok(installed.files.every((p) => !p.endsWith(".test.js")), "测试文件不应被打包");
});

test("按 bin 名称启动安装后的包：按换行分帧收发 initialize、tools/list、resources/read", async () => {
  const { code, replies } = await converse(installed.path, [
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
  assert.deepEqual(tools.result.tools.map((/** @type {any} */ t) => t.name), ["capsule", "zen", "aurora", "mission", "vitals", "quest"]);
  assert.equal(read.id, "r");
  assert.equal(read.result.contents[0].uri, ZEN_URI);
  assert.ok(validateUiTree(JSON.parse(read.result.contents[0].text)).ok);
});

test("按 bin 名称运行安装后的 preview，输出画廊", () => {
  const output = execFileSync("codex-statusline-themes", ["preview", "--no-color", "--width", "100"], {
    encoding: "utf8",
    env: { ...process.env, PATH: installed.path },
  });
  assert.match(output, /^── Zen \(zen\) · Idle \(idle\) ──\n {2}●\sgpt-5\.5/m);
  assert.ok(!output.includes("\x1b["));
});

test("未知子命令退出码为 2，并提示 preview 用法", () => {
  const run = spawnSync("codex-statusline-themes", ["bogus"], { encoding: "utf8", env: { ...process.env, PATH: installed.path } });
  assert.equal(run.status, 2);
  assert.match(run.stderr, /preview/);
});
