// @ts-check
// UAX #14 断行机会，移植自 unicode-linebreak 0.1.5 的 `linebreaks()`（src/lib.rs）。
// 上游返回 UTF-8 字节下标，这里返回 JS 字符串（UTF-16）下标。
import { ALLOWED_BREAK_BIT, CLASS_RANGES, EOT, MANDATORY_BREAK_BIT, PAIR_TABLE, SOT, XX, ZWJ } from "./linebreak-table.js";

/** @param {number} cp */
function breakClass(cp) {
  let lo = 0;
  let hi = CLASS_RANGES.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const r = /** @type {number[]} */ (CLASS_RANGES[mid]);
    if (cp < /** @type {number} */ (r[0])) hi = mid - 1;
    else if (cp > /** @type {number} */ (r[1])) lo = mid + 1;
    else return /** @type {number} */ (r[2]);
  }
  return XX;
}

/**
 * 返回所有允许断行的位置（断点后一个字符的下标），包括文本末尾。
 * @param {string} s
 * @returns {number[]}
 */
export function linebreaks(s) {
  /** @type {number[]} */
  const out = [];
  let state = SOT;
  let prevZwj = false;
  /** @param {number} i @param {number} cls */
  const step = (i, cls) => {
    const val = /** @type {number} */ (/** @type {number[]} */ (PAIR_TABLE[state])[cls]);
    const mandatory = (val & MANDATORY_BREAK_BIT) !== 0;
    // ZWJ 在表外处理：紧跟 ZWJ 的位置只保留强制断行
    const allowed = (val & ALLOWED_BREAK_BIT) !== 0 && (!prevZwj || mandatory);
    state = val & ~(ALLOWED_BREAK_BIT | MANDATORY_BREAK_BIT);
    prevZwj = cls === ZWJ;
    if (allowed) out.push(i);
  };
  for (let i = 0; i < s.length; ) {
    const cp = /** @type {number} */ (s.codePointAt(i));
    step(i, breakClass(cp));
    i += cp > 0xffff ? 2 : 1;
  }
  step(s.length, EOT);
  return out;
}
