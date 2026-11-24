// @ts-check
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHandler } from "../src/protocol.js";

const ZEN_URI = "ui://codex-statusline-themes/zen";

/** @param {string} method @param {unknown} [params] */
function call(method, params) {
  const handle = createHandler({ now: () => 0 });
  return handle({ jsonrpc: "2.0", id: 1, method, params });
}

test("initialize 返回协议版本、能力和 serverInfo", () => {
  assert.deepEqual(call("initialize", { protocolVersion: "2025-06-18" }), {
    jsonrpc: "2.0",
    id: 1,
    result: {
      protocolVersion: "2025-06-18",
      capabilities: { tools: {}, resources: {} },
      serverInfo: { name: "codex-statusline-themes", version: "0.1.0" },
    },
  });
});

test("ping 返回空对象", () => {
  assert.deepEqual(call("ping"), { jsonrpc: "2.0", id: 1, result: {} });
});

test("通知（没有 id）不产生响应", () => {
  const handle = createHandler();
  assert.equal(handle({ jsonrpc: "2.0", method: "notifications/initialized" }), null);
});

test("未知方法返回 -32601", () => {
  assert.equal(call("nope/nope")?.error?.code, -32601);
});

test("结构不合法的请求返回 -32600，id 为 null", () => {
  const handle = createHandler();
  for (const bad of [[], 42, "x", null, { id: 3 }, { id: 3, method: 7 }, { id: {}, method: "ping" }]) {
    const reply = handle(bad);
    assert.equal(reply?.error?.code, -32600, JSON.stringify(bad));
    assert.equal(reply?.id, null);
  }
});

/** 已注册的 Theme：[tool 名, 选择器标签] */
const TOOLS = [
  ["capsule", "Capsule"],
  ["zen", "Zen"],
  ["aurora", "Aurora"],
  ["mission", "Mission Control"],
  ["vitals", "Vitals"],
  ["quest", "Quest"],
];

test("tools/list 返回全部 Theme，每个入口唯一，带 title", () => {
  const tools = /** @type {any} */ (call("tools/list"))?.result.tools;
  assert.deepEqual(
    tools.map((/** @type {any} */ t) => [t.name, t.title]),
    TOOLS,
  );
  for (const tool of tools) {
    assert.equal(typeof tool.description, "string");
    assert.deepEqual(tool.inputSchema, { type: "object", properties: {} });
    assert.deepEqual(tool._meta["openai/ui"].entrypoints, [
      { type: "statusline", resourceUri: `ui://codex-statusline-themes/${tool.name}` },
    ]);
  }
});

test("resources/list 返回每个 Theme 的资源，mimeType 是 application/json", () => {
  const resources = /** @type {any} */ (call("resources/list"))?.result.resources;
  assert.deepEqual(
    resources.map((/** @type {any} */ r) => [r.uri, r.mimeType]),
    TOOLS.map(([id]) => [`ui://codex-statusline-themes/${id}`, "application/json"]),
  );
});

test("resources/templates/list 返回空列表", () => {
  assert.deepEqual(call("resources/templates/list")?.result, { resourceTemplates: [] });
});

test("tools/call 返回说明 URI 的文本；未知 tool 返回 -32602", () => {
  const result = /** @type {any} */ (call("tools/call", { name: "zen", arguments: {} }))?.result;
  assert.equal(result.content[0].type, "text");
  assert.match(result.content[0].text, /ui:\/\/codex-statusline-themes\/zen/);
  assert.equal(call("tools/call", { name: "nope" })?.error?.code, -32602);
  assert.equal(call("tools/call")?.error?.code, -32602);
});

test("resources/read 对未知 URI 或非法参数返回 -32602", () => {
  assert.equal(call("resources/read", { uri: "ui://codex-statusline-themes/nope" })?.error?.code, -32602);
  assert.equal(call("resources/read", { uri: 5 })?.error?.code, -32602);
  assert.equal(call("resources/read", "zen")?.error?.code, -32602);
});

test("resources/read 返回唯一一个 JSON text 资源，uri 等于请求的 URI", () => {
  const result = /** @type {any} */ (call("resources/read", { uri: ZEN_URI }))?.result;
  assert.equal(result.contents.length, 1);
  const [content] = result.contents;
  assert.equal(content.uri, ZEN_URI);
  assert.equal(content.mimeType, "application/json");
  assert.equal(typeof content.text, "string");
  JSON.parse(content.text);
});
