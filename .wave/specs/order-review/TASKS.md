# order-review 任务清单

> 来源：`.wave/specs/order-review/SPEC.md`
> 交付顺序：第三批（依赖 auth-config，建议 trade-plan 已交付以便关联）

## 任务概览

- [x] TASK-034：`orders` + `order_reviews` Drizzle Schema + `user_settings` 扩展字段 + 迁移
- [x] TASK-035：`order.*` tRPC 类型定义
- [x] TASK-036：Binance API 客户端（HMAC-SHA256 签名 + REST）
- [x] TASK-037：`order.sync` 增量同步实现
- [x] TASK-038：`order.list` + `order.getById` + `order.saveReviewNotes` 实现
- [x] TASK-039：`order.generateReview` 流式 AI 复盘实现
- [x] TASK-040：订单列表页（`<OrderCard>` + `<SyncStatusBar>` + Tab）
- [x] TASK-041：订单详情页（`<ReviewReasonForm>` + `<AiReviewPanel>` + `<StreamingText>`）
- [x] TASK-042：`<ReviewScoreBoard>` + 复盘报告展示

---

## TASK-034：`orders` + `order_reviews` Drizzle Schema + `user_settings` 扩展字段 + 迁移

- [x] TASK-034
预估：30min
依赖：TASK-002（`user_settings` 已存在，此处追加字段）
涉及范围：`packages/db/src/` schema 文件，`pnpm db:generate`

### 目标

定义 `orders` 和 `order_reviews` 表，同时向 `user_settings` 追加 4 个同步相关字段，生成迁移文件。

### 输入文档

- `.wave/specs/order-review/ARCH.md` 第 4 节（数据模型）
- `.wave/specs/order-review/SPEC.md` 第 9 节

### 允许修改范围

- `packages/db/src/` 下新建 order-review schema 文件
- `packages/db/src/` 中 `user_settings` schema 文件（追加字段，不删除现有字段）
- 运行 `pnpm db:generate`

### 禁止修改范围

- 不删除 `user_settings` 已有字段
- 不直接 `pnpm db:push`

### 实现说明

**`orders`** 字段：id(text PK, Binance tradeId), user_id, symbol, side(enum: buy/sell), type(text), entry_price(numeric), exit_price(numeric nullable), quantity(numeric), pnl(numeric nullable), entry_at(timestamptz), exit_at(timestamptz nullable), holding_duration_ms(bigint nullable), market_type(enum: spot/futures), entry_reason(text nullable), exit_reason(text nullable), raw_data(jsonb), created_at

**`order_reviews`** 字段：id, order_id(→ orders.id unique), overall_score(numeric), dimension_scores(jsonb), suggestions(jsonb), ai_model(text), generated_at, created_at

索引：`orders(user_id, exit_at DESC)`，`orders(user_id, entry_at)`，`order_reviews(order_id)`。

**`user_settings` 追加字段**：
- `last_synced_spot_trade_id text nullable`
- `last_synced_futures_trade_id text nullable`
- `last_synced_at timestamptz nullable`
- `total_assets_usdt numeric(20,8) nullable`

### 验收标准

- [ ] `orders` 表含全部字段，`id` 为 Binance tradeId（text，不是自增）
- [ ] `order_reviews` 含 `overall_score` + `dimension_scores` jsonb
- [ ] `user_settings` 追加 4 个 sync 字段，已有字段不变
- [ ] `pnpm db:generate` 成功

### 验证命令

```bash
pnpm db:generate
pnpm check-types
```

### 风险点

`user_settings` 在 TASK-002 中由 auth-config 创建，追加字段时注意不要重复定义已有列。

---

## TASK-035：`order.*` tRPC 类型定义

- [x] TASK-035
预估：30min
依赖：TASK-034
涉及范围：`packages/api/src/` 下 order router 类型文件

### 目标

在 `@trade-loop/api` 中声明所有 `order.*` procedure 的输入/输出类型（含 SSE 流式类型）。

### 输入文档

- `.wave/specs/order-review/SPEC.md` 第 8 节（API 使用方式）

### 允许修改范围

- `packages/api/src/` 下 order router 类型定义文件（新建）

### 禁止修改范围

- 不在 `@trade-loop/api` 中实现业务逻辑

### 实现说明

Procedure 清单（见 SPEC.md 第 8 节）：
- `order.sync` — Mutation，返回 `{ syncedCount, totalOrders, lastSyncedAt }`
- `order.list` — Query（无限查询），input: `{ hasReview?, cursor? }`
- `order.getById` — Query，input: `{ id }`
- `order.getSyncStatus` — Query，返回 `{ lastSyncedAt, totalOrders }`
- `order.saveReviewNotes` — Mutation，input: `{ orderId, entryReason?, exitReason? }`
- `order.generateReview` — Subscription（SSE），推送类型 `{ chunk: string } | { done: true, review: ReviewResult } | { error: string }`

导出 `Order` 类型、`ReviewResult` 类型（含 8 维度 + 综合评分 + 改进建议）。

### 验收标准

- [ ] 6 个 procedure 全部声明（含 SSE 类型）
- [ ] `ReviewResult` 含 `overallScore`、`dimensionScores`（8个维度）、`suggestions`
- [ ] `pnpm check-types` 通过

### 验证命令

```bash
pnpm check-types
```

### 风险点

tRPC subscription 类型需按项目已有 httpSubscriptionLink 配置方式声明，参考 auth-config 中 tRPC 路由的已有模式。

---

## TASK-036：Binance API 客户端（HMAC-SHA256 签名 + REST）

- [x] TASK-036
预估：1h
依赖：TASK-003（`crypto.ts` 中已有 AES-256-GCM 工具，这里新增 HMAC）
涉及范围：`apps/server/src/lib/binanceClient.ts`

### 目标

实现 Binance REST API 客户端，含 HMAC-SHA256 签名、指数退避重试和现货/合约两种端点。

### 输入文档

- `.wave/specs/order-review/ARCH.md` 第 5 节（Binance API 客户端）
- `.wave/specs/order-review/SPEC.md` 第 11 节（安全约束）

### 允许修改范围

- `apps/server/src/lib/binanceClient.ts`（新建）

### 禁止修改范围

- Binance API Secret 不得出现在日志
- 不在前端调用 Binance API
- HMAC-SHA256 签名结果不记录日志

### 实现说明

```typescript
// HMAC-SHA256 签名
function signQuery(queryString: string, apiSecret: string): string {
  return createHmac('sha256', apiSecret).update(queryString).digest('hex');
}

// 构造已签名请求
function buildSignedUrl(baseUrl: string, params: Record<string, unknown>, apiSecret: string): string

// 请求包装
async function binanceRequest<T>(opts: {
  endpoint: string;
  params: Record<string, unknown>;
  apiKey: string;
  apiSecret: string;
  market: 'spot' | 'futures';
}): Promise<T>
```

错误处理：
- 401 → throw 带「Binance API Key 无效」消息的 TRPCError
- 429 → 指数退避重试 3 次（100ms, 200ms, 400ms），失败后 throw「同步受限，请稍后重试」

### 验收标准

- [ ] 给定 queryString + secret，`signQuery` 返回正确 HMAC-SHA256 hex
- [ ] 请求中 apiSecret 不出现在日志或错误消息
- [ ] 429 时自动重试 3 次

### 验证命令

```bash
pnpm check-types
pnpm check
```

### 风险点

Binance 现货 API 端点（`api.binance.com`）和合约端点（`fapi.binance.com`）不同，需分别处理。

---

## TASK-037：`order.sync` 增量同步实现

- [x] TASK-037
预估：1h
依赖：TASK-034, TASK-035, TASK-036
涉及范围：`apps/server/src/` 下 order router 实现文件

### 目标

实现 `order.sync` procedure：从 Binance 增量拉取已平仓订单，UPSERT 到 `orders` 表，更新同步状态，最后调用 `checkRisksAfterSync`。

### 输入文档

- `.wave/specs/order-review/SPEC.md` 第 8 节（`order.sync` 步骤）
- `.wave/specs/order-review/ARCH.md` 第 5 节（增量同步策略）

### 允许修改范围

- `apps/server/src/` 下 order router 实现（新建或扩展）

### 禁止修改范围

- Binance API Secret 仅在内存中使用，不持久化、不缓存、不记录日志
- `checkRisksAfterSync` 失败不得中断 sync 的返回结果

### 实现说明

增量同步流程：
1. 读取 `user_settings`（`binanceApiKeyEncrypted`）→ 解密（`decryptApiKey`）
2. 读取 `lastSyncedSpotTradeId` 和 `lastSyncedFuturesTradeId`
3. 首次同步（无 lastSyncedTradeId）→ `startTime = now - 90days`
4. 增量同步 → `fromId = lastSyncedTradeId`
5. 分批调用 `binanceClient`（每批最多 1000 条，循环直到返回空数组）
6. UPSERT 到 `orders` 表（`ON CONFLICT (id) DO UPDATE`）
7. 更新 `lastSyncedSpotTradeId`、`lastSyncedAt`
8. `try { await checkRisksAfterSync(userId) } catch (e) { logger.error(e) }`
9. 返回 `{ syncedCount, totalOrders, lastSyncedAt }`

### 验收标准

- [ ] 有 `lastSyncedTradeId` 时，请求携带 `fromId` 参数（增量同步）
- [ ] 首次同步拉取近 90 天订单
- [ ] 风险检测失败不影响同步返回
- [ ] `decryptApiKey` 不记录解密后的 secret

### 验证命令

```bash
pnpm dev:server
pnpm check-types
```

### 风险点

Binance 合约订单的数据结构与现货略有差异，需分别映射到 `orders` 表字段，可能需要查阅 Binance API 文档。

---

## TASK-038：`order.list` + `order.getById` + `order.saveReviewNotes` 实现

- [x] TASK-038
预估：1h
依赖：TASK-037
涉及范围：`apps/server/src/` 下 order router 实现文件

### 目标

实现订单查询相关的 3 个 procedure。

### 输入文档

- `.wave/specs/order-review/SPEC.md` 第 8、9 节

### 允许修改范围

- `apps/server/src/` 下 order router 实现文件

### 禁止修改范围

- 查询结果必须过滤 `user_id = session.user.id`

### 实现说明

**`order.list`**：
- `SELECT WHERE user_id = ? ORDER BY exit_at DESC`
- `hasReview = true` → JOIN `order_reviews` 表；`hasReview = false` → LEFT JOIN WHERE review IS NULL
- 游标分页（按 `exit_at DESC`，默认 20 条）

**`order.getById`**：
- `SELECT WHERE id = ? AND user_id = ?`
- LEFT JOIN `order_reviews`（附带复盘结果）
- LEFT JOIN `trade_plan_orders` → `trade_plans`（附带关联计划 entryReason）
- 不存在 → 返回 `null`

**`order.saveReviewNotes`**：
- UPDATE `orders SET entry_reason = ?, exit_reason = ?`（允许更新，不要求首次必填）

**`order.getSyncStatus`**：
- 从 `user_settings` 读取 `lastSyncedAt` + `COUNT orders WHERE user_id = ?`

### 验收标准

- [ ] `order.list` 游标分页正确
- [ ] `order.getById` 附带 `order_reviews` 数据（若存在）
- [ ] `order.getById` 附带关联计划的 `entryReason`（用于前端自动填充）
- [ ] 查询结果不泄露他人订单数据

### 验证命令

```bash
pnpm dev:server
pnpm check-types
```

### 风险点

订单详情需要 3 个 JOIN，注意 LEFT JOIN 避免无复盘订单查不到结果。

---

## TASK-039：`order.generateReview` 流式 AI 复盘实现

- [x] TASK-039
预估：1h
依赖：TASK-038（复用 aiClient.ts，参考 TASK-014）
涉及范围：`apps/server/src/` 下 order router 实现（扩展）

### 目标

实现 `order.generateReview` SSE 流式 procedure，含 Prompt 构建、流式 AI 调用、30s 超时和复盘报告写入 DB。

### 输入文档

- `.wave/specs/order-review/ARCH.md` 第 5 节（AI 复盘 Prompt 结构）
- `.wave/specs/order-review/SPEC.md` 第 8 节（`order.generateReview` 步骤）

### 允许修改范围

- `apps/server/src/` 下 order router 实现（扩展 `generateReview` procedure）

### 禁止修改范围

- AI 生成的复盘报告不包含原始 Binance API Secret（Prompt 中不放敏感数据）
- 不向前端暴露 AI API Key

### 实现说明

Prompt 构建（见 ARCH.md 第 5 节）：
- 系统提示：角色定义（资深交易分析师）+ 8 维度定义
- 用户消息：订单数据（symbol, direction, entryPrice, exitPrice, pnl, holdingDuration）+ 用户填写的 entryReason/exitReason + 关联计划信息

流程：
1. 校验 orderId 属于当前用户
2. 校验 `entryReason` 或 `exitReason` 至少一项不为空（否则 BAD_REQUEST）
3. AbortController 设置 30s 超时
4. 流式调用 AI，逐 chunk 推送 `{ chunk: string }`
5. 完成后解析 JSON → `ReviewResult`
6. INSERT INTO `order_reviews`（覆盖已有：先 DELETE 再 INSERT）
7. 推送 `{ done: true, review: ReviewResult }`
8. 超时 → abort → 推送 `{ error: 'timeout' }`

### 验收标准

- [ ] AI 输出非 JSON 时记录日志，返回 `{ error: 'parse_failed' }`，不 crash
- [ ] 超时 30s 后推送 `{ error: 'timeout' }`（AC-010）
- [ ] 完成后 `order_reviews` 表有记录，含综合评分和 8 维度
- [ ] `entryReason` 和 `exitReason` 均为空时 → BAD_REQUEST，不调用 AI

### 验证命令

```bash
pnpm dev:server
pnpm check-types
```

### 风险点

tRPC subscription 的 SSE 实现方式需与项目已有 httpSubscriptionLink 配置匹配，如有疑问参考 ARCH.md 第 3 节。

---

## TASK-040：订单列表页（`<OrderCard>` + `<SyncStatusBar>` + Tab）

- [x] TASK-040
预估：1h
依赖：TASK-038
涉及范围：`apps/web/src/routes/orders/index.tsx`，`apps/web/src/features/order-review/` 下组件

### 目标

实现订单列表页，含同步状态栏、状态 Tab、订单卡片和新同步标记动画。

### 输入文档

- `.wave/specs/order-review/UI.md`（订单列表页布局）
- `.wave/specs/order-review/SPEC.md` 第 5 节

### 允许修改范围

- `apps/web/src/routes/orders/index.tsx`
- `apps/web/src/features/order-review/OrderCard.tsx`
- `apps/web/src/features/order-review/SyncStatusBar.tsx`

### 禁止修改范围

- 不在卡片中直接调用 API

### 实现说明

**`<SyncStatusBar>`**：
- 显示「上次同步：X 分钟前」或「从未同步」
- 同步中：spinner + 禁用 + `aria-busy="true"`

**`<OrderCard>`**：
- 盈亏正数绿色（`text-green-600`）+ 符号；负数红色 + `-` 符号
- 「新」徽章：`useEffect` 内 `setTimeout(30000)` 后设为 false

**列表页**：
- URL param `?tab=pending|reviewed|all`
- 无限滚动（`useInfiniteQuery` + IntersectionObserver 触发下一页）
- 未配置 API Key：全页提示，不显示列表

### 验收标准

- [ ] 按 Tab 筛选「全部/未复盘/已复盘」正确
- [ ] 新同步订单显示「新」徽章，30s 后消失
- [ ] 盈亏颜色和符号正确，可访问性描述正确

### 验证命令

```bash
pnpm check-types
pnpm dev:web
pnpm dev:server
```

### 风险点

无限滚动需要 `@tanstack/react-query` 的 `useInfiniteQuery` 与 tRPC 的游标分页配合，按项目已有模式实现。

---

## TASK-041：订单详情页（`<ReviewReasonForm>` + `<AiReviewPanel>` + `<StreamingText>`）

- [x] TASK-041
预估：1h
依赖：TASK-039, TASK-040
涉及范围：`apps/web/src/routes/orders/[id].tsx`，`apps/web/src/features/order-review/` 下组件

### 目标

实现订单详情/复盘页，含订单信息展示、复盘理由表单和 AI 流式复盘面板。

### 输入文档

- `.wave/specs/order-review/UI.md`（详情页布局）
- `.wave/specs/order-review/SPEC.md` 第 5、7 节

### 允许修改范围

- `apps/web/src/routes/orders/[id].tsx`（或 `$id.tsx`，按 TanStack Router 命名规范）
- `apps/web/src/features/order-review/ReviewReasonForm.tsx`
- `apps/web/src/features/order-review/AiReviewPanel.tsx`
- `apps/web/src/features/order-review/StreamingText.tsx`

### 禁止修改范围

- 有关联计划时，`entryReason` 自动填充（只读预填，用户可修改）

### 实现说明

**`<ReviewReasonForm>`**：
- 两个 Textarea：开仓理由（若有关联计划则预填 plan.entryReason，但可修改）+ 平仓理由（选填）
- 均为空提交 → inline 提示（不调用 API）

**AI 流状态机**（`useState<ReviewStreamState>`）：
- idle → loading → streaming（接收 chunk）→ done（接收 `{ done, review }`）
- 任何错误 / timeout → error

**`<StreamingText>`**：
- `aria-live="polite"` + `aria-atomic="false"`
- 使用 ref 追加文字（不 re-render 整个组件）

**`<AiReviewPanel>`**：
- `idle`：占位提示区域（虚线边框）
- `streaming`：`<StreamingText>` + loading 点
- `done`：转为 `<ReviewScoreBoard>`（TASK-042 实现）
- `error/timeout`：错误文字 + 「重试」按钮（不清空已填理由）

### 验收标准

- [ ] 关联计划时 entryReason 自动填充（AC-009 延申需求）
- [ ] 流式文字逐 chunk 追加，不白屏（AC-010 UI 要求）
- [ ] 超时 30s 显示橙色提示 `bg-orange-50`
- [ ] `<StreamingText>` 含 `aria-live="polite"`

### 验证命令

```bash
pnpm check-types
pnpm dev:web
pnpm dev:server
```

### 风险点

tRPC SSE subscription 的前端消费方式需按 ARCH.md 第 3 节的 `httpSubscriptionLink` 配置，与普通 Query 不同。

---

## TASK-042：`<ReviewScoreBoard>` + 复盘报告展示

- [x] TASK-042
预估：30min
依赖：TASK-041
涉及范围：`apps/web/src/features/order-review/ReviewScoreBoard.tsx`

### 目标

实现复盘报告结构化展示组件：综合评分 + 8 维度评分表 + 改进建议列表。

### 输入文档

- `.wave/specs/order-review/UI.md`（`<ReviewScoreBoard>` 设计）
- `.wave/specs/order-review/SPEC.md` 第 5 节

### 允许修改范围

- `apps/web/src/features/order-review/ReviewScoreBoard.tsx`

### 禁止修改范围

- 不在此组件中发起网络请求

### 实现说明

**`<ReviewScoreBoard>`**：
- Props: `{ review: ReviewResult }`
- 综合评分：大数字（`text-4xl font-bold`）+ 星形（`★×overallScore ☆×(10-overallScore)`）
- 8 维度：语义化 `<table>` + `<thead><th>` 列头（维度 / 分数(1-10) / 评价）+ `<tbody>`
- 改进建议：`<ul>` 无序列表，每条 `<li>`

8 维度（见 ARCH.md / PRD F-026）：方向判断、入场质量、出场质量、仓位管理、风险控制、纪律执行、情绪影响、改进建议

「重新生成」按钮（次要）：触发 `onRegenerate` callback，状态回到 `idle`。

### 验收标准

- [ ] 8 维度全部展示（AC-011 验收点）
- [ ] 综合评分 1-10 正确映射星形显示
- [ ] 改进建议 ≥1 条（AI 响应保证）
- [ ] `<table>` 含语义化 `<th>` 列头（可访问性）

### 验证命令

```bash
pnpm check-types
pnpm dev:web
```

### 风险点

综合评分星形展示需处理小数（如 7.5 分）→ 可使用 `Math.round` 取整或半星展示，优先实现整星。
