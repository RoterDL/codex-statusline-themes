# 01: Zen 最小闭环

**What to build:** 搭好 `codex-statusline-themes` 包的骨架，并打通 Codex 到 Zen Theme 的完整路径。完成后，用户用 `codex mcp add` 注册这个 MCP server，就能在 `/statusline` → "Choose a status line provider" 里看到 "Zen" 这个 Provider 并选中它。Zen 显示：
- 模型和推理等级。
- 项目名（取 cwd 的目录名）。
- `ctx` %、`5h` %、`wk` %，用 `·` 分隔。

颜色规则：按 Alert Level 着色（warning 用 `yellow`，danger 用 `red`），其余部分只用 `status-*` 语义色。这一步不做 git 分支，也不做动画，Busy 状态圆点先静态显示。

这一步要实现 spec 中的以下部分：协议模块、stdio 传输、Snapshot 规范化（包括外部文本清洗）、Alert Level、UI Tree 校验器和兜底 UI Tree，并建立 Theme 注册表。后续 ticket 都会复用它们。Theme 注册表现在只注册 `zen` 一个 tool（ADR-0001：tool 名是稳定契约）。

参考：
- spec `.scratch/statusline-themes/spec.md` 的"整体架构"，以及模块 1、2、3、4、7、9。
- Codex 自带的 `create-statusline` skill：Python starter 给出消息形状，`statusline.d.ts` 给出契约。
- 校验规则的来源：Codex 0.172.0 的 UI Tree 解码代码和 `LinkHref` 定义。

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] 包骨架：包名和 bin 名都是 `codex-statusline-themes`；Node ≥ 18；零运行时依赖；纯 JS ESM；仓库里放一份官方 `statusline.d.ts` 副本；有 MIT `LICENSE`
- [ ] 每个 JS 文件开头加 `// @ts-check`。bin 入口文件例外：第一行是 `#!/usr/bin/env node`，第二行才是 `// @ts-check`
- [ ] bin 不带参数时启动 stdio MCP server：按换行分帧，每条请求输出一行响应并立即 flush；通知不输出任何内容；解析失败返回 `-32700`，结构不合法返回 `-32600`
- [ ] 消息处理函数由工厂函数创建，可以注入时钟 `now()`。它实现 `initialize`、`ping`、`tools/list`、`tools/call`、`resources/list`、`resources/templates/list`、`resources/read`；未知方法返回 `-32601`，未知 URI 或未知 tool 返回 `-32602`
- [ ] `tools/list` 返回 `zen`：它的 `_meta["openai/ui"].entrypoints` 里正好有一个 `{"type":"statusline","resourceUri":"ui://codex-statusline-themes/zen"}`，title 是 "Zen"
- [ ] Snapshot 规范化能容忍缺失字段、类型错误、`NaN`、负数和超长字符串，自身绝不抛异常。外部文本（模型名、cwd、项目名等）去掉全部控制字符，包括 `\n` 和 `\t`
- [ ] 限额：优先选 `limit_id` 为 `codex` 的限额快照；窗口优先按 `window_minutes` 识别（300 为 5h，10080 为周），缺失时 primary 视为 5h、secondary 视为周
- [ ] Alert Level：上下文用量 ≥ 70 为 warning、≥ 90 为 danger；限额用量 ≥ 80 为 warning、≥ 95 为 danger；超过 100 的值照实显示（例如 `112%`），并按 danger 处理
- [ ] 校验器规则和 Codex 解码规则一致：
  - 节点类型和属性符合契约，不允许未知字段；根节点和子节点都可以是 `null`。
  - `row.gap` 是 0 到 2^53−1 的整数。
  - 颜色取值合法。
  - `link.href` 是绝对 http(s) URL，不含控制字符，UTF-8 编码后不超过 8 KiB。
  - 上限：256 个非 null 节点、深度 16、叶子文本 16 KiB、JSON 64 KiB，大小都按 UTF-8 字节数计算。
  - 叶子文本允许 `\n` 和 `\t`，拒绝其他控制字符。
- [ ] 校验器的使用：运行时每次渲染结果都先经过校验；渲染抛出异常或校验不通过时，返回兜底 UI Tree
- [ ] 校验器契约测试，每个正反例写明预期结果：
  - `null` 根节点和 `null` 子节点。
  - `gap` 为 2^53−1 和 2^53。
  - 8 KiB 和 9 KiB 的 https 地址；带控制字符的 href。
  - 含 `\n`、`\t` 的叶子和含其他控制字符的叶子。
  - 用中文文本卡住 16 KiB 的字节边界。
- [ ] 测试（`node:test`，通过消息处理函数这个 seam）：
  - 全部协议方法。
  - 各种异常 Snapshot（包括含控制字符的外部文本）都返回通过校验的 UI Tree。
  - Alert Level 边界值：69/70/89/90、79/80/94/95、112。
  - 限额窗口识别和回退规则。
  - 空闲时两次读取得到完全相同的 UI Tree。
  - 连续大量读取时，单次耗时远低于 1 秒。
- [ ] 安装后的 bin 测试：`npm pack` 出本地 tarball，安装到临时目录，按 bin **名称**启动进程，依次发送 `initialize`、`tools/list`、`resources/read`，验证响应正确
- [ ] `tsc --noEmit` 类型检查通过（`tsc` 只是开发依赖）
