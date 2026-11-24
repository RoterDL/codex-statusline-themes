# 10: Quest

**What to build:** 用户可以选中 "Quest"。它有 1 行，使用复古 RPG 配色，不使用任何具体游戏的 IP。Segment 从左到右：
- `⚔ Lv.N <职业>`：等级随累计输出 token 按对数单调增长，最低 1 级。职业由推理等级决定：low 为 Rogue，medium 为 Warrior，high 为 Mage，xhigh 为 Archmage；其他值或缺失时为 Adventurer。
- `HP`：10 颗红心 `♥♡`，表示剩余上下文。
- `MP`：10 颗菱形 `◆◇`，表示 5h 剩余额度。
- `⚑ 项目@分支`：当前地点。
- 状态，例如 `✧ thinking…`。

红心和菱形在 warning 或 danger 时变色。Busy 时，状态文字后的省略号逐帧变化；空闲时静止。Segment 内部的单词用不换行空格连接，这样折行时不会把一组红心或菱形拆开。

**Blocked by:** 06 (Capsule 与共享绘制工具)

**Status:** ready-for-agent

- [ ] `tools/list` 新增 `quest`，title 是 "Quest"，URI 是 `ui://codex-statusline-themes/quest`，入口唯一
- [ ] 等级随累计输出 token 按对数单调增长，最低 1 级；累计 token 缺失时为 1 级
- [ ] 职业映射符合上面的描述，覆盖所有已知推理等级和缺失的情况
- [ ] `HP` 和 `MP` 各 10 格，按剩余百分比填充；数据缺失时显示占位符 `--`
- [ ] `HP` 和 `MP` 在 warning 和 danger 时变色（在 UI Tree 上做样式断言）
- [ ] Busy 时省略号逐帧变化；空闲时，不同时间的两次读取得到完全相同的 UI Tree
- [ ] 宽度 80 的 golden 里，一组红心或菱形没有被拆到两行
- [ ] 稳定性测试和 golden 测试都覆盖 Quest：全部预设场景，宽度 100 和 80
