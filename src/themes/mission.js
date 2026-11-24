// @ts-check
// Mission Control：2 行航天遥测风格，琥珀色加磷光绿。
// 根节点是一个 text，两行之间用 "\n" 分开。每一行内部全部用不换行空格连接，整行是一个不可断开的 chunk：
// 终端太窄时这一行在行尾截断为 `…`，不会折到下一行把第 2 行挤掉。
import { GAUGE, bar } from "../draw/bar.js";
import { levelColor } from "../draw/palette.js";
import { formatElapsed } from "../draw/clock.js";
import { formatCountdown } from "../draw/countdown.js";
import { sparkline } from "../draw/sparkline.js";
import { NBSP, joinWords, paint, unbreakable } from "../draw/segment.js";

/**
 * @typedef {import("../../types/statusline.js").Element} Element
 * @typedef {import("../draw/palette.js").LevelColors} LevelColors
 * @typedef {import("../alert.js").AlertLevel} AlertLevel
 */

const AMBER = "#FFB000";
const PHOSPHOR = "#33FF66";
/** @type {LevelColors} 仪表和数值的颜色 */
const GAUGE_COLORS = { normal: PHOSPHOR, warning: "#FF8C00", danger: "#FF3344" };
/** 仪表格数：宽度 80 时第 2 行要放下三个仪表和 BURN */
const GAUGE_CELLS = 5;
/** BURN 折线的格数 */
const SPARK_CELLS = 6;
/** Segment 之间的间距 */
const GAP = NBSP + NBSP;

/** @type {import("./index.js").Theme} */
export const mission = {
  id: "mission",
  title: "Mission Control",
  description: "Two-line telemetry statusline in amber and phosphor green: T+ clock, state marker, gauges and token burn rate.",
  lines: 2,
  render({ view, history, git }) {
    // Busy 时标记按帧号在 ○/◉ 之间闪烁（偶数帧为 ○，进入 Busy 的第一秒就和空闲不同）；空闲时静止为 ◉
    const marker = view.busy && history.frame % 2 === 0 ? "○" : "◉";
    const state = view.state === null ? "--" : view.state.toUpperCase();
    const model = `${view.model ?? "--"}${view.reasoning === null ? "" : `/${view.reasoning}`}`;
    const branch = git === null ? null : paint(AMBER, unbreakable(`⎇ ${git.branch}${git.dirty ? "*" : ""}`));
    const path = view.cwd === null ? null : paint(PHOSPHOR, unbreakable(shortPath(view.cwd)));
    const line1 = [
      [paint(AMBER, unbreakable(formatElapsed(history.elapsedMs)))],
      joinWords([paint(AMBER, marker), paint(PHOSPHOR, unbreakable(state))]),
      [paint(PHOSPHOR, unbreakable(model))],
    ];
    if (path !== null || branch !== null) line1.push(joinWords([path, branch]));
    const fiveHour = gauge("5H", view.fiveHour?.usedPercent ?? null, view.fiveHour?.level ?? "normal");
    const resetsInSec = view.fiveHour?.resetsInSec ?? null;
    if (resetsInSec !== null) fiveHour.push(NBSP, paint(AMBER, unbreakable(`⟳${formatCountdown(resetsInSec * 1000)}`)));
    const line2 = [
      gauge("CTX", view.context.usedPercent, view.context.level),
      fiveHour,
      gauge("WK", view.weekly?.usedPercent ?? null, view.weekly?.level ?? "normal"),
      joinWords([
        paint(AMBER, "BURN"),
        paint(PHOSPHOR, sparkline(history.rateSeries, SPARK_CELLS)),
        paint(PHOSPHOR, unbreakable(formatRate(history.tokenRate))),
      ]),
    ];
    return { type: "text", children: [...join(line1), "\n", ...join(line2)] };
  },
};

/**
 * 一行里的 Segment 用 GAP 连接。
 * @param {Element[][]} segments @returns {Element[]}
 */
function join(segments) {
  return segments.flatMap((parts, i) => (i === 0 ? parts : [GAP, ...parts]));
}

/**
 * 路径缩写：最后一级目录保留全名，之前的每一级只留首字符，例如 `~/w/p/codex-statusline`。
 * @param {string} cwd 已清洗、家目录已缩写为 `~` 的路径 @returns {string}
 */
function shortPath(cwd) {
  const parts = cwd.split("/");
  return parts.map((p, i) => (i === parts.length - 1 || p === "~" ? p : Array.from(p).slice(0, 1).join(""))).join("/");
}

/**
 * Token Rate：小于 1000 时显示整数（`60/min`），否则保留一位小数（`1.2k/min`）；无数据时为 `--`。
 * @param {number | null} rate 每分钟 token 数 @returns {string}
 */
function formatRate(rate) {
  if (rate === null) return "--";
  return rate < 1000 ? `${Math.round(rate)}/min` : `${(rate / 1000).toFixed(1)}k/min`;
}

/**
 * `CTX ▕███░░▏ 55%`：仪表和百分比按 Alert Level 着色。
 * @param {string} label @param {number | null} percent @param {AlertLevel} level
 * @returns {Element[]}
 */
function gauge(label, percent, level) {
  const value = percent === null ? "--" : `${percent}%`;
  return joinWords([paint(AMBER, label), paint(levelColor(level, GAUGE_COLORS), unbreakable(`${bar(percent, GAUGE, GAUGE_CELLS)} ${value}`))]);
}
