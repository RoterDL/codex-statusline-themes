# 09: Vitals

**What to build:** 用户可以选中 "Vitals"。它把 agent 显示成监护仪上的"病人"，配色是黑底绿字。
- 第 1 行：`♥ HR`（Token Rate 换算成每秒的整数）、盲文心电波形、`SpO₂`（剩余上下文 %）、`BP`（5h/周用量 %，例如 `BP 23/9`）、模型·推理等级。
- 第 2 行：始终显示 `BED` 项目 ⎇ 分支和 T+ 计时。

只有在任何指标达到 danger 时，第 2 行末尾才追加 `ALARM` 和对应指标（例如 `▲ ALARM ctx 93%`），同时整行变红。

Busy 时心电波形每秒滚动一格。空闲时波形是静止的平线，但 T+ 照常随时钟增加。

复用 Mission Control（08）的折线/盲文绘制工具、2 行排布方式和 T+ 计时。

**Blocked by:** 08 (Mission Control)

**Status:** ready-for-agent

- [ ] `tools/list` 新增 `vitals`，title 是 "Vitals"，URI 是 `ui://codex-statusline-themes/vitals`，入口唯一
- [ ] `HR`、`SpO₂`、`BP` 的映射符合上面的描述；数据缺失时显示占位符 `--`
- [ ] 正常样例和 danger 样例都渲染为 2 行（读取实际返回的 UI Tree，经过渲染器后断言），第 2 行都包含 `BED` 和 T+
- [ ] 只有 danger 样例的第 2 行包含 `ALARM` 和对应指标；样式断言确认它是红色；正常样例里没有 `ALARM`
- [ ] Busy 时心电波形每秒滚动
- [ ] 空闲语义：同一个非 Busy 的 Snapshot，推进假时钟后再读一次，波形是相同的平线，T+ 增加
- [ ] 复用 08 的折线/盲文绘制工具，不重复实现
- [ ] 稳定性测试和 golden 测试都覆盖 Vitals：全部预设场景（包括会触发报警的场景），宽度 100 和 80
