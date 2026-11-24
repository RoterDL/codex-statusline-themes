# 08: Mission Control

**What to build:** 用户可以选中 "Mission Control"。它有 2 行，航天遥测风格，配色是琥珀色加磷光绿。
- 第 1 行：T+ 会话计时（例如 `T+00:42:17`）、`◉ <STATE>` 状态标记（例如 `◉ THINKING`）、模型/推理等级、路径 ⎇ 分支（有改动时加 `*`）。
- 第 2 行：`CTX`、`5H`（加重置倒计时 `⟳`）、`WK` 三个 `▕█░▏` 仪表，以及 `BURN` 折线加 Token Rate（例如 `BURN ▁▂▃▅▇▆ 1.2k/min`）。

指标处于 warning 或 danger 时，对应仪表改为警告色或危险色。Busy 时状态标记闪烁。空闲时状态标记静止，但 T+、倒计时、Token Rate 和折线照常随时钟和数据更新，因为它们是计时数值，不是动画。

这是第一个显示会话历史数值的 Theme，所以 05 建立的会话历史存储的数值验收放在这里。

需要的工具：盲文点阵或块字符折线绘制。Vitals（09）会复用这个绘制工具，所以要做成通用的：输入一个数值序列和宽度，输出字符串。

**Blocked by:** 06 (Capsule 与共享绘制工具)

**Status:** ready-for-agent

- [ ] `tools/list` 新增 `mission`，title 是 "Mission Control"，URI 是 `ui://codex-statusline-themes/mission`，入口唯一
- [ ] 2 行排布：读取 Mission 实际返回的 UI Tree，经过渲染器后断言第 1 行包含状态标记、第 2 行包含 `CTX`。只断言 UI Tree 合法是不够的
- [ ] 宽度 80 时，每行最重要的 Segment 仍然可见，并且仪表没有被从中间折断
- [ ] 仪表在 warning 和 danger 时变色（在 UI Tree 上做样式断言）
- [ ] 会话历史数值验收（通过 Mission 的显示来观察）：
  - T+ 随假时钟增长。
  - 30 秒内输出 60 个 token 时显示 `60/min`。
  - 样本不足时显示占位符 `--`。
  - 两个 `thread.id` 交替读取时，T+ 和 Token Rate 互不影响。
  - 会话数超过上限后，被淘汰的会话再次出现时，T+ 从头开始。
- [ ] 空闲语义：同一个非 Busy 的 Snapshot，推进假时钟后再读一次，状态标记不闪烁，T+ 增加
- [ ] 折线绘制工具做成通用工具
- [ ] 稳定性测试和 golden 测试都覆盖 Mission Control：全部预设场景，宽度 100 和 80
