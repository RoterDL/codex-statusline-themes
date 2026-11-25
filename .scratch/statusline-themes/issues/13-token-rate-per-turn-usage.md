# 13: Token Rate 适配每轮结束才更新的 `usage.total`

**What to build:** 12 号工单在真实 Codex 0.172.0 里确认：`usage.total` 不是流式更新，每轮结束时才更新一次。规格（spec 第 245 行）预料到 Token Rate 和折线会因此呈阶梯状，但实际观察还发现两个规格没有预料到的效果。维护者需要决定 Token Rate 是否要改算法，以及改成什么样。

**Blocked by:** 无

**Status:** needs-triage

## 观察记录（2026-11-25，Mission Control，模型推理等级 xhigh）

第 1 轮（新会话，约 2 分钟的长回答）：

```
+0s    WORKING/THINKING  CTX --   BURN ▁▁▁▁▁▁ --
...    整个思考和输出期间都不变
+126s  READY             CTX 5%   BURN ▁▁▁▁▁▁ --
+129s  READY             CTX 5%   BURN ▁▁▁▁▁▁ 0/min
```

第 2 轮（4 秒的短回答）：

```
+1s    WORKING  BURN ▁▁▁▁▁▁ 0/min
+7s    READY    BURN ▁▁▁▁▁█ 83/min   ← 回合结束后才出现
+12s   READY    BURN ██████ 83/min   ← 空闲时折线每秒右移，保持 60 秒
+67s   READY    BURN █████▁ 0/min    ← 60 秒窗口过去，掉回 0
+72s   READY    BURN ▁▁▁▁▁▁ 0/min
```

## 与预期不符的效果

1. **每个会话的第一轮不计入 Token Rate。** 第一轮结束前 `usage` 为空，Session History 不记录样本；第一轮结束后的第一个样本已经包含整轮的输出，它成为基线，增量是 0。所以第一轮之后显示 `0/min`，不是第一轮的速率。
2. **BURN 在 Busy 时不动，空闲时才亮。** 回合进行中 Token Rate 保持上一个值；回合结束后跳到"本轮输出 ÷ 60 秒"，在空闲状态下保持 60 秒，然后归零。Mission Control 的 `BURN` 和 Vitals 的 `HR` 都会在模型已经停下时显示"正在消耗"。
3. 折线是宽度固定为 60 秒的平台，平台高度只和本轮输出总量有关，和回合时长无关（4 秒输出 83 个 token 和 50 秒输出 83 个 token 画出来一样）。

## 可选方向（待维护者决定）

- 保持现状，只在 README/GLOSSARY 里说明 Token Rate 是"每轮结束时的近 60 秒增量"。
- 把第一个带 token 的样本的基线视为 0，至少让第一轮计入。
- 改成按回合计算：本轮输出增量 ÷ 本轮 Busy 时长，回合之间保持或衰减。

- [ ] 维护者选定方向
- [ ] 按选定方向修改 `src/history.js` 的 Token Rate 定义，同步更新 spec、GLOSSARY 和相关测试
