# 11: README 与发布元数据

**What to build:** 第一次接触这个项目的 Codex 用户，只看 README 就能完成以下事情：安装、开启实验功能、选择 Theme、排查故障、卸载。中文用户可以读一份内容相同的中文 README。发布到 npm 所需的元数据要齐全，但这一步不发布，发布由维护者自己做。

README 的用词要和 GLOSSARY 一致：
- 安装步骤写"注册一个 MCP server"。
- 选择步骤写"在 6 个 Provider 中选一个"。
- 写清楚 Capsule 只是推荐的 Theme。只运行注册命令不会选中任何 Theme。

**Blocked by:** 07 (Aurora), 08 (Mission Control), 09 (Vitals), 10 (Quest)

**Status:** ready-for-agent

- [ ] 英文主 README 和中文 README 内容一致，两者互相链接
- [ ] 前置条件：Codex ≥ 0.171.0（0.171.0 起 `/experimental` 里就有 "Custom status line"）、Node.js ≥ 18，不需要 Nerd Font
- [ ] 安装和选择步骤：
  - 用 `codex mcp add codex-statusline-themes -- npx -y codex-statusline-themes` 注册 MCP server。
  - 在 `/experimental` 里开启 "Custom status line"，或在配置里开启 `tui_extensions_statusline`。
  - 重启 TUI。
  - 在 `/statusline` → "Choose a status line provider" 里选择一个 Provider。
  - 注明 MCP server 只能注册在用户级配置里。
- [ ] 6 个 Theme 都有画廊截图或纯文本示例，都由 `preview` 生成；同时介绍 `preview` 命令的用法
- [ ] 写明 Alert Level 的阈值和 Busy 动画规则：空闲时只冻结动画，计时数值照常更新
- [ ] 故障排查：
  - 出现 "Status line failed / timed out / unavailable · /statusline" 时，在 `/statusline` 里重新选择 Provider。
  - 用 F2 查看失败的那次尝试。
  - 修改代码后，需要重启 Provider 进程。
- [ ] 说明 East Asian Ambiguous 宽度的问题：如果终端把 `♥◆●` 这类字符设为双宽，可能出现错位
- [ ] 卸载步骤：移除 MCP server，回到内置 Statusline
- [ ] 说明仓库里 `statusline.d.ts` 副本的来源（openai/codex）和许可证（Apache-2.0），以及渲染器布局算法的移植来源
- [ ] `package.json` 元数据完整：name、version、description、bin、`engines`（node ≥ 18）、license（MIT）、repository、keywords、发布文件列表
- [ ] `npm pack --dry-run` 只包含运行需要的文件；安装本地 tarball 后，按 bin 名称运行 `preview` 能正常输出
