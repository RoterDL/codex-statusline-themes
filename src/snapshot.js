// @ts-check
// Snapshot 规范化：把任意形状的原始 Snapshot 转成视图；自身绝不抛异常。
// 外部文本在这里清洗，UI Tree 里的换行只会来自 Theme 自己的排布。
import { homedir } from "node:os";
import { alertLevel } from "./alert.js";

/** @typedef {import("./alert.js").AlertLevel} AlertLevel */

/**
 * @typedef {{ usedPercent: number, level: AlertLevel, resetsInSec: number | null }} LimitView
 * @typedef {{
 *   model: string | null,
 *   reasoning: string | null,
 *   threadId: string | null,
 *   cwd: string | null,
 *   project: string | null,
 *   state: string | null,
 *   busy: boolean,
 *   context: { usedPercent: number | null, leftPercent: number | null, level: AlertLevel },
 *   fiveHour: LimitView | null,
 *   weekly: LimitView | null,
 *   tokens: { input: number, output: number } | null,
 *   approval: string | null,
 *   permissions: string | null,
 * }} View 缺失的数据用 null 表示"无"
 */

const MAX_TEXT_CHARS = 120;
const FIVE_HOUR_MINUTES = 300;
const WEEK_MINUTES = 10080;
// Unicode Cc：U+0000–U+001F 和 U+007F–U+009F，包括 \n 和 \t
const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f]/g;

/** @type {View} */
const EMPTY_VIEW = {
  model: null,
  reasoning: null,
  threadId: null,
  cwd: null,
  project: null,
  state: null,
  busy: false,
  context: { usedPercent: null, leftPercent: null, level: "normal" },
  fiveHour: null,
  weekly: null,
  tokens: null,
  approval: null,
  permissions: null,
};

/**
 * @param {unknown} raw
 * @param {number} nowMs
 * @returns {View}
 */
export function normalizeSnapshot(raw, nowMs) {
  try {
    return normalize(raw, nowMs);
  } catch {
    return EMPTY_VIEW;
  }
}

/** @param {unknown} raw @param {number} nowMs @returns {View} */
function normalize(raw, nowMs) {
  const thread = field(raw, "thread");
  const model = field(thread, "model");
  const usage = field(thread, "usage");
  const state = cleanText(field(field(thread, "agent"), "state"));
  const rawCwd = cleanText(field(field(thread, "workspace"), "cwd"), Infinity);
  const contextUsed = contextPercent(field(usage, "context"));
  const { fiveHour, weekly } = limitWindows(field(field(raw, "account"), "rate_limits"), nowMs);
  const total = field(usage, "total");
  const input = count(field(total, "total_input_tokens"));
  const output = count(field(total, "output_tokens"));

  return {
    model: cleanText(field(model, "display_name")),
    reasoning: cleanText(field(model, "reasoning_level")),
    threadId: cleanText(field(thread, "id")),
    cwd: rawCwd === null ? null : truncate(abbreviateHome(rawCwd)),
    project: rawCwd === null ? null : truncate(baseName(rawCwd)),
    state,
    busy: state === "thinking" || state === "working",
    context: {
      usedPercent: contextUsed,
      leftPercent: contextUsed === null ? null : Math.max(0, 100 - contextUsed),
      level: alertLevel("context", contextUsed),
    },
    fiveHour,
    weekly,
    tokens: input === null || output === null ? null : { input, output },
    approval: cleanText(field(field(thread, "approval"), "policy")),
    permissions: cleanText(field(field(thread, "permissions"), "display_name")),
  };
}

/** @param {unknown} context @returns {number | null} */
function contextPercent(context) {
  const direct = percent(field(context, "used_percentage"));
  if (direct !== null) return direct;
  const used = count(field(context, "used_tokens"));
  const size = count(field(context, "context_window_size"));
  return used !== null && size !== null && size > 0 ? percent((used / size) * 100) : null;
}

/**
 * 优先取 limit_id 为 codex 的限额快照，否则取第一个。
 * 窗口优先按 window_minutes 识别；缺失时 primary 视为 5h、secondary 视为周。
 * @param {unknown} rateLimits @param {number} nowMs
 */
function limitWindows(rateLimits, nowMs) {
  /** @type {{ fiveHour: LimitView | null, weekly: LimitView | null }} */
  const out = { fiveHour: null, weekly: null };
  if (!Array.isArray(rateLimits)) return out;
  const snapshots = rateLimits.filter(isObject);
  const chosen = snapshots.find((s) => s.limit_id === "codex") ?? snapshots[0];
  if (!chosen) return out;

  for (const [key, fallback] of /** @type {const} */ ([["primary_limit", "fiveHour"], ["secondary_limit", "weekly"]])) {
    const window = field(chosen, key);
    const used = percent(field(window, "used_percent"));
    if (used === null) continue;
    const minutes = field(window, "window_minutes");
    const slot =
      minutes === FIVE_HOUR_MINUTES ? "fiveHour" : minutes === WEEK_MINUTES ? "weekly" : isFiniteNumber(minutes) ? null : fallback;
    if (slot === null || out[slot] !== null) continue;
    const resetsAt = field(window, "resets_at");
    out[slot] = {
      usedPercent: used,
      level: alertLevel("limit", used),
      resetsInSec: isFiniteNumber(resetsAt) ? Math.max(0, Math.round(resetsAt - nowMs / 1000)) : null,
    };
  }
  return out;
}

/**
 * 百分比四舍五入为整数，显示值和 Alert Level 用同一个数；负数、NaN 视为缺失；超过 100 照实保留。
 * @param {unknown} value @returns {number | null}
 */
function percent(value) {
  return isFiniteNumber(value) && value >= 0 ? Math.round(value) : null;
}

/** @param {unknown} value @returns {number | null} */
function count(value) {
  return isFiniteNumber(value) && value >= 0 ? value : null;
}

/**
 * 去掉全部控制字符；空串视为缺失；按 code point 截断。
 * @param {unknown} value @param {number} [max]
 * @returns {string | null}
 */
function cleanText(value, max = MAX_TEXT_CHARS) {
  if (typeof value !== "string") return null;
  const text = value.replace(CONTROL_CHARS, "").trim();
  if (text === "") return null;
  return max === Infinity ? text : truncate(text, max);
}

/** @param {string} text */
function truncate(text, max = MAX_TEXT_CHARS) {
  const chars = Array.from(text);
  return chars.length <= max ? text : chars.slice(0, max - 1).join("") + "…";
}

/** @param {string} cwd */
function abbreviateHome(cwd) {
  const home = homedir();
  if (!home) return cwd;
  if (cwd === home) return "~";
  return cwd.startsWith(home + "/") ? "~" + cwd.slice(home.length) : cwd;
}

/** @param {string} cwd */
function baseName(cwd) {
  const parts = cwd.split(/[\\/]+/).filter(Boolean);
  return parts.length > 0 ? /** @type {string} */ (parts[parts.length - 1]) : cwd;
}

/** @param {unknown} obj @param {string} key @returns {unknown} */
function field(obj, key) {
  return isObject(obj) ? obj[key] : undefined;
}

/** @param {unknown} value @returns {value is Record<string, unknown>} */
function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** @param {unknown} value @returns {value is number} */
function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}
