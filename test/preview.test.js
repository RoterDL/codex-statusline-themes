// @ts-check
// preview 命令：画廊、筛选、宽度、颜色开关，以及预设场景的回放。
import { test } from "node:test";
import assert from "node:assert/strict";
import { replayScenario, runPreview } from "../src/preview/index.js";
import { SCENARIO_EPOCH_MS } from "../src/preview/scenarios.js";

/** spec 要求的最少预设场景 */
const REQUIRED_SCENARIOS = ["starting", "idle", "thinking", "context-danger", "limit-exceeded", "minimal"];

/** @param {string} output 画廊里每块的标题行 */
const headers = (output) => output.split("\n").filter((l) => l.startsWith("── "));

test("preview 默认显示全部 Theme 在全部预设场景下的画廊，每块标出 Theme 名和场景名", () => {
  const { code, output } = runPreview([], { columns: 100 });
  assert.equal(code, 0);
  const blocks = headers(output);
  for (const id of REQUIRED_SCENARIOS) {
    assert.ok(
      blocks.some((h) => h.includes("Zen (zen)") && h.includes(`(${id})`)),
      `缺少 Zen × ${id} 这一块：\n${blocks.join("\n")}`,
    );
  }
});

test("回放场景：假时钟按帧的时间戳推进，显示最后一帧", () => {
  /** @type {import("../src/themes/index.js").Theme} 测试用 Theme：显示 5h 用量和距重置的秒数 */
  const probe = {
    id: "probe",
    title: "Probe",
    description: "test",
    lines: 1,
    render: ({ view }) => `${view.fiveHour?.usedPercent}% ${view.fiveHour?.resetsInSec}s`,
  };
  const resetsAt = SCENARIO_EPOCH_MS / 1000 + 600;
  /** @param {number} used */
  const snap = (used) => ({
    account: { rate_limits: [{ limit_id: "codex", primary_limit: { used_percent: used, window_minutes: 300, resets_at: resetsAt } }] },
  });
  const scenario = { id: "probe", title: "Probe", frames: [{ at: 0, snapshot: snap(10) }, { at: 90, snapshot: snap(20) }] };
  assert.equal(replayScenario(probe, scenario), "20% 510s");
});

/** @param {string} output 画廊里的 Statusline 行：去掉 2 列缩进，不换行空格换成普通空格 */
const bodyLines = (output) =>
  output
    .split("\n")
    .filter((l) => l.startsWith("  "))
    .map((l) => l.slice(2).replaceAll(" ", " "));

test("--theme 和 --scenario 只显示选中的那一块", () => {
  const { code, output } = runPreview(["--theme", "zen", "--scenario=idle", "--no-color"], { columns: 100 });
  assert.equal(code, 0);
  assert.deepEqual(headers(output), ["── Zen (zen) · Idle (idle) ──"]);
  assert.deepEqual(bodyLines(output), ["● gpt-5.5 high · acme-app ⎇ master* · ctx 42% · 5h 23% · wk 41%"]);
});

test("--width 是终端宽度：Statusline 按 N − 2 列渲染", () => {
  const idle = (/** @type {string} */ width) =>
    bodyLines(runPreview(["--theme", "zen", "--scenario", "idle", "--width", width, "--no-color"]).output);
  // 第 1 行 "● gpt-5.5 high · acme-app ⎇ master* · ctx 42%" 正好 45 列
  assert.deepEqual(idle("47"), ["● gpt-5.5 high · acme-app ⎇ master* · ctx 42%", "· 5h 23% · wk 41%"]);
  assert.deepEqual(idle("46"), ["● gpt-5.5 high · acme-app ⎇ master*", "· ctx 42% · 5h 23% · wk 41%"]);
});

test("不指定 --width 时使用当前终端宽度", () => {
  const args = ["--theme", "zen", "--scenario", "idle", "--no-color"];
  assert.equal(runPreview(args, { columns: 36 }).output, runPreview([...args, "--width", "36"]).output);
});

test("--no-color 关闭颜色；默认输出颜色", () => {
  assert.ok(runPreview([]).output.includes("\x1b["));
  assert.ok(!runPreview(["--no-color"]).output.includes("\x1b["));
});

test("--help 说明 --width 是终端宽度，Statusline 按 N - 2 列渲染", () => {
  const { code, output } = runPreview(["--help"]);
  assert.equal(code, 0);
  for (const flag of ["--theme", "--scenario", "--width", "--no-color"]) assert.ok(output.includes(flag), flag);
  assert.match(output, /terminal width/i);
  assert.ok(output.includes("N - 2"));
});

test("参数错误时退出码为 2，并列出可选的 Theme 和场景", () => {
  for (const args of [["--theme", "nope"], ["--scenario", "nope"], ["--width", "abc"], ["--width", "2"], ["--width"], ["--bogus"]]) {
    const { code, output } = runPreview(args);
    assert.equal(code, 2, args.join(" "));
    assert.match(output, /Usage: codex-statusline-themes preview/, args.join(" "));
  }
  const { output } = runPreview(["--scenario", "nope"]);
  assert.ok(output.includes("minimal") && output.includes("zen"));
});
