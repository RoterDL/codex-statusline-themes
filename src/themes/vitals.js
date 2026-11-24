// @ts-check
// Vitals：2 行监护仪风格，黑底绿字，把 agent 显示成监护仪上的"病人"。
// 排布和 Mission Control 相同：一个 text 里用 "\n" 分开两行，每一行是一个不可断开的 chunk。
// 根节点外面再包一层带背景色的 row，做出黑底。
import { formatElapsed } from "../draw/clock.js";
import { BRAILLE_LEVELS, sparkline } from "../draw/sparkline.js";
import { joinSegments, joinWords, paint, unbreakable } from "../draw/segment.js";

const BLACK = "#000000";
const GREEN = "#39FF14";
const DIM = "#1F9E3A";
/** 报警时第 2 行整行的颜色 */
const RED = "#FF3B30";
/** 心电波形的格数 */
const WAVE_CELLS = 10;
/** 平线的高度：在盲文阶梯上取第 2 级，和波形的基线一致 */
const BASELINE = 1;
/** 一个心跳周期的波形（盲文阶梯的级数 0–3）：基线、P 波、Q 谷、R 峰、S 谷、T 波 */
const ECG = [1, 2, 1, 1, 0, 3, 0, 1, 1, 2, 2, 1];

/** @type {import("./index.js").Theme} */
export const vitals = {
  id: "vitals",
  title: "Vitals",
  description: "Two-line patient-monitor statusline in green on black: HR token rate, ECG wave, SpO2 context left, BP quota, alarms.",
  lines: 2,
  render({ view, history, git }) {
    // Busy 时按帧号从心跳周期里取一段，每秒左移一格；空闲时是平线
    const wave = Array.from({ length: WAVE_CELLS }, (_, i) => (view.busy ? ECG[(history.frame + i) % ECG.length] ?? BASELINE : BASELINE));
    const model = `${view.model ?? "--"}${view.reasoning === null ? "" : `·${view.reasoning}`}`;
    const line1 = [
      joinWords([paint(GREEN, "♥"), paint(DIM, "HR"), paint(GREEN, heartRate(history.tokenRate))]),
      [paint(GREEN, sparkline(wave, WAVE_CELLS, { levels: BRAILLE_LEVELS, min: 0, max: BRAILLE_LEVELS.length - 1 }))],
      joinWords([paint(DIM, "SpO₂"), paint(GREEN, percent(view.context.leftPercent))]),
      joinWords([paint(DIM, "BP"), paint(GREEN, unbreakable(`${used(view.fiveHour)}/${used(view.weekly)}`))]),
      [paint(GREEN, unbreakable(model))],
    ];
    const alarms = dangerMetrics(view);
    // 报警时第 2 行的标签和数值都改成红色
    const label = alarms.length > 0 ? RED : DIM;
    const value = alarms.length > 0 ? RED : GREEN;
    const branch = git === null ? null : paint(value, unbreakable(`⎇ ${git.branch}${git.dirty ? "*" : ""}`));
    const line2 = [
      joinWords([paint(label, "BED"), paint(value, unbreakable(view.project ?? "--")), branch]),
      [paint(value, unbreakable(formatElapsed(history.elapsedMs)))],
    ];
    if (alarms.length > 0) line2.push([paint(RED, unbreakable(`▲ ALARM ${alarms.join(" ")}`))]);
    return {
      type: "row",
      props: { gap: 0, background: BLACK },
      children: [{ type: "text", children: [...joinSegments(line1), "\n", ...joinSegments(line2)] }],
    };
  },
};

/**
 * 达到 danger 的指标，按 ctx、5h、wk 的顺序，例如 `["ctx 93%", "5h 112%"]`。
 * @param {import("../snapshot.js").View} view @returns {string[]}
 */
function dangerMetrics(view) {
  /** @type {Array<[string, { usedPercent: number | null, level: string } | null]>} */
  const metrics = [["ctx", view.context], ["5h", view.fiveHour], ["wk", view.weekly]];
  return metrics.flatMap(([name, m]) => (m?.level === "danger" ? [`${name} ${m.usedPercent}%`] : []));
}

/**
 * HR：Token Rate（每分钟）换算成每秒的整数；无数据时为 `--`。
 * @param {number | null} rate @returns {string}
 */
function heartRate(rate) {
  return rate === null ? "--" : String(Math.round(rate / 60));
}

/** @param {number | null} value @returns {string} */
function percent(value) {
  return value === null ? "--" : `${value}%`;
}

/** @param {{ usedPercent: number } | null} limit @returns {string} 限额用量 %，不带百分号；无数据时为 `--` */
function used(limit) {
  return limit === null ? "--" : String(limit.usedPercent);
}
