# codex-statusline-themes

[English](README.md) | 简体中文

为 [Codex CLI](https://github.com/openai/codex) 提供 6 个可切换的 Statusline Theme。整个包是一个 stdio MCP server，没有运行时依赖。每个 Theme 在 Codex 的 `/statusline` 选择器里是一个独立的 Provider：Capsule（推荐）、Zen、Aurora、Mission Control、Vitals 和 Quest。

下文使用的术语：

- **Statusline**：Codex TUI 底部显示会话状态的那一行（或几行）。
- **Theme**：一套具名的视觉风格，决定配色、符号和 Segment 排布。
- **Segment**：Statusline 中的一项独立信息，例如模型、上下文用量。
- **Provider**：Codex `/statusline` 选择器里的一个选项。每个 Theme 就是一个 Provider。
- **Snapshot**：Codex 每次读取时附带的会话状态。
- **UI Tree**：Provider 返回给 Codex 的节点树。
- **Alert Level**：一个用量指标的严重程度，分为 normal、warning、danger 三级。
- **Busy**：agent 处于 `thinking` 或 `working` 状态。

## 前置条件

- Codex CLI 0.171.0 或更高版本。从 0.171.0 起，`/experimental` 里有 "Custom status line"（功能名 `tui_extensions_statusline`）。
- Node.js 18 或更高版本。
- 不需要 Nerd Font。所有 Theme 只使用单宽 Unicode 符号，不使用 emoji。

## 安装和选择 Theme

1. 从 GitHub 安装这个包，然后注册 MCP server。这个包还没有发布到 npm。

   ```sh
   npm install -g github:RoterDL/codex-statusline-themes
   codex mcp add codex-statusline-themes -- codex-statusline-themes
   ```

   MCP server 只能注册在用户级配置（`~/.codex/config.toml`）里，`codex mcp add` 写入的就是这个文件。Codex 会忽略项目级配置里的 Statusline Provider。

   以后升级时，再运行一次 `npm install -g` 这条命令，然后重启 Codex。

2. 开启实验功能，任选一种方式：
   - 在 Codex 里打开 `/experimental`，开启 "Custom status line"。
   - 运行 `codex features enable tui_extensions_statusline`。这条命令在 `config.toml` 的 `[features]` 下写入 `tui_extensions_statusline = true`。

3. 重启 Codex TUI。

4. 打开 `/statusline`，选择 "Choose a status line provider"，在 6 个 Provider 中选一个。

只注册 MCP server 不会选中任何 Theme。在第 4 步选择 Provider 之前，Codex 一直显示内置 Statusline。Capsule 只是推荐的 Theme，不会被自动选中。

Codex 把你的选择保存在 `config.toml` 的 `[tui]` 下：`status_line_provider = { server = "codex-statusline-themes", tool = "<theme id>" }`。Theme id 是稳定的，升级这个包之后，已选的 Theme 继续有效。

## Theme

| Theme | 选择器标签 | 行数 | 风格 |
|---|---|---|---|
| `capsule`（推荐） | Capsule | 1 | 每个 Segment 是一颗带柔和背景色、两端用半块字符做出圆角的胶囊。warning 和 danger 时胶囊背景变色。 |
| `zen` | Zen | 1 | 只使用 Codex 语义色和 ANSI 基础色，跟随你的 Codex 配色。warning 用 `yellow`，danger 用 `red`。 |
| `aurora` | Aurora | 1 | 模型名和上下文进度条使用 truecolor 渐变，推理等级跟在模型名后面。进度条随用量从青绿变为琥珀，再变为品红。显示 5h 重置倒计时。 |
| `mission` | Mission Control | 2 | 琥珀色加磷光绿的航天遥测风格：T+ 会话计时、状态标记、`CTX`/`5H`/`WK` 仪表，以及 `BURN` 折线和 Token Rate。 |
| `vitals` | Vitals | 2 | 监护仪风格：`HR` 是每秒输出 token 数，`SpO₂` 是剩余上下文，`BP` 是 5h/周限额用量。第 2 行显示 `BED`（项目和分支）和 T+。任何指标达到 danger 时，第 2 行追加 `ALARM` 并整行变红。 |
| `quest` | Quest | 1 | 复古 RPG 风格：等级由累计输出 token 决定，职业由推理等级决定，职业后面的括号里是推理等级，然后是模型名，`HP` 红心表示剩余上下文，`MP` 菱形表示 5h 剩余额度（没有 5h 窗口时表示周剩余额度），仓库显示为当前地点。 |

所有 Theme 都显示 git 分支：有未提交改动时加 `*`，detached HEAD 时显示短 commit 哈希。不在 git 仓库里时不显示分支 Segment。

### 示例

下面的示例是 `preview` 命令关闭颜色后的纯文本输出。全部 Theme 在 "Thinking" 场景下的效果：

```text
── Capsule (capsule) · Thinking (thinking) ──
  ▐⠋ gpt-5.5 · high▌ ▐acme-app ⎇ master*▌ ▐▰▰▰▰▰▰▱▱▱▱ 55%▌ ▐5h 37% · wk 52%▌

── Zen (zen) · Thinking (thinking) ──
  ○ gpt-5.5 high · acme-app ⎇ master* · ctx 55% · 5h 37% · wk 52%

── Aurora (aurora) · Thinking (thinking) ──
  ✦ gpt-5.5 high  acme-app ⎇ master*  ▰▰▰▰▰▰▱▱▱▱ 55%  5h 37% ⟳ 2h14m

── Mission Control (mission) · Thinking (thinking) ──
  T+00:01:00  ○ THINKING  gpt-5.5/high  /w/acme-app ⎇ master*
  CTX ▕███░░▏ 55%  5H ▕██░░░▏ 37% ⟳2h14m  WK ▕███░░▏ 52%  BURN ▁▁▁▁█▆ 800/min

── Vitals (vitals) · Thinking (thinking) ──
  ♥ HR 13  ⠄⠂⠄⠄⡀⠁⡀⠄⠄⠂  SpO₂ 45%  BP 37/52  gpt-5.5·high
  BED acme-app ⎇ master*  T+00:01:00

── Quest (quest) · Thinking (thinking) ──
  ⚔ Lv.5 Mage (high)  gpt-5.5  HP ♥♥♥♥♥♡♡♡♡♡  MP ◆◆◆◆◆◆◇◇◇◇  ⚑ acme-app@master*  ✧ thinking.  
```

Vitals 在上下文快满（danger）时的效果：

```text
── Vitals (vitals) · Working, context nearly full (context-danger) ──
  ♥ HR 47  ⠄⠂⠄⠄⡀⠁⡀⠄⠄⠂  SpO₂ 7%  BP 61/48  gpt-5.5·high
  BED acme-app ⎇ master*  T+00:01:00  ▲ ALARM ctx 93%
```

在本仓库的克隆里运行下面的命令，可以重新生成这些示例：

```sh
node bin/codex-statusline-themes.js preview --no-color --width 100 --scenario thinking
node bin/codex-statusline-themes.js preview --no-color --width 100 --theme vitals --scenario context-danger
```

### 在终端里预览

`preview` 命令不打开 Codex 就能渲染 Theme。默认显示全部 Theme 在全部预设场景下的彩色画廊。

```sh
codex-statusline-themes preview
codex-statusline-themes preview --theme capsule --scenario context-danger --width 80
```

选项：

| 选项 | 含义 |
|---|---|
| `--theme <id>` | 只显示这个 Theme：`capsule`、`zen`、`aurora`、`mission`、`vitals`、`quest`。 |
| `--scenario <id>` | 只显示这个场景：`starting`、`idle`、`thinking`、`context-danger`、`limit-exceeded`、`minimal`。 |
| `--width <N>` | 终端宽度（列数）。默认使用当前终端宽度，取不到时为 100。Statusline 按 N − 2 列渲染，因为 Codex 在 Statusline 左侧缩进 2 列。 |
| `--no-color` | 输出不带转义序列的纯文本。 |
| `-h`、`--help` | 显示帮助。 |

布局使用和 Codex 0.172.0 相同的折行和截断规则。颜色只是近似效果，真实颜色取决于你的 Codex 配色和终端。

## Alert Level

所有 Theme 使用同一套阈值，不能配置。

| 指标 | warning | danger |
|---|---|---|
| 上下文用量 | ≥ 70% | ≥ 90% |
| 5h 和周限额用量 | ≥ 80% | ≥ 95% |

超过 100% 的值照实显示（例如 `112%`），按 danger 处理。

## 动画

- 只有 agent Busy（`thinking` 或 `working`）时 Theme 才播放动画，每秒前进一帧。
- agent 不 Busy 时，只冻结动画帧。计时数值照常随时钟更新：T+ 会话计时和重置倒计时。
- Token Rate（Mission Control 的 `BURN`、Vitals 的 `HR`）按回合计算：一个回合的输出 token 数除以这个回合的时长。Codex 只在模型请求完成后更新 token 用量，这往往接近回合结束，所以这个值通常在回合结束时变化，之后保持不变，直到下一个回合结束。`BURN` 折线的每一格是一个回合。
- T+ 从 Provider 第一次看到这个会话时开始计时。Codex 不提供会话开始时间，所以 Provider 进程重启后 T+ 从零开始。

## 故障排查

**Statusline 显示 "Status line timed out · /statusline"、"Status line unavailable · /statusline" 或 "Status line failed · /statusline"。**
Provider 出现一次错误或超时后，Codex 就停止读取。打开 `/statusline`，重新选择这个 Provider，Codex 会重新开始读取。按 F2 查看失败的那次尝试。

**在网络文件系统上的仓库里，Statusline 超时。**
每次读取都会同步运行 git，预算是 300 ms，超出预算时 git 会被结束。在网络文件系统（例如 NFS、SMB）上，git 可能卡在不可中断的 IO 里，不能马上被结束，所以一次读取仍可能超过 Codex 的 1 秒时限。在 `/statusline` 里重新选择这个 Provider，Codex 会重新开始读取。

**修改了 Provider 的代码。**
Codex 会继续使用正在运行的 Provider 进程。重启 Provider 进程（例如重启 Codex）后，修改才会生效。

**Statusline 错位。**
`♥`、`◆`、`●` 这类符号属于 East Asian Ambiguous 宽度，Codex 按 1 列计算。如果你的终端把 ambiguous 宽度的字符显示为 2 列（某些中文环境和终端设置会这样），Statusline 可能错位。把终端设置为按单宽显示 ambiguous 字符即可。

**运行 `codex mcp add` 之后没有变化。**
只注册不会选中 Theme。确认 "Custom status line" 已开启，重启 TUI，然后在 `/statusline` 里选择一个 Provider。

## 卸载

1. 回到内置 Statusline。打开 `/statusline` → "Choose a status line provider"，选择 "Default status line"；或者删除 `~/.codex/config.toml` 中 `[tui]` 下的 `status_line_provider` 这一行。先做这一步：如果已选 Provider 的 server 不存在，Codex 会显示 "Status line unavailable · /statusline"。
2. 移除 MCP server 和这个包：

   ```sh
   codex mcp remove codex-statusline-themes
   npm uninstall -g codex-statusline-themes
   ```

3. 可选：在 `/experimental` 里关闭 "Custom status line"，或运行 `codex features disable tui_extensions_statusline`。

## 开发

```sh
npm test
npx tsc --noEmit
```

代码是带 `// @ts-check` 的纯 JavaScript（ES 模块），没有构建步骤。发布之前想注册本地代码，用 `node` 加 bin 文件的绝对路径：

```sh
codex mcp add codex-statusline-themes -- node /absolute/path/to/bin/codex-statusline-themes.js
```

新增 Theme：在 `src/themes/` 里实现一个渲染函数，再把它加进 `src/themes/index.js` 的 `THEMES`。Theme id 就是 Codex 保存在用户配置里的 MCP tool 名，发布后不能改名或删除（见 `docs/adr/0001-each-theme-is-an-mcp-tool.md`）。

`.scratch/` 存放维护者的规格和工单。完成的工作会移到 `.scratch/archive/`，作为设计记录保留。报告 bug 或提出需求，请提 GitHub Issue。

## 第三方来源

- `types/statusline.d.ts` 原样复制自 [openai/codex](https://github.com/openai/codex)（tag `rust-v0.172.0`，路径 `codex-rs/skills/src/assets/samples/create-statusline/references/statusline.d.ts`），许可证是 Apache-2.0，见 `types/NOTICE`。它只用于类型检查，不包含在 npm 包里。
- `src/render/` 里的 UI Tree 布局代码（`index.js`、`text.js`）移植自 Codex 0.172.0 的 `codex-rs/tui/src/ui_tree/render.rs`、`render/prepare.rs` 和 `render/text.rs`（Apache-2.0）。字符宽度规则来自 ratatui-core 0.1.2 和 unicode-width 0.2.1（MIT OR Apache-2.0）。断行表由 unicode-linebreak 0.1.5（Apache-2.0）生成。表中数据来自 Unicode 字符数据库（Unicode License v3）。每个文件的开头注释写明了来源。

## 许可证

MIT，见 [LICENSE](LICENSE)。
