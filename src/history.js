// @ts-check
// 会话历史存储：只存在内存里，按 thread.id 分开记录。每次读取记录是否在回合中和累计输出 token，并推导出 Theme 用的派生值。

/** @typedef {import("./snapshot.js").View} View */

/**
 * @typedef {{
 *   elapsedMs: number,
 *   tokenRate: number | null,
 *   rateSeries: number[],
 *   frame: number,
 * }} History 会话历史派生值
 *   elapsedMs：T+，从 Provider 第一次看到这个会话开始的毫秒数；
 *   tokenRate：Token Rate，最近一个有输出的回合的每分钟输出 token 数，还没有这样的回合时为 null；
 *   rateSeries：Token Rate 历史序列，每个有输出的回合一个值，从旧到新，最多 MAX_SERIES 个；
 *   frame：动画帧号，Busy 时按秒递增，非 Busy 时冻结
 */

/**
 * @typedef {{ startMs: number, endMs: number | null, base: number, counted: boolean }} Turn
 *   一个回合：从进入 Busy 的读取开始，到第一次既不 Busy 也不是 waiting 的读取结束（endMs，进行中为 null）；
 *   waiting 是 Codex 在回合中等待后台终端，不结束回合；
 *   base 是回合开始时最近一次已知的累计输出 token；counted 表示这个回合已经在历史序列里占了一格
 * @typedef {{
 *   firstSeenMs: number, frame: number, inTurn: boolean, output: number | null,
 *   turn: Turn | null, rates: number[],
 * }} Session
 */

/** 每分钟的毫秒数 */
const MINUTE_MS = 60_000;
/** 回合时长的下限：Codex 每秒读取一次，不足 1 秒的回合按 1 秒算 */
const MIN_TURN_MS = 1000;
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
      const session = sessions.get(key) ?? { firstSeenMs: nowMs, frame: 0, inTurn: false, output: null, turn: null, rates: [] };
      sessions.delete(key);
      sessions.set(key, session);
      if (sessions.size > MAX_SESSIONS) sessions.delete(/** @type {string} */ (sessions.keys().next().value));

      const output = view.tokens?.output ?? null;
      // Codex 只在回合中等待后台终端时报告 waiting，它和 Busy 一起算在回合里
      const inTurn = view.busy || view.state === "waiting";
      // 还没有任何 token 统计时基线为 0：新会话第一次模型请求完成之前没有 usage
      if (inTurn && !session.inTurn) session.turn = { startMs: nowMs, endMs: null, base: output ?? session.output ?? 0, counted: false };
      if (!inTurn && session.inTurn && session.turn) session.turn.endMs = nowMs;
      session.inTurn = inTurn;
      if (output !== null) {
        recordOutput(session, output, nowMs);
        session.output = output;
      }

      const elapsedMs = Math.max(0, nowMs - session.firstSeenMs);
      // 帧号取会话开始后的整秒数；空闲时保留最后一个 Busy 帧
      if (view.busy) session.frame = Math.floor(elapsedMs / 1000);
      return { elapsedMs, tokenRate: session.rates.at(-1) ?? null, rateSeries: session.rates.slice(), frame: session.frame };
    },
  };
}

/**
 * 累计输出超过回合基线时，按"这个回合的输出增量 ÷ 这个回合的时长"更新 Token Rate；否则保持上一个值。
 * 同一回合多次更新时替换历史序列的最后一格，每个回合只占一格。
 * 回合结束后才到达的 token 仍计入这个回合，计入后回合关闭，之后空闲时的增长不再计入。
 * @param {Session} session @param {number} output 累计输出 token @param {number} nowMs
 */
function recordOutput(session, output, nowMs) {
  const turn = session.turn;
  if (turn === null || output <= turn.base) return;
  const durationMs = Math.max(MIN_TURN_MS, (turn.endMs ?? nowMs) - turn.startMs);
  const rate = ((output - turn.base) * MINUTE_MS) / durationMs;
  if (turn.counted) session.rates[session.rates.length - 1] = rate;
  else pushCapped(session.rates, rate, MAX_SERIES);
  turn.counted = true;
  if (turn.endMs !== null) session.turn = null;
}

/**
 * 追加到末尾，超过上限时丢掉最旧的。
 * @template T @param {T[]} list @param {T} item @param {number} max
 */
function pushCapped(list, item, max) {
  list.push(item);
  if (list.length > max) list.splice(0, list.length - max);
}
