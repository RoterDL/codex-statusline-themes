// @ts-check
// 渲染 seam 的补充测试：颜色开关、hex 转 truecolor 和 256 色、16 色时的降级、字符宽度。
// 样式断言先把输出里的 SGR 序列解析回逐格样式，再和 Codex 0.172.0 上游测试的期望对比。
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderUiTree } from "../src/render/index.js";

/**
 * @typedef {{ ch: string, fg: string | null, bg: string | null, bold: boolean, italic: boolean, underline: boolean }} Cell
 */

/**
 * 把一行带 SGR 的输出解析成逐字符的样式。颜色记为 "ansi:N"、"idx:N"、"rgb:R,G,B"，默认色为 null。
 * 链接的 OSC 8 序列直接跳过。
 * @param {string} line
 * @returns {Cell[]}
 */
function cells(line) {
  /** @type {Cell[]} */
  const out = [];
  /** @type {Omit<Cell, "ch">} */
  let style = { fg: null, bg: null, bold: false, italic: false, underline: false };
  const reset = () => ({ fg: null, bg: null, bold: false, italic: false, underline: false });
  const pattern = /\u001b\[([0-9;]*)m|\u001b\]8;[^\u001b]*\u001b\\|([^\u001b])/gu;
  for (const m of line.matchAll(pattern)) {
    if (m[2] !== undefined) {
      out.push({ ch: m[2], ...style });
      continue;
    }
    if (m[1] === undefined) continue;
    const codes = m[1] === "" ? [0] : m[1].split(";").map(Number);
    for (let i = 0; i < codes.length; i++) {
      const c = /** @type {number} */ (codes[i]);
      if (c === 0) style = reset();
      else if (c === 1) style.bold = true;
      else if (c === 3) style.italic = true;
      else if (c === 4) style.underline = true;
      else if (c >= 30 && c <= 37) style.fg = `ansi:${c - 30}`;
      else if (c >= 40 && c <= 47) style.bg = `ansi:${c - 40}`;
      else if (c === 38 || c === 48) {
        const key = c === 38 ? "fg" : "bg";
        if (codes[i + 1] === 5) {
          style[key] = `idx:${codes[i + 2]}`;
          i += 2;
        } else {
          style[key] = `rgb:${codes.slice(i + 2, i + 5).join(",")}`;
          i += 4;
        }
      } else throw new Error(`unexpected SGR ${c}`);
    }
  }
  return out;
}

/** @param {any} tree @param {import("../src/render/index.js").RenderOptions} options */
function styled(tree, options) {
  return cells(renderUiTree(tree, options));
}

test("关闭颜色时不输出任何转义序列", () => {
  /** @type {import("../types/statusline.js").UiTree} */
  const tree = {
    type: "row",
    props: { gap: 1, background: "#1020f0" },
    children: [
      { type: "text", props: { color: "status-model", weight: "bold", italic: true, underline: true }, children: ["gpt"] },
      { type: "link", props: { href: "https://example.com" }, children: ["link"] },
      { type: "text", props: { color: "red" }, children: ["!"] },
    ],
  };
  const text = renderUiTree(tree, { width: 40, color: false });
  assert.equal(text, "gpt link !");
  assert.doesNotMatch(text, /\u001b/);
  // 打开颜色时同一棵树确实带有转义序列
  assert.match(renderUiTree(tree, { width: 40 }), /\u001b\[/);
});

test("上游 264：hex 前景和 row 背景输出为 truecolor，间距格保留 row 背景", () => {
  const tree = {
    type: "row",
    props: { gap: 1, background: "#1020F0" },
    children: [{ type: "text", props: { color: "#AB12f0" }, children: ["a"] }, "b"],
  };
  const out = styled(tree, { width: 3 });
  assert.deepEqual(
    out.map((c) => [c.ch, c.fg, c.bg]),
    [
      ["a", "rgb:171,18,240", "rgb:16,32,240"],
      [" ", null, "rgb:16,32,240"],
      ["b", null, "rgb:16,32,240"],
    ],
  );
});

test("256 色时 hex 取最接近的 xterm 16–255 号颜色", () => {
  /** @param {string} color */
  const fg = (color) => styled({ type: "text", props: { color }, children: ["x"] }, { width: 1, colorLevel: "256" })[0]?.fg;
  assert.equal(fg("#5f87af"), "idx:67"); // 色立方 (1,2,3)
  assert.equal(fg("#080808"), "idx:232"); // 灰阶第一档
  assert.equal(fg("#ff0001"), "idx:196"); // 最近的是纯红 (255,0,0)
  assert.equal(fg("#000000"), "idx:16"); // 不使用随终端主题变化的 0–15 号
});

test("16 色时和 Codex 一样丢掉 hex，语义色退回 ANSI 色", () => {
  const tree = {
    type: "row",
    props: { gap: 0 },
    children: [
      { type: "text", props: { color: "#ab12f0" }, children: ["h"] },
      { type: "text", props: { color: "status-model" }, children: ["m"] },
      { type: "text", props: { color: "status-branch" }, children: ["b"] },
      { type: "text", props: { color: "status-path" }, children: ["p"] },
      { type: "text", props: { color: "primary" }, children: ["P"] },
      { type: "text", props: { color: "red" }, children: ["r"] },
    ],
  };
  assert.deepEqual(
    styled(tree, { width: 6, colorLevel: "16" }).map((c) => [c.ch, c.fg]),
    [
      ["h", null],
      ["m", "ansi:6"],
      ["b", "ansi:5"],
      ["p", "ansi:2"],
      ["P", null],
      ["r", "ansi:1"],
    ],
  );
});

test("ANSI 色在任何色深下都按名字输出，white 和 Codex 一样是 ANSI 7", () => {
  for (const colorLevel of /** @type {const} */ (["truecolor", "256", "16"])) {
    const out = styled({ type: "text", props: { color: "white" }, children: ["w"] }, { width: 1, colorLevel });
    assert.equal(out[0]?.fg, "ansi:7", colorLevel);
  }
});

test("主题色和语义色在 truecolor 下映射为固定的近似颜色", () => {
  const colors = ["primary", "surface", "accent", "status-model", "status-usage", "status-metadata"];
  const tree = {
    type: "row",
    props: { gap: 0 },
    children: colors.map((color) => ({ type: "text", props: { color }, children: ["x"] })),
  };
  const fgs = styled(tree, { width: 10 }).map((c) => c.fg);
  for (const fg of fgs) assert.match(String(fg), /^rgb:/);
  assert.equal(new Set(fgs).size, colors.length);
});

test("上游 227：修饰符的增减和嵌套 row 的背景按树继承", () => {
  const tree = {
    type: "row",
    props: { gap: 1, background: "white" },
    children: [
      {
        type: "bold",
        children: [
          {
            type: "italic",
            children: [
              { type: "underline", children: ["a"] },
              { type: "text", props: { weight: "normal", italic: false, color: "cyan" }, children: ["b"] },
              "c",
            ],
          },
        ],
      },
      { type: "row", props: { gap: 1, background: "blue" }, children: ["d", "e"] },
      { type: "link", props: { href: "https://example.com" }, children: ["f"] },
    ],
  };
  /** @param {Cell} c */
  const mods = (c) => [c.bold && "B", c.italic && "I", c.underline && "U"].filter(Boolean).join("");
  assert.deepEqual(
    styled(tree, { width: 12 }).map((c) => [c.ch, c.fg, c.bg, mods(c)]),
    [
      ["a", null, "ansi:7", "BIU"],
      ["b", "ansi:6", "ansi:7", ""],
      ["c", null, "ansi:7", "BI"],
      [" ", null, "ansi:7", ""],
      ["d", null, "ansi:4", ""],
      [" ", null, "ansi:4", ""],
      ["e", null, "ansi:4", ""],
      [" ", null, "ansi:7", ""],
      ["f", null, "ansi:7", "U"],
    ],
  );
  const clipped = styled(tree, { width: 6 });
  assert.equal(clipped.map((c) => c.ch).join(""), "abc d…");
  assert.equal(clipped[5]?.bg, "ansi:4");
});

test("上游 133：… 取最后一个实际绘制的格子的样式", () => {
  const tree = { type: "text", children: ["A", { type: "bold", children: ["­BB"] }] };
  const out = styled(tree, { width: 2 });
  assert.deepEqual(out.map((c) => [c.ch, c.bold]), [["A", false], ["…", false]]);
});

test("CJK 和全角字符算 2 列，ambiguous 字符算 1 列", () => {
  /** @param {string} text @param {number} width @param {number} [height] */
  const plain = (text, width, height = 1) => renderUiTree(text, { width, height, color: false });
  assert.equal(plain("中文ab", 5, 2), "中文\nab");
  assert.equal(plain("ＡＢ", 3), "Ａ…");
  // Theme 用到的 ambiguous 符号都按 1 列计
  assert.equal(plain("●○♥◆·▰▱█░⎇", 10), "●○♥◆·▰▱█░⎇");
  assert.equal(plain("●○♥◆·▰▱█░⎇", 9), "●○♥◆·▰▱█…");
});
