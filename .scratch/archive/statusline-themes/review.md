# `statusline-themes` 规格与工单评审

**结论：保留「一个 MCP server、每个 Theme 对应一个 tool」的设计，但先修订下面 4 项 P1，再按工单推进。** 六个稳定的 tool 名、选择器标签和 `resources/read` 的响应形状符合 [ADR-0001](../../docs/adr/0001-each-theme-is-an-mcp-tool.md) 及 [Codex 0.172.0 的 Provider 契约][provider]。问题集中在验收条件：有的不能同时满足，有的会让本地验证通过、实际使用却失败。

**范围：** 当前工作树的 `spec.md` 和 `issues/01` 至 `11`，共 12 份 Markdown。目录里没有包实现或测试。以下区分已复现的工具行为与按规格实现才会发生的风险；未运行项目测试或真实 TUI 验收，也未修改真实用户配置。

## P1：在对应工单开始前修正

### 1. 校验器会把正常的双行 Theme 判为失败

[01 第 19 行](issues/01-zen-tracer-bullet.md#L19) 禁止叶子里的所有控制字符，[07 第 16 行](issues/07-mission-control.md#L16) 却指定可用 `\n` 强制分行。LF 本身就是控制字符。照两条实现，Mission 的合法结果会变成兜底文本。上游[渲染器][sanitize]明确保留 LF 和制表符，[测试][breaks]也覆盖了显式换行。

**验收：** 区分 Theme 主动插入的换行和模型名、分支名等外部文本。用 `resources/read` 读取 Mission，再渲染它**实际返回**的树；断言第一行含状态，第二行含 `CTX`，而不只断言树合法。

### 2. 空闲时整棵树不变，与显示真实时间冲突

固定 `ready` Snapshot，把假时钟推进 60 秒：[Aurora 的倒计时](issues/06-aurora.md#L13)应减少一分钟，[Mission](issues/07-mission-control.md#L17) 和 [Vitals](issues/08-vitals.md#L17) 的 `T+` 应增加一分钟。这三个工单却都要求两次读取的 UI Tree 完全相同。

**验收：** 推荐只断言非 Busy 时的动画帧不变，并单独断言计时和滑动窗口指标更新。若产品确实要冻结整幅画面，就明确这些值在空闲时显示的是哪一刻，而不是继续称为实时倒计时。

### 3. 按工单写出的 JS 入口可能无法作为 npm bin 启动

[01 第 13 行](issues/01-zen-tracer-bullet.md#L13)要求每个文件首行都是 `// @ts-check`，但 [10 的安装命令](issues/10-readme-and-release-metadata.md#L11)依赖可直接执行的 npm bin。在 POSIX 临时目录打包并离线安装最小 ESM 样包：`node cli.js` 成功，直接运行安装后的 bin 退出码为 `2`。按 [11 的 `node <本地 bin>` 方式](issues/11-local-codex-acceptance.md#L11)验收或只检查 `npm pack --dry-run`，都测不到这个区别。

**验收：** JS bin 首行使用 `#!/usr/bin/env node`，第二行放 `// @ts-check`。不必发布 npm：安装本地 tarball 后，按 bin **名称**运行 `preview`，并用同一入口做 stdio 冒烟测试。

### 4. 人工验收在备份和同意之前就写了配置

[11 第 5、11–13 行](issues/11-local-codex-acceptance.md#L5)先要求 `codex mcp add`，再备份，最后才展示 `[tui]` 的 diff。在隔离的 `CODEX_HOME` 用 0.172.0 实测，`mcp add` 立即在 `config.toml` 追加了 `[mcp_servers.…]`。维护者即使拒绝后续修改，注册也已发生，备份还原不了原状。

**验收：** 先保存原始状态（包括文件原本不存在的情形），在临时副本生成包含注册、必要功能开关和选择项的完整 diff。获得确认后才首次写入真实配置；拒绝时真实配置应保持不变。

## P2：补齐会改变实现或测试结果的要求

1. **校验器缺少独立的契约用例。** [规格第 151–158 行](spec.md#L151)只要求非负整数和绝对 HTTP(S) URL。[官方类型][types]还允许 `null` 根和子节点，要求 `gap` 是 JS 安全整数，`href` 无控制字符且最多 8 KiB UTF-8。按文档简化实现，`gap = 2**53` 或 9 KiB 的 HTTPS 地址可能在本地通过、被 Codex 拒绝。为这些正反例写出独立的预期结果；字节边界加入中文文本，避免把 JS `length` 当成 UTF-8 字节数。
2. **Git 的超时按子进程计，宿主却按整次读取计。** [03 第 15–19 行](issues/03-git-segment.md#L15)允许每次调用耗时 300 ms，[性能测试](spec.md#L207)又排除了 git。冷缓存下，三次各耗 290 ms 的成功调用就占用 870 ms，尚未计入排队、渲染和传输。[宿主][provider]给每次读取一秒，成功后另等一秒再轮询，超时会停止轮询。给整次探测一个共享预算；验收冷缓存、慢 git 时仍及时返回合法的无分支结果。
3. **preview 的 `nowrap` 规则不等于 Codex 的布局规则。** [02 第 15 行](issues/02-preview-gallery.md#L15)将其概括为溢出时直接截断。上游有一个可直接移植的[回归用例][nowrap]：默认 `nowrap` 的 `row(gap=1, children=["aa-bb", "!"])` 在 6 列、2 行内显示 `aa-  !` 和 `bb`。子文本可以折行，右侧兄弟节点仍可见。把该例作为兼容性测试；如选择简化 preview，应说明其布局近似，不能用它的 golden 证明真实 TUI 截断结果。
4. **工单 04 要验证尚不可见的历史数据。** [04 第 17–19 行](issues/04-session-history-and-busy-animation.md#L17)要断言 `T+`、Token Rate 和会话隔离；但此时唯一的 Zen 不显示这些数据，而[测试策略](spec.md#L199)只允许从消息或渲染结果观察行为。即使速率恒为零，Zen 也可能完全正常。将数值验收移到首次显示 `BURN` 的 07，或明确允许测试历史存储的接口。给不足 60 秒的窗口一个例子：30 秒增加 60 个输出 token，预期显示 `120/min`、`60/min` 还是 `--`，应在实现前选定。
5. **Vitals 在无告警时到底显示几行尚未统一。** [用户故事 53](spec.md#L78) 和[设计表](spec.md#L187)说报警行只在报警时出现；[08 第 7、18–19 行](issues/08-vitals.md#L7)已明确决定第二行始终显示 `BED` 与 `T+`，只按条件追加 `ALARM`。按 08 的决定回写规格，让正常和 danger 两个样例都断言两行，只有后者包含 `ALARM` 并变红。
6. **纯文本 golden 看不见最关键的颜色回归。** [规格第 96 行](spec.md#L96)承诺视觉变化会被发现，但[画廊测试](spec.md#L209)关闭颜色。即使 Capsule 的危险背景消失、Aurora 的逐字渐变全变成同色，纯文本也可以一字不变。保留纯文本 golden 检查排布；另在 `resources/read` 返回的树上断言代表性样式，例如阈值前后对应胶囊的 `background`，以及 Aurora 至少两个不同的渐变色。

## 两处低成本的文档修正

- **安装版本与人工验收。** [规格第 239 行](spec.md#L239)把 `/experimental` 入口的加入归到 0.172.0，但 [0.171.0 的功能注册表][feature171]已将它列为 `Custom status line`，[该版本官方指引][guide171]也给出了菜单步骤。删去不准确的版本沿革。[工单 11](issues/11-local-codex-acceptance.md#L11)从干净配置开始时，还应先确认功能已启用；选择一个非 Capsule 的 Theme 后重启，验证保存的是用户选择，而不只是预置的 Capsule。
- **区分 server 与 Provider。** [词表](../../GLOSSARY.md#L19)把选择器中的每个 Theme/tool 定义为一个 Provider；[规格第 17–18 行](spec.md#L17)却写成注册一个 Provider 获得六个 Theme。安装步骤用“注册一个 MCP server”，选择步骤用“选择六个 Provider 之一”。同处说清 Capsule 是推荐或验收时选定的 Theme，不要让用户误以为只运行注册命令就已选中它。

**建议顺序：** 先修订 01 的校验与 bin 入口，再统一 04、06–08 的时间语义。11 的配置顺序必须在人工验收前改正。其余改动可随对应工单落地，无需重拆六个 Theme。

[provider]: https://github.com/openai/codex/blob/rust-v0.172.0/codex-rs/skills/src/assets/samples/create-statusline/SKILL.md#L8-L20
[types]: https://github.com/openai/codex/blob/rust-v0.172.0/codex-rs/skills/src/assets/samples/create-statusline/references/statusline.d.ts#L27-L75
[sanitize]: https://github.com/openai/codex/blob/rust-v0.172.0/codex-rs/tui/src/ui_tree/render.rs#L277-L301
[breaks]: https://github.com/openai/codex/blob/rust-v0.172.0/codex-rs/tui/src/ui_tree_tests.rs#L610-L637
[nowrap]: https://github.com/openai/codex/blob/rust-v0.172.0/codex-rs/tui/src/ui_tree_tests.rs#L575-L580
[feature171]: https://github.com/openai/codex/blob/rust-v0.171.0/codex-rs/features/src/lib.rs#L1174-L1183
[guide171]: https://github.com/openai/codex/blob/rust-v0.171.0/codex-rs/skills/src/assets/samples/create-statusline/SKILL.md#L16-L20
