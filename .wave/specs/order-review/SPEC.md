# order-review 开发规格文档

## 1. 输入文档

- `.wave/prd/INIT-PRD.md` F-023 ~ F-028, AC-009 ~ AC-011, US-006 ~ US-007
- `.wave/specs/order-review/MODULE.md`
- `.wave/specs/order-review/DESIGN.md`
- `.wave/specs/order-review/UI.md`
- `.wave/specs/order-review/ARCH.md`

---

## 2. 功能拆解

| 功能 ID | 功能描述 | 对应需求 | 层次 |
|---|---|---|---|
| OR-F1 | Binance 已平仓订单同步（手动触发，HMAC-SHA256 签名，增量同步） | F-023, F-024, AC-009 | 后端 |
| OR-F2 | 订单列表展示（含状态 Tab：全部/未复盘/已复盘，游标分页） | F-023, F-028 | 后端 + 前端 |
| OR-F3 | 同步状态展示（上次同步时间，同步中状态） | F-024 | 后端 + 前端 |
| OR-F4 | 订单详情展示（只读订单数据 + 关联计划） | F-023 | 后端 + 前端 |
| OR-F5 | 填写复盘理由（开仓/平仓理由，有关联计划则自动填充） | F-025 | 前端 |
| OR-F6 | AI 复盘生成（流式 SSE，8 维度评分，30s 超时） | F-026, F-027, AC-010, AC-011 | 后端 + 前端 |
| OR-F7 | 复盘报告展示（综合评分 + 8 维度 + 改进建议） | F-026, F-027 | 前端 |
| OR-F8 | 复盘历史查看（已复盘订单列表，按时间/评分排序） | F-028 | 后端 + 前端 |
| OR-F9 | Binance API Key 未配置时的引导提示 | F-023 | 前端 |
| OR-F10 | 同步完成后调用 `checkRisksAfterSync`（钩子，不阻断主流程） | F-023 | 后端 |

---

## 3. 模块边界

**此模块负责**：
- `order.*` tRPC procedures 定义和实现
- Binance REST API 客户端（签名 + 请求，`apps/server/src/lib/binanceClient.ts`）
- 增量同步策略（记录 `lastSyncedTradeId`）
- AI 流式复盘生成（SSE，`order.generateReview`）
- `orders` 和 `order_reviews` 表 schema
- 订单列表页、订单详情/复盘页
- 同步完成后调用 `checkRisksAfterSync`（内部调用，不暴露为 tRPC）

**此模块不负责**：
- Binance API Key 的存储和加密（来自 `auth-config`）
- 风险提醒弹窗 UI（来自 `risk-alert`）
- 资金曲线计算（来自 `equity-curve`，直接读 `orders` 表）

---

## 4. 路由设计

| 路由 | 页面 | 访问规则 |
|---|---|---|
| `/orders` | 订单列表页 | 需登录 |
| `/orders/:id` | 订单详情/复盘页 | 需登录；`:id` 不存在时显示 404 |

---

## 5. 组件设计

### 订单列表页

```
<OrdersPage>
  <SyncStatusBar lastSyncedAt={...} isSyncing={...} onSync={handleSync} />
  <StatusTabs value={urlTab} onChange={updateUrl}>
    [全部 (N)] [未复盘 (N)] [已复盘 (N)]
  </StatusTabs>
  <OrderList>
    <OrderCard × N />
    <EmptyState />            // 未配置 API Key 时的引导
  </OrderList>
```

**`<SyncStatusBar>`**
- 显示「上次同步：X 分钟前」或「从未同步」
- 「同步最新订单」按钮：loading 时 `aria-busy="true"` + 禁用
- 同步中：按钮 spinner + 进度文字「正在获取订单，已加载 X 笔...」

**`<OrderCard>`**
- Props: `order: Order`
- 显示：symbol + 方向 + 开平价 + 盈亏 + 持仓时长 + 时间
- 右上角状态标记：
  - 未复盘：灰色虚线边框徽章「⬜ 待复盘」
  - 已复盘：金色评分徽章「★ X.X 分」
  - 新同步（30s 内）：蓝色实心徽章「新」，30s 后消失（`useEffect` + `setTimeout`）
- 盈亏正数绿色，负数红色（含 `+/-` 符号，可访问性要求）

### 订单详情/复盘页（双列布局）

```
<OrderDetailPage>
  <BackLink to="/orders" />
  <div className="grid grid-cols-2 gap-6">
    <LeftColumn>
      <OrderInfoCard order={...} />                // 只读
      <LinkedPlanSection planId={...} />           // 若有关联计划
      <ReviewReasonForm
        defaultEntryReason={plan?.entryReason}    // 自动填充
        onSubmit={handleGenerateReview}
      />
    </LeftColumn>
    <RightColumn>
      <AiReviewPanel
        status={reviewStatus}                      // idle|loading|streaming|done|error
        streamingText={streamChunks}
        review={completedReview}
        onRetry={handleRetry}
        onRegenerate={handleRegenerate}
      />
    </RightColumn>
  </div>
  <DisclaimerBanner />
```

**`<ReviewReasonForm>`**
- 两个 `<Textarea>`：开仓理由（可自动填充）+ 平仓理由（选填）
- 「生成 AI 复盘报告」按钮：两个理由均为空时点击 → inline 提示「请至少填写一项理由」
- 生成中禁用按钮 + `aria-busy="true"`

**`<AiReviewPanel>`**
- `idle`：灰色虚线边框区域 + 提示文字
- `streaming`：`<StreamingText>` 逐字追加 + 顶部「AI 正在分析中...」loading 点
- `done`：结构化展示（`<ReviewScoreBoard>` + 改进建议）+ 「重新生成」次要按钮
- `error`/`timeout`：错误提示 + 「重试」按钮，已填理由不清空

**`<StreamingText>`**
- `aria-live="polite"` 支持屏幕阅读器播报
- 逐 chunk 追加文字，不重新渲染整个组件（使用 ref 追加）

**`<ReviewScoreBoard>`**
- 综合评分：大数字展示 + 星形评分（`★★★★★★★★☆☆`）
- 8 维度：语义化 `<table>` + `<th>` 列头（维度名 / 分数 / 评价）
- 改进建议：`<ul>` 无序列表

---

## 6. 界面与原型约束

- 订单详情页桌面端双列：左 `w-1/2`（订单信息+表单），右 `w-1/2`（AI 报告）
- 流式文字使用打字机效果，每个 chunk 追加，不清空重绘
- AI 生成超时 30 秒后显示橙色提示 `bg-orange-50`
- API Key 未配置时订单列表全页提示「请先配置 Binance API Key → 前往设置页」，不显示订单列表

---

## 7. 状态管理

| 状态 | 位置 | Query Key | staleTime | 说明 |
|---|---|---|---|---|
| 订单列表 | TanStack Query（无限查询） | `['order', 'list', { hasReview }]` | 5min | 同步后 invalidate |
| 同步状态 | TanStack Query | `['order', 'syncStatus']` | 30s | 同步触发后 invalidate |
| 当前列表 Tab | URL search param `?tab=pending` | — | — | 刷新保留 |
| 订单详情 | TanStack Query | `['order', 'detail', id]` | 5min | — |
| 复盘理由草稿 | React Hook Form local state | — | — | 不持久化 |
| AI 流式状态 | `useState<ReviewStreamState>` | — | — | `{ status, chunks, review }` |
| 完整复盘报告 | TanStack Query | `['order', 'review', id]` | `Infinity` | 生成完成后手动写入缓存 |

---

## 8. API 使用方式

### 后端实现

**`order.sync`**
- 步骤：
  1. 从 `user_settings` 读取加密的 API Key/Secret → 解密（调用 `crypto.ts`）
  2. 读取 `lastSyncedTradeId` / `lastSyncedAt`
  3. 分批调用 Binance `/api/v3/myTrades`（单次最多 1000 条，循环直到空）
  4. 现货 + U 本位合约订单分别调用
  5. UPSERT 到 `orders` 表
  6. 更新 `lastSyncedTradeId`、`lastSyncedAt`
  7. 调用 `checkRisksAfterSync(userId)`（try-catch 包裹，失败不影响主流程）
- 返回：`{ syncedCount, totalOrders, lastSyncedAt }`

**`order.generateReview`**（SSE 流式）
- 验证订单存在且属于当前用户
- 验证 `entryReason` 或 `exitReason` 至少一项不为空
- 构建 Prompt（含订单数据 + 关联计划数据）
- 流式调用 AI API，逐 chunk 通过 SSE 推送 `{ chunk: string }`
- 完成后推送 `{ done: true, review: ReviewResult }`
- 服务端解析 JSON，写入 `order_reviews` 表
- 30s 超时：abort AI 调用，推送 `{ error: 'timeout' }`

**`order.list`**
- 过滤 `user_id = session.user.id`
- 支持 `hasReview?: boolean` 筛选
- 游标分页（按 `exit_at DESC`）

### 前端流式消费

```typescript
// 使用 tRPC httpSubscriptionLink 或 HTTP SSE
const subscription = trpc.order.generateReview.useSubscription(
  { orderId: id },
  {
    onData: (data) => {
      if ('chunk' in data) appendChunk(data.chunk);
      if ('done' in data) finalizeReview(data.review);
    },
    onError: (err) => setReviewError(err),
  }
);
```

---

## 9. 数据模型使用方式

### `orders` 表（此模块定义，`equity-curve` 和 `risk-alert` 只读）

| 操作 | 场景 |
|---|---|
| `INSERT ... ON CONFLICT (id) DO UPDATE` | `order.sync`（UPSERT） |
| `SELECT WHERE user_id = ? ORDER BY exit_at DESC` | `order.list`（分页） |
| `SELECT WHERE id = ? AND user_id = ?` | `order.getById` |
| `UPDATE SET entry_reason = ?, exit_reason = ?` | `order.saveReviewNotes` |

**索引**（`@trade-loop/db` 中定义）：
- `orders(user_id, exit_at DESC)` — 列表分页
- `orders(user_id, entry_at)` — 资金曲线时间序列
- `order_reviews(order_id)` — 复盘存在性检查

### `user_settings` 扩展字段（`auth-config` 模块的表）

- `last_synced_spot_trade_id text`
- `last_synced_futures_trade_id text`
- `last_synced_at timestamptz`
- `total_assets_usdt numeric(20,8)` — 风险计算基准（用户手动配置）

---

## 10. Error / Loading / Empty 状态

| 场景 | 处理方式 |
|---|---|
| 列表加载中 | 3 个 Skeleton 卡片 |
| 从未同步（无数据） | 「暂无订单数据 [同步 Binance 订单]」空态 |
| API Key 未配置 | 全页提示 + 「前往设置页配置」链接 |
| API Key 无效（Binance 401）| Toast「Binance API Key 无效，请在设置页重新配置」 |
| Binance 限速（429）| 指数退避重试 3 次，失败后 Toast「同步受限，请稍后重试」 |
| 同步中 | `<SyncStatusBar>` 显示进度；按钮禁用 |
| AI 生成中 | 右列流式打字机效果；左列生成按钮禁用 |
| AI 超时（30s）| 橙色提示「AI 分析超时（30秒），请重试」+ 「重试」按钮 |
| AI 输出非 JSON | 服务端记录日志，返回 500，前端显示「复盘生成失败，请重试」 |

---

## 11. 安全与权限约束

- Binance API Secret 仅在 `order.sync` 期间在服务端内存中解密使用，不持久化、不缓存、不记录日志
- HMAC-SHA256 签名在服务端计算，签名结果不记录日志
- 所有订单查询过滤 `user_id = session.user.id`
- `order.generateReview` 需验证 orderId 属于当前用户
- AI 生成的复盘报告不包含原始 Binance API Secret

---

## 12. 性能约束

- AI 复盘生成时间 < 30 秒（PRD AC-010，超时返回错误）
- 订单列表默认返回 20 条，游标分页
- Binance 同步批量拉取（单次最多 1000 条），不逐订单请求
- 首次同步：拉取近 90 天订单（`startTime = now - 90days`）
- 增量同步：从 `lastSyncedTradeId` 开始，只拉新数据

---

## 13. 测试策略

| 测试类型 | 测试点 |
|---|---|
| 单元测试 | HMAC-SHA256 签名：给定 queryString + secret → 正确签名 |
| 单元测试 | 增量同步逻辑：有 `lastSyncedTradeId` 时，请求传入 `fromId` |
| 单元测试 | `order.sync` 成功后调用 `checkRisksAfterSync`；风险检测失败不影响同步返回 |
| 单元测试 | `order.generateReview` Prompt 构造：包含 8 个维度的要求 |
| 集成测试 | 同步后拉取近 90 天已平仓订单，展示开仓价/平仓价/盈亏/持仓时长（AC-009） |
| 集成测试 | 补充开仓理由后 AI 在 30s 内生成含 8 维度的复盘报告（AC-010） |
| 集成测试 | AI 复盘报告含综合评分（1-10）和 ≥1 条改进建议（AC-011） |

---

## 14. 禁止修改范围

- Binance API Secret 不得出现在任何日志、响应 body 或前端状态中
- 不修改 `auth-config` 模块管理的 `user_settings` 表结构（只追加 sync 相关字段）
- 不在前端发起 Binance API 请求
- `checkRisksAfterSync` 的失败不能抛出未捕获异常或中断 `order.sync` 的返回

---

## 15. 验收标准

- [ ] 连接 Binance API 后，手动触发同步可拉取近 90 天内已平仓订单，展示开仓价/平仓价/盈亏/持仓时长（AC-009）
- [ ] 订单列表支持按「全部/未复盘/已复盘」Tab 筛选
- [ ] 订单详情页有关联交易计划时，开仓理由文本框自动填充计划的 `entryReason`
- [ ] 补充开仓或平仓理由后点击生成，AI 在 30 秒内生成含 8 个维度的复盘报告（AC-010）
- [ ] AI 复盘报告含综合评分（1-10 分）和 ≥1 条具体改进建议（AC-011）
- [ ] AI 流式输出期间有打字机效果，不出现白屏或布局抖动
- [ ] API Key 未配置时，订单页显示引导提示，不显示空列表
- [ ] Binance API Secret 不出现在任何接口响应或前端可见状态中
