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
    frames: [0, 60, 120].map((at) => ({
      at,
      snapshot: snapshot({ thread: "preview-idle", state: "ready", contextPercent: 42, fiveHour: 23, weekly: 41, output: 18_400 }),
    })),
  },
  {
    id: "thinking",
    git: ACME_GIT,
    title: "Thinking",
    frames: [0, 10, 20, 30, 40, 50, 60].map((at, i) => ({
      at,
      snapshot: snapshot({
        thread: "preview-thinking",
        state: "thinking",
        contextPercent: 55,
        fiveHour: 37,
        weekly: 52,
        output: 21_000 + [0, 120, 380, 520, 900, 1_150, 1_260][i],
      }),
    })),
  },
  {
    id: "context-danger",
    git: ACME_GIT,
    title: "Working, context nearly full",
    frames: [0, 30, 60].map((at, i) => ({
      at,
      snapshot: snapshot({
        thread: "preview-context-danger",
        state: "working",
        contextPercent: [91, 92, 93][i],
        fiveHour: 61,
        weekly: 48,
        output: 96_000 + i * 1_400,
      }),
    })),
  },
  {
    id: "limit-exceeded",
    git: ACME_GIT,
    title: "Rate limits exceeded",
    frames: [0, 30].map((at) => ({
      at,
      snapshot: snapshot({ thread: "preview-limit-exceeded", state: "ready", contextPercent: 37, fiveHour: 112, weekly: 101, output: 64_000 }),
    })),
  },
  {
    id: "minimal",
    title: "Minimal snapshot",
    frames: [{ at: 0, snapshot: MINIMAL_SNAPSHOT }],
  },
];
