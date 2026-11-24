// @ts-check
// T+ 会话计时的显示格式。

/**
 * `T+HH:MM:SS`，不满 1 秒的部分舍去；超过 99 小时时小时位照实变长。
 * @param {number} ms 已经过的毫秒数，负数和非有限值按 0 处理
 * @returns {string}
 */
export function formatElapsed(ms) {
  const total = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
  const pad = (/** @type {number} */ n) => String(n).padStart(2, "0");
  return `T+${pad(Math.floor(total / 3600))}:${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`;
}
