// @ts-check
// Alert Level：所有 Theme 共用同一套阈值，不提供配置项。

/** @typedef {"normal" | "warning" | "danger"} AlertLevel */

const THRESHOLDS = {
  context: { warning: 70, danger: 90 },
  limit: { warning: 80, danger: 95 },
};

/**
 * 超过 100 的值自然落在 danger；缺失的值视为 normal。
 * @param {"context" | "limit"} kind
 * @param {number | null} percent
 * @returns {AlertLevel}
 */
export function alertLevel(kind, percent) {
  if (percent === null) return "normal";
  const t = THRESHOLDS[kind];
  if (percent >= t.danger) return "danger";
  if (percent >= t.warning) return "warning";
  return "normal";
}
