// @ts-check
// Zen：只用 status-* 语义色和 ANSI 基础色的极简 Theme。
// 每个 Segment 是 wrap row 的一个子节点，Segment 内部用不换行空格连接，窄终端里整段换行。

/**
 * @typedef {import("../../types/statusline.js").Element} Element
 * @typedef {import("../../types/statusline.js").Color} Color
 * @typedef {import("../alert.js").AlertLevel} AlertLevel
 */

const NBSP = " ";
// U+2060 WORD JOINER：NBSP 挡不住 Codex 在 `-` 和 `/` 之后断行，分支名里常见这两个字符
const NO_BREAK_AFTER = /[-/]/g;

/** @type {Record<AlertLevel, Color | null>} null 表示沿用正常颜色 */
const ALERT_COLORS = { normal: null, warning: "yellow", danger: "red" };

/** @type {import("./index.js").Theme} */
export const zen = {
  id: "zen",
  title: "Zen",
  description: "Minimal one-line statusline that uses only Codex semantic colors and ANSI base colors.",
  lines: 1,
  render({ view, history, git }) {
    /** @type {Element[][]} 每个 Segment 是一组行内节点 */
    const segments = [];

    // Busy 时圆点按帧号在 ○/● 之间呼吸（偶数帧为 ○，进入 Busy 的第一秒就和空闲不同）；空闲时静止为 ●
    const dot = view.busy && history.frame % 2 === 0 ? "○" : "●";
    const head = [paint("status-state", dot), NBSP, paint("status-model", view.model ?? "--")];
    if (view.reasoning !== null) head.push(NBSP, paint("status-metadata", view.reasoning));
    segments.push(head);

    /** @type {Element[]} */
    const place = view.project === null ? [] : [paint("status-path", view.project)];
    if (git !== null) {
      if (place.length > 0) place.push(NBSP);
      place.push(paint("status-branch", `⎇${NBSP}${unbreakable(git.branch)}${git.dirty ? "*" : ""}`));
    }
    if (place.length > 0) segments.push(place);

    const ctx = view.context;
    segments.push(usage("ctx", ctx.usedPercent, ctx.level, "status-usage"));
    if (view.fiveHour) segments.push(usage("5h", view.fiveHour.usedPercent, view.fiveHour.level, "status-limit"));
    if (view.weekly) segments.push(usage("wk", view.weekly.usedPercent, view.weekly.level, "status-limit"));

    return {
      type: "row",
      props: { gap: 1, wrap: "wrap" },
      children: segments.map((parts, i) => ({
        type: "text",
        children: i === 0 ? parts : [paint("status-metadata", "·"), NBSP, ...parts],
      })),
    };
  },
};

/**
 * @param {string} label @param {number | null} percent @param {AlertLevel} level @param {Color} normalColor
 * @returns {Element[]}
 */
function usage(label, percent, level, normalColor) {
  const value = percent === null ? "--" : `${percent}%`;
  return [paint("status-metadata", label), NBSP, paint(ALERT_COLORS[level] ?? normalColor, value)];
}

/** @param {string} text 在 `-` 和 `/` 之后插入 U+2060，让 Segment 不从中间断开 */
function unbreakable(text) {
  return text.replace(NO_BREAK_AFTER, "$&\u2060");
}

/** @param {Color} color @param {string} text @returns {Element} */
function paint(color, text) {
  return { type: "text", props: { color }, children: [text] };
}
