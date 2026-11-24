// @ts-check
// 行内文本的准备与绘制，移植自 Codex 0.172.0 codex-rs/tui/src/ui_tree/render/text.rs，
// 叶子清洗移植自同版本 render.rs 的 sanitize_leaf。
// 和上游的对应关系：InlineText.push_leaf/finish、join_graphemes、break_offsets + chunks、
// PreparedText::layout、visit_chunks。上游的下标是 UTF-8 字节，这里统一用 UTF-16 下标。
import { Buffer } from "node:buffer";
import { linebreaks } from "./linebreak.js";
import { graphemes, textWidth, graphemeWidth } from "./width.js";

/**
 * 一段文字的样式：前景、背景、修饰符和链接。对象创建后不再修改。
 * @typedef {{
 *   fg: string | null,
 *   bg: string | null,
 *   bold: boolean,
 *   italic: boolean,
 *   underline: boolean,
 *   href: string | null,
 * }} Paint
 * @typedef {{ text: string, paint: Paint }} Run
 * @typedef {{ runs: Run[], width: number, trailingSpace: Paint | null }} Chunk
 * @typedef {{ hasAuthoredBreak: boolean, lines: Chunk[][] }} PreparedText
 * @typedef {{ kind: "text", chunks: Chunk[], width: number } | { kind: "gap", width: number, paint: Paint }} Fragment
 * @typedef {(y: number, fragment: Fragment) => void} Visit
 * @typedef {(offset: number, text: string, cells: number, paint: Paint) => void} Draw
 */

/** @type {Paint} */
export const DEFAULT_PAINT = Object.freeze({ fg: null, bg: null, bold: false, italic: false, underline: false, href: null });

const MAX_TEXT_BYTES = 16 * 1024;
// Rust char::is_control 即 Unicode Cc
const CONTROL_EXCEPT_LF_TAB = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/;
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;
// Rust char::is_alphanumeric：Alphabetic 或 Numeric（Nd/Nl/No）
const ALPHANUMERIC = /^[\p{Alphabetic}\p{N}]/u;

/**
 * 叶子清洗：超过 16 KiB 时保留不超过 16 KiB 的 UTF-8 前缀；含 \n、\t 以外的控制字符时，
 * 按 VT 解析去掉整段转义序列和控制字符（上游用 vtparse 0.6.2，这里移植它的状态机要点）。
 * @param {string} raw
 */
export function sanitizeLeaf(raw) {
  if (Buffer.byteLength(raw, "utf8") > MAX_TEXT_BYTES) raw = utf8Prefix(raw, MAX_TEXT_BYTES);
  if (!CONTROL_EXCEPT_LF_TAB.test(raw)) return raw;
  return stripTerminalCommands(raw);
}

/** @param {string} text @param {number} maxBytes */
function utf8Prefix(text, maxBytes) {
  let bytes = 0;
  let end = 0;
  for (const ch of text) {
    const cp = /** @type {number} */ (ch.codePointAt(0));
    const size = cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
    if (bytes + size > maxBytes) break;
    bytes += size;
    end += ch.length;
  }
  return text.slice(0, end);
}

/**
 * vtparse 的简化状态机：只输出 Ground 状态下的可打印字符，以及被“执行”的 \n、\t。
 * UTF-8 编码的 C1 控制字符（U+0080–U+009F）和 vtparse 一样按 C1 处理。
 * @param {string} raw
 */
function stripTerminalCommands(raw) {
  /** @type {"ground" | "escape" | "escInter" | "csi" | "osc" | "string"} */
  let state = "ground";
  let out = "";
  for (const ch of raw) {
    const cp = /** @type {number} */ (ch.codePointAt(0));
    // 任何状态下都生效的转移
    if (cp === 0x18 || cp === 0x1a) {
      state = "ground";
      continue;
    }
    if (cp === 0x1b) {
      state = "escape";
      continue;
    }
    if (cp >= 0x80 && cp <= 0x9f) {
      state = cp === 0x9b ? "csi" : cp === 0x9d ? "osc" : [0x90, 0x98, 0x9e, 0x9f].includes(cp) ? "string" : "ground";
      continue;
    }
    const c0 = cp < 0x20;
    // \n、\t 在 Ground、Escape、CSI 等状态下被“执行”，清洗时保留
    const executes = state !== "osc" && state !== "string";
    if (c0) {
      if (cp === 0x07 && state === "osc") state = "ground";
      else if (executes && (cp === 0x0a || cp === 0x09)) out += ch;
      continue;
    }
    if (cp === 0x7f) continue;
    switch (state) {
      case "ground":
        out += ch;
        break;
      case "escape":
        if (cp >= 0x20 && cp <= 0x2f) state = "escInter";
        else if (ch === "[") state = "csi";
        else if (ch === "]") state = "osc";
        else if (ch === "P" || ch === "X" || ch === "^" || ch === "_") state = "string";
        else if (cp >= 0x30 && cp <= 0x7e) state = "ground";
        break;
      case "escInter":
        if (cp >= 0x30 && cp <= 0x7e) state = "ground";
        break;
      case "csi":
        if (cp >= 0x40 && cp <= 0x7e) state = "ground";
        break;
      default:
        // OSC、DCS/SOS/PM/APC 的内容一律丢弃，直到 BEL 或 ST
        break;
    }
  }
  return out;
}

/** 收集一段连续的行内文本，对应上游 InlineText */
export class InlineText {
  constructor() {
    /** @type {Chunk[][]} */
    this.lines = [];
    /** @type {Run[]} */
    this.line = [];
    /** @type {Paint | null} 待输出的折叠空白，取第一个空白字符的样式 */
    this.space = null;
  }

  /** @param {string} raw @param {Paint} paint */
  pushLeaf(raw, paint) {
    const text = sanitizeLeaf(raw);
    let start = 0;
    // 只按 ' '、'\t'、'\n' 切分；不换行空格、全角空格等留在单词里
    for (let end = 0; end <= text.length; end++) {
      const ch = end < text.length ? text[end] : "";
      if (ch !== "" && ch !== " " && ch !== "\t" && ch !== "\n") continue;
      if (start < end) {
        if (this.space !== null) {
          this.line.push({ text: " ", paint: this.space });
          this.space = null;
        }
        this.line.push({ text: text.slice(start, end), paint });
      }
      if (ch === "\n") {
        this.lines.push(chunks(this.line));
        this.line = [];
        this.space = null;
      } else if (ch !== "" && this.line.length > 0) {
        this.space ??= paint;
      }
      start = end + 1;
    }
  }

  /** 结束收集并重置自身（对应上游 std::mem::take 后 finish） @returns {PreparedText} */
  take() {
    const text = { hasAuthoredBreak: this.lines.length > 0, lines: this.lines };
    if (this.line.length > 0) text.lines.push(chunks(this.line));
    this.lines = [];
    this.line = [];
    this.space = null;
    return text;
  }
}

/**
 * 跨叶子的字素簇合并成一个 run：样式取第一段，只有各段链接相同才保留链接。
 * @param {Run[]} runs
 * @returns {Run[]}
 */
function joinGraphemes(runs) {
  if (runs.length <= 1) return runs;
  const starts = [];
  let total = 0;
  for (const run of runs) {
    starts.push(total);
    total += run.text.length;
  }
  const all = graphemes(runs.map((r) => r.text).join(""));
  const boundaries = new Set(all.map(([i]) => i));
  if (starts.every((s) => boundaries.has(s))) return runs;

  /** @type {Run[]} */
  const out = [];
  let ri = 0;
  /** @type {number | null} 当前正在累积的原 run 下标 */
  let open = null;
  for (const [s, g] of all) {
    while (starts[ri + 1] !== undefined && /** @type {number} */ (starts[ri + 1]) <= s) ri += 1;
    const run = /** @type {Run} */ (runs[ri]);
    const runEnd = /** @type {number} */ (starts[ri]) + run.text.length;
    if (s + g.length <= runEnd) {
      if (open === ri) /** @type {Run} */ (out[out.length - 1]).text += g;
      else out.push({ text: g, paint: run.paint });
      open = ri;
      continue;
    }
    // 跨越接缝的字素簇单独成为一个 run
    let href = run.paint.href;
    for (let j = ri + 1; j < runs.length && /** @type {number} */ (starts[j]) < s + g.length; j++) {
      if (href !== /** @type {Run} */ (runs[j]).paint.href) href = null;
    }
    out.push({ text: g, paint: href === run.paint.href ? run.paint : { ...run.paint, href } });
    open = null;
  }
  return out;
}

/**
 * 把一行 run 切成不可再分的 chunk。断点规则：
 * - `-` 之后：仅当 `-` 前是字母数字、且下一个字素以字母数字开头时可断（textwrap 的连字符规则，覆盖 UAX #14）；
 * - U+00AD 之后：不断；
 * - 其他位置：按 UAX #14。
 * @param {Run[]} input
 * @returns {Chunk[]}
 */
function chunks(input) {
  const runs = joinGraphemes(input);
  const full = runs.map((r) => r.text).join("");
  const breaks = linebreaks(full).filter((i) => i < full.length);
  let bi = 0;
  /** @type {Chunk[]} */
  const out = [];
  let chunk = newChunk();
  let offset = 0;
  /** @type {string | null} */
  let previous = null;
  let wordHyphen = false;
  for (const run of runs) {
    let start = 0;
    for (const [i, g] of graphemes(run.text)) {
      const position = offset + i;
      while (bi < breaks.length && /** @type {number} */ (breaks[bi]) < position) bi += 1;
      const canBreak =
        previous === "-" ? wordHyphen && ALPHANUMERIC.test(g) : previous === "\u00ad" ? false : breaks[bi] === position;
      if (canBreak) {
        pushRun(chunk, run, start, i);
        const last = chunk.runs[chunk.runs.length - 1];
        if (last !== undefined && last.text === " ") {
          chunk.runs.pop();
          chunk.trailingSpace = last.paint;
          chunk.width -= 1;
        }
        if (chunk.runs.length > 0) {
          out.push(chunk);
          chunk = newChunk();
        }
        start = i;
      }
      for (const ch of g) {
        wordHyphen = ch === "-" && previous !== null && ALPHANUMERIC.test(previous);
        previous = ch;
      }
    }
    pushRun(chunk, run, start, run.text.length);
    offset += run.text.length;
  }
  if (chunk.runs.length > 0) out.push(chunk);
  return out;
}

/** @returns {Chunk} */
function newChunk() {
  return { runs: [], width: 0, trailingSpace: null };
}

/** @param {Chunk} chunk @param {Run} run @param {number} start @param {number} end */
function pushRun(chunk, run, start, end) {
  if (start >= end) return;
  const text = run.text.slice(start, end);
  chunk.width += textWidth(text);
  chunk.runs.push({ text, paint: run.paint });
}

/**
 * 按宽度贪心填充每一行作者文本，对应上游 PreparedText::layout。
 * 超宽的单个 chunk 留在本行，之后由视口截断。
 * @param {PreparedText} text @param {number} width @param {number} limit @param {Visit} visit
 * @returns {number} 产生的行数
 */
export function layoutText(text, width, limit, visit) {
  let y = 0;
  for (const line of text.lines) {
    let start = 0;
    let used = 0;
    let space = 0;
    for (let i = 0; i < line.length; i++) {
      const chunk = /** @type {Chunk} */ (line[i]);
      if (i > start && used + space + chunk.width > width) {
        visit(y, { kind: "text", chunks: line.slice(start, i), width: used });
        y += 1;
        if (y === limit) return y;
        start = i;
        used = 0;
        space = 0;
      }
      used += space + chunk.width;
      space = chunk.trailingSpace !== null ? 1 : 0;
    }
    visit(y, { kind: "text", chunks: line.slice(start), width: used });
    y += 1;
    if (y === limit) break;
  }
  return y;
}

/**
 * 逐字素绘制 chunk，直到 limit 列；chunk 之间的空格用空格自己的样式，最后一个 chunk 的尾随空格不画。
 * @param {Chunk[]} list @param {number} limit @param {Draw} draw
 * @returns {number} 绘制的列数
 */
export function visitChunks(list, limit, draw) {
  let used = 0;
  for (let index = 0; index < list.length; index++) {
    const chunk = /** @type {Chunk} */ (list[index]);
    for (const run of chunk.runs) {
      let length = 0;
      let cells = 0;
      for (const [, g] of graphemes(run.text)) {
        const w = graphemeWidth(g);
        if (used + cells + w > limit) break;
        cells += w;
        length += g.length;
      }
      if (length > 0 && (used < limit || length === run.text.length)) draw(used, run.text.slice(0, length), cells, run.paint);
      used += cells;
      if (length < run.text.length) return used;
    }
    if (index + 1 < list.length && chunk.trailingSpace !== null) {
      if (used === limit) return used;
      draw(used, " ", 1, chunk.trailingSpace);
      used += 1;
    }
  }
  return used;
}

/**
 * ratatui 绘制时可见的部分：去掉含控制字符的字素和零宽字素（Buffer::set_stringn 的过滤规则）。
 * @param {string} text
 */
export function visibleText(text) {
  let out = "";
  for (const [, g] of graphemes(text)) if (!CONTROL.test(g) && graphemeWidth(g) > 0) out += g;
  return out;
}
