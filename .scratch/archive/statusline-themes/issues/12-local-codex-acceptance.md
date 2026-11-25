# 12: 本机 Codex 验收

**What to build:** 维护者在自己机器上的真实 Codex 0.172.0 里用上 `codex-statusline-themes`：
- 选中的 Theme 是 Capsule。
- 6 个 Provider 都能在 `/statusline` 选择器里看到，切换后都能正常渲染。
- 用户自己的选择在重启后仍然保留。

这一步需要维护者参与：**得到维护者确认之前，不能对真实配置做任何写入**，所以标为 `ready-for-human`。注意 `codex mcp add` 一运行就会写配置，所以所有修改都要先在临时副本上完成。

**Blocked by:** 07 (Aurora), 08 (Mission Control), 09 (Vitals), 10 (Quest)

**Status:** resolved

- [x] 保存真实 `~/.codex/config.toml` 的原始状态，包括"文件原本不存在"的情况；备份文件名带日期
- [x] 把真实配置复制到一个临时 `CODEX_HOME`，在副本上完成全部修改：
  - 用 `codex mcp add` 注册 server；包还没发布时，用 `node` 加本地 bin 的绝对路径注册。
  - 确认 `tui_extensions_statusline` 已开启；从干净配置开始时，在副本里开启它。
  - 在 `[tui]` 里写入 `status_line_provider = { server = "codex-statusline-themes", tool = "capsule" }`。
  - 其他键不动，原有的 `status_line` 列表也保留。
- [x] 把副本和真实配置之间的完整 diff 给维护者看。确认后，才第一次写入真实配置
- [x] 维护者拒绝时，真实配置和原始状态逐字节相同
- [x] 在 `tmux` 里启动 Codex 并截取界面：Statusline 显示 Capsule，没有出现 "Status line failed / timed out / unavailable"
- [x] 在 `/statusline` 选择器里能看到 6 个 Provider，逐个切换，每个都能正常渲染，并截图留证
- [x] 选一个非 Capsule 的 Theme，重启 Codex，确认显示的仍是这个 Theme，也就是保存的是用户自己的选择，而不是预置的 Capsule
- [x] 观察并记录 `usage.total` 的更新频率（流式更新还是每轮结束才更新），以及它对 Token Rate 和折线的影响；如果效果和预期不符，新建一个跟进 ticket
- [x] 观察 ambiguous 宽度字符（`♥◆●`）在维护者终端里是否错位，并记录结果

## Comments

验收在 2026-11-25 完成，环境：Codex 0.172.0，Node v24.18.0，`tmux` 160×45。

- **备份**：`~/.codex/config.toml` 原本存在，`cp -p` 备份为 `~/.codex/config.toml.before-statusline-themes-<日期>`，并记录了 sha256。
- **临时副本**：`CODEX_HOME=/tmp/codex-home-accept.XXXX`。在副本上运行 `codex mcp add codex-statusline-themes -- node <仓库>/bin/codex-statusline-themes.js`。真实配置里 `tui_extensions_statusline = true` 已经开启，不需要改。`status_line_provider` 用 `sed` 插入到 `[tui]` 的第一行。
- **diff**：只有两处新增，分别是 `[mcp_servers.codex-statusline-themes]`（`command = "node"`，`args` 为 bin 的绝对路径）和 `[tui]` 下的 `status_line_provider = { server = "codex-statusline-themes", tool = "capsule" }`。原有 `status_line` 列表和其他键不变。维护者确认后才写入真实配置；写入前再核对一次，真实配置的哈希仍等于备份。
- **拒绝分支**：维护者选择了确认，所以拒绝分支没有实际走到。确认之前，真实配置的哈希始终等于备份。
- **不在确认范围内的写入**：在本仓库目录启动 Codex 时出现"Trust this folder?"。选它会往真实配置写入 `[projects.…]`，所以没有选，改在已经信任的 `~/projects/my-project` 启动。验收结束后，真实配置相对备份只有上面两处新增，`tool` 是维护者当前选的 `quest`。
- **启动截屏（Capsule）**：`▐● GPT-6.2-Sol · xhigh▌ ▐my-project ⎇ dev▌ ▐▱▱▱▱▱▱▱▱▱▱ --▌ ▐wk 39%▌`，没有出现 "Status line failed / timed out / unavailable"。
- **选择器**：发现 Provider 需要约 5 秒。之后列出 Capsule (current)、Default status line、Aurora、Mission Control、Quest、Vitals、Zen。逐个切换后的 `tmux capture-pane` 截屏：
  ```
  Aurora   ✦ GPT-6.2-Sol  my-project ⎇ dev  ▱▱▱▱▱▱▱▱▱▱ --
  Mission  T+00:01:05  ◉ READY  GPT-6.2-Sol/xhigh  ~/p/my-project ⎇ dev
           CTX ▕░░░░░▏ --  5H ▕░░░░░▏ --  WK ▕██░░░▏ 39%  BURN ▁▁▁▁▁▁ --
  Quest    ⚔ Lv.1 Archmage  HP --  MP --  ⚑ my-project@dev  ✧ ready
  Vitals   ♥ HR --  ⠄⠄⠄⠄⠄⠄⠄⠄⠄⠄  SpO₂ --  BP --/39  GPT-6.2-Sol·xhigh
           BED my-project ⎇ dev  T+00:01:33
  Zen      ● GPT-6.2-Sol xhigh · my-project ⎇ dev · ctx -- · wk 39%
  ```
  每次切换后，真实配置里的 `tool` 都跟着变化，6 个 Theme 都没有报错。
- **重启保留**：选 Zen 后 `/quit`，重新启动 Codex，显示的仍是 Zen，配置里 `tool = "zen"`。
- **选择器警告**：打开选择器后，底部出现 "⚠ 1 warning"，F2 显示 "Global provider inventory: no result by the 5-second discovery deadline."。Codex 日志记录的是 `affected_servers=0`，所以超时的是全局清单，不是本 server；本 server 的 `tools/list` 立即返回 6 个工具，选择器也列出了全部 6 个 Theme。这次也确认了 11 号工单记录的两点："Default status line" 标签存在，F2 能打开警告视图。
- **`usage.total` 更新频率**：每轮结束才更新，不是流式更新。新会话第一轮结束前，`CTX`、`HP` 都是 `--`。Token Rate 在回合结束后才跳变，在空闲状态下保持 60 秒，然后归零；每个会话的第一轮不计入 Token Rate。规格预料到了阶梯状，但没有预料到后两点，所以新建了跟进工单 `13-token-rate-per-turn-usage.md`（needs-triage），观察数据记录在那张工单里。
- **Ambiguous 宽度**：维护者在自己的终端里确认 `♥◆●` 都没有错位。`♥` 在真实 Codex 的 Quest HP 里看到（维护者截图：`⚔ Lv.1 Archmage  HP ♥♥♥♥♥♥♥♥♥♥  MP --  ⚑ another-project@main  ✧ ready`）；`◆` 和 `●` 在 `preview --scenario thinking` 的 Quest/Zen 行里看到。验收会话的 Snapshot 里没有 5h 限额窗口，所以在真实 Codex 里 Quest 的 MP 按规格显示 `--`，`◆` 只能在预览里看到。
