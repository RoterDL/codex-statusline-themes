// @ts-check
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderScenario } from "../src/preview/index.js";
import { SCENARIOS } from "../src/preview/scenarios.js";
import { renderUiTree } from "../src/render/index.js";
import { vitals } from "../src/themes/vitals.js";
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

test("正常样例渲染为 2 行：第 1 行是 HR、心电波形、SpO₂、BP、模型·推理等级，第 2 行是 BED 和 T+", () => {
  const out = lines(reader("vitals", { git: dirtyMain })(fullSnapshot()));
  assert.deepEqual(out, [
    "♥ HR --  ⠄⠄⠄⠄⠄⠄⠄⠄⠄⠄  SpO₂ 58%  BP 12/30  gpt-5.5·high",
    "BED myproj ⎇ main*  T+00:00:00",
  ]);
});

/**
 * 带可控时钟的 Vitals 读取函数；sample() 读取一次，返回 UI Tree 和渲染后的各行。
 * @param {import("../src/git.js").GitProbe} [git]
 */
function vitalsReader(git = () => null) {
  const clock = { now: 1_000_000 };
  const read = reader("vitals", { now: () => clock.now, git });
  /** @param {(s: ReturnType<typeof fullSnapshot>) => void} [edit] 在 fullSnapshot() 上改字段 */
  const sample = (edit) => {
    const s = fullSnapshot();
    edit?.(s);
    const tree = read(s);
    return { tree, out: lines(tree) };
  };
  return { clock, sample };
}

/** @param {string[]} out 渲染后的各行；取出第 1 行 `♥ HR <值>` 的值 */
const hrOf = (out) => /^♥ HR (\S+)/.exec(out[0] ?? "")?.[1];

/**
 * @param {number} n @param {string} state
 * @returns {(s: ReturnType<typeof fullSnapshot>) => void} 把累计输出 token 设为 n，agent 状态设为 state
 */
const reading = (n, state) => (s) => {
  s.thread.usage.total.output_tokens = n;
  s.thread.agent.state = state;
};

test("HR 是 Token Rate 换算成每秒的整数：回合 30 秒输出 300 个 token 时为 10；还没有回合时为 --；回合之间保持", () => {
  const { clock, sample } = vitalsReader();
  assert.equal(hrOf(sample(reading(500, "working")).out), "--");
  clock.now += 30_000;
  assert.equal(hrOf(sample(reading(800, "ready")).out), "10");
  clock.now += 120_000;
  assert.equal(hrOf(sample(reading(800, "ready")).out), "10", "空闲 2 分钟后仍是上一个回合的值");
});

test("HR 四舍五入到整数：89/min 为 1，90/min 为 2", () => {
  for (const [delta, expected] of /** @type {const} */ ([[89, "1"], [90, "2"]])) {
    const { clock, sample } = vitalsReader();
    sample(reading(500, "working"));
    clock.now += 60_000;
    assert.equal(hrOf(sample(reading(500 + delta, "ready")).out), expected, `${delta}/min`);
  }
});

test("SpO₂ 是剩余上下文 %，BP 是 5h/周用量 %", () => {
  const { sample } = vitalsReader();
  const { out } = sample((s) => {
    s.thread.usage.context.used_percentage = 93;
    const limit = /** @type {any} */ (s.account.rate_limits[0]);
    limit.primary_limit.used_percent = 23;
    limit.secondary_limit.used_percent = 9;
  });
  assert.match(out[0] ?? "", / {2}SpO₂ 7% {2}BP 23\/9 {2}/);
});

test("数据缺失时 HR、BP 显示占位符 --，第一轮结束之前 SpO₂ 为 100%；没有推理等级时只显示模型；不在仓库里时不显示分支", () => {
  const { sample } = vitalsReader();
  const { out } = sample((s) => {
    s.account.rate_limits = [];
    s.thread.usage = /** @type {any} */ ({ context: {} });
    s.thread.model = /** @type {any} */ ({ display_name: "gpt-5.5", provider: "openai" });
  });
  assert.deepEqual(out, [
    "♥ HR --  ⠄⠄⠄⠄⠄⠄⠄⠄⠄⠄  SpO₂ 100%  BP --/--  gpt-5.5",
    "BED myproj  T+00:00:00",
  ]);
});

test("只有 5h 窗口时，BP 缺失的周用量显示 --", () => {
  const { sample } = vitalsReader();
  const { out } = sample((s) => {
    delete (/** @type {any} */ (s.account.rate_limits[0]).secondary_limit);
  });
  assert.match(out[0] ?? "", / {2}BP 12\/-- {2}/);
});

/** @param {{ context?: number, fiveHour?: number, weekly?: number }} o @returns {(s: ReturnType<typeof fullSnapshot>) => void} */
const usage = (o) => (s) => {
  const limit = /** @type {any} */ (s.account.rate_limits[0]);
  if (o.context !== undefined) s.thread.usage.context.used_percentage = o.context;
  if (o.fiveHour !== undefined) limit.primary_limit.used_percent = o.fiveHour;
  if (o.weekly !== undefined) limit.secondary_limit.used_percent = o.weekly;
};

/**
 * 第 2 行（"\n" 之后）的全部非空白叶子的颜色。
 * @param {UiTree} tree @returns {Array<string | null>}
 */
function line2Colors(tree) {
  const all = leaves(tree);
  const start = all.findIndex((l) => l.text === "\n");
  assert.ok(start >= 0, "两行之间有 \\n");
  return all.slice(start + 1).filter((l) => l.text.trim() !== "").map((l) => l.color);
}

/** @param {string | null} color @returns {boolean} 是否是红色：#RRGGBB 里 R 高、G 和 B 低 */
function isRed(color) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color ?? "");
  if (!m) return false;
  const [r, g, b] = m.slice(1).map((h) => parseInt(h, 16));
  return (r ?? 0) >= 0xc0 && (g ?? 255) <= 0x60 && (b ?? 255) <= 0x60;
}

test("danger 样例：第 2 行末尾追加 ALARM 和对应指标，整行变红", () => {
  const { sample } = vitalsReader(dirtyMain);
  const { tree, out } = sample(usage({ context: 93 }));
  assert.equal(out.length, 2, out.join("\n"));
  assert.equal(out[1], "BED myproj ⎇ main*  T+00:00:00  ▲ ALARM ctx 93%");
  const colors = line2Colors(tree);
  assert.ok(colors.length > 0 && colors.every(isRed), JSON.stringify(colors));
});

test("多个指标达到 danger 时，ALARM 按 ctx、5h、wk 的顺序列出全部 danger 指标", () => {
  const { sample } = vitalsReader();
  const { out } = sample(usage({ context: 90, fiveHour: 112, weekly: 95 }));
  assert.match(out[1] ?? "", / {2}▲ ALARM ctx 90% 5h 112% wk 95%$/);
  assert.match(sample(usage({ weekly: 101 })).out[1] ?? "", / {2}▲ ALARM wk 101%$/);
});

test("正常和 warning 样例里没有 ALARM，第 2 行不是红色", () => {
  const { sample } = vitalsReader(dirtyMain);
  for (const o of [{}, { context: 89, fiveHour: 94, weekly: 94 }]) {
    const { tree, out } = sample(usage(o));
    assert.equal(out.length, 2, out.join("\n"));
    assert.doesNotMatch(out.join("\n"), /ALARM/, JSON.stringify(o));
    assert.match(out[1] ?? "", /^BED myproj ⎇ main\* {2}T\+\d\d:\d\d:\d\d$/);
    assert.ok(!line2Colors(tree).some(isRed), JSON.stringify(o));
  }
});

/** @param {string[]} out 渲染后的各行；取出第 1 行的心电波形 */
const waveOf = (out) => (out[0] ?? "").split("  ")[1] ?? "";
/** @param {string} state @returns {(s: ReturnType<typeof fullSnapshot>) => void} */
const agent = (state) => (s) => {
  s.thread.agent.state = state;
};

test("Busy 时心电波形每秒向左滚动一格，最新的一格出现在最右侧", () => {
  for (const state of ["thinking", "working"]) {
    const { clock, sample } = vitalsReader();
    /** @type {string[]} */
    const waves = [];
    for (let i = 0; i < 4; i++, clock.now += 1_000) waves.push(waveOf(sample(agent(state)).out));
    for (const wave of waves) assert.match(wave, /^[⡀⠄⠂⠁]{10}$/, state);
    for (let i = 1; i < waves.length; i++) {
      const [prev = "", cur = ""] = [waves[i - 1], waves[i]];
      assert.notEqual(cur, prev, `${state}：第 ${i} 秒滚动`);
      assert.equal(Array.from(cur).slice(0, -1).join(""), Array.from(prev).slice(1).join(""), `${state}：第 ${i} 秒左移一格`);
    }
  }
});

test("心电波形用盲文点阵画成：一个周期里从最低的 ⡀ 到最高的 ⠁ 四级都会出现", () => {
  const { clock, sample } = vitalsReader();
  const seen = new Set();
  for (let i = 0; i < 20; i++, clock.now += 1_000) for (const ch of waveOf(sample(agent("working")).out)) seen.add(ch);
  assert.deepEqual([...seen].sort(), ["⠁", "⠂", "⠄", "⡀"].sort());
});

test("空闲语义：同一个非 Busy 的 Snapshot，推进假时钟后再读一次，波形是相同的平线，T+ 增加", () => {
  const { clock, sample } = vitalsReader();
  for (let i = 0; i < 3; i++, clock.now += 1_000) sample(agent("thinking"));
  const before = sample(agent("ready")).out;
  clock.now += 37_000;
  const after = sample(agent("ready")).out;
  assert.equal(waveOf(before), "⠄".repeat(10));
  assert.equal(waveOf(after), "⠄".repeat(10));
  assert.match(before[1] ?? "", / {2}T\+00:00:03$/);
  assert.match(after[1] ?? "", / {2}T\+00:00:40$/);
});

/** 会触发报警的预设场景：上下文 93%；5h 112%、周 101% */
const ALARM_SCENARIOS = new Map([["context-danger", "ctx 93%"], ["limit-exceeded", "5h 112% wk 101%"]]);

for (const columns of [100, 80]) {
  test(`${columns} 列终端：每个预设场景都是 2 行，第 1 行有 HR、波形、SpO₂、BP 和模型，第 2 行有 BED 和 T+，只有报警场景有 ALARM`, () => {
    assert.ok([...ALARM_SCENARIOS.keys()].every((id) => SCENARIOS.some((s) => s.id === id)), "报警场景存在");
    for (const scenario of SCENARIOS) {
      const out = renderScenario(vitals, scenario, { columns, color: false }).replaceAll("\u00a0", " ").split("\n");
      const at = `${scenario.id}\n${out.join("\n")}`;
      assert.equal(out.length, 2, at);
      assert.match(out[0] ?? "", /^♥ HR (\d+|--) {2}[⡀⠄⠂⠁]{10} {2}SpO₂ (\d+%|--) {2}BP (\d+|--)\/(\d+|--) {2}gpt-5\.5/, at);
      const alarm = ALARM_SCENARIOS.get(scenario.id);
      const tail = alarm === undefined ? "" : ` {2}▲ ALARM ${alarm}`;
      assert.match(out[1] ?? "", new RegExp(`^BED acme-app( ⎇ master\\*)? {2}T\\+\\d\\d:\\d\\d:\\d\\d${tail}$`), at);
      assert.doesNotMatch(out.join("\n"), /…/, `${at}\n宽度 ${columns} 时不需要截断`);
    }
  });
}

test("外部文本很长时仍然是 2 行：两行各自在行尾截断为 …，不折到下一行", () => {
  const { sample } = vitalsReader(() => ({ root: "/x/p", branch: "feature/an-extremely-long-branch-name-界面測試", dirty: true }));
  const { tree } = sample((s) => {
    s.thread.model.display_name = `gpt-5.5-codex-max-preview-${"x".repeat(40)}`;
    s.thread.usage.context.used_percentage = 95;
  });
  const out = lines(tree, 78);
  assert.equal(out.length, 2, out.join("\n"));
  assert.match(out[0] ?? "", /^♥ HR -- {2}⠄{10} {2}SpO₂ 5% {2}BP 12\/30 {2}gpt-5\.5-codex.*…$/);
  assert.match(out[1] ?? "", /^BED p ⎇ feature\/an-extremely-long-branch-name-界面測試\* {2}T\+00:00:00 {2}▲.*…$/);
});
