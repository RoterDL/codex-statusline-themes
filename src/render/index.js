// @ts-check
// 渲染器（渲染 seam）：输入 UI Tree 和选项，输出终端文本。preview 画廊和 golden 测试都经过这里。
// 布局忠实移植自 Codex 0.172.0（openai/codex tag rust-v0.172.0）：
//   codex-rs/tui/src/ui_tree/render/prepare.rs → prepare()、textNode()、rowNode()
//   codex-rs/tui/src/ui_tree/render.rs         → layout()、layoutNode()、layoutBand()
//   codex-rs/tui/src/ui_tree/render/text.rs    → ./text.js
// Codex 升级后，逐个函数和上游比对。颜色只是近似，见 ./color.js。
import { styleRun } from "./color.js";
import { DEFAULT_PAINT, InlineText, layoutText, visibleText, visitChunks } from "./text.js";

/**
 * @typedef {import("../../types/statusline.js").UiTree} UiTree
 * @typedef {import("../../types/statusline.js").Element} Element
 * @typedef {import("./text.js").Paint} Paint
 * @typedef {import("./text.js").PreparedText} PreparedText
 * @typedef {import("./text.js").Fragment} Fragment
 * @typedef {import("./text.js").Visit} Visit
 * @typedef {import("./text.js").Draw} Draw
 * @typedef {import("./color.js").ColorLevel} ColorLevel
 * @typedef {{ minimum: number, preferred: number }} Widths
 * @typedef {(
 *   | { kind: "text", text: PreparedText, widths: Widths }
 *   | { kind: "row", children: PreparedNode[], gap: number, wrap: "nowrap" | "wrap", paint: Paint, widths: Widths }
 * )} PreparedNode
 * @typedef {{
 *   width: number,
 *   height?: number,
 *   color?: boolean,
 *   colorLevel?: ColorLevel,
 * }} RenderOptions
 */

/**
 * 把 UI Tree 渲染成终端文本，各行用 "\n" 连接。
 * - width：Statusline 自身可用的列数（不包含 Codex 在 Statusline 左侧的缩进）。
 * - height：最多显示的行数，默认 2（Codex 内联模式的上限）。
 * - color：false 时输出纯文本，不含任何转义序列，并去掉行尾空格。
 * - colorLevel：色深，"truecolor"（默认）、"256" 或 "16"。
 * @param {UiTree} tree
 * @param {RenderOptions} options
 * @returns {string}
 */
export function renderUiTree(tree, { width, height = 2, color = true, colorLevel = "truecolor" }) {
  const root = tree === null ? null : prepare(tree, DEFAULT_PAINT);
  /** @type {Array<Array<{ text: string, paint: Paint }>>} */
  const lines = [];
  const count = layout(root, width, height, (y, text, paint) => {
    const visible = visibleText(text);
    if (visible === "") return;
    const pieces = (lines[y] ??= []);
    const last = pieces[pieces.length - 1];
    // 样式相同的相邻片段合并，减少转义序列
    if (last !== undefined && samePaint(last.paint, paint)) last.text += visible;
    else pieces.push({ text: visible, paint });
  });
  /** @type {string[]} */
  const out = [];
  for (let y = 0; y < count; y++) {
    const pieces = lines[y] ?? [];
    out.push(
      color
        ? pieces.map((p) => styleRun(p.text, p.paint, colorLevel)).join("")
        : pieces.map((p) => p.text).join("").replace(/ +$/, ""),
    );
  }
  return out.join("\n");
}

/** @param {Paint} a @param {Paint} b */
function samePaint(a, b) {
  return (
    a.fg === b.fg && a.bg === b.bg && a.bold === b.bold && a.italic === b.italic && a.underline === b.underline && a.href === b.href
  );
}

// ---- 准备：prepare.rs ----

/** @param {Element} node @param {Paint} paint @returns {PreparedNode | null} */
function prepare(node, paint) {
  /** @type {PreparedNode[]} */
  const items = [];
  const inline = new InlineText();
  collectInline(items, inline, node, paint);
  const rest = textNode(inline.take());
  if (rest !== null) items.push(rest);
  if (items.length <= 1) return items[0] ?? null;
  // 一个节点拆出多个部分时，包进隐式的 gap 0、nowrap row
  return rowNode(items, 0, "nowrap", paint);
}

/** @param {PreparedText} text @returns {PreparedNode | null} */
function textNode(text) {
  if (text.lines.length === 0) return null;
  let minimum = 0;
  let preferred = 0;
  for (const line of text.lines) {
    let width = 0;
    for (const chunk of line) {
      minimum = Math.max(minimum, chunk.width);
      width += chunk.width + (chunk.trailingSpace !== null ? 1 : 0);
    }
    preferred = Math.max(preferred, width);
  }
  return { kind: "text", text, widths: { minimum, preferred } };
}

/**
 * @param {PreparedNode[]} all @param {number} gap @param {"nowrap" | "wrap"} wrap @param {Paint} paint
 * @returns {PreparedNode | null}
 */
function rowNode(all, gap, wrap, paint) {
  // 去掉零宽子节点，但保留 row 和带作者换行的文本
  const children = all.filter((c) => c.widths.preferred > 0 || c.kind === "row" || c.text.hasAuthoredBreak);
  if (children.length === 0) return null;
  const gaps = gap * (children.length - 1);
  const minimum =
    wrap === "nowrap"
      ? children.reduce((w, c) => w + c.widths.minimum, gaps)
      : Math.max(...children.map((c) => c.widths.minimum));
  const preferred = children.reduce((w, c) => w + c.widths.preferred, gaps);
  return { kind: "row", children, gap, wrap, paint, widths: { minimum, preferred } };
}

/**
 * 收集行内内容：text/bold/italic/underline/link 只改变样式，叶子并入同一段行内文本；
 * 遇到 row 时先把已收集的行内文本作为独立部分输出。
 * @param {PreparedNode[]} items @param {InlineText} inline @param {Element} node @param {Paint} paint
 */
function collectInline(items, inline, node, paint) {
  if (typeof node === "string") {
    inline.pushLeaf(node, paint);
    return;
  }
  if (node.type === "row") {
    const flushed = textNode(inline.take());
    if (flushed !== null) items.push(flushed);
    const bg = node.props.background;
    const rowPaint = bg !== undefined && bg !== null ? { ...paint, bg } : paint;
    /** @type {PreparedNode[]} */
    const children = [];
    for (const child of node.children) {
      if (child === null) continue;
      const prepared = prepare(child, rowPaint);
      if (prepared !== null) children.push(prepared);
    }
    const row = rowNode(children, node.props.gap, node.props.wrap ?? "nowrap", rowPaint);
    if (row !== null) items.push(row);
    return;
  }
  let next = paint;
  switch (node.type) {
    case "text": {
      const props = node.props;
      if (props !== undefined) {
        next = { ...paint };
        if (props.color !== undefined && props.color !== null) next.fg = props.color;
        if (props.weight !== undefined && props.weight !== null) next.bold = props.weight === "bold";
        if (props.italic !== undefined && props.italic !== null) next.italic = props.italic;
        if (props.underline !== undefined && props.underline !== null) next.underline = props.underline;
      }
      break;
    }
    case "link":
      next = { ...paint, href: node.props.href, underline: true };
      break;
    case "bold":
      next = { ...paint, bold: true };
      break;
    case "italic":
      next = { ...paint, italic: true };
      break;
    case "underline":
      next = { ...paint, underline: true };
      break;
  }
  for (const child of node.children) if (child !== null) collectInline(items, inline, child, next);
}

// ---- 视口布局：render.rs ----

/** @param {Fragment} fragment @param {number} limit @param {Draw} draw @returns {number} */
function visitFragment(fragment, limit, draw) {
  if (fragment.kind === "text") return visitChunks(fragment.chunks, limit, draw);
  const end = Math.min(fragment.width, limit);
  if (end > 0) draw(0, " ".repeat(end), end, fragment.paint);
  return end;
}

/**
 * 在 width × height 的视口里布局并绘制，返回实际高度。
 * 多布局一行用来发现纵向溢出；被截断的行在最后一格画 `…`。
 * 每行的片段按列顺序依次到达，所以 emit 只需按调用顺序拼接。
 * @param {PreparedNode | null} root @param {number} width @param {number} height
 * @param {(y: number, text: string, paint: Paint) => void} emit
 */
function layout(root, width, height, emit) {
  if (root === null || width <= 0 || height <= 0) return 0;
  /** @type {Array<{ width: number, edge: { start: number, fragment: Fragment } | null, lastPaint: Paint | null }>} */
  const rows = [];
  const total = layoutNode(root, width, height + 1, (y, fragment) => {
    if (y >= height) return;
    while (rows.length <= y) rows.push({ width: 0, edge: null, lastPaint: null });
    const row = /** @type {(typeof rows)[number]} */ (rows[y]);
    const start = row.width;
    row.width += fragment.width;
    if (start >= width) return;
    // 只有到达右边缘的片段要等到知道是否溢出后再画
    if (row.width >= width) {
      row.edge = { start, fragment };
    } else {
      visitFragment(fragment, Infinity, (_offset, text, _cells, paint) => {
        emit(y, text, paint);
        row.lastPaint = paint;
      });
    }
  });
  rows.forEach((row, y) => {
    const clipped = row.width > width || (y + 1 === height && total > height);
    let lastPaint = row.lastPaint;
    if (clipped && width === 1) {
      lastPaint = null;
    } else if (row.edge !== null) {
      const { start, fragment } = row.edge;
      visitFragment(fragment, width - (clipped ? 1 : 0) - start, (_offset, text, _cells, paint) => {
        emit(y, text, paint);
        lastPaint = paint;
      });
    }
    if (clipped) emit(y, "…", { ...(lastPaint ?? DEFAULT_PAINT), href: null });
  });
  return Math.min(total, height);
}

/** @param {PreparedNode} node @param {number} width @param {number} limit @param {Visit} visit @returns {number} */
function layoutNode(node, width, limit, visit) {
  if (node.kind === "text") return layoutText(node.text, width, limit, visit);
  const { children, wrap, paint } = node;
  const gap = Math.min(node.gap, width + 1);
  let y = 0;
  let start = 0;
  let used = 0;
  for (let i = 0; i < children.length; i++) {
    const preferred = Math.min(/** @type {PreparedNode} */ (children[i]).widths.preferred, width + 1);
    // wrap：放不下的子节点整体移到下一个 band
    if (wrap === "wrap" && i > start && used + gap + preferred > width) {
      const base = y;
      y += layoutBand(children.slice(start, i), width, limit - y, gap, paint, (row, part) => visit(base + row, part));
      if (y === limit) return y;
      start = i;
      used = 0;
    }
    if (i > start) used += gap;
    used += preferred;
  }
  const base = y;
  return y + layoutBand(children.slice(start), width, limit - y, gap, paint, (row, part) => visit(base + row, part));
}

/**
 * 一个 nowrap band：先给后面的兄弟节点留出它们的最小宽度，再把剩下的宽度分给当前子节点。
 * 多行子节点用 row 的样式补齐间距，保证后面的兄弟节点逐行列对齐。
 * @param {PreparedNode[]} children @param {number} width @param {number} limit @param {number} gap
 * @param {Paint} paint @param {Visit} visit
 * @returns {number}
 */
function layoutBand(children, width, limit, gap, paint, visit) {
  /** @param {number} cells */
  const bounded = (cells) => Math.min(cells, width + 1);
  let reserved = children.reduce((w, c) => w + bounded(c.widths.minimum), 0) + gap * Math.max(children.length - 1, 0);
  let offset = 0;
  /** @type {number[]} */
  const ends = [];
  for (const child of children) {
    const minimum = bounded(child.widths.minimum);
    reserved -= minimum;
    const available = Math.max(Math.min(bounded(child.widths.preferred), Math.max(width - (offset + reserved), 0)), minimum);
    const at = offset;
    layoutNode(child, Math.min(Math.max(available, 1), width), limit, (y, part) => {
      while (ends.length <= y) ends.push(0);
      const start = Math.min(at, width + 1);
      if (start > /** @type {number} */ (ends[y])) {
        visit(y, { kind: "gap", width: start - /** @type {number} */ (ends[y]), paint });
        ends[y] = start;
      }
      if (at <= width) {
        visit(y, part);
        ends[y] = /** @type {number} */ (ends[y]) + part.width;
      }
    });
    offset += available + gap;
    reserved = Math.max(reserved - gap, 0);
  }
  return ends.length;
}
