// @ts-check
// 重置倒计时的显示格式。

/**
 * 不满 1 天时为 `1h12m`、`12m`、`0m`；满 1 天时为 `1d3h`。不足一个单位的部分舍去。
 * @param {number} ms 剩余毫秒数，负数和非有限值按 0 处理
 * @returns {string}
 */
export function formatCountdown(ms) {
  const minutes = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 60_000) : 0;
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor(minutes / 60) % 24;
  if (days > 0) return `${days}d${hours}h`;
  return hours > 0 ? `${hours}h${minutes % 60}m` : `${minutes}m`;
}
