// @ts-check
// Aurora：1 行，truecolor 渐变。模型名和上下文进度条逐字渐变着色，推理等级跟在模型名后面。
import { BLOCKS, bar, filledCells } from "../draw/bar.js";
import { formatCountdown } from "../draw/countdown.js";
import { countNodes, gradientAt, gradientText } from "../draw/gradient.js";
import { branchLabel, percentText } from "../draw/label.js";
import { joinWords, paint, unbreakable } from "../draw/segment.js";
import { MAX_NODES } from "../validate.js";

/**
 * @typedef {import("../../types/statusline.js").Element} Element
 * @typedef {import("../draw/palette.js").LevelColors} LevelColors
 */

const STAR = "#A5F3FC";
/** 模型名的极光色环：首尾同色，色相流动时没有接缝 */
const AURORA_RING = ["#5EEAD4", "#60A5FA", "#A78BFA", "#F472B6", "#5EEAD4"];
/** 色环跨越的字符数 */
const RING_CHARS = 12;
const PROJECT = "#CBD5E1";
const BRANCH = "#7DD3FC";
const DIM = "#64748B";
/** 上下文进度条从左到右的颜色：青绿、琥珀、品红。用量越高，填充到的颜色越靠后 */
const CONTEXT_RAMP = ["#2DD4BF", "#FBBF24", "#E879F9"];
const BAR_CELLS = 10;
/** @type {LevelColors} */
const VALUE = { normal: "#E2E8F0", warning: "#FBBF24", danger: "#F87171" };

/** @type {import("./index.js").Theme} */
export const aurora = {
  id: "aurora",
  title: "Aurora",
  description: "One-line statusline with flowing truecolor gradients on the model name and the context bar.",
  lines: 1,
  render({ view, history, git }) {
    /** @type {Element[][]} 每个 Segment 是一组行内节点 */
    const segments = [];

    /** @type {{ type: "text", children: Element[] }} 模型名最后着色，见下方的节点预算 */
    const model = { type: "text", children: [] };
    const reasoning = view.reasoning === null ? null : paint(DIM, unbreakable(view.reasoning));
    segments.push(joinWords([paint(STAR, "✦"), model, reasoning]));

    const branch = git === null ? null : paint(BRANCH, unbreakable(branchLabel(git)));
    const project = view.project === null ? null : paint(PROJECT, unbreakable(view.project));
    if (project !== null || branch !== null) segments.push(joinWords([project, branch]));

    const ctx = view.context;
    segments.push(joinWords([contextBar(ctx.usedPercent), paint(VALUE[ctx.level], percentText(ctx.usedPercent))]));

    const fiveHour = view.fiveHour;
    if (fiveHour !== null) {
      const resetsIn = fiveHour.resetsInSec;
      const reset = resetsIn === null ? null : paint(DIM, unbreakable(`⟳ ${formatCountdown(resetsIn * 1000)}`));
      const value = paint(VALUE[fiveHour.level], percentText(fiveHour.usedPercent));
      segments.push(joinWords([paint(DIM, "5h"), value, reset]));
    }

    /** @type {Element} */
    const tree = {
      type: "row",
      props: { gap: 2, wrap: "wrap" },
      children: segments.map((children) => ({ type: "text", children })),
    };
    // 节点预算：其余部分的节点数固定，模型名用剩下的全部节点；名字很长时相邻字符自动合并
    model.children = modelName(view.model ?? "--", history.frame, MAX_NODES - countNodes(tree));
    return tree;
  },
};

/**
 * 模型名逐字取色环上的颜色；帧号每加 1，颜色向左流动一格。
 * @param {string} model @param {number} frame @param {number} maxNodes @returns {Element[]}
 */
function modelName(model, frame, maxNodes) {
  const colorAt = (/** @type {number} */ i) => gradientAt(AURORA_RING, ((i + frame) % RING_CHARS) / RING_CHARS);
  return gradientText(unbreakable(model), colorAt, maxNodes);
}

/**
 * 上下文进度条：已填充的格子按位置取 CONTEXT_RAMP 上的颜色，未填充的格子为暗色。
 * @param {number | null} percent @returns {Element}
 */
function contextBar(percent) {
  const filled = filledCells(percent, BAR_CELLS);
  const colorAt = (/** @type {number} */ i) => (i < filled ? gradientAt(CONTEXT_RAMP, i / (BAR_CELLS - 1)) : DIM);
  return { type: "text", children: gradientText(unbreakable(bar(percent, BLOCKS, BAR_CELLS)), colorAt) };
}
