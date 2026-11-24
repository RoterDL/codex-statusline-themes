// @ts-check
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderScenario, replayScenario } from "../src/preview/index.js";
import { renderUiTree } from "../src/render/index.js";
import { SCENARIOS } from "../src/preview/scenarios.js";
import { quest } from "../src/themes/quest.js";
import { colorOf, fullSnapshot, plainText, reader } from "./helpers.js";

/** @type {import("../src/git.js").GitProbe} */
const dirtyMain = () => ({ root: "/x/myproj", branch: "main", dirty: true });

test("Quest 从左到右显示等级职业、HP 红心、MP 菱形、地点和状态", () => {
  const text = plainText(reader("quest", { git: dirtyMain })(fullSnapshot()));
  assert.equal(text, "⚔ Lv.1 Mage  HP ♥♥♥♥♥♥♡♡♡♡  MP ◆◆◆◆◆◆◆◆◆◇  ⚑ myproj@main*  ✧ ready");
});

/** @param {number | undefined} output 累计输出 token；undefined 表示没有 token 统计 */
function withOutput(output) {
  const s = /** @type {any} */ (fullSnapshot());
  if (output === undefined) delete s.thread.usage.total;
  else s.thread.usage.total.output_tokens = output;
  return s;
}

/** @param {import("../types/statusline.js").UiTree} tree */
const levelOf = (tree) => Number(/Lv\.(\d+)/.exec(plainText(tree))?.[1]);

test("等级 = 1 + floor(log2(1 + 累计输出 token / 1000))：输出每翻一倍升 1 级", () => {
  const read = reader("quest");
  /** @type {Array<[number, number]>} */
  const cases = [[0, 1], [999, 1], [1000, 2], [2999, 2], [3000, 3], [7000, 4], [31_000, 6], [1_023_000, 11]];
  for (const [output, level] of cases) assert.equal(levelOf(read(withOutput(output))), level, `output ${output}`);
});

test("累计 token 缺失时为 1 级；等级随累计输出 token 单调不减", () => {
  const read = reader("quest");
  assert.equal(levelOf(read(withOutput(undefined))), 1);
  let previous = 1;
  for (let output = 0; output <= 50_000_000; output = Math.ceil(output * 1.07) + 17) {
    const level = levelOf(read(withOutput(output)));
    assert.ok(level >= previous && level >= 1, `output ${output}: Lv.${level} < Lv.${previous}`);
    previous = level;
  }
  assert.ok(previous > 10 && previous < 20, `5000 万 token 时等级仍然有限：Lv.${previous}`);
});

/** @param {unknown} reasoning 推理等级；undefined 表示缺失 */
function withReasoning(reasoning) {
  const s = /** @type {any} */ (fullSnapshot());
  if (reasoning === undefined) delete s.thread.model.reasoning_level;
  else s.thread.model.reasoning_level = reasoning;
  return s;
}

test("职业由推理等级决定：low/medium/high/xhigh 为 Rogue/Warrior/Mage/Archmage，其他值或缺失时为 Adventurer", () => {
  const read = reader("quest");
  /** @type {Array<[unknown, string]>} */
  const cases = [
    ["low", "Rogue"],
    ["medium", "Warrior"],
    ["high", "Mage"],
    ["xhigh", "Archmage"],
    ["minimal", "Adventurer"],
    ["none", "Adventurer"],
    ["constructor", "Adventurer"],
    [42, "Adventurer"],
    [undefined, "Adventurer"],
  ];
  for (const [reasoning, job] of cases) {
    assert.match(plainText(read(withReasoning(reasoning))), new RegExp(`^⚔ Lv\\.1 ${job}  HP`), String(reasoning));
  }
});

/** @param {number | null} context 上下文用量；null 表示缺失 @param {number | null} fiveHour 5h 用量；null 表示没有限额 */
function withUsage(context, fiveHour) {
  const s = /** @type {any} */ (fullSnapshot());
  if (context === null) s.thread.usage.context = {};
  else s.thread.usage.context.used_percentage = context;
  if (fiveHour === null) s.account.rate_limits = [];
  else s.account.rate_limits[0].primary_limit.used_percent = fiveHour;
  return s;
}

/** @param {import("../types/statusline.js").UiTree} tree @param {"HP" | "MP"} label */
const gaugeOf = (tree, label) => new RegExp(`${label} (\\S+)`).exec(plainText(tree))?.[1];

test("HP 按剩余上下文、MP 按 5h 剩余额度填充 10 格；超过 100% 时为 0 格", () => {
  const read = reader("quest");
  /** @type {Array<[number, string, string]>} */
  const cases = [
    [0, "♥♥♥♥♥♥♥♥♥♥", "◆◆◆◆◆◆◆◆◆◆"],
    [42, "♥♥♥♥♥♥♡♡♡♡", "◆◆◆◆◆◆◇◇◇◇"],
    [91, "♥♡♡♡♡♡♡♡♡♡", "◆◇◇◇◇◇◇◇◇◇"],
    [100, "♡♡♡♡♡♡♡♡♡♡", "◇◇◇◇◇◇◇◇◇◇"],
    [112, "♡♡♡♡♡♡♡♡♡♡", "◇◇◇◇◇◇◇◇◇◇"],
  ];
  for (const [used, hearts, diamonds] of cases) {
    const tree = read(withUsage(used, used));
    assert.equal(gaugeOf(tree, "HP"), hearts, `ctx ${used}`);
    assert.equal(gaugeOf(tree, "MP"), diamonds, `5h ${used}`);
  }
});

test("上下文用量或 5h 限额缺失时，HP 或 MP 显示占位符 --", () => {
  const read = reader("quest");
  assert.equal(gaugeOf(read(withUsage(null, 12)), "HP"), "--");
  assert.equal(gaugeOf(read(withUsage(null, 12)), "MP"), "◆◆◆◆◆◆◆◆◆◇");
  assert.equal(gaugeOf(read(withUsage(42, null)), "HP"), "♥♥♥♥♥♥♡♡♡♡");
  assert.equal(gaugeOf(read(withUsage(42, null)), "MP"), "--");
});

test("红心在上下文用量 70/90 两侧变色：normal、warning、danger 各不相同", () => {
  const read = reader("quest");
  const hp = (/** @type {number} */ used) => colorOf(read(withUsage(used, 10)), "♡");
  assert.notEqual(hp(69), hp(70));
  assert.notEqual(hp(89), hp(90));
  assert.notEqual(hp(69), hp(90));
  assert.equal(hp(70), hp(89), "70 和 89 都是 warning");
  assert.equal(hp(90), hp(112), "超过 100 按 danger");
});

test("菱形在 5h 用量 80/95 两侧变色；只有对应指标告警时才变色", () => {
  const read = reader("quest");
  const mp = (/** @type {number} */ used, ctx = 10) => colorOf(read(withUsage(ctx, used)), "◇");
  assert.notEqual(mp(79), mp(80));
  assert.notEqual(mp(94), mp(95));
  assert.notEqual(mp(79), mp(95));
  assert.equal(mp(80), mp(94), "80 和 94 都是 warning");
  assert.equal(mp(95), mp(112), "超过 100 按 danger");
  assert.equal(mp(10, 95), mp(10, 10), "上下文告警不影响菱形");
  assert.equal(colorOf(read(withUsage(10, 95)), "♥"), colorOf(read(withUsage(10, 10)), "♥"), "限额告警不影响红心");
});

/** @param {string} state */
function withState(state) {
  const s = fullSnapshot();
  s.thread.agent.state = state;
  return s;
}

/** @param {import("../types/statusline.js").UiTree} tree 状态 Segment 的纯文本，去掉末尾的填充空格 */
const statusOf = (tree) => (/✧ .*$/.exec(plainText(tree))?.[0] ?? "").trimEnd();

test("Busy 时状态文字后的省略号逐帧变化，每秒一帧", () => {
  for (const state of ["thinking", "working"]) {
    let clock = 1_000_000;
    const read = reader("quest", { now: () => clock });
    const frames = [];
    for (let i = 0; i < 3; i++, clock += 1000) frames.push(statusOf(read(withState(state))));
    for (const frame of frames) assert.match(frame, new RegExp(`^✧ ${state}\\.{1,3}$`));
    assert.equal(new Set(frames).size, 3, `${state}：${frames.join(" | ")}`);
  }
});

test("空闲时状态静止、没有省略号，不同时间的两次读取得到完全相同的 UI Tree", () => {
  let clock = 1_000_000;
  const read = reader("quest", { now: () => clock });
  for (let i = 0; i < 3; i++, clock += 1000) read(withState("thinking"));
  const first = read(withState("ready"));
  assert.equal(statusOf(first), "✧ ready");
  clock += 37_000;
  assert.deepEqual(read(withState("ready")), first);
});

/**
 * 顶层 row 的每个 Segment 的纯文本。
 * @param {import("../types/statusline.js").UiTree} tree @returns {string[]}
 */
function segmentTexts(tree) {
  if (tree === null || typeof tree === "string" || tree.type !== "row") throw new Error("顶层不是 row");
  return tree.children.map((child) => plainText(child).trimEnd());
}

/** @param {string} text 每一组红心或菱形都是完整的 10 格 */
function assertGroupsWhole(text) {
  for (const run of text.match(/[♥♡]+|[◆◇]+/g) ?? []) assert.equal(run.length, 10, `${run} 被拆开\n${text}`);
}

for (const columns of [100, 80]) {
  test(`${columns} 列终端：每个预设场景的每个 Segment 都完整地出现在同一行，HP 可见`, () => {
    for (const scenario of SCENARIOS) {
      const output = renderScenario(quest, scenario, { columns, color: false }).replaceAll("\u00a0", " ");
      const lines = output.split("\n");
      for (const text of segmentTexts(replayScenario(quest, scenario))) {
        assert.ok(lines.some((line) => line.includes(text)), `${scenario.id}：${JSON.stringify(text)} 被折断\n${output}`);
      }
      assertGroupsWhole(output);
      assert.match(lines[0] ?? "", /HP ([♥♡]{10}|--)/, `${scenario.id}\n${output}`);
    }
  });
}

test("只要宽度放得下最宽的 Segment，一组红心或菱形就不会被拆到两行", () => {
  const tree = reader("quest", { git: dirtyMain })(withState("thinking"));
  // 比 Segment 还窄时，Codex 在行尾用 … 截断，这是截断而不是拆开
  const widest = Math.max(...segmentTexts(tree).map((t) => t.length));
  for (let width = widest; width <= 100; width++) {
    assertGroupsWhole(renderUiTree(tree, { width, height: 20, color: false }).replaceAll("\u00a0", " "));
  }
});
