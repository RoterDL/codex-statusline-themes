// @ts-check
// 会话历史存储：只存在内存里，按 thread.id 分开记录。每次读取记录一个样本，并推导出 Theme 用的派生值。

/** @typedef {import("./snapshot.js").View} View */

/**
 * @typedef {{
 *   elapsedMs: number,
 *   tokenRate: number | null,
 *   rateSeries: number[],
 *   frame: number,
 * }} History 会话历史派生值
 *   elapsedMs：T+，从 Provider 第一次看到这个会话开始的毫秒数；
 *   tokenRate：Token Rate，最近 60 秒内累计输出 token 的实际增量（每分钟，不外推），样本不足时为 null；
 *   rateSeries：Token Rate 历史序列，每次读取时的 Token Rate，从旧到新，不含 null，最多 MAX_SERIES 个；
 *   frame：动画帧号，Busy 时按秒递增，非 Busy 时冻结
 */

/**
 * @typedef {{ atMs: number, output: number }} Sample 一次读取时的累计输出 token
 * @typedef {{ firstSeenMs: number, frame: number, samples: Sample[], rates: number[] }} Session
 */

/** Token Rate 的窗口长度 */
const RATE_WINDOW_MS = 60_000;
/** 每个会话保留的样本数上限。Codex 每秒读取一次，120 个样本足够覆盖 60 秒窗口 */
const MAX_SAMPLES = 120;
/** Token Rate 历史序列的长度上限 */
const MAX_SERIES = 120;
/** 会话数上限，超过后淘汰最久未访问的会话 */
const MAX_SESSIONS = 32;

export function createHistory() {
  /** @type {Map<string, Session>} */
  const sessions = new Map();

  return {
    /**
     * 记录一次读取，返回这个会话的派生值。
     * @param {View} view @param {number} nowMs
     * @returns {History}
     */
    record(view, nowMs) {
      const key = view.threadId ?? "";
      // Map 按插入顺序迭代：每次访问都移到末尾，第一个键就是最久未访问的会话
      const session = sessions.get(key) ?? { firstSeenMs: nowMs, frame: 0, samples: [], rates: [] };
      sessions.delete(key);
      sessions.set(key, session);
      if (sessions.size > MAX_SESSIONS) sessions.delete(/** @type {string} */ (sessions.keys().next().value));
      // 没有 token 统计的读取只参与 T+ 和动画，不算 Token Rate 的样本
      if (view.tokens !== null) pushCapped(session.samples, { atMs: nowMs, output: view.tokens.output }, MAX_SAMPLES);
      const rate = tokenRate(session.samples, nowMs);
      if (rate !== null) pushCapped(session.rates, rate, MAX_SERIES);

      const elapsedMs = Math.max(0, nowMs - session.firstSeenMs);
      // 帧号取会话开始后的整秒数；空闲时保留最后一个 Busy 帧
      if (view.busy) session.frame = Math.floor(elapsedMs / 1000);
      return { elapsedMs, tokenRate: rate, rateSeries: session.rates.slice(), frame: session.frame };
    },
  };
}

/**
 * 基线取窗口起点（now − 60 秒）或之前最近的样本；没有这样的样本时（会话不满 60 秒）取第一个样本，
 * 得到的是"到目前为止的增量"。增量按基线到最新样本的实际时长换算成每分钟，时长不足 60 秒时按 60 秒算，
 * 也就是不做外推；读取间隔和窗口边界不对齐时，时长略超过 60 秒，结果仍是每分钟的实际速率。
 * @param {readonly Sample[]} samples 按时间从旧到新 @param {number} nowMs
 * @returns {number | null}
 */
function tokenRate(samples, nowMs) {
  let base = samples[0];
  for (const s of samples) if (s.atMs <= nowMs - RATE_WINDOW_MS) base = s;
  const last = samples[samples.length - 1];
  if (!base || !last || base === last) return null;
  // 累计值变小（例如计数被重置）时按 0 处理
  const increase = Math.max(0, last.output - base.output);
  return (increase * RATE_WINDOW_MS) / Math.max(RATE_WINDOW_MS, last.atMs - base.atMs);
}

/**
 * 追加到末尾，超过上限时丢掉最旧的。
 * @template T @param {T[]} list @param {T} item @param {number} max
 */
function pushCapped(list, item, max) {
  list.push(item);
  if (list.length > max) list.splice(0, list.length - max);
}
