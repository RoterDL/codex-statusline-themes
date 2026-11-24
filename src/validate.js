// @ts-check
// UI Tree 校验器：规则对齐 Codex 0.172.0 的 UiTree 解码（ui_tree.rs、ui_tree/decode.rs、LinkHref）。
// 和 Codex 的差异只朝更严格的方向：叶子里除 \n、\t 外的控制字符直接拒绝；props 不接受位置数组。
// 校验对象是 JSON.stringify 之后再解析回来的值，也就是 Codex 实际收到的内容。
import { Buffer } from "node:buffer";

const MAX_JSON_BYTES = 64 * 1024;
const MAX_TEXT_BYTES = 16 * 1024;
// 节点上限导出给逐字渐变做节点预算
export const MAX_NODES = 256;
const MAX_DEPTH = 16;
const MAX_HREF_BYTES = 8 * 1024;
const MAX_GAP = Number.MAX_SAFE_INTEGER;

const NAMED_COLORS = new Set([
  "primary", "surface", "accent",
  "black", "red", "green", "yellow", "blue", "magenta", "cyan", "white",
  "status-model", "status-path", "status-branch", "status-state", "status-usage",
  "status-limit", "status-metadata", "status-mode", "status-thread", "status-progress",
]);
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
// Unicode Cc：U+0000–U+001F 和 U+007F–U+009F
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;
const LEAF_CONTROL_EXCEPT_LF_TAB = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/;

/** 每种节点允许的字段，以及 props 是否必填 */
const NODE_KEYS = {
  text: { keys: ["type", "props", "children"], propsRequired: false },
  link: { keys: ["type", "props", "children"], propsRequired: true },
  row: { keys: ["type", "props", "children"], propsRequired: true },
  bold: { keys: ["type", "children"], propsRequired: false },
  italic: { keys: ["type", "children"], propsRequired: false },
  underline: { keys: ["type", "children"], propsRequired: false },
};

/**
 * @param {unknown} tree
 * @returns {{ ok: true, json: string } | { ok: false, error: string }}
 */
export function validateUiTree(tree) {
  let json;
  try {
    json = JSON.stringify(tree);
  } catch (err) {
    return { ok: false, error: `not serializable: ${String(err)}` };
  }
  if (typeof json !== "string") return { ok: false, error: "not serializable" };
  if (Buffer.byteLength(json, "utf8") > MAX_JSON_BYTES) return { ok: false, error: "JSON exceeds 64 KiB" };

  const error = checkTree(JSON.parse(json));
  return error === null ? { ok: true, json } : { ok: false, error };
}

/** @param {unknown} root @returns {string | null} */
function checkTree(root) {
  let nodes = 0;
  let textBytes = 0;
  /** @type {Array<[unknown, number, string]>} 节点、深度、路径 */
  const stack = [[root, 0, "$"]];
  while (stack.length > 0) {
    const [node, depth, path] = /** @type {[unknown, number, string]} */ (stack.pop());
    if (node === null) continue;
    nodes += 1;
    if (nodes > MAX_NODES) return "more than 256 non-null nodes";
    if (depth > MAX_DEPTH) return `${path}: deeper than 16`;

    if (typeof node === "string") {
      if (LEAF_CONTROL_EXCEPT_LF_TAB.test(node)) return `${path}: control character in leaf`;
      textBytes += Buffer.byteLength(node, "utf8");
      if (textBytes > MAX_TEXT_BYTES) return "leaf text exceeds 16 KiB";
      continue;
    }
    if (!isPlainObject(node)) return `${path}: node must be a string, null or element`;

    const type = node.type;
    if (typeof type !== "string" || !Object.hasOwn(NODE_KEYS, type)) return `${path}: unknown type`;
    const spec = NODE_KEYS[/** @type {keyof typeof NODE_KEYS} */ (type)];
    const extra = Object.keys(node).find((k) => !spec.keys.includes(k));
    if (extra !== undefined) return `${path}: unknown field ${extra}`;

    if ("props" in node || spec.propsRequired) {
      const propsError = checkProps(type, node.props);
      if (propsError !== null) return `${path}.props: ${propsError}`;
    }

    const children = node.children;
    if (!Array.isArray(children)) return `${path}: children must be an array`;
    for (let i = children.length - 1; i >= 0; i--) stack.push([children[i], depth + 1, `${path}.children[${i}]`]);
  }
  return null;
}

/** @param {string} type @param {unknown} props @returns {string | null} */
function checkProps(type, props) {
  if (!isPlainObject(props)) return "must be an object";
  /** @type {Record<string, (value: unknown) => boolean>} */
  const rules =
    type === "text"
      ? {
          color: (v) => v === null || isColor(v),
          weight: (v) => v === null || v === "normal" || v === "bold",
          italic: (v) => v === null || typeof v === "boolean",
          underline: (v) => v === null || typeof v === "boolean",
        }
      : type === "link"
        ? { href: isHref, title: (v) => v === null || typeof v === "string" }
        : {
            gap: (v) => Number.isInteger(v) && /** @type {number} */ (v) >= 0 && /** @type {number} */ (v) <= MAX_GAP,
            background: (v) => v === null || isColor(v),
            wrap: (v) => v === "nowrap" || v === "wrap",
          };
  const required = type === "link" ? ["href"] : type === "row" ? ["gap"] : [];
  for (const key of required) if (!(key in props)) return `missing ${key}`;
  for (const [key, value] of Object.entries(props)) {
    const rule = rules[key];
    if (!rule) return `unknown field ${key}`;
    if (!rule(value)) return `invalid ${key}`;
  }
  return null;
}

/** @param {unknown} value */
function isColor(value) {
  return typeof value === "string" && (NAMED_COLORS.has(value) || HEX_COLOR.test(value));
}

/** @param {unknown} value 绝对 http(s) URL，有 host，没有控制字符，UTF-8 不超过 8 KiB */
function isHref(value) {
  if (typeof value !== "string" || CONTROL.test(value)) return false;
  if (Buffer.byteLength(value, "utf8") > MAX_HREF_BYTES) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && url.hostname !== "";
  } catch {
    return false;
  }
}

/**
 * 普通对象：非 null、不是数组。protocol.js 和 snapshot.js 也用这个检查。
 * @param {unknown} value @returns {value is Record<string, unknown>}
 */
export function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
