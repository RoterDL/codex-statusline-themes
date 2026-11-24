// @ts-check
// Capsule（推荐）：1 行，柔和的固定 hex 配色。每个 Segment 是一颗胶囊，告警时胶囊背景改为警告色或危险色。
import { BLOCKS, bar } from "../draw/bar.js";
import { capsule } from "../draw/capsule.js";
import { levelColor, worstLevel } from "../draw/palette.js";
import { joinWords } from "../draw/segment.js";

/**
 * @typedef {import("../../types/statusline.js").Element} Element
 * @typedef {import("../draw/palette.js").LevelColors} LevelColors
 */

const INK = "#1E2030";
const WARNING = "#EED49F";
const DANGER = "#ED8796";
const MODEL_BG = "#C6A0F6";
const PLACE_BG = "#8AADF4";
/** @type {LevelColors} */
const CONTEXT_BG = { normal: "#A6DA95", warning: WARNING, danger: DANGER };
/** @type {LevelColors} */
const LIMIT_BG = { normal: "#8BD5CA", warning: WARNING, danger: DANGER };
/** Busy 时模型胶囊里的盲文转圈动画，每秒一帧 */
const SPINNER = "⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏";
const IDLE_DOT = "●";

/** @type {import("./index.js").Theme} */
export const capsuleTheme = {
  id: "capsule",
  title: "Capsule",
  description: "One-line statusline of soft-colored capsules with rounded half-block ends; no Nerd Font needed.",
  lines: 1,
  render({ view, history, git }) {
    /** @type {Element[]} */
    const capsules = [];

    const spinner = view.busy ? /** @type {string} */ (SPINNER[history.frame % SPINNER.length]) : IDLE_DOT;
    const reasoning = view.reasoning;
    capsules.push(capsule(MODEL_BG, INK, joinWords([spinner, view.model ?? "--", reasoning && "·", reasoning])));

    const branch = git === null ? null : `⎇ ${git.branch}${git.dirty ? "*" : ""}`;
    if (view.project !== null || branch !== null) capsules.push(capsule(PLACE_BG, INK, joinWords([view.project, branch])));

    const ctx = view.context;
    const ctxText = ctx.usedPercent === null ? "--" : `${ctx.usedPercent}%`;
    capsules.push(capsule(levelColor(ctx.level, CONTEXT_BG), INK, joinWords([bar(ctx.usedPercent, BLOCKS), ctxText])));

    const limits = [
      view.fiveHour && { label: "5h", ...view.fiveHour },
      view.weekly && { label: "wk", ...view.weekly },
    ].filter((l) => l !== null);
    if (limits.length > 0) {
      const words = limits.flatMap((l, i) => [i > 0 ? "·" : null, l.label, `${l.usedPercent}%`]);
      const level = worstLevel(limits.map((l) => l.level));
      capsules.push(capsule(levelColor(level, LIMIT_BG), INK, joinWords(words)));
    }

    return { type: "row", props: { gap: 1, wrap: "wrap" }, children: capsules };
  },
};
