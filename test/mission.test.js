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

test("第 2 行是 CTX、5H（加重置倒计时 ⟳）、WK 三个仪表和 BURN；样本不足时 Token Rate 为 --", () => {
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
  /** @param {{ thread?: string, output?: number }} [o] */
  const sample = (o = {}) => {
    const s = fullSnapshot();
    if (o.thread !== undefined) s.thread.id = o.thread;
    if (o.output !== undefined) s.thread.usage.total.output_tokens = o.output;
    const [line1 = "", line2 = ""] = lines(read(s));
    return { tplus: line1.split(" ")[0], burn: line2.slice(line2.indexOf("BURN")) };
  };
  return { clock, sample };
}

test("会话历史：30 秒内输出 60 个 token 时显示 60/min；样本只有 1 个时为 --", () => {
  const { clock, sample } = missionReader();
  assert.match(sample({ output: 500 }).burn, / --$/);
  clock.now += 30_000;
  assert.match(sample({ output: 560 }).burn, / 60\/min$/);
});

test("Token Rate 小于 1000 时显示整数，不小于 1000 时显示为 1.2k/min", () => {
  /** @type {Array<[number, RegExp]>} */
  const cases = [[999, / 999\/min$/], [1_000, / 1\.0k\/min$/], [1_234, / 1\.2k\/min$/], [12_345, / 12\.3k\/min$/]];
  for (const [delta, expected] of cases) {
    const { clock, sample } = missionReader();
    sample({ output: 500 });
    clock.now += 30_000;
    assert.match(sample({ output: 500 + delta }).burn, expected);
  }
});

test("BURN 折线随 Token Rate 历史序列变化，最新的值在最右侧", () => {
  const { clock, sample } = missionReader();
  sample({ output: 0 });
  /** @type {string[]} */
  const sparks = [];
  for (const output of [10, 20, 400, 410]) {
    clock.now += 1_000;
    sparks.push(sample({ output }).burn.split(" ")[1] ?? "");
  }
  for (const spark of sparks) assert.match(spark, /^[▁▂▃▄▅▆▇█]{6}$/);
  assert.equal(sparks[2]?.at(-1), "█", "到目前为止最大的值画满格");
  assert.notEqual(sparks[2], sparks[1]);
});

test("会话历史：两个 thread.id 交替读取时，T+ 和 Token Rate 互不影响", () => {
  const { clock, sample } = missionReader();
  sample({ thread: "a", output: 500 });
  clock.now += 10_000;
  sample({ thread: "b", output: 0 });
  clock.now += 20_000;
  const a = sample({ thread: "a", output: 560 });
  assert.equal(a.tplus, "T+00:00:30");
  assert.match(a.burn, / 60\/min$/);
  clock.now += 10_000;
  const b = sample({ thread: "b", output: 1_000 });
  assert.equal(b.tplus, "T+00:00:30");
  assert.match(b.burn, / 1\.0k\/min$/);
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

