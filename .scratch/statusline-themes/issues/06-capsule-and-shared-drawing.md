# 06: Capsule 与共享绘制工具

**What to build:** 用户可以在 `/statusline` 选择器里选中 "Capsule"，这是推荐的 Theme。Capsule 的样式：
- 1 行，使用柔和的固定 hex 配色。
- 每个 Segment 显示成一颗带背景色的胶囊，两端用半块字符 `▐ ▌` 做出圆角，不需要 Nerd Font。
- Segment 从左到右：模型·推理等级、项目 ⎇ 分支（有改动时加 `*`）、上下文进度条 `▰▱` 和百分比、`5h` % · `wk` %。
- 某个指标处于 warning 或 danger 时，对应胶囊的背景改为警告色或危险色。
- Busy 时，模型胶囊里显示盲文转圈动画；空闲时显示静止圆点。

同时抽出共享绘制工具（spec 模块 8）：进度条、胶囊、配色和 Segment 拼接。后续 Theme 都复用这些工具。Segment 内部的单词用不换行空格（U+00A0）连接，这样 Codex 在窄终端里折行时，不会把胶囊从中间断开。只使用单宽 Unicode 符号，不使用 emoji，标签都用英文缩写。

**Blocked by:** 04 (git Segment), 05 (会话历史与 Busy 动画)

**Status:** ready-for-agent

- [ ] `tools/list` 新增 `capsule`，title 是 "Capsule"，URI 是 `ui://codex-statusline-themes/capsule`，入口唯一
- [ ] Segment 顺序和样式符合上面的描述
- [ ] 宽度 80 的 golden 里，模型和上下文用量都可见，并且没有胶囊被从中间折断
- [ ] Busy 时显示盲文转圈动画；空闲时静止，不同时间的两次读取得到完全相同的 UI Tree
- [ ] 样式断言：直接检查 `resources/read` 返回的 UI Tree，上下文用量在阈值两侧（69/70、89/90）时，对应胶囊的 `background` 不同
- [ ] 共享绘制工具（进度条、胶囊、配色、Segment 拼接）能被其他 Theme 复用；把 Zen 里的重复逻辑改为调用这些工具，Zen 的 golden 文件不变
- [ ] 稳定性测试和 golden 测试都覆盖 Capsule：全部预设场景，宽度 100 和 80
