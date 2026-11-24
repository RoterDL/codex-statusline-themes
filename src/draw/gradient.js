// @ts-check
// 渐变：hex 颜色插值和逐字着色。
import { WORD_JOINER } from "./segment.js";

/**
 * @typedef {import("../../types/statusline.js").Element} Element
 * @typedef {import("../../types/statusline.js").Color} Color
 */

/** @param {string} hex `#RRGGBB` @returns {[number, number, number]} */
function rgb(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * 两个 hex 颜色之间的线性插值。
 * @param {string} a `#RRGGBB` @param {string} b `#RRGGBB` @param {number} t 0 为 a，1 为 b，超出时取边界
 * @returns {Color} 大写的 `#RRGGBB`
 */
function mixHex(a, b, t) {
  const k = Math.min(Math.max(t, 0), 1);
  const [ar, ag, ab] = rgb(a);
  const [br, bg, bb] = rgb(b);
  const channel = (/** @type {number} */ x, /** @type {number} */ y) =>
    Math.round(x + (y - x) * k).toString(16).padStart(2, "0");
  return /** @type {Color} */ (`#${channel(ar, br)}${channel(ag, bg)}${channel(ab, bb)}`.toUpperCase());
}

/**
 * 多段渐变上某一点的颜色：stops 等距分布在 0–1 上，相邻两段之间线性插值。
 * @param {readonly string[]} stops 至少 1 个 `#RRGGBB` @param {number} t 0–1，超出时取边界
 * @returns {Color}
 */
export function gradientAt(stops, t) {
  const last = stops.length - 1;
  const pos = Math.min(Math.max(t, 0), 1) * last;
  const i = Math.min(Math.floor(pos), Math.max(last - 1, 0));
  return mixHex(/** @type {string} */ (stops[i]), /** @type {string} */ (stops[Math.min(i + 1, last)]), pos - i);
}

/**
 * 逐字着色：每个字符一个单色 text 节点，相邻的同色字符合并成一个节点。
 * U+2060 是零宽字符，和它后面的字符放在同一个节点里。
 * 节点预算：每个单色节点占 2 个节点（text 元素和字符串）。超出 maxNodes 时，
 * 把相邻字符均匀分组，每组用组内第一个字符的颜色，渐变变粗但仍然保留。
 * @param {string} text 通常已经过 unbreakable()
 * @param {(i: number, n: number) => Color} colorAt 第 i 个字符（共 n 个）的颜色
 * @param {number} [maxNodes] 结果最多占用的节点数，默认不限；至少输出 1 个单色节点
 * @returns {Element[]}
 */
export function gradientText(text, colorAt, maxNodes = Infinity) {
  /** @type {string[]} */
  const units = [];
  let pending = "";
  for (const ch of text) {
    if (ch === WORD_JOINER) pending += ch;
    else {
      units.push(pending + ch);
      pending = "";
    }
  }
  if (pending !== "") units.push(pending);

  const n = units.length;
  const groups = Math.max(1, Math.min(n, Math.floor(maxNodes / 2)));
  /** @type {Array<{ color: Color, text: string }>} */
  const runs = [];
  for (let g = 0; g < groups; g++) {
    const start = Math.floor((g * n) / groups);
    const color = colorAt(start, n);
    const chunk = units.slice(start, Math.floor(((g + 1) * n) / groups)).join("");
    const last = runs[runs.length - 1];
    if (last && last.color === color) last.text += chunk;
    else runs.push({ color, text: chunk });
  }
  return runs.map((run) => ({ type: "text", props: { color: run.color }, children: [run.text] }));
}

/**
 * UI Tree 的非 null 节点数，计法和校验器一致：元素和字符串各算 1 个。
 * @param {Element | null} tree @returns {number}
 */
export function countNodes(tree) {
  if (tree === null) return 0;
  if (typeof tree === "string") return 1;
  return tree.children.reduce((sum, child) => sum + countNodes(child), 1);
}
