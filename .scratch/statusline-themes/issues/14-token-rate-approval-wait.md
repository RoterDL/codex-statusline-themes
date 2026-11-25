# 14: 等待审批（`waiting`）把一个回合拆成两段，Token Rate 偏高

**What to build:** 13 号工单把 Token Rate 改为按 Turn 计算：Turn 从进入 Busy 的读取开始，到第一次非 Busy 的读取结束。`waiting` 不算 Busy（`src/snapshot.js` 里 `busy` 只认 `thinking`/`working`），所以 agent 等待审批时，Turn 在审批前就结束了，审批后再进入 Busy 会开始一个新的 Turn。`usage.total` 只在 Codex 的回合真正结束时更新一次，于是全部 token 都记到最后一段 Busy 上。维护者需要先在真实 Codex 里观察审批时的状态序列，再决定 Turn 的边界。

**Blocked by:** 无

**Status:** resolved

## 现象（13 号工单代码审查时用探针复现）

```
+0s   working   output 500
+10s  waiting   ← Turn 1 结束，usage 还没更新
+40s  working   ← Turn 2 开始，基线 500
+50s  ready     output 600
```

显示 `600/min`（100 个 token ÷ Turn 2 的 10 秒）。如果按两段 Busy 共 20 秒计算，应为 `300/min`。Turn 1 在折线里没有格子。

## 待确认

- [x] 在真实 Codex 0.172.0 里触发一次审批，记录 `agent.state` 的序列（是否经过 `waiting`、是否有其他状态），以及 `usage.total` 在审批前后是否更新
- [x] 维护者选定方向，例如：`waiting` 不结束 Turn，Turn 时长只累计 Busy 的时间；或者保持现状，只在文档里说明
- [x] 按选定方向修改 `src/history.js`，同步更新 spec、GLOSSARY 和相关测试

## Comments

**2026-11-25 真实 Codex 观察。** 环境：Codex 0.172.0，模型 GPT-6.2-Sol，推理等级 low，`-s read-only -a on-request`。在 `tmux` 里启动，全部改动用 `-c` 临时覆盖：本 server 的启动命令换成 `tee` 包装脚本，记录 Codex 发来的每一行 JSON-RPC；Provider 为 `mission`。真实 `~/.codex/config.toml` 的 sha256 前后都是 `b9963b87…cc823`，没有写入。下面的"读取"是 `resources/read` 的序号，Codex 大约每秒读取一次。

1. **自动审查（维护者自己的配置 `approvals_reviewer = "guardian_subagent"`，Snapshot 里 `reviewer: "auto-review"`）**：`touch /tmp/...` 需要提升权限，但没有弹出审批，由自动审查直接放行。状态序列是 `ready → working(None) → working(80) → ready(85)`，没有 `waiting`。
2. **人工审批（`-c approvals_reviewer="user"`）**：弹出 "Would you like to run the following command?"，等 10 秒再选 "Yes, proceed"。回合共 29 秒，状态序列是 `ready → working(81→) … working(76) → ready(81)`（括号里是累计 `output_tokens`），**整个审批期间都是 `working`，没有 `waiting`**。
3. **`sleep 20 && echo done`**：前台执行完，没有 `waiting`。第一次模型响应的 usage（81→133）在 `sleep` 结束后才到达，3 次读取后回合结束（138）。
4. **`sleep 60 && echo done`**：命令转入后台终端，模型多次轮询。序列：

   ```
   读取 176  working  138   ← 回合开始
   读取 181  working  190
   读取 216  working  236
   读取 239  waiting  261   ← 只有这 1 次读取是 waiting
   读取 240  working  261
   读取 246  working  294
   读取 250  ready    299   ← 回合结束，界面 "Worked for 1m 14s"
   ```

   按 13 号工单的实现，`waiting` 把这一个 Codex 回合拆成两个 Turn，`BURN` 多出一格（`▁▁▆▅▅█` 的最后两格属于同一个 Codex 回合）。

**结论：**

- 工单描述的场景（等待审批时 Turn 被拆开）在 0.172.0 里不会出现。Codex 源码（`codex-rs/tui/src/chatwidget/statusline_state.rs` 的 `status_line_run_state()`）只在 `WaitingForBackgroundTerminal` 时报告 `waiting`，审批阻塞走的是另一个状态面（`ProgramStatus::Blocked`），不会出现在 `agent.state` 里。
- 审批等待的时间算在 Busy 里（状态保持 `working`），所以有人工审批的回合 Token Rate 偏低，不是偏高。Snapshot 里没有字段能区分"在等审批"，这一点改不了。
- 真正会拆开回合的是后台终端等待：`waiting` 很短，但会把一个 Codex 回合拆成两格。
- 13 号工单的前提需要修正：`usage.total` 不是只在回合结束时更新，而是每次模型请求完成后更新；带工具调用的回合里会更新多次，只是往往在工具执行完以后才到达。13 号工单实现的"一个回合里多次更新只占一格、取到目前为止的平均速率"正好覆盖这种情况。

**2026-11-25 维护者选定方向：** `waiting` 不结束回合。Turn 从进入 Busy 开始，到状态既不 Busy 也不是 `waiting` 时结束；中间的 `waiting` 计入时长。这样一个 Codex 回合只占 `BURN` 的一格，时长和界面上的 "Worked for" 一致。动画仍只在 `thinking`/`working` 时播放。实现在 `src/history.js`；测试用上面 `sleep 60` 的状态序列简化而来；同步更新了 spec、GLOSSARY 和中英文 README 里 Turn 和 usage 更新时机的描述。
