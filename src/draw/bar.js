// @ts-check
// 进度条：按百分比填充固定格数。Theme 选一种 BarStyle，或者自己定义；
// 需要逐格着色时（例如渐变），用 filledCells() 自己拼。

/**
 * @typedef {{ full: string, empty: string, left?: string, right?: string }} BarStyle
 *   full/empty：已填充和未填充的格子，必须是单宽字符；left/right：可选的两端边框
 */

/** @type {BarStyle} `▰▰▰▱▱` */
export const BLOCKS = { full: "▰", empty: "▱" };
/** @type {BarStyle} `▕██░░▏` */
export const GAUGE = { full: "█", empty: "░", left: "▕", right: "▏" };
/** @type {BarStyle} `♥♥♥♡♡` */
export const HEARTS = { full: "♥", empty: "♡" };
/** @type {BarStyle} `◆◆◆◇◇` */
export const DIAMONDS = { full: "◆", empty: "◇" };

/**
 * 百分比对应的已填充格数，四舍五入；超出 0–100 时取边界，null 为 0 格。
 * @param {number | null} percent @param {number} cells @returns {number}
 */
export function filledCells(percent, cells) {
  if (percent === null) return 0;
  return Math.round((Math.min(Math.max(percent, 0), 100) / 100) * cells);
}

/**
 * @param {number | null} percent @param {BarStyle} style @param {number} [cells] 格数，默认 10
 * @returns {string}
 */
export function bar(percent, style, cells = 10) {
  const filled = filledCells(percent, cells);
  return `${style.left ?? ""}${style.full.repeat(filled)}${style.empty.repeat(cells - filled)}${style.right ?? ""}`;
}
