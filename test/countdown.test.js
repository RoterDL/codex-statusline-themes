// @ts-check
// 重置倒计时的格式是 Aurora 和 Mission Control 共用的契约。
import { test } from "node:test";
import assert from "node:assert/strict";
import { formatCountdown } from "../src/draw/countdown.js";

test("formatCountdown：不满 1 小时显示分钟，满 1 小时显示时和分，满 1 天显示天和时，向下取整", () => {
  /** @type {Array<[number, string]>} */
  const cases = [
    [0, "0m"],
    [59_999, "0m"],
    [12 * 60_000 + 59_000, "12m"],
    [3_600_000, "1h0m"],
    [(60 + 12) * 60_000, "1h12m"],
    [86_400_000 - 1, "23h59m"],
    [(27 * 60 + 59) * 60_000, "1d3h"],
    [-5_000, "0m"],
    [Number.NaN, "0m"],
  ];
  for (const [ms, text] of cases) assert.equal(formatCountdown(ms), text, `${ms} ms`);
});
