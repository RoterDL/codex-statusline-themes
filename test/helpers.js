// @ts-check
// 测试辅助：通过消息处理函数读取 Theme，并从 UI Tree 里取出文本和颜色。
import { createHandler } from "../src/protocol.js";

/** @typedef {import("../types/statusline.js").UiTree} UiTree */

/** 一个字段齐全的 Snapshot，测试按需覆盖其中的字段 */
export function fullSnapshot() {
  return {
    account: {
      rate_limits: [
        {
          limit_id: "codex",
          limit_name: null,
          primary_limit: { used_percent: 12, window_minutes: 300, resets_at: 1_000 + 3_600 },
          secondary_limit: { used_percent: 30, window_minutes: 10080, resets_at: 1_000 + 86_400 },
        },
      ],
    },
    app: { cli_version: "0.172.0", display_mode: "standard" },
    config: { statusline_items: [] },
    thread: {
      id: "thread-1",
      name: null,
      agent: { state: "ready" },
      model: { display_name: "gpt-5.5", provider: "openai", reasoning_level: "high" },
      workspace: { cwd: "/home/someone/work/myproj" },
      usage: {
        context: { context_window_size: 200_000, used_tokens: 84_000, used_percentage: 42 },
        total: {
          total_input_tokens: 1000,
          cache_read_input_tokens: 0,
          cache_write_input_tokens: 0,
          other_input_tokens: 0,
          output_tokens: 500,
        },
      },
    },
  };
}

/**
 * 用一个处理函数连续读取同一个 Theme。
 * @param {string} themeId
 * @param {{ now?: () => number, themes?: readonly import("../src/themes/index.js").Theme[], git?: import("../src/git.js").GitProbe }} [options]
 */
export function reader(themeId, options = {}) {
  const handle = createHandler({ now: () => 1_000_000, ...options });
  let id = 0;
  /** @param {unknown} snapshot @returns {UiTree} */
  return (snapshot) => {
    const reply = /** @type {any} */ (
      handle({
        jsonrpc: "2.0",
        id: ++id,
        method: "resources/read",
        params: { uri: `ui://codex-statusline-themes/${themeId}`, _meta: { "com.openai/codex-statusline-state": snapshot } },
      })
    );
    if (!reply?.result) throw new Error(`resources/read failed: ${JSON.stringify(reply)}`);
    return JSON.parse(reply.result.contents[0].text);
  };
}

/**
 * 按顺序列出所有字符串叶子及其继承到的前景色。
 * @param {UiTree} tree
 * @returns {Array<{ text: string, color: string | null }>}
 */
export function leaves(tree) {
  /** @type {Array<{ text: string, color: string | null }>} */
  const out = [];
  /** @param {UiTree} node @param {string | null} color */
  const walk = (node, color) => {
    if (node === null) return;
    if (typeof node === "string") return void out.push({ text: node, color });
    const own = node.type === "text" ? node.props?.color : undefined;
    for (const child of node.children) walk(child, own ?? color);
  };
  walk(tree, null);
  return out;
}

/**
 * 粗略的纯文本：叶子直接拼接，row 的子节点之间按 gap 插入空格，不换行空格换成普通空格，去掉不可见的 U+2060。
 * 只用于断言内容；真正的排布由后续的渲染器负责。
 * @param {UiTree} tree
 * @returns {string}
 */
export function plainText(tree) {
  if (tree === null) return "";
  if (typeof tree === "string") return tree.replaceAll("\u00a0", " ").replaceAll("\u2060", "");
  const parts = tree.children.map(plainText);
  return parts.join(tree.type === "row" ? " ".repeat(tree.props.gap) : "");
}

/**
 * 找到包含指定文本的第一个叶子的颜色。
 * @param {UiTree} tree @param {string} text
 */
export function colorOf(tree, text) {
  const leaf = leaves(tree).find((l) => l.text.replaceAll("\u00a0", " ").replaceAll("\u2060", "").includes(text));
  if (!leaf) throw new Error(`no leaf contains ${JSON.stringify(text)}`);
  return leaf.color;
}
