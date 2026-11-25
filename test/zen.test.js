// @ts-check
import { test } from "node:test";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { colorOf, fullSnapshot, leaves, plainText, reader } from "./helpers.js";

test("Zen 显示模型、推理等级、项目名，以及用 · 分隔的 ctx/5h/wk 用量", () => {
  const text = plainText(reader("zen")(fullSnapshot()));
  assert.equal(text, "● gpt-5.5 high · myproj · ctx 42% · 5h 12% · wk 30%");
});

/** @param {import("../types/statusline.js").UiTree} tree 非空白叶子的颜色 */
const visibleColors = (tree) =>
  leaves(tree)
    .filter((l) => l.text.trim() !== "")
    .map((l) => l.color);

test("Zen 正常时只用 status-* 语义色", () => {
  for (const color of visibleColors(reader("zen")(fullSnapshot()))) assert.match(String(color), /^status-/);
});

/** @param {number} used 上下文用量 */
function withContext(used) {
  const s = fullSnapshot();
  s.thread.usage.context.used_percentage = used;
  return s;
}

/** @param {number} used 5h 和周限额用量 */
function withLimits(used) {
  const s = fullSnapshot();
  const limit = /** @type {any} */ (s.account.rate_limits[0]);
  limit.primary_limit.used_percent = used;
  limit.secondary_limit.used_percent = used;
  return s;
}

test("Alert Level：上下文用量 69/70/89/90/112 → 正常/yellow/yellow/red/red", () => {
  const read = reader("zen");
  /** @type {Array<[number, string]>} */
  const cases = [[69, "status-usage"], [70, "yellow"], [89, "yellow"], [90, "red"], [112, "red"]];
  for (const [used, color] of cases) {
    const tree = read(withContext(used));
    assert.equal(colorOf(tree, `${used}%`), color, `ctx ${used}`);
  }
});

test("Alert Level：限额用量 79/80/94/95/112 → 正常/yellow/yellow/red/red", () => {
  const read = reader("zen");
  /** @type {Array<[number, string]>} */
  const cases = [[79, "status-limit"], [80, "yellow"], [94, "yellow"], [95, "red"], [112, "red"]];
  for (const [used, color] of cases) {
    const tree = read(withLimits(used));
    const coloredLeaves = leaves(tree).filter((l) => l.text === `${used}%`);
    assert.equal(coloredLeaves.length, 2, `5h 和 wk 都显示 ${used}%`);
    for (const leaf of coloredLeaves) assert.equal(leaf.color, color, `limit ${used}`);
  }
});

test("超过 100 的用量照实显示", () => {
  const text = plainText(reader("zen")(withContext(112)));
  assert.match(text, /ctx 112%/);
});

test("告警时只出现 status-* 语义色和 yellow/red", () => {
  const s = withLimits(96);
  s.thread.usage.context.used_percentage = 75;
  const colors = new Set(visibleColors(reader("zen")(s)));
  assert.ok(colors.has("yellow") && colors.has("red"));
  for (const color of colors) assert.match(String(color), /^(status-.*|yellow|red)$/);
});

/** @param {unknown[]} rateLimits */
function withRateLimits(rateLimits) {
  const s = fullSnapshot();
  s.account.rate_limits = /** @type {any} */ (rateLimits);
  return s;
}
/** @param {number} used @param {number | null} [minutes] */
const win = (used, minutes = null) => ({ used_percent: used, window_minutes: minutes, resets_at: null });

test("限额：优先选 limit_id 为 codex 的快照", () => {
  const text = plainText(
    reader("zen")(
      withRateLimits([
        { limit_id: "other", limit_name: null, primary_limit: win(1, 300), secondary_limit: win(2, 10080) },
        { limit_id: "codex", limit_name: null, primary_limit: win(11, 300), secondary_limit: win(22, 10080) },
      ]),
    ),
  );
  assert.match(text, /5h 11% · wk 22%$/);
});

test("限额：没有 codex 快照时取第一个", () => {
  const text = plainText(
    reader("zen")(
      withRateLimits([
        { limit_id: "a", limit_name: null, primary_limit: win(3, 300), secondary_limit: null },
        { limit_id: "b", limit_name: null, primary_limit: win(4, 300), secondary_limit: null },
      ]),
    ),
  );
  assert.match(text, /5h 3%$/);
});

test("限额：按 window_minutes 识别窗口，与 primary/secondary 的位置无关", () => {
  const text = plainText(
    reader("zen")(withRateLimits([{ limit_id: "codex", limit_name: null, primary_limit: win(70, 10080), secondary_limit: win(5, 300) }])),
  );
  assert.match(text, /5h 5% · wk 70%$/);
});

test("限额：window_minutes 缺失时 primary 视为 5h、secondary 视为周", () => {
  const text = plainText(
    reader("zen")(withRateLimits([{ limit_id: "codex", limit_name: null, primary_limit: win(8), secondary_limit: win(9) }])),
  );
  assert.match(text, /5h 8% · wk 9%$/);
});

test("限额：其他长度的窗口不显示为 5h 或周", () => {
  const text = plainText(
    reader("zen")(withRateLimits([{ limit_id: "codex", limit_name: null, primary_limit: win(8, 60), secondary_limit: win(9, 10080) }])),
  );
  assert.match(text, /ctx 42% · wk 9%$/);
});

test("空闲时推进时钟后再次读取，Zen 返回完全相同的 UI Tree", () => {
  let clock = 1_000_000;
  const read = reader("zen", { now: () => clock });
  const first = read(fullSnapshot());
  clock += 60_000;
  assert.deepEqual(read(fullSnapshot()), first);
});

test("连续大量读取时，单次耗时远低于 1 秒", () => {
  let clock = 0;
  const read = reader("zen", { now: () => (clock += 1000) });
  const snapshot = fullSnapshot();
  let worst = 0;
  for (let i = 0; i < 2000; i++) {
    const start = performance.now();
    read(snapshot);
    worst = Math.max(worst, performance.now() - start);
  }
  assert.ok(worst < 100, `最慢一次 ${worst.toFixed(2)} ms`);
});

test("Zen 在可选字段全部缺失时（第一轮结束之前）上下文按 0% 显示，省略项目和限额", () => {
  const text = plainText(reader("zen")({ thread: { model: { display_name: "o3" } } }));
  assert.equal(text, "● o3 · ctx 0%");
});

/** @param {string} state */
function withState(state) {
  const s = fullSnapshot();
  s.thread.agent.state = state;
  return s;
}

/** @param {import("../types/statusline.js").UiTree} tree 行首圆点 */
const dotOf = (tree) => plainText(tree).slice(0, 1);

test("Busy 时 Zen 的圆点每秒在 ●/○ 之间切换", () => {
  for (const state of ["thinking", "working"]) {
    let clock = 1_000_000;
    const read = reader("zen", { now: () => clock });
    const dots = [];
    for (let i = 0; i < 4; i++) {
      dots.push(dotOf(read(withState(state))));
      clock += 1000;
    }
    for (const dot of dots) assert.match(dot, /^[●○]$/);
    for (let i = 1; i < dots.length; i++) assert.notEqual(dots[i], dots[i - 1], `${state}：第 ${i} 秒切换`);
  }
});

test("Busy 时同一秒内的两次读取，圆点不变", () => {
  let clock = 1_000_000;
  const read = reader("zen", { now: () => clock });
  const first = dotOf(read(withState("thinking")));
  clock += 400;
  assert.equal(dotOf(read(withState("thinking"))), first);
});

test("空闲时 Zen 的圆点静止为 ●，Busy 之后回到空闲也一样", () => {
  let clock = 1_000_000;
  const read = reader("zen", { now: () => clock });
  for (const state of ["ready", "thinking", "thinking", "thinking", "ready", "ready"]) {
    const dot = dotOf(read(withState(state)));
    if (state === "ready") assert.equal(dot, "●", `t=${clock}`);
    clock += 1000;
  }
});

test("Busy 之后空闲时，不同时间的两次读取返回完全相同的 UI Tree", () => {
  let clock = 1_000_000;
  const read = reader("zen", { now: () => clock });
  for (let i = 0; i < 3; i++, clock += 1000) read(withState("working"));
  const first = read(withState("ready"));
  clock += 37_000;
  assert.deepEqual(read(withState("ready")), first);
});

test("圆点的动画帧按会话开始后的整秒数计：空闲时冻结，再次 Busy 时直接跳到当前秒", () => {
  let clock = 1_000_000;
  const read = reader("zen", { now: () => clock });
  /** @type {Array<[number, string, string]>} 距开始的毫秒数、状态、预期圆点（偶数帧为 ○） */
  const reads = [
    [0, "thinking", "○"],
    [1_000, "thinking", "●"],
    [1_600, "working", "●"],
    [2_000, "working", "○"],
    [3_000, "ready", "●"],
    [10_000, "waiting", "●"],
    [12_000, "thinking", "○"],
    [13_000, "thinking", "●"],
  ];
  for (const [at, state, dot] of reads) {
    clock = 1_000_000 + at;
    assert.equal(dotOf(read(withState(state))), dot, `t=${at} ${state}`);
  }
});
