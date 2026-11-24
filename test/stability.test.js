// @ts-check
// 稳定性：任何 Snapshot 都返回通过校验的 UI Tree；Theme 出错时返回兜底 UI Tree。
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateUiTree } from "../src/validate.js";
import { THEMES } from "../src/themes/index.js";
import { fullSnapshot, leaves, plainText, reader } from "./helpers.js";

const LONG = "x".repeat(100_000);
const NASTY = "gpt\n5\t.5\u001b[31m\r\u0007\u0085";

/** @param {(s: any) => void} mutate */
const mutated = (mutate) => {
  const s = /** @type {any} */ (fullSnapshot());
  mutate(s);
  return s;
};

/** @type {Array<[string, unknown]>} */
const BAD_SNAPSHOTS = [
  ["缺失 Snapshot", undefined],
  ["null", null],
  ["空对象", {}],
  ["数组", [1, 2]],
  ["字符串", "snapshot"],
  ["thread 是数字", { thread: 5 }],
  ["字段类型全错", { account: { rate_limits: "x" }, thread: { model: 1, agent: [], usage: { context: "full" }, workspace: { cwd: 7 } } }],
  ["NaN 和负数", mutated((s) => {
    s.thread.usage.context.used_percentage = NaN;
    s.account.rate_limits[0].primary_limit.used_percent = -5;
    s.account.rate_limits[0].secondary_limit.used_percent = Infinity;
    s.account.rate_limits[0].primary_limit.resets_at = NaN;
  })],
  ["超长字符串", mutated((s) => {
    s.thread.model.display_name = LONG;
    s.thread.model.reasoning_level = LONG;
    s.thread.workspace.cwd = "/" + LONG;
    s.thread.id = LONG;
  })],
  ["超长中文字符串", mutated((s) => {
    s.thread.model.display_name = "界".repeat(50_000);
    s.thread.workspace.cwd = "/界/" + "界".repeat(50_000);
  })],
  ["含控制字符的外部文本", mutated((s) => {
    s.thread.model.display_name = NASTY;
    s.thread.model.reasoning_level = NASTY;
    s.thread.workspace.cwd = `/tmp/${NASTY}`;
    s.thread.agent.state = NASTY;
  })],
  ["用量超过 100%", mutated((s) => {
    s.thread.usage.context.used_percentage = 250;
    s.account.rate_limits[0].primary_limit.used_percent = 112;
    s.account.rate_limits[0].secondary_limit.used_percent = 1e9;
  })],
  ["rate_limits 含 null 和杂项", mutated((s) => {
    s.account.rate_limits = [null, 3, { limit_id: 7, primary_limit: "x" }];
  })],
  ["会抛异常的 getter", { get thread() { throw new Error("boom"); } }],
];

for (const theme of THEMES) {
  for (const [name, snapshot] of BAD_SNAPSHOTS) {
    test(`${theme.id}：${name} → 返回通过校验的 UI Tree`, () => {
      const tree = reader(theme.id)(snapshot);
      const result = validateUiTree(tree);
      assert.ok(result.ok, result.ok ? "" : result.error);
    });
  }
}

test("外部文本里的控制字符（包括 \\n 和 \\t）全部被去掉", () => {
  const tree = reader("zen")(BAD_SNAPSHOTS.find(([n]) => n === "含控制字符的外部文本")?.[1]);
  for (const leaf of leaves(tree)) assert.doesNotMatch(leaf.text, /[\u0000-\u001f\u007f-\u009f]/);
  assert.match(plainText(tree), /gpt5\.5\[31m gpt5\.5\[31m · gpt5\.5\[31m/);
});

test("超长外部文本被截断，UI Tree 远低于上限", () => {
  const tree = reader("zen")(BAD_SNAPSHOTS.find(([n]) => n === "超长字符串")?.[1]);
  assert.ok(JSON.stringify(tree).length < 4096);
});

/** @param {Partial<import("../src/themes/index.js").Theme>} overrides */
const brokenTheme = (overrides) => ({ ...THEMES[0], id: "broken", title: "Broken", ...overrides });

/** @type {Array<[string, import("../src/themes/index.js").Theme]>} */
const BROKEN = [
  ["渲染抛出异常", brokenTheme({ render: () => { throw new Error("boom"); } })],
  ["返回不合法的 UI Tree", brokenTheme({ render: () => /** @type {any} */ ({ type: "row", props: { gap: -1 }, children: [] }) })],
  ["返回带控制字符的叶子", brokenTheme({ render: () => "a\u001bb" })],
  ["返回超过节点上限的 UI Tree", brokenTheme({ render: () => ({ type: "text", children: Array(300).fill("x") }) })],
];

for (const [name, theme] of BROKEN) {
  test(`Theme ${name}时，resources/read 返回只含模型名和 Theme 名的兜底 UI Tree`, () => {
    const s = fullSnapshot();
    s.thread.model.display_name = "gpt\n-5.5";
    const tree = reader("broken", { themes: [theme] })(s);
    assert.ok(validateUiTree(tree).ok);
    assert.equal(plainText(tree), "gpt-5.5 · Broken");
  });
}

test("兜底 UI Tree 在 Snapshot 不可用时用 Codex 代替模型名", () => {
  const theme = BROKEN[0]?.[1];
  assert.ok(theme);
  const tree = reader("broken", { themes: [theme] })(null);
  assert.equal(plainText(tree), "Codex · Broken");
});
