// @ts-check
// 画廊 golden 测试：每个 Theme × 每个预设场景 × 终端宽度 100 和 80，关闭颜色，和 golden 文件比较。
// 纯文本只检查排布；颜色由各 Theme 的样式断言负责。
// 重新生成：UPDATE_GOLDEN=1 npm test，然后用 git diff 检查差异。
// 文件布局：test/golden/<theme id>/<scenario id>.w<终端宽度>.txt
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderScenario } from "../src/preview/index.js";
import { SCENARIOS } from "../src/preview/scenarios.js";
import { THEMES } from "../src/themes/index.js";

const GOLDEN_DIR = new URL("./golden/", import.meta.url);
const UPDATE = process.env.UPDATE_GOLDEN === "1";

for (const theme of THEMES) {
  for (const scenario of SCENARIOS) {
    for (const columns of [100, 80]) {
      test(`golden：${theme.id} × ${scenario.id} @ ${columns} 列终端`, () => {
        const actual = renderScenario(theme, scenario, { columns, color: false }) + "\n";
        const file = new URL(`${theme.id}/${scenario.id}.w${columns}.txt`, GOLDEN_DIR);
        if (UPDATE) {
          mkdirSync(new URL(`${theme.id}/`, GOLDEN_DIR), { recursive: true });
          writeFileSync(file, actual);
          return;
        }
        assert.ok(existsSync(file), `缺少 golden 文件 ${fileURLToPath(file)}；用 UPDATE_GOLDEN=1 npm test 生成`);
        assert.equal(actual, readFileSync(file, "utf8"));
      });
    }
  }
}
