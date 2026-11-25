// @ts-check
// 预设场景：每个场景是一段"带时间戳的 Snapshot 序列"。preview 用假时钟按顺序回放，显示最后一帧。
// 多帧让依赖会话历史的 Segment（T+、Token Rate、折线）在画廊里也有数据。
// 扩展方式：给 Scenario 增加可选字段（例如固定的 git 结果），回放时把它注入消息处理函数；
// 新增场景只需在 SCENARIOS 里追加一项，再重新生成 golden 文件。

/**
 * @typedef {import("../git.js").GitInfo} GitInfo
 * @typedef {{ at: number, snapshot: unknown }} Frame at：距场景开始的秒数，单调递增
 * @typedef {{ id: string, title: string, frames: readonly Frame[], git?: GitInfo }} Scenario
 *   id 用在 `preview --scenario` 和 golden 文件名里，改名会让 golden 文件失效；
 *   git：固定的 git 结果，缺省表示不在仓库里。画廊不调用真实 git，结果才稳定
 */

/** 场景开始时假时钟的读数（毫秒）。固定值让画廊和 golden 文件稳定 */
export const SCENARIO_EPOCH_MS = Date.UTC(2026, 0, 1, 9, 0, 0);
const EPOCH_SEC = SCENARIO_EPOCH_MS / 1000;
const CONTEXT_WINDOW = 272_000;
/** 和 Snapshot 里的 cwd 对应的仓库，有未提交改动 @type {GitInfo} */
const ACME_GIT = { root: "/work/acme-app", branch: "master", dirty: true };

/**
 * 一个字段齐全的 Snapshot。
 * @param {{
 *   thread: string,
 *   state: string,
 *   contextPercent: number,
 *   fiveHour: number,
 *   weekly: number,
 *   output?: number,
 * }} o output 缺省时省略 usage.total（例如刚启动时还没有 token 统计）
 */
function snapshot(o) {
  return {
    account: {
      rate_limits: [
        {
          limit_id: "codex",
          limit_name: null,
          primary_limit: { used_percent: o.fiveHour, window_minutes: 300, resets_at: EPOCH_SEC + 2 * 3600 + 15 * 60 },
          secondary_limit: { used_percent: o.weekly, window_minutes: 10080, resets_at: EPOCH_SEC + 3 * 86_400 },
        },
      ],
    },
    app: { cli_version: "0.172.0", display_mode: "standard" },
    config: { statusline_items: [] },
    thread: {
      id: o.thread,
      name: null,
      agent: { state: o.state },
      model: { display_name: "gpt-5.5", provider: "openai", reasoning_level: "high" },
      workspace: { cwd: "/work/acme-app" },
      approval: { policy: "on-request", reviewer: "user" },
      permissions: { display_name: "Workspace", type: "disabled" },
      usage: {
        context: {
          context_window_size: CONTEXT_WINDOW,
          used_tokens: Math.round((CONTEXT_WINDOW * o.contextPercent) / 100),
          used_percentage: o.contextPercent,
        },
        ...(o.output === undefined
          ? {}
          : {
              total: {
                total_input_tokens: o.output * 12,
                cache_read_input_tokens: o.output * 8,
                cache_write_input_tokens: 0,
                other_input_tokens: 0,
                output_tokens: o.output,
              },
            }),
      },
    },
  };
}

/**
 * 按"距开始的秒数、agent 状态、累计输出 token"的列表生成帧，其余字段每帧相同。
 * @param {Omit<Parameters<typeof snapshot>[0], "state" | "output">} fixed
 * @param {ReadonlyArray<readonly [number, string, number]>} steps
 * @returns {Frame[]}
 */
function turnFrames(fixed, steps) {
  return steps.map(([at, state, output]) => ({ at, snapshot: snapshot({ ...fixed, state, output }) }));
}

/** 只有必填字段：没有限额、推理等级、token 统计、费用、审批和权限 */
const MINIMAL_SNAPSHOT = {
  account: { rate_limits: [] },
  app: { cli_version: "0.172.0", display_mode: "standard" },
  config: { statusline_items: [] },
  thread: {
    id: "preview-minimal",
    name: null,
    agent: { state: "ready" },
    model: { display_name: "gpt-5.5", provider: "openai" },
    workspace: { cwd: "/work/acme-app" },
    usage: { context: {} },
  },
};

/** @type {readonly Scenario[]} */
export const SCENARIOS = [
  {
    id: "starting",
    git: ACME_GIT,
    title: "Starting",
    frames: [{ at: 0, snapshot: snapshot({ thread: "preview-starting", state: "starting", contextPercent: 0, fiveHour: 4, weekly: 18 }) }],
  },
  {
    id: "idle",
    git: ACME_GIT,
    title: "Idle",
    // 三个已完成的回合（900、600、1800/min），之后空闲；Token Rate 保持最后一个回合的值
    frames: turnFrames({ thread: "preview-idle", contextPercent: 42, fiveHour: 23, weekly: 41 }, [
      [0, "working", 17_200], [20, "ready", 17_500], [30, "working", 17_500], [60, "ready", 17_800],
      [70, "working", 17_800], [90, "ready", 18_400], [120, "ready", 18_400],
    ]),
  },
  {
    id: "thinking",
    git: ACME_GIT,
    title: "Thinking",
    // 两个已完成的回合（1200、800/min），第三个回合进行中，usage 还没更新
    frames: turnFrames({ thread: "preview-thinking", contextPercent: 55, fiveHour: 37, weekly: 52 }, [
      [0, "working", 21_000], [15, "ready", 21_300], [20, "working", 21_300], [35, "ready", 21_500],
      [40, "thinking", 21_500], [50, "thinking", 21_500], [60, "thinking", 21_500],
    ]),
  },
  {
    id: "context-danger",
    git: ACME_GIT,
    title: "Working, context nearly full",
    // 两个已完成的回合（2100、2820/min），第三个回合进行中
    frames: turnFrames({ thread: "preview-context-danger", contextPercent: 93, fiveHour: 61, weekly: 48 }, [
      [0, "working", 96_000], [20, "ready", 96_700], [25, "working", 96_700], [45, "ready", 97_640],
      [50, "working", 97_640], [60, "working", 97_640],
    ]),
  },
  {
    id: "limit-exceeded",
    git: ACME_GIT,
    title: "Rate limits exceeded",
    // 一个已完成的回合（1800/min），之后空闲
    frames: turnFrames({ thread: "preview-limit-exceeded", contextPercent: 37, fiveHour: 112, weekly: 101 }, [
      [0, "working", 63_400], [20, "ready", 64_000], [30, "ready", 64_000],
    ]),
  },
  {
    id: "minimal",
    title: "Minimal snapshot",
    frames: [{ at: 0, snapshot: MINIMAL_SNAPSHOT }],
  },
];
