# 12: 本机 Codex 验收

**What to build:** 维护者在自己机器上的真实 Codex 0.172.0 里用上 `codex-statusline-themes`：
- 选中的 Theme 是 Capsule。
- 6 个 Provider 都能在 `/statusline` 选择器里看到，切换后都能正常渲染。
- 用户自己的选择在重启后仍然保留。

这一步需要维护者参与：**得到维护者确认之前，不能对真实配置做任何写入**，所以标为 `ready-for-human`。注意 `codex mcp add` 一运行就会写配置，所以所有修改都要先在临时副本上完成。

**Blocked by:** 07 (Aurora), 08 (Mission Control), 09 (Vitals), 10 (Quest)

**Status:** ready-for-human

- [ ] 保存真实 `~/.codex/config.toml` 的原始状态，包括"文件原本不存在"的情况；备份文件名带日期
- [ ] 把真实配置复制到一个临时 `CODEX_HOME`，在副本上完成全部修改：
  - 用 `codex mcp add` 注册 server；包还没发布时，用 `node` 加本地 bin 的绝对路径注册。
  - 确认 `tui_extensions_statusline` 已开启；从干净配置开始时，在副本里开启它。
  - 在 `[tui]` 里写入 `status_line_provider = { server = "codex-statusline-themes", tool = "capsule" }`。
  - 其他键不动，原有的 `status_line` 列表也保留。
- [ ] 把副本和真实配置之间的完整 diff 给维护者看。确认后，才第一次写入真实配置
- [ ] 维护者拒绝时，真实配置和原始状态逐字节相同
- [ ] 在 `tmux` 里启动 Codex 并截取界面：Statusline 显示 Capsule，没有出现 "Status line failed / timed out / unavailable"
- [ ] 在 `/statusline` 选择器里能看到 6 个 Provider，逐个切换，每个都能正常渲染，并截图留证
- [ ] 选一个非 Capsule 的 Theme，重启 Codex，确认显示的仍是这个 Theme，也就是保存的是用户自己的选择，而不是预置的 Capsule
- [ ] 观察并记录 `usage.total` 的更新频率（流式更新还是每轮结束才更新），以及它对 Token Rate 和折线的影响；如果效果和预期不符，新建一个跟进 ticket
- [ ] 观察 ambiguous 宽度字符（`♥◆●`）在维护者终端里是否错位，并记录结果
