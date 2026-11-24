// @ts-check
// Snapshot 规范化：把任意形状的原始 Snapshot 转成视图；自身绝不抛异常。

/**
 * @typedef {{
 *   model: string | null,
 * }} View 缺失的数据用 null 表示"无"
 */

/**
 * @param {unknown} raw
 * @param {number} _nowMs
 * @returns {View}
 */
export function normalizeSnapshot(raw, _nowMs) {
  const thread = field(raw, "thread");
  const model = field(thread, "model");
  const name = field(model, "display_name");
  return { model: typeof name === "string" ? name : null };
}

/** @param {unknown} obj @param {string} key @returns {unknown} */
function field(obj, key) {
  if (typeof obj !== "object" || obj === null || Array.isArray(obj)) return undefined;
  return /** @type {Record<string, unknown>} */ (obj)[key];
}
