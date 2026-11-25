# 11: README 与发布元数据

**What to build:** 第一次接触这个项目的 Codex 用户，只看 README 就能完成以下事情：安装、开启实验功能、选择 Theme、排查故障、卸载。中文用户可以读一份内容相同的中文 README。发布到 npm 所需的元数据要齐全，但这一步不发布，发布由维护者自己做。

README 的用词要和 GLOSSARY 一致：
- 安装步骤写"注册一个 MCP server"。
- 选择步骤写"在 6 个 Provider 中选一个"。
- 写清楚 Capsule 只是推荐的 Theme。只运行注册命令不会选中任何 Theme。

**Blocked by:** 07 (Aurora), 08 (Mission Control), 09 (Vitals), 10 (Quest)

**Status:** resolved

- [x] 英文主 README 和中文 README 内容一致，两者互相链接
- [x] 前置条件：Codex ≥ 0.171.0（0.171.0 起 `/experimental` 里就有 "Custom status line"）、Node.js ≥ 18，不需要 Nerd Font
- [x] 安装和选择步骤：
  - 用 `codex mcp add codex-statusline-themes -- npx -y codex-statusline-themes` 注册 MCP server。
  - 在 `/experimental` 里开启 "Custom status line"，或在配置里开启 `tui_extensions_statusline`。
  - 重启 TUI。
  - 在 `/statusline` → "Choose a status line provider" 里选择一个 Provider。
  - 注明 MCP server 只能注册在用户级配置里。
- [x] 6 个 Theme 都有画廊截图或纯文本示例，都由 `preview` 生成；同时介绍 `preview` 命令的用法
- [x] 写明 Alert Level 的阈值和 Busy 动画规则：空闲时只冻结动画，计时数值照常更新
- [x] 故障排查：
  - 出现 "Status line failed / timed out / unavailable · /statusline" 时，在 `/statusline` 里重新选择 Provider。
  - 用 F2 查看失败的那次尝试。
  - 修改代码后，需要重启 Provider 进程。
- [x] 说明 East Asian Ambiguous 宽度的问题：如果终端把 `♥◆●` 这类字符设为双宽，可能出现错位
- [x] 卸载步骤：移除 MCP server，回到内置 Statusline
- [x] 说明仓库里 `statusline.d.ts` 副本的来源（openai/codex）和许可证（Apache-2.0），以及渲染器布局算法的移植来源
- [ ] `package.json` 元数据完整：name、version、description、bin、`engines`（node ≥ 18）、license（MIT）、repository、keywords、发布文件列表
- [x] `npm pack --dry-run` 只包含运行需要的文件；安装本地 tarball 后，按 bin 名称运行 `preview` 能正常输出

## Comments

- `package.json` 里 name、version（`0.1.0`）、description、keywords、bin、`engines`（node ≥ 18）、license（MIT）、`files` 已补齐。`repository`、`homepage`、`bugs` 没有填：仓库还没有配置 git remote，维护者的 GitHub owner 未知。**发布前维护者必须补上这三个字段**，所以这一项保持未勾选。
- `files` 只列出 `bin`、`src`、`README.md`、`README.zh-CN.md`（`package.json` 和 `LICENSE` 由 npm 自动包含）。`npm pack --dry-run` 共 36 个文件，不含 `test/`、`.scratch/`、`types/`、`docs/`。`test/bin.test.js` 断言 tarball 的顶层条目正好是这 6 项，并按 bin 名称运行安装后的 `preview`。
- README 里的示例由 `node bin/codex-statusline-themes.js preview --no-color --width 100 --scenario thinking` 和 `... --theme vitals --scenario context-danger` 生成，README 里写了这两条命令。
- 卸载步骤里的 "Default status line" 和 F2 的说明来自 Codex 0.172.0：前者是二进制里 Provider 选择器的标签字符串，后者来自自带 `create-statusline` skill 的说明。这两点需要在 12 号工单的真实 Codex 验收里再确认一次。

