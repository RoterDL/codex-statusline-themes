// @ts-check
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderScenario, replayScenario } from "../src/preview/index.js";
import { renderUiTree } from "../src/render/index.js";
import { SCENARIOS } from "../src/preview/scenarios.js";
import { capsuleTheme } from "../src/themes/capsule.js";
import { fullSnapshot, plainText, reader } from "./helpers.js";

/** @typedef {import("../types/statusline.js").UiTree} UiTree */

/** @type {import("../src/git.js").GitProbe} */
const dirtyMain = () => ({ root: "/x/myproj", branch: "main", dirty: true });

test("Capsule 从左到右显示模型·推理等级、项目 ⎇ 分支、上下文进度条和百分比、5h · wk", () => {
  const text = plainText(reader("capsule", { git: dirtyMain })(fullSnapshot()));
  assert.equal(text, "▐● gpt-5.5 · high▌ ▐myproj ⎇ main*▌ ▐▰▰▰▰▱▱▱▱▱▱ 42%▌ ▐5h 12% · wk 30%▌");
});

/**
 * 包含指定文本的胶囊的背景色：取最内层、纯文本含 text 的带背景 row。
 * @param {UiTree} tree @param {string} text
 * @returns {string | null}
 */
function backgroundOf(tree, text) {
  /** @type {string | null} */
  let found = null;
  /** @param {UiTree} node */
  const walk = (node) => {
    if (node === null || typeof node === "string") return;
    if (node.type === "row" && node.props.background && plainText(node).includes(text)) found = node.props.background;
    for (const child of node.children) walk(child);
  };
  walk(tree);
  if (found === null) throw new Error(`no capsule contains ${JSON.stringify(text)}`);
  return found;
}

/** @param {number} used 上下文用量 */
function withContext(used) {
  const s = fullSnapshot();
  s.thread.usage.context.used_percentage = used;
  return s;
}

/** @param {number} fiveHour @param {number} weekly */
function withLimits(fiveHour, weekly) {
  const s = fullSnapshot();
  const limit = /** @type {any} */ (s.account.rate_limits[0]);
  limit.primary_limit.used_percent = fiveHour;
  limit.secondary_limit.used_percent = weekly;
  return s;
}

test("上下文用量在阈值两侧（69/70、89/90）时，上下文胶囊的 background 不同", () => {
  const read = reader("capsule");
  const bg = (/** @type {number} */ used) => backgroundOf(read(withContext(used)), `${used}%`);
  assert.notEqual(bg(69), bg(70));
  assert.notEqual(bg(89), bg(90));
  assert.notEqual(bg(69), bg(90));
  assert.equal(bg(70), bg(89), "70 和 89 都是 warning");
  assert.equal(bg(90), bg(112), "超过 100 按 danger");
});

test("告警背景只改上下文胶囊，模型胶囊不变", () => {
  const read = reader("capsule");
  assert.equal(backgroundOf(read(withContext(95)), "gpt-5.5"), backgroundOf(read(withContext(10)), "gpt-5.5"));
});

test("限额胶囊的 background 取 5h 和 wk 里更严重的 Alert Level", () => {
  const read = reader("capsule");
  const bg = (/** @type {number} */ fiveHour, /** @type {number} */ weekly) =>
    backgroundOf(read(withLimits(fiveHour, weekly)), `wk ${weekly}%`);
  assert.notEqual(bg(79, 10), bg(80, 10));
  assert.notEqual(bg(94, 10), bg(95, 10));
  assert.equal(bg(10, 80), bg(80, 10), "任一窗口 warning 都变成警告色");
  assert.equal(bg(95, 80), bg(10, 95), "任一窗口 danger 都变成危险色");
  assert.equal(bg(10, 10), bg(79, 79));
});

/** @param {string} state */
function withState(state) {
  const s = fullSnapshot();
  s.thread.agent.state = state;
  return s;
}

/** @param {UiTree} tree 模型胶囊的第一个字符 */
const spinnerOf = (tree) => plainText(tree).slice(1, 2);

test("Busy 时模型胶囊里显示盲文转圈动画，每秒换一帧", () => {
  for (const state of ["thinking", "working"]) {
    let clock = 1_000_000;
    const read = reader("capsule", { now: () => clock });
    const frames = [];
    for (let i = 0; i < 4; i++, clock += 1000) frames.push(spinnerOf(read(withState(state))));
    for (const frame of frames) assert.match(frame, /^[⠀-⣿]$/, `${state}：盲文字符`);
    assert.equal(new Set(frames).size, 4, `${state}：每秒一帧 ${frames.join("")}`);
  }
});

test("空闲时模型胶囊显示静止圆点，不同时间的两次读取得到完全相同的 UI Tree", () => {
  let clock = 1_000_000;
  const read = reader("capsule", { now: () => clock });
  for (let i = 0; i < 3; i++, clock += 1000) read(withState("thinking"));
  const first = read(withState("ready"));
  assert.equal(spinnerOf(first), "●");
  clock += 37_000;
  assert.deepEqual(read(withState("ready")), first);
});

test("可选字段全部缺失时，用 -- 占位上下文，省略项目和限额胶囊", () => {
  const text = plainText(reader("capsule")({ thread: { model: { display_name: "o3" } } }));
  assert.equal(text, "▐● o3▌ ▐▱▱▱▱▱▱▱▱▱▱ --▌");
});

test("没有 git 时项目胶囊只显示项目名；只有一个限额窗口时只显示它", () => {
  const s = fullSnapshot();
  /** @type {any} */ (s.account.rate_limits[0]).secondary_limit = null;
  const text = plainText(reader("capsule", { git: () => null })(s));
  assert.equal(text, "▐● gpt-5.5 · high▌ ▐myproj▌ ▐▰▰▰▰▱▱▱▱▱▱ 42%▌ ▐5h 12%▌");
});

/**
 * 顶层 row 的每颗胶囊的纯文本（去掉 NBSP 和 U+2060 后的可见内容）。
 * @param {UiTree} tree @returns {string[]}
 */
function capsuleTexts(tree) {
  if (tree === null || typeof tree === "string" || tree.type !== "row") throw new Error("顶层不是 row");
  return tree.children.map(plainText);
}

for (const columns of [100, 80]) {
  test(`${columns} 列终端：每个预设场景的每颗胶囊都完整地出现在同一行`, () => {
    for (const scenario of SCENARIOS) {
      const lines = renderScenario(capsuleTheme, scenario, { columns, color: false }).split("\n");
      for (const text of capsuleTexts(replayScenario(capsuleTheme, scenario))) {
        assert.ok(
          lines.some((line) => line.replaceAll("\u00a0", " ").includes(text)),
          `${scenario.id}：胶囊 ${JSON.stringify(text)} 被折断\n${lines.join("\n")}`,
        );
      }
    }
  });
}

test("80 列终端：每个预设场景都在一行内显示模型和上下文用量", () => {
  for (const scenario of SCENARIOS) {
    const lines = renderScenario(capsuleTheme, scenario, { columns: 80, color: false }).split("\n");
    assert.equal(lines.length, 1, `${scenario.id}\n${lines.join("\n")}`);
    assert.match(lines[0] ?? "", /gpt-5\.5/);
    assert.match(lines[0] ?? "", /[▰▱]{10}.(\d+%|--)/);
  }
});

test("窄终端里胶囊整体换到下一行，不从中间断开", () => {
  const scenario = SCENARIOS.find((s) => s.id === "thinking");
  if (!scenario) throw new Error("缺少 thinking 场景");
  const lines = renderScenario(capsuleTheme, scenario, { columns: 44, color: false }).split("\n");
  assert.equal(lines.length, 2);
  for (const text of capsuleTexts(replayScenario(capsuleTheme, scenario))) {
    assert.ok(lines.some((line) => line.replaceAll("\u00a0", " ").includes(text)), `${text}\n${lines.join("\n")}`);
  }
});

test("\u6bd4\u7ec8\u7aef\u8fd8\u5bbd\u7684\u80f6\u56ca\u5728\u884c\u5c3e\u622a\u65ad\u4e3a \u2026\uff0c\u4e0d\u628a\u5269\u4e0b\u7684\u90e8\u5206\u6298\u5230\u4e0b\u4e00\u884c", () => {
  const git = () => ({ root: "/x/acme", branch: "feat/very-long-branch-name-\u754c\u9762\u6e2c\u8a66", dirty: true });
  const s = fullSnapshot();
  s.thread.model.display_name = "gpt-5.5-codex";
  const tree = reader("capsule", { git })(s);
  const lines = renderUiTree(tree, { width: 40, height: 6, color: false }).replaceAll("\u00a0", " ").split("\n");
  assert.deepEqual(
    lines.map((line) => line.slice(0, 5)),
    ["\u2590\u25cf gp", "\u2590acme", "\u2590\u25b0\u25b0\u25b0\u25b0"],
    `\u5206\u652f\u80f6\u56ca\u72ec\u5360\u4e00\u884c\uff0c\u6ca1\u6709\u7eed\u884c\n${lines.join("\n")}`,
  );
  assert.match(lines[1] ?? "", /\u2026$/);
});
