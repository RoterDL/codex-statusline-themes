// @ts-check
// 字素簇的显示宽度，移植自 Codex 0.172.0 使用的 ratatui-core 0.1.2 `CellWidth for str`
// （src/buffer/cell_width.rs）和 unicode-width 0.2.1 的 `UnicodeWidthStr::width`。
// 规则：单字节字素算 1；否则按 unicode-width 计算，再给每个 U+FF9E/U+FF9F 加 1（ratatui 的终端兼容修正）。
// unicode-width 的字符串级规则只移植了 emoji 相关部分（VS16/VS15 表现序列、ZWJ 序列、肤色修饰符）；
// 文字连字（阿拉伯 lam-alef、高棉 coeng 等）没有移植，这些字符在 Theme 里不会出现。
import { EMOJI_PRESENTATION_SEQ, TEXT_PRESENTATION_SEQ, WIDTH_RANGES } from "./width-table.js";

const VS15 = 0xfe0e;
const VS16 = 0xfe0f;
const ZWJ = 0x200d;

/** @param {number[][]} table @param {number} cp */
function findRange(table, cp) {
  let lo = 0;
  let hi = table.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const r = /** @type {number[]} */ (table[mid]);
    if (cp < /** @type {number} */ (r[0])) hi = mid - 1;
    else if (cp > /** @type {number} */ (r[1])) lo = mid + 1;
    else return r;
  }
  return undefined;
}

/** 单个码点的基础宽度（0/1/2/3），即 unicode-width 的 lookup_width @param {number} cp */
function charWidth(cp) {
  const r = findRange(WIDTH_RANGES, cp);
  return r ? /** @type {number} */ (r[2]) : 1;
}

const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" });

/**
 * 把字符串切成扩展字素簇，返回 [起点（UTF-16 下标）, 字素] 列表。
 * @param {string} text
 * @returns {Array<[number, string]>}
 */
export function graphemes(text) {
  /** @type {Array<[number, string]>} */
  const out = [];
  for (const { index, segment } of segmenter.segment(text)) out.push([index, segment]);
  return out;
}

/**
 * 一个字素簇占的终端列数。
 * @param {string} grapheme
 */
export function graphemeWidth(grapheme) {
  if (grapheme.length === 1 && grapheme.charCodeAt(0) < 0x80) return 1;
  const cps = Array.from(grapheme, (ch) => /** @type {number} */ (ch.codePointAt(0)));
  let marks = 0;
  for (const cp of cps) if (cp === 0xff9e || cp === 0xff9f) marks += 1;
  const first = /** @type {number} */ (cps[0]);
  // emoji ZWJ 序列整体算 2 列
  if (cps.includes(ZWJ) && (charWidth(first) === 2 || cps[1] === VS16)) return 2 + marks;
  let width = 0;
  for (let i = 0; i < cps.length; i++) {
    const cp = /** @type {number} */ (cps[i]);
    const next = cps[i + 1];
    let w = charWidth(cp);
    if (next === VS16 && findRange(EMOJI_PRESENTATION_SEQ, cp)) w = 2;
    else if (next === VS15 && findRange(TEXT_PRESENTATION_SEQ, cp)) w = 1;
    // 肤色修饰符并入前面的 emoji
    else if (i > 0 && cp >= 0x1f3fb && cp <= 0x1f3ff) w = 0;
    width += w;
  }
  return width + marks;
}

/**
 * 字符串的列宽：逐个字素簇求和（对应 Codex line_truncation.rs 的 span_width）。
 * @param {string} text
 */
export function textWidth(text) {
  let width = 0;
  for (const [, g] of graphemes(text)) width += graphemeWidth(g);
  return width;
}
