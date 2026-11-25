# Spec: codex-statusline-themes — 为 Codex 提供 6 个可切换的 Statusline Theme

Status: ready-for-agent

## Problem Statement

Codex CLI 0.171.0 起支持自定义 Statusline（实验功能 `tui_extensions_statusline`），但用户只有两种选择：内置 Statusline（固定样式的条目列表），或者自己从零写一个 Provider。写 Provider 门槛很高：它是一个 stdio MCP server，Codex 每秒读取一次，任何一次报错或超时都会让 Statusline 永久停止，直到用户手动重新选择。快照里也没有 git 分支等常用信息。结果是用户看到的 Statusline 千篇一律，没有个性，也没有"活的"状态反馈（例如 token 消耗速度、上下文变化趋势、agent 正在思考的动画）。

## Solution

提供一个零依赖的 npm 包 `codex-statusline-themes`。它是一个 stdio MCP server，注册一次就向 Codex 提供 6 个 Provider，每个 Provider 是一个风格差异很大的 Theme：Capsule（推荐）、Zen、Aurora、Mission Control、Vitals、Quest。用户先用一条命令注册这个 MCP server，再在 Codex 自带的 `/statusline` → "Choose a status line provider" 里选择其中一个 Provider；只注册不会自动选中任何 Theme。每个 Theme 自己挑选和排布 Segment，能显示 git 分支和改动状态、会话计时、token 消耗速度和趋势，并在 agent Busy 时播放 1 fps 动画。所有 Theme 用同一套 Alert Level 阈值提示上下文和限额风险。Provider 保证每次读取都返回合法的 UI Tree，绝不让 Codex 停止轮询。另外提供 `preview` 命令，不打开 Codex 也能在终端里预览全部 Theme。

## User Stories

### 安装与切换

1. As a Codex 用户, I want 用一条 `codex mcp add` 命令注册这个 MCP server, so that 我不用手动编辑配置文件就能开始使用。
2. As a Codex 用户, I want 注册一次就得到全部 6 个 Theme（6 个 Provider）, so that 我不用为每个 Theme 单独安装。
3. As a Codex 用户, I want 在 Codex 原生 `/statusline` 选择器里看到每个 Theme 的名字, so that 我用熟悉的界面切换 Theme。
4. As a Codex 用户, I want 选择器里的标签清楚表明这是哪个 Theme, so that 我不会和其他 Provider 混淆。
5. As a Codex 用户, I want 切换 Theme 后选择被保存, so that 重启 Codex 后仍然是我选的 Theme。
6. As a Codex 用户, I want 升级这个包之后已选的 Theme 继续有效, so that 升级不会让我的 Statusline 突然失效。
7. As a Codex 用户, I want README 告诉我如何开启实验功能 "Custom status line", so that 我知道使用前要做的全部步骤。
8. As a Codex 用户, I want README 告诉我 Statusline 出现 "Status line failed · /statusline" 时如何恢复, so that 我能自己排查问题。
9. As a Codex 用户, I want README 告诉我如何卸载并回到内置 Statusline, so that 我随时可以撤销。
10. As a 中文用户, I want 有一份中文 README, so that 我能用母语读懂安装和使用说明。
11. As a Codex 用户, I want 不需要安装 Nerd Font, so that 我在任何终端和 SSH 环境里都能正常显示。
12. As a Codex 用户, I want 只要有 Node.js 18 及以上版本就能运行，不需要额外依赖, so that 安装又快又不容易出错。

### 稳定性

13. As a Codex 用户, I want Provider 在任何 Snapshot 下都返回合法的 UI Tree, so that Codex 永远不会因为 Provider 报错而停止更新 Statusline。
14. As a Codex 用户, I want Snapshot 缺少可选字段（限额、费用、审批、权限）时 Theme 仍然正常显示, so that 不同的账号和模型提供商都能使用。
15. As a Codex 用户, I want 某个 Theme 的渲染出错时显示一个简化的兜底 Statusline, so that 我至少能看到基本信息，而不是一片空白或停止轮询。
16. As a Codex 用户, I want 每次读取都远远快于 1 秒的时限, so that 机器繁忙时也不会超时。
17. As a Codex 用户, I want `git` 很慢或卡住时 Statusline 不受影响, so that 大型仓库或网络文件系统不会拖垮 Statusline。
18. As a Codex 用户, I want UI Tree 始终在 Codex 的大小上限之内（256 个节点、深度 16、叶子文本 16 KiB、JSON 64 KiB）, so that 渐变和动画效果再丰富也不会被 Codex 拒绝。
19. As a Codex 用户, I want 同时开多个会话时各自的历史数据互不干扰, so that 每个会话的计时和 token 消耗速度都准确。
20. As a Codex 用户, I want Provider 长时间运行时内存不会持续增长, so that 开一整天也没问题。

### 通用 Segment 与行为

21. As a Codex 用户, I want 看到模型名和推理等级, so that 我知道当前在用哪个模型、什么推理强度。
22. As a Codex 用户, I want 看到当前项目名、git 分支，以及是否有未提交改动, so that 我不用切换到 shell 查看仓库状态。
23. As a Codex 用户, I want 在非 git 目录里不显示分支信息，也不报错, so that Statusline 在任何目录都干净。
24. As a Codex 用户, I want 在 detached HEAD 状态下看到短 commit 哈希, so that 我仍然知道自己在哪个版本上。
25. As a Codex 用户, I want 看到上下文用量（百分比和进度条）, so that 我能在上下文快满之前做压缩或开新会话。
26. As a Codex 用户, I want 看到 5h 和周限额用量, so that 我能合理安排使用节奏。
27. As a Codex 用户, I want 看到 5h 限额的重置倒计时, so that 我知道还要等多久额度才恢复。
28. As a Codex 用户, I want 上下文用量 ≥ 70% 时显示警告色、≥ 90% 时显示危险色, so that 我一眼看出风险。
29. As a Codex 用户, I want 限额用量 ≥ 80% 时显示警告色、≥ 95% 时显示危险色, so that 我能在额度耗尽前收到提醒。
30. As a Codex 用户, I want 用量超过 100% 时照实显示（例如 `112%`）, so that 我看到的是真实数据。
31. As a Codex 用户, I want 所有 Theme 使用同一套告警阈值, so that 换 Theme 后我对风险的判断不会变。
32. As a Codex 用户, I want 只有 agent Busy（`thinking`/`working`）时 Theme 才播放动画, so that 动画本身就能表示状态，我阅读输出时也不会被晃动分散注意力。
33. As a Codex 用户, I want 空闲时所有动画帧冻结，而 T+、倒计时这些计时数值照常更新, so that 空闲时画面不晃动，但数据仍然准确。
34. As a Codex 用户, I want 终端变窄时最重要的 Segment 仍然可见, so that 窄窗口下我仍然能看到模型和上下文用量。
35. As a Codex 用户, I want 终端变窄时一个 Segment 不会从中间被折成两行, so that 胶囊、仪表这类 Segment 不会被拆散。
36. As a Codex 用户, I want Statusline 里不出现 emoji，只用单宽 Unicode 符号, so that 各种终端里都不会错位。
37. As a Codex 用户, I want 标签使用英文缩写（`ctx`、`5h`、`wk`、`HP`）, so that Statusline 不占用过多列宽。
38. As a Codex 用户, I want hex 颜色在只支持 256 色的终端里也能自动降级显示, so that 我在 SSH 环境下也能看到配色。

### 各个 Theme

39. As a Codex 用户, I want Capsule Theme 把每个 Segment 显示成一颗带背景色、两端圆角的胶囊, so that 我得到类似 Powerline 的漂亮效果，又不需要 Nerd Font。
40. As a Codex 用户, I want Capsule 的胶囊在警告或危险时改变背景色, so that 风险一眼可见。
41. As a 喜欢极简的 Codex 用户, I want Zen Theme 只用 Codex 语义色和 ANSI 基础色, so that 它和我的 Codex 配色主题完全协调。
42. As a Codex 用户, I want Zen 在 Busy 时让行首圆点在 `●`/`○` 之间"呼吸", so that 我用余光就能感知 agent 在工作。
43. As a Codex 用户, I want Aurora Theme 对模型名和进度条逐字做渐变着色, so that Statusline 看起来像极光。
44. As a Codex 用户, I want Aurora 在 Busy 时色相每秒流动一格, so that 渐变的流动就能告诉我 agent 正在工作。
45. As a Codex 用户, I want Aurora 的上下文进度条颜色随用量从青绿渐变到琥珀再到品红, so that 颜色本身就能表达用量。
46. As a Codex 用户, I want Mission Control Theme 用 2 行显示航天遥测风格的数据, so that 我能同时看到计时、状态、仪表和消耗趋势。
47. As a Codex 用户, I want Mission Control 显示 T+ 会话计时, so that 我知道这次会话已经进行了多久。
48. As a Codex 用户, I want Mission Control 用迷你折线显示 token 消耗速度的趋势, so that 我能看出 agent 最近是否在大量消耗 token。
49. As a Codex 用户, I want Mission Control 用 `◉ THINKING` 这样的醒目标记显示 agent 状态, so that 我一眼就知道 agent 在做什么。
50. As a Codex 用户, I want Vitals Theme 把 agent 显示成监护仪上的"病人", so that Statusline 更有趣，也贴近医学背景用户的日常。
51. As a Codex 用户, I want Vitals 的心电波形在 Busy 时滚动、空闲时变成平线, so that 波形本身就表示 agent 状态。
52. As a Codex 用户, I want Vitals 用 `HR` 表示 token 速率、`SpO₂` 表示剩余上下文、`BP` 表示 5h/周限额, so that 熟悉的生命体征映射到会话指标。
53. As a Codex 用户, I want Vitals 在任何指标达到危险级时整行变红并显示 `ALARM` 和对应指标, so that 我不会错过严重告警。
54. As a Codex 用户, I want Vitals 的第 2 行始终显示床位（项目和分支）和 T+，报警信息只在报警时追加, so that 布局稳定，平时也不浪费屏幕空间。
55. As a Codex 用户, I want Quest Theme 把剩余上下文显示为 `HP` 红心、5h 剩余额度显示为 `MP` 菱形, so that 我用游戏化的方式感知资源。
56. As a Codex 用户, I want Quest 的等级随累计输出 token 按对数增长, so that 长会话有"升级"的成就感，但等级不会涨得太快。
57. As a Codex 用户, I want Quest 的职业由推理等级决定（low 为 Rogue，medium 为 Warrior，high 为 Mage，xhigh 为 Archmage）, so that 我从职业名就能看出推理等级。
58. As a Codex 用户, I want Quest 把当前仓库和分支显示为"当前地点", so that 位置信息也融入游戏风格。

### 预览

59. As a Codex 用户, I want 运行 `preview` 命令在终端里看到全部 Theme 的画廊, so that 我不打开 Codex 也能挑选 Theme。
60. As a Codex 用户, I want 预览覆盖空闲、思考中、上下文快满、限额超标等场景, so that 我能看到每个 Theme 在各种状态下的样子。
61. As a Codex 用户, I want 只预览某一个 Theme 或某一个场景, so that 我能专注比较。
62. As a Codex 用户, I want 预览时可以指定宽度, so that 我能看到 Theme 在窄终端里如何截断。
63. As a Codex 用户, I want 预览时可以关闭颜色, so that 我能复制纯文本，或在不支持颜色的环境里查看。
64. As a 维护者, I want 用 `preview` 生成 README 截图, so that 文档里的效果和实际渲染一致。

### 维护与贡献

65. As a 维护者, I want 每个 Theme 的 tool 名是稳定的对外契约, so that 我不会因为重构误伤用户已保存的选择（见 ADR-0001）。
66. As a 维护者, I want 用纯文本 golden 文件锁定每个 Theme 的排布，并对 UI Tree 上的代表性样式（告警背景、渐变色）做断言, so that 排布变化和颜色回归都会在测试中暴露。
67. As a 维护者, I want 测试使用可注入的时钟, so that 动画、计时和 token 速率的测试结果确定、可重复。
68. As a 贡献者, I want 新增 Theme 只需要实现一个渲染函数并注册, so that 贡献新 Theme 的门槛很低。
69. As a 贡献者, I want 有一个和 Codex 解码规则一致的 UI Tree 校验器, so that 我写的 Theme 一旦违反契约，测试会立刻失败。
70. As a 维护者, I want 不需要构建步骤，代码由官方 `statusline.d.ts` 做类型检查, so that 仓库保持简单，又能及早发现契约错误。
71. As a 维护者, I want 在本机真实 Codex 里做一次验收, so that 我确认 Provider 在真实环境中注册、选择和渲染都正常。

## Implementation Decisions

### 整体架构

- **Provider 形态**：一个 stdio MCP server，使用换行分隔的 JSON-RPC。Codex 每秒调用一次 `resources/read`，在 `params._meta["com.openai/codex-statusline-state"]` 里附带 Snapshot。server 返回 `contents` 里唯一一个 text 资源：`uri` 等于所请求的 URI，`mimeType` 是 `application/json`，`text` 是 JSON 编码的 UI Tree。
- **每个 Theme 是一个 MCP tool**（ADR-0001）。tool 名同时是 Theme id，也是对外的稳定契约，发布后不能改名或删除。6 个 tool 名：`capsule`、`zen`、`aurora`、`mission`、`vitals`、`quest`。每个 tool 的 `_meta["openai/ui"].entrypoints` 里**正好有一个** `{"type":"statusline","resourceUri":"ui://codex-statusline-themes/<id>"}`。tool 的 `title` 是选择器里的标签，例如 "Capsule"、"Mission Control"。
- **命名**：npm 包名、MCP server 名、`serverInfo.name` 和 bin 名都是 `codex-statusline-themes`。
- **技术栈**：Node.js ≥ 18，零运行时依赖，纯 JS ESM，每个文件开头加 `// @ts-check`。bin 入口文件例外：第一行必须是 `#!/usr/bin/env node`，第二行才是 `// @ts-check`，否则 npm 安装后按 bin 名直接运行会失败。仓库里放一份官方 `statusline.d.ts` 的副本，作为类型来源。不需要构建步骤。许可证是 MIT。
- **CLI 入口**：bin 不带参数时启动 MCP stdio server。`preview` 子命令渲染画廊。推荐的注册命令是 `codex mcp add codex-statusline-themes -- npx -y codex-statusline-themes`。发布前在本机注册时，改用 `node` 加 bin 的绝对路径。

### 模块

1. **协议模块（JSON-RPC 消息处理函数）**：这是主 seam。由工厂函数创建，可以注入时钟 `now()`，默认使用系统时钟。接口是"输入一条请求对象，输出一条响应对象；通知（没有 `id`）返回空"。处理的方法：
   - `initialize`：返回 `protocolVersion "2025-06-18"`、`capabilities { tools, resources }` 和 `serverInfo`。
   - `ping`。
   - `tools/list`：返回 6 个 tool。
   - `tools/call`：返回一段说明对应 URI 的文本；tool 名未知时报错。
   - `resources/list`：返回 6 个资源，`mimeType` 都是 `application/json`。
   - `resources/templates/list`：返回空列表。
   - `resources/read`：渲染对应的 Theme。
   - 未知方法返回 `-32601`；未知 URI 或参数非法返回 `-32602`。
   - **`resources/read` 对合法 URI 永远不返回错误。** 渲染时抛出的任何异常都会被捕获；渲染结果会先经过 UI Tree 校验器检查，不合法时改为返回兜底 UI Tree（只包含能安全取到的模型名和 Theme 名的简单文本）。
2. **stdio 传输**：逐行读取 stdin。每条带 `id` 的请求输出一行响应，并立即 flush。JSON 解析失败返回 `-32700`，结构不合法返回 `-32600`。通知不输出任何内容。
3. **Snapshot 规范化（视图模型）**：把任意形状的原始 Snapshot 转成一个规范化的视图。缺失、类型错误、`NaN`、负数等情况都要容忍，这个函数自身绝不抛异常。视图包含：
   - 模型显示名、推理等级。
   - cwd（家目录缩写为 `~`）、项目名：在 git 仓库里取仓库根目录名，否则取 cwd 的目录名。
   - agent 状态，以及 Busy 标记：状态为 `thinking` 或 `working` 时为真。
   - 上下文用量百分比和剩余百分比。
   - 5h 窗口和周窗口：优先选 `limit_id` 为 `codex` 的限额快照，否则取第一个；按 `window_minutes` 区分窗口（300 为 5h，10080 为周）；`window_minutes` 缺失时，`primary_limit` 视为 5h，`secondary_limit` 视为周。
   - 重置倒计时（由 `resets_at` 和当前时间计算）。
   - 累计 token、费用、审批模式、权限。
   - 每个用量指标的 Alert Level。
   - 数据缺失的字段在视图里明确标记为"无"，各个 Theme 用占位符 `--` 显示，或者干脆省略这个 Segment。
   - 来自外部的文本（模型名、cwd、项目名、分支名等）在这里清洗：去掉全部控制字符，包括 `\n` 和 `\t`。这样 UI Tree 里的换行只会来自 Theme 自己的排布。
4. **Alert Level**：输入指标类型和百分比，输出 `normal` / `warning` / `danger`。
   - 上下文用量：≥ 70 为 warning，≥ 90 为 danger。
   - 5h 和周限额用量：≥ 80 为 warning，≥ 95 为 danger。
   - 超过 100 的值照实显示，按 danger 处理。
   - 所有 Theme 共用这套阈值，不提供配置项。
5. **会话历史存储**：只存在内存里，按 `thread.id` 分开记录。每次读取记录时间、是否 Busy 和累计输出 token，由此推导出：
   - **T+ 计时**：从 Provider 第一次看到这个会话开始计算。Snapshot 里没有会话开始时间，所以重启 Provider 后计时会归零。
   - **Token Rate**：按 Turn 计算，等于这个回合输出 token 增量除以这个回合的时长，单位是每分钟。Turn 从进入 Busy 的读取开始，到第一次既不 Busy 也不是 `waiting` 的读取结束：`waiting` 是 Codex 在回合中等待后台终端，不结束 Turn，这段时间也计入时长；不足 1 秒按 1 秒算。基线是 Turn 开始时最近一次已知的累计输出；还没有任何 token 统计时基线为 0，所以新会话的第一个回合也计入。例如新会话第一个回合 Busy 60 秒、输出 120 个 token，回合结束后显示 `120/min`。累计输出超过基线时才更新，否则保持上一个值：Turn 之间、以及下一个回合 usage 更新之前，都显示上一个回合的值。Turn 结束后才到达的 usage 仍计入这个 Turn，按 Turn 结束时的时长计算。还没有输出过 token 的 Turn 时为"无"。Mission Control 显示为 `/min`，Vitals 的 `HR` 换算成每秒的整数值。两个 Theme 用的是同一个指标。
   - **Token Rate 历史序列**：每个 Turn 一个值，供迷你折线使用。同一个 Turn 里 usage 多次更新时，只更新这一格。
   - **动画帧号**：Busy 时按秒递增；非 Busy 时冻结为静止帧。冻结的只是动画帧，T+、倒计时这些计时数值在空闲时照常随时钟更新。
   - 每个会话的 Token Rate 历史序列有长度上限；超过一定数量的会话后，淘汰最久未访问的会话，防止内存持续增长。
6. **git 探测**：输入 cwd，输出仓库根目录、分支名（detached HEAD 时为短哈希）、是否有未提交改动；不在仓库里时输出"无"。
   - 用尽量少的 `git` 子进程调用拿到结果。**整次探测共用 300 ms 预算**，不论调用几次 `git`，从开始到返回都不超过 300 ms。超时或出错时视为"无"。
   - 按 cwd 缓存约 5 秒，缓存过期判断使用注入的时钟。
   - 有了这个预算，缓存未命中且 git 很慢时，整次读取仍然远低于 1 秒，并返回不带分支的合法 UI Tree。
   - 消息处理函数的工厂函数支持注入 git 探测，默认使用真实 git。只有 preview 的预设场景传入固定的 git 结果。
7. **UI Tree 校验器**：和 Codex 的解码规则保持一致：
   - 只允许 `text`、`bold`、`italic`、`underline`、`link`、`row` 和字符串节点，不允许未知字段。根节点和子节点都可以是 `null`。
   - `row.gap` 必须是 0 到 2^53−1 之间的整数（JS 安全整数）；`wrap` 只能是 `nowrap` 或 `wrap`。
   - 颜色只能是主题色、ANSI 色、`status-*` 语义色或 `#RRGGBB`。
   - `link.href` 必须是绝对 http(s) URL，不能有控制字符，UTF-8 编码后不超过 8 KiB。
   - 上限：256 个非 null 节点、深度 16（根为 0）、叶子文本合计 16 KiB、JSON 64 KiB。所有大小都按 UTF-8 字节数计算，不能用 JS 字符串的 `length`。
   - 叶子文本里允许 `\n` 和 `\t`，它们是 Theme 主动插入的换行和制表符。其他控制字符一律拒绝：外部文本已经在 Snapshot 规范化时清洗过，所以剩下的控制字符只可能是 Theme 的 bug。
   - 运行时和测试使用同一个校验器。
8. **共享绘制工具**：
   - 进度条：`▰▱`、`▕█░▏` 和红心/菱形三种样式。
   - 盲文点阵：迷你折线和心电波形。
   - hex 颜色插值，用于渐变。
   - 路径缩写和 Segment 拼接。Segment 内部的单词用不换行空格（U+00A0）连接，这样 Codex 在窄终端里折行时，不会从 Segment 中间断开。
   - 节点预算：逐字渐变在节点数接近上限时，自动把相邻字符合并成一个节点。
   - 只使用单宽 Unicode 符号，不使用 emoji，标签都用英文缩写。
9. **Theme 注册表**：每个 Theme 包含 id、title、description、行数，以及一个渲染函数（输入规范化视图、会话历史派生值、git 结果，输出 UI Tree）。新增 Theme 只需要实现渲染函数并注册。Codex 的布局规则不是简单地从右侧截断：在 `nowrap` 的 row 里，它会先给右侧兄弟节点留出位置，再把左侧子节点的文本折到下一行，行数用完时才用 `…` 截断。所以各个 Theme 在窄终端里的表现以移植过来的布局算法为准，并用宽度 80 的 golden 验证两件事：最重要的 Segment 仍然可见；Segment 没有从中间断开。
10. **preview 渲染器与 `preview` 命令**：渲染器是渲染 seam。它输入 UI Tree 和选项（宽度、行数上限、是否着色、色深），输出终端文本。**布局部分忠实移植 Codex 0.172.0 的 UI Tree 渲染算法**（文本准备、折行、row 布局、截断），不做简化。只有这样，宽度 80 的 golden 才能反映真实效果。
    - 移植范围包括：连续空白折叠成一个空格；`\n` 强制换行；`row` 按 `gap` 插入间距；`nowrap` 时先给右侧兄弟节点留出位置，左侧子节点的文本可以折行；`wrap` 时整个子节点移到下一行；不换行空格不断开；行数用完时用 `…` 截断。
    - 默认最多 2 行。
    - hex 颜色输出为 truecolor，或降级到 256 色。
    - ANSI 色、主题色、语义色映射到一套近似 Codex 默认外观的固定颜色。颜色只是近似效果，以真实 Codex 为准；布局则要求和 Codex 一致。
    - 字符宽度和 Codex 使用同样的规则（East Asian Wide/Fullwidth 字符算 2 列，ambiguous 字符算 1 列），用零依赖的宽度表实现。

    `preview` 命令支持选择 Theme、选择预设场景、指定宽度、关闭颜色；默认显示全部 Theme 在全部预设场景下的画廊。

    **预设场景**是一段"带时间戳的 Snapshot 序列"。预览时用假时钟依次喂给消息处理函数，让依赖历史的 Segment（T+、Token Rate、折线）有数据，然后显示最后一帧。至少包含这几个场景：刚启动（`starting`）、空闲、思考中、工作中且上下文快满（danger）、限额超标（>100%）、最小 Snapshot（缺失全部可选字段）。

### 6 个 Theme 的设计

| Theme | 行数 | 配色策略 | 主要 Segment（从左到右） | Alert Level 的表现 | Busy 动画 |
|---|---|---|---|---|---|
| **Capsule** `capsule`（推荐） | 1 | 柔和的固定 hex 配色 | 模型·推理等级、项目 ⎇ 分支（有改动时加 `*`）、上下文进度条 `▰▱` 和百分比、`5h` % · `wk` % | 对应胶囊的背景改为警告色或危险色 | 模型胶囊里显示盲文转圈动画，空闲时显示静止圆点 |
| **Zen** `zen` | 1 | 只用 `status-*` 语义色和 ANSI 基础色，不用 hex | 状态圆点、模型 推理等级、项目 ⎇ 分支、`ctx` %、`5h` %、`wk` %，用 `·` 分隔 | warning 用 `yellow`，danger 用 `red` | 圆点在 `●`/`○` 之间呼吸 |
| **Aurora** `aurora` | 1 | truecolor 渐变 | `✦` 加逐字渐变的模型名、项目 ⎇ 分支、渐变的上下文进度条和百分比、`5h` % 加 `⟳` 重置倒计时 | 进度条从青绿过渡到琥珀，再到品红；告警时百分比数字改为警告色或危险色 | 色相每秒流动一格 |
| **Mission Control** `mission` | 2 | 琥珀色加磷光绿 | 第 1 行：T+ 计时、`◉ <STATE>` 状态标记、模型/推理等级、路径 ⎇ 分支。第 2 行：`CTX`、`5H`（加重置倒计时）、`WK` 三个 `▕█░▏` 仪表，`BURN` 折线和 Token Rate | 对应仪表改为警告色或危险色 | 状态标记闪烁；折线每个 Turn 一格 |
| **Vitals** `vitals` | 2（第 2 行始终显示，报警信息只在报警时追加） | 监护仪风格，黑底绿字 | 第 1 行：`♥ HR`（每秒 token 数）、盲文心电波形、`SpO₂`（剩余上下文 %）、`BP`（5h/周用量 %）、模型·推理等级。第 2 行：`BED` 项目 ⎇ 分支、T+ 计时，报警时再追加报警信息 | 有任何指标达到 danger 时，第 2 行追加 `ALARM` 和对应指标，并整行变红 | 心电波形滚动；空闲时为平线 |
| **Quest** `quest` | 1 | 复古 RPG 配色，不使用任何具体游戏的 IP | `⚔ Lv.N <职业>`、`HP` 10 颗红心（剩余上下文）、`MP` 10 颗菱形（5h 剩余额度）、`⚑ 项目@分支`、状态 | 红心和菱形在警告或危险时变色 | 状态文字后的省略号逐帧变化 |

- Quest 的等级随累计输出 token 按对数单调增长，最低 1 级。职业由推理等级决定：low 为 Rogue，medium 为 Warrior，high 为 Mage，xhigh 为 Archmage；其他值或缺失时为 Adventurer。

### 本机配置（维护者验收）

- **在得到维护者确认之前，不能对真实配置做任何写入。** `codex mcp add` 一运行就会写配置，所以顺序必须是：
  1. 保存真实配置的原始状态，包括"文件原本不存在"的情况。
  2. 在一份临时副本上完成全部修改：注册 `[mcp_servers.codex-statusline-themes]`、确认 `tui_extensions_statusline` 已开启、在 `[tui]` 里写入 `status_line_provider = { server = "codex-statusline-themes", tool = "capsule" }`。其他键不动，原有的 `status_line` 列表也保留。
  3. 把完整的 diff 给维护者看。确认后，才第一次写入真实配置；维护者拒绝时，真实配置保持原样。
- server 必须注册在用户级配置里，因为 Codex 会拒绝项目级配置里的 Provider。

## Testing Decisions

- **好测试的标准**：只通过公开接口测试外部行为，即 JSON-RPC 消息进、消息出，UI Tree 进、文本出。不直接测试内部辅助函数。重构内部实现时，测试应该不需要修改。
- **主 seam：JSON-RPC 消息处理函数**。创建时注入假时钟。覆盖：
  - 协议：`initialize`、`ping`、`tools/list`（6 个 tool，每个正好一个 statusline 入口，URI 唯一且以 `ui://` 开头，带 title）、`resources/list`、`resources/templates/list`、`tools/call`、未知方法、未知 URI、通知不产生响应。
  - 稳定性：每个 Theme 收到空的、缺失的、类型错误的、含超长字符串的、含控制字符的、含 `NaN` 或负数的 Snapshot，以及用量超过 100% 的 Snapshot 时，都返回通过校验器检查的 UI Tree，并且不超过上限。
  - 校验器契约：独立的正反例，每个例子写明预期结果。至少包括：`null` 根节点和 `null` 子节点（合法）；`gap` 等于 2^53−1（合法）和 2^53（非法）；8 KiB 和 9 KiB 的 https 地址；带控制字符的 href；含 `\n`、`\t` 的叶子（合法）和含其他控制字符的叶子（非法）；用中文文本卡住 16 KiB 叶子文本上限的字节边界，确认按 UTF-8 字节数计算，而不是按 JS `length`。
  - Alert Level 的边界值：69/70/89/90（上下文用量）、79/80/94/95（限额用量）、112。
  - 限额窗口识别：按 `window_minutes` 区分，以及 `window_minutes` 缺失时的回退规则。
  - 会话历史：通过第一个显示这些数据的 Theme（Mission Control）观察。T+ 随假时钟增长；Token Rate 的例子是新会话第一个回合 Busy 60 秒、输出 120 个 token 时，回合结束后显示 `120/min`；不同 `thread.id` 互相隔离；被淘汰的会话再次出现时 T+ 从头开始。
  - 空闲语义：同一个非 Busy 的 Snapshot，推进假时钟后再读一次，动画帧不变（例如 Zen 的圆点、Aurora 的色相），计时数值随时钟变化（例如 Aurora 的倒计时减少、Mission Control 的 T+ 增加）。没有计时 Segment 的 Theme（例如 Zen），空闲时两次读取得到完全相同的 UI Tree。
  - 代表性样式断言：直接检查 `resources/read` 返回的 UI Tree 上的样式。例如 Capsule 在阈值两侧的胶囊 `background` 不同；Aurora 的渐变里至少有两种不同颜色；Vitals 只有在 danger 时才出现 `ALARM`，并且是红色。
  - git：测试中创建真实的临时仓库，覆盖干净仓库、有未提交改动、detached HEAD、非 git 目录、目录不存在。缓存：5 秒内修改仓库，结果不变；推进假时钟超过 5 秒后，结果更新。慢 git：在 `PATH` 最前面放一个会 sleep 的假 `git` 可执行文件，确认缓存未命中时，读取仍在预算内返回不带分支的合法 UI Tree。
  - 性能：大量连续读取时（不计 git 耗时），单次读取远低于 1 秒的时限。
- **渲染 seam：preview 渲染器**。把 Codex 0.172.0 中和布局相关的上游 UI Tree 测试移植过来，作为兼容性测试。其中必须包括这个回归用例：默认 `nowrap` 的 `row(gap=1, children=["aa-bb", "!"])` 在 6 列、2 行内显示为 `aa-  !` 和 `bb`。另外覆盖开关颜色、hex 转 truecolor 和 256 色、CJK 字符宽度。
- **画廊 golden 测试**：6 个 Theme × 全部预设场景 × 宽度 100 和 80，关闭颜色。主 seam 的输出经过渲染器转成纯文本，再和 golden 文件比较。纯文本 golden 只负责检查排布，颜色由上面的样式断言负责。设置一个环境变量后，可以重新生成 golden 文件。
- **多行 Theme**：读取 Mission Control 和 Vitals 实际返回的 UI Tree，经过渲染器后断言每一行的内容，例如 Mission Control 第 1 行包含状态标记、第 2 行包含 `CTX`。只断言 UI Tree 合法是不够的。
- **安装后的 bin 测试**：`npm pack` 出本地 tarball，安装到临时目录，然后按 bin **名称**运行。stdio 冒烟测试走这个入口，依次发送 `initialize`、`tools/list`、`resources/read`，验证按换行分帧的收发正确；preview 也要通过这个入口运行一次。
- **类型检查**：用 `tsc --noEmit` 检查 `// @ts-check` 代码是否符合 `statusline.d.ts`。`tsc` 只是开发时使用的工具，不是运行时依赖。
- **测试框架**：使用 Node 内置的 `node:test` 和 `node:assert`，不引入测试依赖。
- **已有测试可参考**：仓库里还没有代码和测试。协议测试可以参考 Codex 自带的 `create-statusline` skill 里的 Python starter，它定义了消息形状。
- **人工验收**（不放进自动化测试）：在本机真实 Codex 0.172.0 中注册并选择 Provider，在 `tmux` 里启动 Codex，截取界面，确认 6 个 Theme 都能在 `/statusline` 选择器里看到，并且切换后正常渲染。再选一个非 Capsule 的 Theme，重启 Codex，确认保存的是用户自己的选择。

## Out of Scope

- 发布到 npm（由维护者自己发布）。
- Nerd Font Theme。Q2 曾同意额外提供 1～2 个可选的 Nerd Font Theme，但 Q12 确认的 6 个 Theme 阵容里不包含，所以留待后续决定。
- 按 `config.statusline_items` 排布 Segment；让 Theme 跟随用户的内置条目列表。
- 可配置的告警阈值、可配置的 Segment、多语言标签。
- emoji。
- 备选 Theme：Pet（电子宠物）、Departures（发车牌）。
- 通过 Codex plugin 或 marketplace 分发。
- 项目级配置安装（Codex 不支持）。
- 显示费用（`usage.cost`）：6 个 Theme 都没有使用这个字段。
- 在真实 Codex 中做自动化端到端测试。
- 不经过 MCP、直接读取 Codex 内部状态文件。

## Further Notes

- `tui_extensions_statusline` 在 Codex 0.172.0 中仍是 Experimental，契约以后可能变化。官方 `statusline.d.ts` 是由 ts-rs 生成的，Codex 升级后要重新比对，并同步仓库里的副本。
- 仓库里的 `statusline.d.ts` 副本来自 openai/codex（Apache-2.0），需要在仓库里保留来源和许可证说明。
- Codex 失焦时会把 Statusline 整体变暗，链接也会失效。这是 Codex 的行为，Theme 不需要处理。
- 一个 Provider 进程可能同时服务多个会话，所以历史数据必须按 `thread.id` 隔离。
- 12 号工单在真实 Codex 0.172.0 里确认：`usage.total` 不是流式更新。所以 13 号工单把 Token Rate 改为按 Turn 计算。14 号工单进一步确认：`usage.total` 每次模型请求完成后更新，带工具调用的回合里会更新几次，但往往在工具执行完以后才到达；等待审批时 `agent.state` 保持 `working`，只有等待后台终端时才短暂出现 `waiting`。
- `♥`、`◆`、`●` 等字符属于 East Asian Ambiguous 宽度。我们按单宽处理；如果用户的终端把这类字符设为双宽（某些中文环境会这样），可能出现错位，需要在 README 里说明。
- preview 渲染器里语义色和主题色的映射只是近似效果，以真实 Codex 为准。布局部分则是忠实移植，Codex 升级后要和上游的渲染算法重新比对。
- 0.171.0 起，`tui_extensions_statusline` 就已经以 "Custom status line" 的名字出现在 `/experimental` 里。本机 Codex 版本是 0.172.0。
