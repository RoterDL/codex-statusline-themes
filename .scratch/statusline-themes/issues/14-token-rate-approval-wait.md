# 14: 等待审批（`waiting`）把一个回合拆成两段，Token Rate 偏高

**What to build:** 13 号工单把 Token Rate 改为按 Turn 计算：Turn 从进入 Busy 的读取开始，到第一次非 Busy 的读取结束。`waiting` 不算 Busy（`src/snapshot.js` 里 `busy` 只认 `thinking`/`working`），所以 agent 等待审批时，Turn 在审批前就结束了，审批后再进入 Busy 会开始一个新的 Turn。`usage.total` 只在 Codex 的回合真正结束时更新一次，于是全部 token 都记到最后一段 Busy 上。维护者需要先在真实 Codex 里观察审批时的状态序列，再决定 Turn 的边界。

**Blocked by:** 无

**Status:** needs-triage

## 现象（13 号工单代码审查时用探针复现）

```
+0s   working   output 500
+10s  waiting   ← Turn 1 结束，usage 还没更新
+40s  working   ← Turn 2 开始，基线 500
+50s  ready     output 600
```

显示 `600/min`（100 个 token ÷ Turn 2 的 10 秒）。如果按两段 Busy 共 20 秒计算，应为 `300/min`。Turn 1 在折线里没有格子。

## 待确认

- [ ] 在真实 Codex 0.172.0 里触发一次审批，记录 `agent.state` 的序列（是否经过 `waiting`、是否有其他状态），以及 `usage.total` 在审批前后是否更新
- [ ] 维护者选定方向，例如：`waiting` 不结束 Turn，Turn 时长只累计 Busy 的时间；或者保持现状，只在文档里说明
- [ ] 按选定方向修改 `src/history.js`，同步更新 spec、GLOSSARY 和相关测试
