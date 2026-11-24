// @ts-check
// Zen：只用 status-* 语义色和 ANSI 基础色的极简 Theme。

/** @type {import("./index.js").Theme} */
export const zen = {
  id: "zen",
  title: "Zen",
  description: "Minimal one-line statusline that uses only Codex semantic colors and ANSI base colors.",
  lines: 1,
  render({ view }) {
    return { type: "text", props: { color: "status-model" }, children: [view.model ?? "--"] };
  },
};
