// @ts-check
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateUiTree } from "../src/validate.js";
import { renderScenario, replayScenario } from "../src/preview/index.js";
import { SCENARIOS } from "../src/preview/scenarios.js";
import { aurora } from "../src/themes/aurora.js";
import { colorOf, fullSnapshot, leaves, plainText, reader } from "./helpers.js";

/** @type {import("../src/git.js").GitProbe} */
const dirtyMain = () => ({ root: "/x/myproj", branch: "main", dirty: true });

test("Aurora 从左到右显示 ✦ 模型名和推理等级、项目 ⎇ 分支、上下文进度条和百分比、5h % 和 ⟳ 重置倒计时", () => {
  // 默认假时钟为 1000 秒，fullSnapshot 的 5h 窗口在 4600 秒重置，剩 1 小时
  const text = plainText(reader("aurora", { git: dirtyMain })(fullSnapshot()));
  assert.equal(text, "✦ gpt-5.5 high  myproj ⎇ main*  ▰▰▰▰▱▱▱▱▱▱ 42%  5h 12% ⟳ 1h0m");
});

/** @typedef {import("../types/statusline.js").UiTree} UiTree */

/**
 * 顶层 row 第 index 个 Segment 里可见字符的颜色，按字符顺序展开（合并节点里的每个字符都算一次）。
 * @param {UiTree} tree @param {number} index @param {RegExp} chars 只保留匹配的字符
 * @returns {string[]}
 */
function charColors(tree, index, chars) {
  if (tree === null || typeof tree === "string" || tree.type !== "row") throw new Error("顶层不是 row");
  return leaves(tree.children[index] ?? null).flatMap((leaf) =>
    Array.from(leaf.text)
      .filter((c) => chars.test(c))
      .map(() => String(leaf.color)),
  );
}

/** 模型名里的字符（不含 ✦、NBSP 和 U+2060） */
const MODEL_CHARS = /^[^✦\u00a0\u2060]$/u;

/**
 * 模型名每个字符的颜色：第 0 个 Segment 是 `✦ 模型名 推理等级`，去掉末尾推理等级的字符。
 * @param {UiTree} tree @param {string | null} [reasoning] @returns {string[]}
 */
function modelColors(tree, reasoning = "high") {
  const colors = charColors(tree, 0, MODEL_CHARS);
  return reasoning === null ? colors : colors.slice(0, -reasoning.length);
}

test("推理等级缺失时只显示 ✦ 模型名", () => {
  const s = /** @type {any} */ (fullSnapshot());
  delete s.thread.model.reasoning_level;
  assert.match(plainText(reader("aurora")(s)), /^✦ gpt-5\.5  /);
});

test("样式断言：模型名逐字渐变，至少有两种不同的 hex 颜色", () => {
  const colors = modelColors(reader("aurora")(fullSnapshot()));
  assert.equal(colors.length, "gpt-5.5".length);
  for (const color of colors) assert.match(color, /^#[0-9A-F]{6}$/i);
  assert.ok(new Set(colors).size >= 2, colors.join(" "));
});

/** @param {number} used 上下文用量 */
function withContext(used) {
  const s = fullSnapshot();
  s.thread.usage.context.used_percentage = used;
  return s;
}

/** @param {string} hex @returns {{ r: number, g: number, b: number }} */
function rgb(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

test("上下文进度条逐格渐变：从青绿过渡到琥珀，再到品红", () => {
  const cells = charColors(reader("aurora")(withContext(100)), 2, /^▰$/u);
  assert.equal(cells.length, 10);
  const [teal, amber, magenta] = [rgb(cells[0] ?? ""), rgb(cells[5] ?? ""), rgb(cells[9] ?? "")];
  assert.ok(teal.g > teal.r && teal.b > teal.r, `青绿 ${cells[0]}`);
  assert.ok(amber.r > amber.b && amber.g > amber.b, `琥珀 ${cells[5]}`);
  assert.ok(magenta.r > magenta.g && magenta.b > magenta.g, `品红 ${cells[9]}`);
  assert.equal(new Set(cells).size, 10, "每格颜色都不同");
});

test("进度条颜色随用量变化：用量越高，最右端的已填充格越接近品红", () => {
  const read = reader("aurora");
  const tip = (/** @type {number} */ used) => rgb(charColors(read(withContext(used)), 2, /^▰$/u).at(-1) ?? "");
  assert.ok(tip(20).g > tip(20).r, "低用量是青绿");
  assert.ok(tip(95).r > tip(95).g, "高用量是品红");
});

test("Alert Level：上下文百分比在 69/70、89/90 两侧颜色不同；超过 100 按 danger", () => {
  const read = reader("aurora");
  const color = (/** @type {number} */ used) => colorOf(read(withContext(used)), `${used}%`);
  assert.notEqual(color(69), color(70));
  assert.notEqual(color(89), color(90));
  assert.notEqual(color(69), color(90));
  assert.equal(color(70), color(89));
  assert.equal(color(90), color(112));
});

test("Alert Level：5h 百分比在 79/80、94/95 两侧颜色不同", () => {
  const read = reader("aurora");
  const color = (/** @type {number} */ used) => {
    const s = fullSnapshot();
    /** @type {any} */ (s.account.rate_limits[0]).primary_limit.used_percent = used;
    return colorOf(read(s), `${used}%`);
  };
  assert.notEqual(color(79), color(80));
  assert.notEqual(color(94), color(95));
  assert.equal(color(80), color(94));
});

/** @param {string} state */
function withState(state) {
  const s = fullSnapshot();
  s.thread.agent.state = state;
  return s;
}

test("Busy 时模型名的色相每秒流动一格", () => {
  for (const state of ["thinking", "working"]) {
    let clock = 1_000_000;
    const read = reader("aurora", { now: () => clock });
    const frames = [];
    for (let i = 0; i < 4; i++, clock += 1000) frames.push(modelColors(read(withState(state))));
    for (let i = 1; i < frames.length; i++) {
      const [prev, next] = [frames[i - 1] ?? [], frames[i] ?? []];
      assert.notDeepEqual(next, prev, `${state}：第 ${i} 秒颜色变化`);
      assert.deepEqual(next.slice(0, -1), prev.slice(1), `${state}：第 ${i} 秒向左流动一格`);
    }
  }
});

test("空闲语义：同一个非 Busy 的 Snapshot，60 秒后渐变颜色完全相同，倒计时减少 1 分钟", () => {
  let clock = 1_000_000;
  const read = reader("aurora", { now: () => clock });
  for (let i = 0; i < 3; i++, clock += 1000) read(withState("working"));
  const s = withState("ready");
  // 让 5h 窗口在 1 小时 12 分 30 秒后重置
  /** @type {any} */ (s.account.rate_limits[0]).primary_limit.resets_at = clock / 1000 + 72 * 60 + 30;
  const before = read(s);
  clock += 60_000;
  const after = read(s);
  for (const index of [0, 2]) {
    assert.deepEqual(charColors(after, index, /./u), charColors(before, index, /./u), `Segment ${index} 的颜色不变`);
  }
  assert.match(plainText(before), /⟳ 1h12m$/);
  assert.match(plainText(after), /⟳ 1h11m$/);
});

test("resets_at 缺失时省略倒计时", () => {
  const s = fullSnapshot();
  delete (/** @type {any} */ (s.account.rate_limits[0]).primary_limit.resets_at);
  assert.match(plainText(reader("aurora")(s)), / 5h 12%$/);
});

/** @param {UiTree} tree @returns {number} 非 null 节点数（和校验器的计法一致） */
function countNodes(tree) {
  if (tree === null) return 0;
  if (typeof tree === "string") return 1;
  return 1 + tree.children.reduce((sum, child) => sum + countNodes(child), 0);
}

test("超长的模型名、项目名、分支名：UI Tree 节点数在 256 以内，通过校验器检查，仍是 Aurora 而不是兜底", () => {
  const s = withState("thinking");
  s.thread.model.display_name = "gpt-5.5-codex-".repeat(40);
  s.thread.workspace.cwd = "/x/" + "very-long-project-".repeat(40);
  const git = () => ({ root: s.thread.workspace.cwd, branch: "feat/very-long-branch-".repeat(40), dirty: true });
  let clock = 1_000_000;
  const read = reader("aurora", { git, now: () => clock });
  for (let i = 0; i < 3; i++, clock += 1000) {
    const tree = read(s);
    const result = validateUiTree(tree);
    assert.ok(result.ok, result.ok ? "" : result.error);
    assert.ok(countNodes(tree) <= 256, `节点数 ${countNodes(tree)}`);
    assert.match(plainText(tree), /^✦ gpt-5\.5-codex-gpt/);
    assert.match(plainText(tree), / 5h 12% ⟳ \d/);
    assert.ok(new Set(modelColors(tree)).size >= 2, "合并后仍然是渐变");
  }
});

for (const columns of [100, 80, 40]) {
  test(`${columns} 列终端：每个预设场景的每个 Segment 都完整地出现在同一行`, () => {
    for (const scenario of SCENARIOS) {
      const lines = renderScenario(aurora, scenario, { columns, color: false }).split("\n");
      const tree = replayScenario(aurora, scenario);
      if (tree === null || typeof tree === "string" || tree.type !== "row") throw new Error("顶层不是 row");
      for (const text of tree.children.map(plainText)) {
        assert.ok(
          lines.some((line) => line.replaceAll("\u00a0", " ").includes(text)),
          `${scenario.id}：Segment ${JSON.stringify(text)} 被折断\n${lines.join("\n")}`,
        );
      }
    }
  });
}
