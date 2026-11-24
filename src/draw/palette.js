// @ts-check
// 配色：按 Alert Level 选颜色。每个 Theme 自带一组 LevelColors，阈值统一来自 ../alert.js。

/**
 * @typedef {import("../../types/statusline.js").Color} Color
 * @typedef {import("../alert.js").AlertLevel} AlertLevel
 * @typedef {Record<AlertLevel, Color>} LevelColors 三个 Alert Level 各自的颜色
 */

const RANK = { normal: 0, warning: 1, danger: 2 };

/** @param {AlertLevel} level @param {LevelColors} colors @returns {Color} */
export function levelColor(level, colors) {
  return colors[level];
}

/**
 * 多个指标里最严重的 Alert Level；没有指标时为 normal。
 * @param {AlertLevel[]} levels @returns {AlertLevel}
 */
export function worstLevel(levels) {
  /** @type {AlertLevel} */
  let worst = "normal";
  for (const level of levels) if (RANK[level] > RANK[worst]) worst = level;
  return worst;
}
