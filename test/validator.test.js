// @ts-check
// UI Tree 校验器契约：每个正反例都写明预期结果，规则对齐 Codex 0.172.0 的解码代码。
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateUiTree } from "../src/validate.js";

const MAX_GAP = 2 ** 53 - 1;

/** @param {number} n @param {(i: number) => unknown} f */
const times = (n, f) => Array.from({ length: n }, (_, i) => f(i));

/** @param {unknown} child */
const row = (child, gap = 1) => ({ type: "row", props: { gap }, children: [child] });
/** @param {string} href */
const link = (href) => ({ type: "link", props: { href }, children: ["x"] });
/** @param {number} bytes 生成指定 UTF-8 字节数的 https 地址 */
const httpsOfBytes = (bytes) => {
  const base = "https://example.com/";
  return base + "a".repeat(bytes - base.length);
};
/** @param {number} depth 让叶子位于指定深度（根为 0） */
const nested = (depth) => {
  /** @type {unknown} */
  let node = "leaf";
  for (let i = 0; i < depth; i++) node = { type: "bold", children: [node] };
  return node;
};

/** @type {Array<[string, unknown, boolean]>} 说明、UI Tree、预期是否合法 */
const CASES = [
  ["null 根节点", null, true],
  ["null 子节点", { type: "text", children: [null, "a", null] }, true],
  ["字符串根节点", "hello", true],
  ["undefined 根节点", undefined, false],
  ["数字根节点", 42, false],

  ["gap = 2^53−1", { type: "row", props: { gap: MAX_GAP }, children: [] }, true],
  ["gap = 2^53", { type: "row", props: { gap: 2 ** 53 }, children: [] }, false],
  ["gap = 0", row("a", 0), true],
  ["gap = -1", row("a", -1), false],
  ["gap = 1.5", row("a", 1.5), false],
  ["gap 是字符串", row("a", /** @type {any} */ ("1")), false],
  ["row 缺少 gap", { type: "row", props: {}, children: [] }, false],
  ["row 缺少 props", { type: "row", children: [] }, false],
  ["row wrap = wrap", { type: "row", props: { gap: 0, wrap: "wrap" }, children: [] }, true],
  ["row wrap = null", { type: "row", props: { gap: 0, wrap: null }, children: [] }, false],
  ["row background = null", { type: "row", props: { gap: 0, background: null }, children: [] }, true],
  ["row props 有未知字段", { type: "row", props: { gap: 0, pad: 1 }, children: [] }, false],
  ["row props 是位置数组（Codex 宽容，我们更严格）", { type: "row", props: [1], children: [] }, false],

  ["8 KiB 的 https 地址", link(httpsOfBytes(8192)), true],
  ["8 KiB + 1 字节的 https 地址", link(httpsOfBytes(8193)), false],
  ["9 KiB 的 https 地址", link(httpsOfBytes(9216)), false],
  ["href 含 ESC 控制字符", link("https://example.com/\u001b"), false],
  ["href 含 DEL 控制字符", link("https://example.com/\u007f"), false],
  ["相对路径 href", link("relative/path"), false],
  ["file: href", link("file:///tmp/example"), false],
  ["http href", link("http://example.com/a?b=c"), true],
  ["没有 host 的 href", link("https://"), false],
  ["link 缺少 href", { type: "link", props: {}, children: [] }, false],
  ["link title = null", { type: "link", props: { href: "https://e.com", title: null }, children: [] }, true],
  ["link title 是数字", { type: "link", props: { href: "https://e.com", title: 1 }, children: [] }, false],

  ["叶子含 \\n 和 \\t", { type: "text", children: ["a\nb\tc"] }, true],
  ["叶子含 ESC", { type: "text", children: ["a\u001b[31mb"] }, false],
  ["叶子含 \\r", "a\rb", false],
  ["叶子含 C1 控制字符 U+0085", "a\u0085b", false],
  ["叶子含 NUL", "a\u0000b", false],
  ["叶子含不换行空格", "5h 12%", true],

  ["中文叶子合计 16383 字节 + 1 字节（= 16 KiB）", { type: "text", children: ["界".repeat(5461), "x"] }, true],
  ["中文叶子合计 16383 字节 + 2 字节（> 16 KiB，JS length 只有 5463）", { type: "text", children: ["界".repeat(5461), "xx"] }, false],

  ["256 个非 null 节点", { type: "text", children: times(255, () => "") }, true],
  ["257 个非 null 节点", { type: "text", children: times(256, () => "") }, false],
  ["257 个 null 子节点不计数", { type: "text", children: times(257, () => null) }, true],
  ["叶子位于深度 16", nested(16), true],
  ["叶子位于深度 17", nested(17), false],
  ["JSON 超过 64 KiB（各项单独合法）", { type: "text", children: times(9, () => link(httpsOfBytes(8000))) }, false],

  ["未知节点类型", { type: "span", children: [] }, false],
  ["type 不是字符串", { type: 1, children: [] }, false],
  ["缺少 children", { type: "bold" }, false],
  ["嵌套数组子节点", { type: "bold", children: [["a"]] }, false],
  ["children 不是数组", { type: "bold", children: "a" }, false],
  ["italic 带 props", { type: "italic", props: {}, children: [] }, false],
  ["节点有未知字段", { type: "bold", children: [], extra: 1 }, false],
  ["text 省略 props", { type: "text", children: [] }, true],
  ["text props = null", { type: "text", props: null, children: [] }, false],
  ["text props 全为 null", { type: "text", props: { color: null, weight: null, italic: null, underline: null }, children: [] }, true],
  ["text props 有未知字段", { type: "text", props: { size: 1 }, children: [] }, false],
  ["weight = semibold", { type: "text", props: { weight: "semibold" }, children: [] }, false],
  ["underline = dotted", { type: "text", props: { underline: "dotted" }, children: [] }, false],
  ["italic = true", { type: "text", props: { italic: true }, children: [] }, true],

  ["颜色 #AB12f0（大小写混合）", { type: "text", props: { color: "#AB12f0" }, children: [] }, true],
  ["颜色 #123", { type: "text", props: { color: "#123" }, children: [] }, false],
  ["颜色 #abcdef00", { type: "text", props: { color: "#abcdef00" }, children: [] }, false],
  ["颜色 #+12345", { type: "text", props: { color: "#+12345" }, children: [] }, false],
  ["颜色 teal", { type: "text", props: { color: "teal" }, children: [] }, false],
  ["颜色 RED（大写）", { type: "text", props: { color: "RED" }, children: [] }, false],
  ["颜色是对象", { type: "text", props: { color: { r: 1 } }, children: [] }, false],
  ["语义色 status-usage", { type: "text", props: { color: "status-usage" }, children: [] }, true],
  ["主题色 accent", { type: "row", props: { gap: 0, background: "accent" }, children: [] }, true],
  ["ANSI 色 white", { type: "text", props: { color: "white" }, children: [] }, true],
];

for (const [name, tree, expected] of CASES) {
  test(`校验器：${name} → ${expected ? "合法" : "非法"}`, () => {
    const result = validateUiTree(tree);
    assert.equal(result.ok, expected, result.ok ? "预期非法却通过" : result.error);
  });
}

test("校验通过时返回可直接作为资源 text 的 JSON", () => {
  const tree = { type: "text", props: { color: "status-model" }, children: ["gpt", null] };
  const result = validateUiTree(tree);
  if (!result.ok) return assert.fail(result.error);
  assert.deepEqual(JSON.parse(result.json), tree);
});
