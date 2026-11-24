// @ts-check
// 渲染 seam 的兼容性测试：UI Tree 进、终端文本出。
// 布局用例移植自 Codex 0.172.0 codex-rs/tui/src/ui_tree_tests.rs（行号见各用例注释），
// 期望值照抄上游断言；上游用 painted_rows 取文本（去掉行尾空格），这里用 color: false 的输出对应。
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderUiTree } from "../src/render/index.js";

/**
 * @param {any} tree @param {number} width @param {number} height
 * @returns {string[]}
 */
function rows(tree, width, height) {
  const text = renderUiTree(tree, { width, height, color: false });
  return text === "" ? [] : text.split("\n");
}

test("上游 508：空白跨样式叶子折叠，\\n 强制换行", () => {
  const tree = { type: "text", children: ["  build\t", { type: "bold", children: ["  ready  "] }, "\nnext"] };
  assert.deepEqual(rows(tree, 20, 2), ["build ready", "next"]);
});

test("上游 577（回归用例）：nowrap row 先给右侧兄弟留位置，左侧在连字符处折行", () => {
  const tree = { type: "row", props: { gap: 1 }, children: ["aa-bb", "!"] };
  assert.deepEqual(rows(tree, 6, 2), ["aa-  !", "bb"]);
});

test("上游 22：row 按 gap 插入间距，超大 gap 被截断", () => {
  /** @type {Array<[number, string]>} */
  const cases = [[0, "AB"], [1, "A B"], [2, "A  B"], [Number.MAX_SAFE_INTEGER, "A  …"]];
  for (const [gap, expected] of cases) {
    const tree = { type: "row", props: { gap }, children: ["A", "B"] };
    assert.deepEqual(rows(tree, 4, 1), [expected], `gap ${gap}`);
  }
});

test("上游 641：前面的兄弟只给后面的兄弟留最小宽度，剩余宽度可以多占", () => {
  const tree = { type: "row", props: { gap: 0 }, children: ["aaa a bb", "aaa a bb"] };
  assert.deepEqual(rows(tree, 10, 3), ["aaa a  aaa", "bb     a", "       bb"]);
});

test("上游 557：带样式的文本在 nowrap row 分给它的宽度里折行", () => {
  const href = "https://example.com/build";
  const tree = {
    type: "row",
    props: { gap: 1 },
    children: [
      ">",
      { type: "text", children: ["bui", { type: "bold", children: ["ld "] }, { type: "link", props: { href }, children: ["was green"] }] },
      "!",
    ],
  };
  assert.deepEqual(rows(tree, 10, 4), ["> build  !", "  was", "  green"]);
});

test("上游 583：wrap row 把子节点整体移到下一行，不换行空格不断开", () => {
  const href = "https://example.com/pull/123";
  const tree = {
    type: "row",
    props: { gap: 1, wrap: "wrap" },
    children: [
      "gpt-5",
      { type: "row", props: { gap: 1 }, children: ["a1b2c3d", { type: "link", props: { href }, children: ["PR\u00a0#123"] }] },
    ],
  };
  assert.deepEqual(rows(tree, 21, 4), ["gpt-5 a1b2c3d PR\u00a0#123"]);
  assert.deepEqual(rows(tree, 20, 4), ["gpt-5", "a1b2c3d PR\u00a0#123"]);
  assert.deepEqual(rows(tree, 12, 4), ["gpt-5", "a1b2c3d PR\u00a0…"]);
});

test("上游 498：wrap row 按子节点的首选宽度分 band", () => {
  const tree = { type: "row", props: { gap: 1, wrap: "wrap" }, children: ["ab\ncd", "界界"] };
  assert.deepEqual(rows(tree, 4, 8), ["ab", "cd", "界界"]);
  assert.deepEqual(rows("a界\nnext", 3, 1), ["a…"]);
});

test("上游 536：嵌套的 wrap row 在 nowrap row 分到的宽度里换行，溢出时截断", () => {
  const tree = {
    type: "row",
    props: { gap: 0 },
    children: [
      ">",
      {
        type: "link",
        props: { href: "https://example.com" },
        children: [{ type: "row", props: { gap: 0, wrap: "wrap" }, children: ["12345", "67"] }],
      },
    ],
  };
  assert.deepEqual(rows(tree, 6, 2), [">12345", " 67"]);
  assert.deepEqual(rows(tree, 4, 2), [">12…", " 67"]);
  assert.deepEqual(rows(tree, 6, 1), [">1234…"]);
});

test("上游 611：作者换行、空行和折叠空白", () => {
  const tree = {
    type: "text",
    children: [
      "  ready  \t",
      { type: "bold", children: ["  now"] },
      "\r",
      "\n\n",
      { type: "link", props: { href: "https://example.com/pr/42" }, children: ["PR \t", "#42\u0007"] },
      "\nmore",
    ],
  };
  assert.deepEqual(rows(tree, 8, 4), ["ready", "now", "", "PR #42…"]);
});

test("上游 123：只有溢出时 … 才占宽度；放不下的宽字符被丢掉", () => {
  const row = { type: "row", props: { gap: 1 }, children: ["abcde", null] };
  assert.deepEqual(rows(row, 1, 1), ["…"]);
  assert.deepEqual(rows(row, 4, 1), ["abc…"]);
  assert.deepEqual(rows(row, 5, 1), ["abcde"]);
  assert.deepEqual(rows("a界界", 4, 1), ["a界…"]);
});

test("上游 165：行数用完时在最后一行标出纵向溢出", () => {
  assert.deepEqual(rows({ type: "bold", children: ["\u00ad\na"] }, 1, 1), ["…"]);
  const tree = { type: "row", props: { gap: 0 }, children: [`\u001b[2Jok\n${"x".repeat(1024)}`, "!"] };
  assert.deepEqual(rows(tree, 4, 1), ["ok …"]);
});

test("默认最多 2 行，第 2 行末尾用 … 标出溢出", () => {
  assert.deepEqual(rows("one\ntwo\nthree", 10, 2), ["one", "two…"]);
  assert.equal(renderUiTree("one\ntwo\nthree", { width: 10, color: false }), "one\ntwo…");
});

test("上游 133：零宽子节点不进 row，也不给 … 上样式", () => {
  /** @param {string} text */
  const row = (text) => ({ type: "row", props: { gap: 0 }, children: [text] });
  const children = [row("x"), { type: "bold", children: ["\u0301"] }, row("yz")];
  assert.deepEqual(rows({ type: "text", children }, 2, 1), ["x…"]);
  assert.deepEqual(rows({ type: "row", props: { gap: 1 }, children }, 4, 1), ["x yz"]);
  assert.deepEqual(rows({ type: "text", children: ["A", { type: "bold", children: ["\u00adBB"] }] }, 2, 1), ["A…"]);
  assert.deepEqual(rows({ type: "text", children: [{ type: "bold", children: ["\u00ad"] }, "AB"] }, 1, 1), ["…"]);
});

test("上游 650：连字符规则跨样式生效；软连字符后不断；CJK 字符之间可断", () => {
  /** @type {Array<[string, string, string[]]>} */
  const cases = [
    ["1-", "2", ["1-", "2"]],
    ["--", "help", ["-…"]],
    ["a\u00ad", "bc", ["a…"]],
    ["中", "文", ["中", "文"]],
  ];
  for (const [prefix, suffix, expected] of cases) {
    const tree = { type: "text", children: [{ type: "bold", children: [prefix] }, suffix] };
    assert.deepEqual(rows(tree, 2, 3), expected, `${prefix}|${suffix}`);
  }
});

test("不换行空格只挡住它自己的位置：连字符后仍可断，加 U+2060 才能挡住", () => {
  assert.deepEqual(rows("ab\u00a0cd-ef", 6, 2), ["ab\u00a0cd-", "ef"]);
  assert.deepEqual(rows("ab\u00a0cd-\u2060ef", 6, 2), ["ab\u00a0cd…"]);
  assert.deepEqual(rows("~/proj/sub", 6, 2), ["~/", "proj/…"]);
});

test("上游 118、94：半角浊音片假名和 CJK 宽字符按列宽排布", () => {
  assert.deepEqual(rows("ｶﾞ", 2, 1), ["ｶﾞ"]);
  const tree = {
    type: "row",
    props: { gap: 1 },
    children: ["界", { type: "link", props: { href: "https://example.com/pr/42" }, children: [{ type: "text", children: ["PR #42"] }] }],
  };
  assert.deepEqual(rows(tree, 16, 1), ["界 PR #42"]);
  // 宽 8 时链接文本在分到的 5 列里折成两行，超出行数上限，所以第 1 行末尾标 …
  assert.deepEqual(rows(tree, 8, 1), ["界 PR…"]);
});

test("上游 176：超长叶子只保留 16 KiB 以内的 UTF-8 前缀", () => {
  const prefix = "x".repeat(16 * 1024 - 1);
  assert.deepEqual(rows(`${prefix}界tail`, 16 * 1024, 1), [prefix]);
});

test("上游 400：叶子里的终端控制序列被整段去掉", () => {
  const tree = {
    type: "text",
    children: [
      "\u001b[31mre\rd\u001b[0m \u001b]8;;https://example.com\u0007label\u001b]8;;\u001b\\\u0007",
      " \u001b[31",
      { type: "link", props: { href: "https://example.com/ready" }, children: ["Ready"] },
    ],
  };
  assert.deepEqual(rows(tree, 40, 1), ["red label Ready"]);
});

test("上游 452：折叠空白跨叶子和内嵌 row，切分处的空白消失", () => {
  const href = "https://example.com/build";
  const tree = {
    type: "text",
    children: [
      "a",
      { type: "link", props: { href }, children: ["\t"] },
      "\u001b[31m",
      "  b",
      { type: "link", props: { href }, children: [" "] },
      { type: "row", props: { gap: 0 }, children: [" c "] },
      " d",
    ],
  };
  assert.deepEqual(rows(tree, 10, 1), ["a bcd"]);
});

test("上游 413：跨叶子的字素簇合并后按一个字素排布", () => {
  const url = "https://example.com/a";
  /** @param {string} href @param {string} text */
  const link = (href, text) => ({ type: "link", props: { href }, children: [text] });
  const tree = {
    type: "text",
    children: [
      { type: "bold", children: [{ type: "row", props: { gap: 0 }, children: ["R"] }, "e"] },
      { type: "italic", children: [] },
      "\u0301",
      link(url, "👩"),
      link(url, "\u200d💻"),
      link(url, "👩"),
      link("https://example.com/b", "\u200d💻"),
      { type: "bold", children: ["\u0600"] },
      " x",
      link(url, "तक्क"),
      "\u0301",
    ],
  };
  assert.deepEqual(rows(tree, 20, 1), ["Re\u0301👩\u200d💻👩\u200d💻\u0600 xतक्क\u0301"]);
  // 两个 ZWJ emoji 各占 2 列，"\u0600 " 占 2 列：宽 9 时 x 放不下
  assert.deepEqual(rows(tree, 9, 1), ["Re\u0301👩\u200d💻👩\u200d💻\u0600 …"]);
});
