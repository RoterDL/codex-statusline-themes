// @ts-check
// 重置倒计时：把剩余毫秒数格式化成紧凑文本，例如 `1h12m`、`12m`、`0m`，满 1 天时为 `1d3h`。
// 向下取整到分钟，所以倒计时不会比实际剩余时间多。

const MINUTE_MS = 60_000;

/** @param {number} ms 剩余毫秒数；负数和非有限值（NaN、Infinity）按 0 处理 @returns {string} */
export function formatCountdown(ms) {
  const minutes = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / MINUTE_MS) : 0;
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor(minutes / 60) % 24;
  if (days > 0) return `${days}d${hours}h`;
  if (hours > 0) return `${hours}h${minutes % 60}m`;
  return `${minutes}m`;
}
