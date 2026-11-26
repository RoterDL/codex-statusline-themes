# codex-statusline-themes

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

**Turn**:
agent 从进入 Busy 到回到 `ready` 的一段时间，中文行文写作"回合"。中间等待后台终端时的 `waiting` 也算在 Turn 里。Codex 的 `usage.total` 每次模型请求完成后才更新，一个 Turn 里可能更新一次或几次。
_Avoid_: round, 轮, 轮次

**Token Rate**:
一个 Turn 的输出 token 增量除以这个 Turn 的时长，单位是每分钟。Turn 之间保持最近一个有输出的 Turn 的值。Mission Control 的 `BURN` 和 Vitals 的 `HR` 显示的都是它。
_Avoid_: burn rate, throughput, 速度
