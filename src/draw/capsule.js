// @ts-check
// 胶囊：带背景色的 Segment，两端用半块字符 `▐ ▌` 做出圆角，不需要 Nerd Font。
// 半块字符用背景色作前景色、画在默认背景上，看起来就像胶囊的圆头。

/**
 * @typedef {import("../../types/statusline.js").Element} Element
 * @typedef {import("../../types/statusline.js").Color} Color
 */

/**
 * @param {Color} background 胶囊的背景色
 * @param {Color} color 胶囊里文字的颜色
 * @param {Element[]} children 胶囊内容，通常来自 joinWords()
 * @returns {Element}
 */
export function capsule(background, color, children) {
  return {
    type: "row",
    props: { gap: 0, wrap: "nowrap" },
    children: [
      { type: "text", props: { color: background }, children: ["▐"] },
      { type: "row", props: { gap: 0, background, wrap: "nowrap" }, children: [{ type: "text", props: { color }, children }] },
      { type: "text", props: { color: background }, children: ["▌"] },
    ],
  };
}
