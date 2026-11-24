// @ts-check
// 会话历史：通过消息处理函数观察。注入一个探针 Theme，把渲染输入里的 history 原样写进 UI Tree。
// 数值在 Mission Control（08）里还会再按显示格式验收一次。
import { test } from "node:test";
import assert from "node:assert/strict";
import { fullSnapshot, plainText, reader } from "./helpers.js";

/** @type {import("../src/themes/index.js").Theme} */
const probe = {
  id: "probe",
  title: "Probe",
  description: "Writes the history render input into the UI Tree.",
  lines: 1,
  render: ({ history }) => JSON.stringify(history),
};

/** 带可控时钟的读取函数，返回解析后的 history */
function probeReader(start = 1_000_000) {
  const clock = { now: start };
  const read = reader("probe", { now: () => clock.now, themes: [probe] });
  /**
   * @param {{ thread?: string, output?: number | null, state?: string }} [o]
   * @returns {import("../src/history.js").History}
   */
  const sample = (o = {}) => {
    const s = /** @type {any} */ (fullSnapshot());
    if (o.thread !== undefined) s.thread.id = o.thread;
    if (o.state !== undefined) s.thread.agent.state = o.state;
    if (o.output === null) delete s.thread.usage.total;
    else if (o.output !== undefined) s.thread.usage.total.output_tokens = o.output;
    return JSON.parse(plainText(read(s)));
  };
  return { clock, sample };
}

test("T+ 从第一次看到会话开始计时，并随时钟增长", () => {
  const { clock, sample } = probeReader();
  assert.equal(sample().elapsedMs, 0);
  clock.now += 2_500;
  assert.equal(sample().elapsedMs, 2_500);
  clock.now += 60_000;
  assert.equal(sample({ state: "ready" }).elapsedMs, 62_500);
});

test("Token Rate：样本少于 2 个时为无", () => {
  const { clock, sample } = probeReader();
  assert.equal(sample({ output: 500 }).tokenRate, null);
  clock.now += 5_000;
  assert.equal(sample({ output: null }).tokenRate, null, "没有 token 统计的读取不算样本");
});

test("Token Rate：会话不满 60 秒时取到目前为止的增量，30 秒内输出 60 个 token 为 60/min", () => {
  const { clock, sample } = probeReader();
  sample({ output: 500 });
  clock.now += 30_000;
  assert.equal(sample({ output: 560 }).tokenRate, 60);
});

test("Token Rate：只取最近 60 秒内的实际增量，不做外推", () => {
  const { clock, sample } = probeReader();
  /** @type {Array<[number, number]>} 距开始的秒数、累计输出 token */
  const reads = [[0, 500], [30, 560], [60, 700], [90, 800]];
  let rate = null;
  for (const [at, output] of reads) {
    clock.now = 1_000_000 + at * 1000;
    rate = sample({ output }).tokenRate;
  }
  assert.equal(rate, 800 - 560, "窗口 [30 s, 90 s]");
});

test("Token Rate：空闲时照常随时钟更新，60 秒内没有新 token 时降到 0", () => {
  const { clock, sample } = probeReader();
  sample({ output: 500, state: "working" });
  clock.now += 20_000;
  assert.equal(sample({ output: 620, state: "working" }).tokenRate, 120);
  clock.now += 50_000;
  assert.equal(sample({ output: 620, state: "ready" }).tokenRate, 0, "窗口 [20 s, 70 s] 内没有增长");
});

test("Token Rate 历史序列：按时间从旧到新列出每次读取时的 Token Rate，不含无", () => {
  const { clock, sample } = probeReader();
  assert.deepEqual(sample({ output: 500 }).rateSeries, []);
  clock.now += 10_000;
  assert.deepEqual(sample({ output: 530 }).rateSeries, [30]);
  clock.now += 10_000;
  assert.deepEqual(sample({ output: 590 }).rateSeries, [30, 90]);
});

test("每个会话的样本数有上限，长时间读取后 Token Rate 仍按 60 秒窗口计算", () => {
  const { clock, sample } = probeReader();
  let last = sample({ output: 0 });
  for (let i = 1; i <= 2_000; i++) {
    clock.now += 1000;
    last = sample({ output: i * 3 });
  }
  assert.equal(last.tokenRate, 180, "60 秒 × 每秒 3 个 token");
  assert.ok(last.rateSeries.length > 0 && last.rateSeries.length < 2_000, `序列长度 ${last.rateSeries.length}`);
});

test("动画帧号：Busy 时按秒递增，非 Busy 时冻结；T+ 照常增长", () => {
  const { clock, sample } = probeReader();
  /** @type {Array<[number, string, number, number]>} 距开始的毫秒数、状态、预期帧号、预期 T+ */
  const reads = [
    [0, "thinking", 0, 0],
    [1_000, "thinking", 1, 1_000],
    [1_600, "working", 1, 1_600],
    [2_000, "working", 2, 2_000],
    [3_000, "ready", 2, 3_000],
    [10_000, "waiting", 2, 10_000],
    [11_000, "thinking", 11, 11_000],
  ];
  for (const [at, state, frame, elapsedMs] of reads) {
    clock.now = 1_000_000 + at;
    assert.deepEqual(
      (({ frame, elapsedMs }) => ({ frame, elapsedMs }))(sample({ state })),
      { frame, elapsedMs },
      `t=${at} ${state}`,
    );
  }
});

test("不同 thread.id 的会话互相隔离", () => {
  const { clock, sample } = probeReader();
  sample({ thread: "a", output: 100 });
  clock.now += 30_000;
  const b = sample({ thread: "b", output: 900 });
  assert.equal(b.elapsedMs, 0);
  assert.equal(b.tokenRate, null);
  const a = sample({ thread: "a", output: 160 });
  assert.equal(a.elapsedMs, 30_000);
  assert.equal(a.tokenRate, 60);
});

test("会话数超过上限后淘汰最久未访问的会话，被淘汰的会话再次出现时 T+ 从头开始", () => {
  const { clock, sample } = probeReader();
  sample({ thread: "kept" });
  sample({ thread: "evicted" });
  for (let i = 0; i < 1_000; i++) {
    clock.now += 1000;
    sample({ thread: `other-${i}` });
    assert.ok(sample({ thread: "kept" }).elapsedMs > 0, "一直被访问的会话不被淘汰");
  }
  assert.equal(sample({ thread: "evicted" }).elapsedMs, 0);
});
