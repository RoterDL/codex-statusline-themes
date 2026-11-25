// @ts-check
// Quest：1 行复古 RPG 风格。剩余上下文是 HP 红心，5h 剩余额度是 MP 菱形（没有 5h 窗口时取周剩余额度），累计输出 token 决定等级。
// 配色是自拟的复古调色板，不取自任何具体游戏。
import { DIAMONDS, HEARTS, bar } from "../draw/bar.js";
import { branchName } from "../draw/label.js";
import { NBSP, paint, unbreakable } from "../draw/segment.js";

/**
 * @typedef {import("../../types/statusline.js").Element} Element
 * @typedef {import("../draw/palette.js").LevelColors} LevelColors
 * @typedef {import("../alert.js").AlertLevel} AlertLevel
 */

const GOLD = "#E8B04B";
const INK = "#F4E9CD";
const DIM = "#8A8478";
const PLACE = "#7FB069";
const WARNING = "#F2A23A";
const DANGER = "#B25FE8";
/** @type {LevelColors} */
const HP_COLORS = { normal: "#D9434B", warning: WARNING, danger: DANGER };
/** @type {LevelColors} */
const MP_COLORS = { normal: "#4A86D9", warning: WARNING, danger: DANGER };

/** Busy 时状态文字后的省略号，每秒一帧；用 NBSP 补齐到同样的宽度，行宽不随帧跳动 */
const ELLIPSIS = [`.${NBSP}${NBSP}`, `..${NBSP}`, "..."];
/** 升到 2 级需要的累计输出 token */
const TOKENS_PER_LEVEL = 1000;
/** 推理等级 → 职业；其他值或缺失时为 Adventurer */
const CLASSES = /** @type {Record<string, string>} */ ({ low: "Rogue", medium: "Warrior", high: "Mage", xhigh: "Archmage" });

/** @type {import("./index.js").Theme} */
export const quest = {
  id: "quest",
  title: "Quest",
  description: "One-line retro RPG statusline: level, class and reasoning, model, HP hearts for context left, MP diamonds for 5h quota left (weekly when there is no 5h window).",
  lines: 1,
  render({ view, history, git }) {
    /** @type {Element[][]} 每个 Segment 是一组行内节点 */
    const segments = [];

    const job = (view.reasoning !== null && Object.hasOwn(CLASSES, view.reasoning) && CLASSES[view.reasoning]) || "Adventurer";
    const hero = [paint(GOLD, "⚔"), NBSP, paint(GOLD, `Lv.${level(view.tokens?.output ?? null)}`), NBSP, paint(INK, job)];
    // 职业后面用括号标出推理等级，例如 `Archmage (xhigh)`；缺失时不加括号
    if (view.reasoning !== null) hero.push(NBSP, paint(DIM, unbreakable(`(${view.reasoning})`)));
    segments.push(hero);
    segments.push([paint(INK, unbreakable(view.model ?? "--"))]);

    const ctx = view.context;
    segments.push(gauge("HP", ctx.leftPercent, ctx.level, HP_COLORS, HEARTS));
    // 有些账号只有周限额窗口，这时 MP 改用周剩余额度
    const quota = view.fiveHour ?? view.weekly;
    const mpLeft = quota === null ? null : Math.max(0, 100 - quota.usedPercent);
    segments.push(gauge("MP", mpLeft, quota?.level ?? "normal", MP_COLORS, DIAMONDS));

    const branch = git === null ? null : branchName(git);
    const place = [view.project, branch].filter((p) => p !== null).join("@");
    if (place !== "") segments.push([paint(GOLD, "⚑"), NBSP, paint(PLACE, unbreakable(place))]);

    if (view.state !== null) {
      // Busy 时省略号按帧号逐帧变长；空闲时不显示省略号
      const dots = view.busy ? /** @type {string} */ (ELLIPSIS[history.frame % ELLIPSIS.length]) : "";
      segments.push([paint(GOLD, "✧"), NBSP, paint(view.busy ? INK : DIM, unbreakable(view.state) + dots)]);
    }

    return {
      type: "row",
      props: { gap: 2, wrap: "wrap" },
      children: segments.map((children) => ({ type: "text", children })),
    };
  },
};

/**
 * 等级随累计输出 token 按对数增长：每翻一倍升 1 级，第一次升级在 1000 token；缺失时为 1 级。
 * @param {number | null} output @returns {number}
 */
function level(output) {
  return output === null ? 1 : 1 + Math.floor(Math.log2(1 + output / TOKENS_PER_LEVEL));
}

/**
 * `HP ♥♥♥♡♡`：10 格按剩余百分比填充，整组用同一个节点着色；数据缺失时显示 `--`。
 * @param {string} label @param {number | null} left 剩余百分比 @param {AlertLevel} alert
 * @param {LevelColors} colors @param {import("../draw/bar.js").BarStyle} style
 * @returns {Element[]}
 */
function gauge(label, left, alert, colors, style) {
  const value = left === null ? paint(DIM, "--") : paint(colors[alert], unbreakable(bar(left, style)));
  return [paint(GOLD, label), NBSP, value];
}
