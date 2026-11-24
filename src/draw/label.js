// @ts-check
// 各 Theme 共用的标签文本：分支名和百分比。

/** @typedef {import("../snapshot.js").GitView} GitView */

/** @param {GitView} git @returns {string} 分支名，有未提交改动时加 `*`，例如 `main*` */
export function branchName(git) {
  return `${git.branch}${git.dirty ? "*" : ""}`;
}

/** @param {GitView} git @returns {string} 带 ⎇ 的分支标签，例如 `⎇ main*` */
export function branchLabel(git) {
  return `⎇ ${branchName(git)}`;
}

/** @param {number | null} percent @returns {string} 例如 `42%`；无数据时为 `--` */
export function percentText(percent) {
  return percent === null ? "--" : `${percent}%`;
}
