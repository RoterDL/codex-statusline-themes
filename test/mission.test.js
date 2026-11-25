// @ts-check
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderScenario } from "../src/preview/index.js";
import { SCENARIOS } from "../src/preview/scenarios.js";
import { renderUiTree } from "../src/render/index.js";
import { mission } from "../src/themes/mission.js";
import { fullSnapshot, leaves, reader } from "./helpers.js";

/** @typedef {import("../types/statusline.js").UiTree} UiTree */

/** @type {import("../src/git.js").GitProbe} */
const dirtyMain = () => ({ root: "/x/myproj", branch: "main", dirty: true });

/**
 * 经过渲染器得到的各行纯文本，不换行空格换成普通空格。
 * @param {UiTree} tree @param {number} [width] Statusline 可用列数
 * @returns {string[]}
 */
function lines(tree, width = 98) {
  return renderUiTree(tree, { width, color: false }).replaceAll("\u00a0", " ").split("\n");
}

/** @param {string} state */
function withState(state) {
  const s = fullSnapshot();
  s.thread.agent.state = state;
  return s;
}

test("Mission Control 渲染为 2 行：第 1 行是状态标记，第 2 行是 CTX 仪表", () => {
  const out = lines(reader("mission", { git: dirtyMain })(withState("thinking")));
  assert.equal(out.length, 2, out.join("\n"));
  assert.match(out[0] ?? "", /◉ THINKING|○ THINKING/);
  assert.match(out[1] ?? "", /^CTX /);
});

test("第 1 行从左到右是 T+、状态标记、模型/推理等级、路径 ⎇ 分支（父目录缩写为首字母）", () => {
  const out = lines(reader("mission", { git: dirtyMain })(fullSnapshot()));
  assert.equal(out[0], "T+00:00:00  ◉ READY  gpt-5.5/high  /h/s/w/myproj ⎇ main*");
});

test("会话历史：T+ 随假时钟增长", () => {
  let clock = 1_000_000;
  const read = reader("mission", { now: () => clock });
  const tplus = () => (lines(read(fullSnapshot()))[0] ?? "").split(" ")[0];
  assert.equal(tplus(), "T+00:00:00");
  clock += 999;
  assert.equal(tplus(), "T+00:00:00", "不满 1 秒不进位");
  clock += (42 * 60 + 17) * 1000 - 999;
  assert.equal(tplus(), "T+00:42:17");
  clock += 3 * 3_600_000;
  assert.equal(tplus(), "T+03:42:17");
});

test("第 2 行是 CTX、5H（加重置倒计时 ⟳）、WK 三个仪表和 BURN；还没有回合时 Token Rate 为 --", () => {
  const out = lines(reader("mission", { git: dirtyMain })(fullSnapshot()));
  assert.equal(out[1], "CTX ▕██░░░▏ 42%  5H ▕█░░░░▏ 12% ⟳1h0m  WK ▕██░░░▏ 30%  BURN ▁▁▁▁▁▁ --");
});

/**
 * 带可控时钟的 Mission 读取函数，返回第 2 行的 BURN Segment 和第 1 行的 T+。
 * @param {number} [start]
 */
function missionReader(start = 1_000_000) {
  const clock = { now: start };
  const read = reader("mission", { now: () => clock.now, git: () => null });
  /** @param {{ thread?: string, output?: number | null, state?: string }} [o] output 为 null 时去掉 token 统计 */
  const sample = (o = {}) => {
    const s = /** @type {any} */ (fullSnapshot());
    if (o.thread !== undefined) s.thread.id = o.thread;
    if (o.state !== undefined) s.thread.agent.state = o.state;
    if (o.output === null) delete s.thread.usage.total;
    else if (o.output !== undefined) s.thread.usage.total.output_tokens = o.output;
    const [line1 = "", line2 = ""] = lines(read(s));
    return { tplus: line1.split(" ")[0], burn: line2.slice(line2.indexOf("BURN")) };
  };
  /**
   * 一个回合：进入 Busy 时读取一次，过 seconds 秒后回合结束，usage 在结束的那次读取里从 from 更新为 to。
   * @param {number} seconds @param {number} from 回合开始时的累计输出 token @param {number} to 回合结束时的累计输出 token
   */
  const turn = (seconds, from, to) => {
    sample({ output: from, state: "working" });
    clock.now += seconds * 1000;
    return sample({ output: to, state: "ready" });
  };
  return { clock, sample, turn };
}

test("Token Rate 按回合计算：新会话第一个回合期间没有 token 统计，回合结束时 Busy 60 秒输出 120 个 token，显示 120/min", () => {
  const { clock, sample } = missionReader();
  assert.match(sample({ output: null, state: "thinking" }).burn, / --$/);
  clock.now += 30_000;
  assert.match(sample({ output: null, state: "working" }).burn, / --$/, "回合进行中还没有数据");
  clock.now += 30_000;
  assert.match(sample({ output: 120, state: "ready" }).burn, / 120\/min$/);
});

test("回合结束后 usage 才更新时，回合时长仍算到回合结束；之后空闲时的增长不计入", () => {
  const { clock, sample } = missionReader();
  sample({ output: 500, state: "working" });
  clock.now += 30_000;
  assert.match(sample({ output: 500, state: "ready" }).burn, / --$/, "回合结束时 usage 还没更新");
  clock.now += 3_000;
  assert.match(sample({ output: 560, state: "ready" }).burn, / 120\/min$/, "30 秒 60 个 token，不算回合结束后的 3 秒");
  clock.now += 60_000;
  assert.match(sample({ output: 600, state: "ready" }).burn, / 120\/min$/);
});

test("后台终端等待（waiting）不结束回合：working → waiting → working → ready 只占一格，时长算整个回合", () => {
  const { clock, sample } = missionReader();
  sample({ output: 500, state: "working" });
  clock.now += 40_000;
  sample({ output: 560, state: "waiting" });
  clock.now += 1_000;
  sample({ output: 560, state: "working" });
  clock.now += 19_000;
  assert.equal(sample({ output: 620, state: "ready" }).burn, "BURN ▁▁▁▁▁█ 120/min", "60 秒 120 个 token");
});

test("Provider 第一次看到会话时已有累计输出（例如恢复的会话）：基线是这个值，不是 0", () => {
  const { sample, turn } = missionReader();
  assert.match(sample({ output: 18_000, state: "ready" }).burn, / --$/, "还没有回合");
  assert.match(turn(60, 18_000, 18_060).burn, / 60\/min$/);
  assert.match(missionReader().turn(60, 18_000, 18_060).burn, / 60\/min$/, "第一次读取就是 Busy");
});

test("Token Rate 在回合之间保持：空闲多久都显示上一个回合的值，下一个回合进行中 usage 还没更新时也不变", () => {
  const { clock, sample, turn } = missionReader();
  assert.match(turn(4, 500, 540).burn, / 600\/min$/, "4 秒输出 40 个 token");
  for (let i = 0; i < 120; i++) {
    clock.now += 1000;
    assert.match(sample({ output: 540, state: "ready" }).burn, / 600\/min$/, `空闲第 ${i + 1} 秒`);
  }
  for (let i = 0; i < 30; i++) {
    clock.now += 1000;
    assert.match(sample({ output: 540, state: "thinking" }).burn, / 600\/min$/, `下一个回合第 ${i + 1} 秒`);
  }
});

test("Token Rate 和回合时长有关：同样输出 40 个 token，4 秒的回合比 50 秒的回合快", () => {
  assert.match(missionReader().turn(4, 500, 540).burn, / 600\/min$/);
  assert.match(missionReader().turn(50, 500, 540).burn, / 48\/min$/);
});

test("BURN 折线每格一个回合，最新的回合在最右侧；回合之间的读取不改变折线", () => {
  const { clock, sample, turn } = missionReader();
  /** @param {{ burn: string }} r */
  const spark = (r) => r.burn.split(" ")[1];
  assert.equal(spark(sample({ output: 500 })), "▁▁▁▁▁▁", "还没有回合");
  assert.equal(spark(turn(60, 500, 560)), "▁▁▁▁▁█", "60/min");
  clock.now += 5_000;
  assert.equal(spark(sample({ output: 560, state: "ready" })), "▁▁▁▁▁█");
  assert.equal(spark(turn(60, 560, 680)), "▁▁▁▁▅█", "120/min");
  assert.equal(spark(turn(60, 680, 710)), "▁▁▁▅█▃", "30/min");
});

test("BURN 折线只按显示出来的 6 个回合缩放，更早的快速回合不会把后面的回合压平", () => {
  const { turn } = missionReader();
  let output = 500;
  let burn = turn(1, output, (output += 100)).burn;
  assert.match(burn, / 6\.0k\/min$/);
  for (const delta of [60, 80, 100, 120, 140, 160]) burn = turn(60, output, (output += delta)).burn;
  assert.equal(burn, "BURN ▄▅▅▆▇█ 160/min");
});

test("一个回合里 usage 多次更新时，Token Rate 是这个回合到目前为止的平均速率，折线只占一格", () => {
  const { clock, sample } = missionReader();
  sample({ output: 500, state: "working" });
  clock.now += 10_000;
  assert.equal(sample({ output: 600, state: "working" }).burn, "BURN ▁▁▁▁▁█ 600/min", "10 秒 100 个 token");
  clock.now += 10_000;
  assert.equal(sample({ output: 800, state: "working" }).burn, "BURN ▁▁▁▁▁█ 900/min", "20 秒 300 个 token");
  clock.now += 10_000;
  assert.equal(sample({ output: 800, state: "ready" }).burn, "BURN ▁▁▁▁▁█ 600/min", "回合结束：30 秒 300 个 token");
  clock.now += 10_000;
  assert.equal(sample({ output: 800, state: "ready" }).burn, "BURN ▁▁▁▁▁█ 600/min");
});

test("Token Rate 小于 1000 时显示整数，不小于 1000 时显示为 1.2k/min", () => {
  /** @type {Array<[number, RegExp]>} */
  const cases = [[999, / 999\/min$/], [1_000, / 1\.0k\/min$/], [1_234, / 1\.2k\/min$/], [12_345, / 12\.3k\/min$/]];
  for (const [delta, expected] of cases) {
    const { turn } = missionReader();
    assert.match(turn(60, 500, 500 + delta).burn, expected);
  }
});

test("会话历史：两个 thread.id 交替读取时，T+ 和 Token Rate 互不影响", () => {
  const { clock, sample } = missionReader();
  sample({ thread: "a", output: 500, state: "working" });
  clock.now += 10_000;
  sample({ thread: "b", output: 0, state: "working" });
  clock.now += 20_000;
  const a = sample({ thread: "a", output: 560, state: "ready" });
  assert.equal(a.tplus, "T+00:00:30");
  assert.match(a.burn, / 120\/min$/, "a 的回合 30 秒输出 60 个 token");
  clock.now += 10_000;
  const b = sample({ thread: "b", output: 1_000, state: "ready" });
  assert.equal(b.tplus, "T+00:00:30");
  assert.match(b.burn, / 2\.0k\/min$/, "b 的回合 30 秒输出 1000 个 token");
});

test("会话历史：会话数超过上限后，被淘汰的会话再次出现时 T+ 从头开始", () => {
  for (const [others, expected] of /** @type {const} */ ([[31, "T+00:01:00"], [32, "T+00:00:00"]])) {
    const { clock, sample } = missionReader();
    sample({ thread: "first" });
    for (let i = 0; i < others; i++) sample({ thread: `other-${i}` });
    clock.now += 60_000;
    assert.equal(sample({ thread: "first" }).tplus, expected, `另有 ${others} 个会话`);
  }
});

test("会话历史：一直被访问的会话不会被淘汰，最久未访问的会话被淘汰", () => {
  const { clock, sample } = missionReader();
  sample({ thread: "kept" });
  sample({ thread: "evicted" });
  for (let i = 0; i < 100; i++) {
    clock.now += 1000;
    sample({ thread: `other-${i}` });
    assert.notEqual(sample({ thread: "kept" }).tplus, "T+00:00:00", `第 ${i} 个新会话之后`);
  }
  assert.equal(sample({ thread: "kept" }).tplus, "T+00:01:40");
  assert.equal(sample({ thread: "evicted" }).tplus, "T+00:00:00");
});

/**
 * 包含 `<percent>%` 的仪表叶子的颜色；同时确认这个叶子就是仪表 `▕…▏`。
 * @param {UiTree} tree @param {number} percent
 */
function gaugeColor(tree, percent) {
  const leaf = leaves(tree).find((l) => l.text.includes(`${percent}%`));
  assert.match(leaf?.text ?? "", /▕[█░]+▏/);
  return leaf?.color;
}

/** @param {{ context?: number, fiveHour?: number, weekly?: number }} o */
function withUsage(o) {
  const s = fullSnapshot();
  const limit = /** @type {any} */ (s.account.rate_limits[0]);
  if (o.context !== undefined) s.thread.usage.context.used_percentage = o.context;
  if (o.fiveHour !== undefined) limit.primary_limit.used_percent = o.fiveHour;
  if (o.weekly !== undefined) limit.secondary_limit.used_percent = o.weekly;
  return s;
}

test("CTX 仪表在 warning（≥70）和 danger（≥90）时变色", () => {
  const read = reader("mission", { git: () => null });
  const color = (/** @type {number} */ used) => gaugeColor(read(withUsage({ context: used })), used);
  assert.notEqual(color(69), color(70));
  assert.notEqual(color(89), color(90));
  assert.notEqual(color(70), color(90));
  assert.equal(color(70), color(89), "70 和 89 都是 warning");
  assert.equal(color(90), color(112), "超过 100 按 danger");
});

test("5H 和 WK 仪表各自在 warning（≥80）和 danger（≥95）时变色", () => {
  const read = reader("mission", { git: () => null });
  for (const key of /** @type {const} */ (["fiveHour", "weekly"])) {
    const color = (/** @type {number} */ used) => gaugeColor(read(withUsage({ [key]: used })), used);
    assert.notEqual(color(79), color(80), key);
    assert.notEqual(color(94), color(95), key);
    assert.equal(color(80), color(94), key);
    assert.equal(color(95), color(112), key);
  }
  const tree = read(withUsage({ fiveHour: 96, weekly: 31 }));
  assert.notEqual(gaugeColor(tree, 96), gaugeColor(tree, 31), "只有告警的那个仪表变色");
});

/** @param {UiTree} tree 第 1 行的状态标记，例如 `◉ THINKING` */
const markerOf = (tree) => (lines(tree)[0] ?? "").split("  ")[1];

test("Busy 时状态标记每秒在 ◉/○ 之间闪烁", () => {
  for (const state of ["thinking", "working"]) {
    let clock = 1_000_000;
    const read = reader("mission", { now: () => clock, git: () => null });
    const markers = [];
    for (let i = 0; i < 4; i++, clock += 1000) markers.push(markerOf(read(withState(state))));
    for (const m of markers) assert.match(m ?? "", new RegExp(`^[◉○] ${state.toUpperCase()}$`));
    for (let i = 1; i < markers.length; i++) assert.notEqual(markers[i], markers[i - 1], `${state}：第 ${i} 秒切换`);
  }
});

test("空闲语义：同一个非 Busy 的 Snapshot，推进假时钟后再读一次，状态标记不闪烁，T+ 增加", () => {
  let clock = 1_000_000;
  const read = reader("mission", { now: () => clock, git: () => null });
  for (let i = 0; i < 3; i++, clock += 1000) read(withState("thinking"));
  const before = read(withState("ready"));
  clock += 37_000;
  const after = read(withState("ready"));
  assert.equal(markerOf(before), "◉ READY");
  assert.equal(markerOf(after), "◉ READY");
  assert.equal(lines(before)[0]?.split(" ")[0], "T+00:00:03");
  assert.equal(lines(after)[0]?.split(" ")[0], "T+00:00:40");
});

test("空闲时 5H 的重置倒计时随时钟减少", () => {
  let clock = 1_000_000;
  const read = reader("mission", { now: () => clock, git: () => null });
  const reset = () => /⟳(\S+)/.exec(lines(read(fullSnapshot()))[1] ?? "")?.[1];
  assert.equal(reset(), "1h0m");
  clock += 60_000;
  assert.equal(reset(), "59m");
  clock += 59 * 60_000;
  assert.equal(reset(), "0m");
});

test("重置倒计时：不满 1 小时显示分钟，满 1 小时显示时和分，满 1 天显示天和时，向下取整；已过期或无穷远时为 0m", () => {
  // 默认假时钟为 1000 秒；resets_at 是秒
  /** @type {Array<[number, string]>} 距重置的秒数、预期倒计时 */
  const cases = [
    [0, "0m"],
    [59, "0m"],
    [12 * 60 + 59, "12m"],
    [3_600, "1h0m"],
    [(60 + 12) * 60, "1h12m"],
    [86_400 - 1, "23h59m"],
    [(27 * 60 + 59) * 60, "1d3h"],
    [-5, "0m"],
    // 换算成毫秒后溢出为 Infinity
    [1e308, "0m"],
  ];
  const read = reader("mission", { git: () => null });
  for (const [inSec, expected] of cases) {
    const s = fullSnapshot();
    /** @type {any} */ (s.account.rate_limits[0]).primary_limit.resets_at = 1_000 + inSec;
    assert.equal(/⟳(\S+)/.exec(lines(read(s))[1] ?? "")?.[1], expected, `${inSec} 秒`);
  }
});

for (const columns of [100, 80]) {
  test(`${columns} 列终端：每个预设场景都是 2 行，第 1 行有 T+、状态标记和模型，第 2 行三个仪表完整`, () => {
    for (const scenario of SCENARIOS) {
      const out = renderScenario(mission, scenario, { columns, color: false }).replaceAll("\u00a0", " ").split("\n");
      const at = `${scenario.id}\n${out.join("\n")}`;
      assert.equal(out.length, 2, at);
      assert.match(out[0] ?? "", /^T\+\d\d:\d\d:\d\d {2}[◉○] [A-Z-]+ {2}gpt-5\.5/, at);
      assert.match(out[1] ?? "", /^CTX ▕[█░]{5}▏ (\d+%|--) {2}5H ▕[█░]{5}▏ (\d+%|--).* {2}WK ▕[█░]{5}▏ (\d+%|--) {2}BURN /, at);
      assert.doesNotMatch(out.join("\n"), /…/, `${at}\n宽度 ${columns} 时不需要截断`);
    }
  });
}

test("外部文本很长时仍然是 2 行：第 1 行在行尾截断为 …，第 2 行不受影响", () => {
  const s = withState("thinking");
  s.thread.workspace.cwd = `/srv/${"deep/".repeat(20)}very-long-project-name-for-testing`;
  s.thread.model.display_name = "gpt-5.5-codex-max-preview";
  const git = () => ({ root: "/x/p", branch: "feature/an-extremely-long-branch-name-界面測試", dirty: true });
  const tree = reader("mission", { git })(s);
  const out = lines(tree, 78);
  assert.equal(out.length, 2, out.join("\n"));
  assert.match(out[0] ?? "", /^T\+00:00:00 {2}○ THINKING {2}gpt-5\.5-codex-max-preview\/high .*…$/);
  assert.match(out[1] ?? "", /^CTX ▕██░░░▏ 42% {2}5H ▕█░░░░▏ 12% ⟳1h0m {2}WK ▕██░░░▏ 30% {2}BURN ▁▁▁▁▁▁ --$/);
  const narrow = lines(tree, 30);
  assert.equal(narrow.length, 2, narrow.join("\n"));
  assert.match(narrow[1] ?? "", /^CTX ▕██░░░▏ 42% {2}5H ▕█░░.*…$/, "窄到放不下时在行尾截断，不折到下一行");
});

