// @ts-check
// Segment 拼接：Segment 内部的单词用不换行空格连接，并挡住 Codex 在 Segment 中间的全部断行机会。
// Codex 按 UAX #14 断行，另有连字符规则（字母数字之间的 `-` 之后可断）。NBSP 只挡住它自己的位置，
// `-`、`/`、`…` 之后和 CJK 字符之间仍然可断，所以在这些位置插入 U+2060 WORD JOINER。
import { linebreaks } from "../render/linebreak.js";

/**
 * @typedef {import("../../types/statusline.js").Element} Element
 * @typedef {import("../../types/statusline.js").Color} Color
 */

export const NBSP = "\u00a0";
export const WORD_JOINER = "\u2060";

/**
 * 让一段文本在 Codex 里不会从中间断开：普通空格换成 NBSP，每个断行机会前插入 U+2060。
 * U+2060 是零宽字符，终端里不可见。
 * @param {string} text @returns {string}
 */
export function unbreakable(text) {
  const s = text.replaceAll(" ", NBSP);
  const breaks = new Set(linebreaks(s));
  let out = "";
  for (let i = 0; i < s.length; i++) {
    // 连字符规则覆盖 UAX #14，所以 `-` 之后一律插入
    if (i > 0 && (breaks.has(i) || s[i - 1] === "-")) out += WORD_JOINER;
    out += s[i];
  }
  return out;
}

/**
 * 用 NBSP 把单词连成一个 Segment 的行内节点；null 表示省略这个单词。
 * 字符串单词自动经过 unbreakable()；节点单词（例如 paint() 的结果）由调用方自己处理里面的文本。
 * @param {Array<Element | null>} words @returns {Element[]}
 */
export function joinWords(words) {
  /** @type {Element[]} */
  const out = [];
  for (const word of words) {
    if (word === null) continue;
    if (out.length > 0) out.push(NBSP);
    out.push(typeof word === "string" ? unbreakable(word) : word);
  }
  return out;
}

/**
 * 把一行里的 Segment 用两个 NBSP 连起来。配合 unbreakable() / joinWords()，整行是一个不可断开的 chunk，
 * 终端太窄时在行尾截断为 `…`，不会折到下一行。多行 Theme 用 "\n" 把这样的行连起来。
 * @param {Element[][]} segments @returns {Element[]}
 */
export function joinSegments(segments) {
  return segments.flatMap((parts, i) => (i === 0 ? parts : [NBSP + NBSP, ...parts]));
}

/** @param {Color} color @param {string} text @returns {Element} 单色文本节点 */
export function paint(color, text) {
  return { type: "text", props: { color }, children: [text] };
}
