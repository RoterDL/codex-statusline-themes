# codex-statusline

为 Codex CLI 提供多套可切换的自定义 Statusline 的开源项目。

## Language

**Statusline**:
Codex TUI 底部显示会话状态的那一行（或几行）。
_Avoid_: 状态栏, footer, status bar

**Theme**:
一套具名的视觉风格，决定 Statusline 的配色、符号和 Segment 排布。
_Avoid_: 风格, style, skin, preset

**Segment**:
Statusline 中的一项独立信息，例如模型、目录、上下文用量。由 Theme 自行挑选和排布。
_Avoid_: item, block, module, widget

**Provider**:
在 Codex `/statusline` 选择器中可选的一个 Statusline 来源。本项目中每个 Theme 就是一个 Provider。
_Avoid_: plugin, extension, script

**Snapshot**:
Codex 每次读取 Statusline 时附带的当前会话状态。
_Avoid_: state, payload, input

**UI Tree**:
Provider 返回给 Codex、描述 Statusline 内容与样式的节点树。
_Avoid_: output, layout, markup

**Alert Level**:
一个用量指标所处的严重程度，分为 normal、warning、danger 三级。所有 Theme 共用同一套阈值，只是表现方式不同。
_Avoid_: severity, status, health

**Busy**:
agent 处于 `thinking` 或 `working` 状态。只有 Busy 时 Theme 才播放动画。
_Avoid_: active, running, loading
