# 03: preview 命令与画廊

**What to build:** 用户运行 `codex-statusline-themes preview`，不打开 Codex 就能在终端里看到画廊：已注册的每个 Theme 在每个预设场景下的渲染效果（现在只有 Zen）。可以只看某一个 Theme 或某一个场景，可以指定宽度，可以关闭颜色。渲染使用 02 移植的渲染器。

**预设场景**是一段"带时间戳的 Snapshot 序列"。预览时用假时钟把序列依次喂给消息处理函数，显示最后一帧。这样 05 加入会话历史后，T+、Token Rate、折线这些 Segment 不需要改结构就能有数据。至少包含这几个场景：
- 刚启动（`starting`）。
- 空闲。
- 思考中。
- 工作中且上下文快满（danger）。
- 限额超标（>100%）。
- 最小 Snapshot（缺失全部可选字段）。

**画廊 golden 测试**从这一步开始维护：消息处理函数的输出经过渲染器转成纯文本（关闭颜色），在宽度 100 和 80 下和 golden 文件比较。纯文本 golden 只负责检查排布；颜色回归由后续各个 Theme ticket 里的样式断言负责。设置一个环境变量后，可以重新生成 golden 文件。

**Blocked by:** 02 (渲染器移植)

**Status:** ready-for-agent

- [ ] `preview` 默认显示全部 Theme 在全部预设场景下的画廊，每块标出 Theme 名和场景名
- [ ] 支持选择 Theme、选择场景、指定宽度、关闭颜色
- [ ] 预设场景用"带时间戳的 Snapshot 序列"表示，回放时使用假时钟，显示最后一帧
- [ ] Zen 的 golden 测试覆盖全部预设场景、宽度 100 和 80；有环境变量开关可以重新生成 golden 文件
- [ ] 安装本地 tarball 后，按 bin **名称**运行 `preview`，能正常输出画廊
