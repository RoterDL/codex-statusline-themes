// @ts-check
// Theme 注册表。新增 Theme：在 themes/ 下实现一个导出 Theme 对象的模块，再加进 THEMES。
// id 同时是 MCP tool 名和资源 URI 的末段，发布后不能改名或删除（ADR-0001）。
import { aurora } from "./aurora.js";
import { capsuleTheme } from "./capsule.js";
import { mission } from "./mission.js";
import { quest } from "./quest.js";
import { vitals } from "./vitals.js";
import { zen } from "./zen.js";

/**
 * @typedef {import("../../types/statusline.js").UiTree} UiTree
 * @typedef {import("../snapshot.js").View} View
 * @typedef {import("../history.js").History} History
 * @typedef {import("../snapshot.js").GitView} GitView
 * @typedef {{ view: View, history: History, git: GitView | null }} RenderInput
 *   渲染函数的输入；history 是会话历史派生值；git 为 null 表示不在仓库里或探测失败
 * @typedef {{
 *   id: string,
 *   title: string,
 *   description: string,
 *   lines: number,
 *   render: (input: RenderInput) => UiTree,
 * }} Theme
 */

/** @type {readonly Theme[]} */
export const THEMES = [capsuleTheme, zen, aurora, mission, vitals, quest];
