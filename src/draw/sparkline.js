// @ts-check
// 迷你折线：把一个数值序列画成固定宽度的字符串，每个值占一格。
// 字符阶梯决定画法：块字符画成柱状，盲文点阵画成单点的折线（例如心电波形）。

/** 块字符阶梯，从低到高 `▁▂▃▄▅▆▇█` */
export const BLOCK_LEVELS = Array.from("▁▂▃▄▅▆▇█");
/** 盲文点阵阶梯，从低到高：左列 4 个点位各画一个点 `⡀⠄⠂⠁` */
export const BRAILLE_LEVELS = Array.from("⡀⠄⠂⠁");

/**
 * 取序列最后 width 个值，按 [min, max] 线性映射到阶梯上的一级；值不够时左侧用最低一级补齐。
 * 默认 min 取 0 和序列最小值里更小的那个，max 取序列最大值；max 不大于 min 时全部画最低一级。
 * 非有限值按 min 处理。
 * @param {readonly number[]} values 从旧到新
 * @param {number} width 输出的格数
 * @param {{ levels?: readonly string[], min?: number, max?: number }} [options]
 *   levels：单宽字符阶梯，从低到高，默认 BLOCK_LEVELS
 * @returns {string}
 */
export function sparkline(values, width, options = {}) {
  const levels = options.levels ?? BLOCK_LEVELS;
  const finite = values.filter(Number.isFinite);
  const min = options.min ?? Math.min(0, ...finite);
  const max = options.max ?? Math.max(min, ...finite);
  const top = levels.length - 1;
  const shown = values.slice(-width);
  const cells = shown.map((v) => {
    if (!Number.isFinite(v) || max <= min) return 0;
    return Math.round((Math.min(Math.max(v, min), max) - min) / (max - min) * top);
  });
  const pad = Array(Math.max(0, width - cells.length)).fill(0);
  return [...pad, ...cells].map((i) => levels[i]).join("");
}
