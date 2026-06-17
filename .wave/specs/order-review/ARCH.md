# order-review — 技术架构

> 来源：`.wave/prd/INIT-PRD.md` | `.wave/specs/order-review/MODULE.md`
> 更新日期：2026-06-18

---

## 1. 架构概览

```
apps/web (React SPA)
  └── 订单列表页 / 订单复盘页
      └── tRPC Client
          └── AI 复盘结果（流式输出，Server-Sent Events）

apps/server (Hono)
  └── tRPC router: order.*
      ├── Binance REST API（拉取已平仓订单，需 API Key 解密）
      ├── @trade-loop/auth（获取用户 session）
      └── AI 大模型 API（复盘生成，流式响应）
          └── @trade-loop/db  ← orders, order_reviews 表
```

此模块是整个产品最核心的后端复杂度所在，涉及：外部 API 集成（Binance）、数据增量同步、AI 流式生成。

---

## 2. 技术层定义

### 前端（apps/web）

| 职责 | 实现方式 |
|---|---|
| 订单列表渲染 | TanStack Query `useQuery`，支持分页 |
| 手动触发同步 | mutation `order.sync`，成功后 invalidate 列表 |
| 复盘理由表单 | React Hook Form（开仓理由 + 平仓理由），提交后触发 AI 生成 |
| AI 复盘流式展示 | tRPC 订阅（`useSubscription`）或 HTTP SSE，逐字流式显示 |
| 复盘报告展示 | 结构化展示 8 个维度评分 + 改进建议 |
| 同步状态 | `order.getSyncStatus` 显示"上次同步时间"和同步进度 |

### 后端（apps/server）

| 职责 | 实现方式 |
|---|---|
| Binance API 调用 | 服务端 fetch，Header 中携带 HMAC-SHA256 签名 |
| 增量同步策略 | 记录每次同步的最后一条订单时间戳，下次同步从该时间点拉取 |
| AI 复盘生成 | 流式调用 Claude API（`stream: true`），通过 tRPC subscription 推送给前端 |
| 订单存储 | Drizzle ORM 写入 `orders` 表，冲突时 UPSERT |

---

## 3. Binance API 集成

### 端点

| 数据类型 | Binance API 端点 |
|---|---|
| 现货已成交订单 | `GET /api/v3/myTrades` |
| 合约已平仓订单 | `GET /fapi/v1/userTrades`（U 本位合约） |
| 合约已平仓订单 | `GET /dapi/v1/userTrades`（币本位合约，MVP 可选） |

### 签名机制

Binance REST API 私有端点需 HMAC-SHA256 签名：
```
signature = HMAC-SHA256(queryString, apiSecret)
```

签名计算和 API Secret 解密均在服务端完成，签名后的请求直接从服务端发出。

### 同步策略（增量同步）

```
1. 读取用户上次同步的 lastSyncedTradeId 和 lastSyncedAt（存 user_settings）
2. 调用 Binance API，传入 fromId 参数（从上次同步的最后 orderId 之后拉取）
3. 首次同步：拉取近 90 天数据（startTime = now - 90days）
4. 将新订单 UPSERT 到 orders 表
5. 更新 lastSyncedTradeId 和 lastSyncedAt
```

**注意**：Binance `/api/v3/myTrades` 单次最多返回 1000 条，需循环拉取直到返回空列表。

---

## 4. API 契约（tRPC Procedures）

```typescript
order.sync
  // 手动触发同步，返回同步结果摘要
  → {
      syncedCount: number;
      totalOrders: number;
      lastSyncedAt: string;
    }

order.getSyncStatus
  → {
      lastSyncedAt: string | null;
      totalOrders: number;
      isSyncing: boolean;
    }

order.list
  input: {
    limit?: number;   // 默认 20
    cursor?: string;  // 游标分页（orderId）
    hasReview?: boolean;  // 筛选已/未复盘
  }
  → { items: Order[]; nextCursor: string | null }

order.getById
  input: { id: string }
  → OrderDetail | null

order.saveReviewNotes
  input: {
    orderId: string;
    entryReason: string;
    exitReason: string;
  }
  → { success: boolean }

// 流式 AI 复盘生成（tRPC subscription 或 SSE）
order.generateReview
  input: { orderId: string }
  → AsyncIterable<{ chunk: string } | { done: true; review: ReviewResult }>

// ReviewResult 完整结构
type ReviewResult = {
  orderId: string;
  overallScore: number;     // 1-10
  dimensions: {
    directionJudgment: { score: number; comment: string };
    entryQuality: { score: number; comment: string };
    exitQuality: { score: number; comment: string };
    positionManagement: { score: number; comment: string };
    riskControl: { score: number; comment: string };
    disciplineExecution: { score: number; comment: string };
    emotionalImpact: { score: number; comment: string };
    improvements: string[];   // 改进建议列表
  };
  generatedAt: string;
}

// Order 类型
type Order = {
  id: string;             // Binance orderId
  symbol: string;
  direction: "buy" | "sell";
  entryPrice: number;
  exitPrice: number;
  pnl: number;            // 盈亏（含手续费）
  pnlPercent: number;
  quantity: number;
  entryAt: string;
  exitAt: string;
  holdingDuration: number;    // 秒
  market: "spot" | "futures";
  hasReview: boolean;
  hasStopLoss: boolean;
  linkedPlanId: string | null;
}
```

---

## 5. AI 复盘 Prompt 设计

```
System:
你是一位专业的加密货币交易教练，你的职责是帮助交易者从每笔交易中学习和成长。

User:
请对以下交易进行复盘分析，从 8 个维度给出评分（1-10）和评价，并在最后给出 2-3 条具体改进建议。

交易数据：
- 交易对：{symbol}
- 方向：{direction}
- 开仓价：{entryPrice} | 平仓价：{exitPrice}
- 盈亏：{pnl}（{pnlPercent}%）
- 持仓时长：{holdingDuration}

用户填写的理由：
- 开仓理由：{entryReason}
- 平仓理由：{exitReason}

关联交易计划：
- 计划止盈：{takeProfitPrice} | 计划止损：{stopLossPrice}
- 开仓理由（计划时）：{planEntryReason}

请以 JSON 格式输出，字段如下：
{ overallScore, dimensions: { directionJudgment, entryQuality, exitQuality, positionManagement, riskControl, disciplineExecution, emotionalImpact, improvements } }

重要提示：本分析仅供参考，不构成投资建议。
```

---

## 6. 数据模型

```sql
orders (
  id               text PRIMARY KEY,   -- Binance orderId
  user_id          text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol           text NOT NULL,
  direction        text NOT NULL CHECK (direction IN ('buy', 'sell')),
  entry_price      numeric(20,8) NOT NULL,
  exit_price       numeric(20,8) NOT NULL,
  pnl              numeric(20,8) NOT NULL,
  pnl_percent      numeric(10,4) NOT NULL,
  quantity         numeric(20,8) NOT NULL,
  entry_at         timestamptz NOT NULL,
  exit_at          timestamptz NOT NULL,
  market           text NOT NULL CHECK (market IN ('spot', 'futures')),
  raw_data         jsonb,               -- 原始 Binance API 响应，便于后续扩展
  -- 复盘相关
  entry_reason     text,
  exit_reason      text,
  linked_plan_id   uuid REFERENCES trade_plans(id) ON DELETE SET NULL,
  -- 同步元数据
  synced_at        timestamptz NOT NULL DEFAULT now(),
  created_at       timestamptz NOT NULL DEFAULT now()
)

order_reviews (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id         text NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  overall_score    numeric(3,1) NOT NULL,
  dimensions       jsonb NOT NULL,      -- ReviewResult.dimensions 结构
  generated_at     timestamptz NOT NULL DEFAULT now()
)

-- user_settings 追加字段（在 auth-config 模块的表上扩展）
-- last_synced_spot_trade_id   text
-- last_synced_futures_trade_id text
-- last_synced_at              timestamptz
-- total_assets_usdt           numeric(20,8)  -- 用于风险计算（MVP 手动设置）
```

**索引**：
- `orders(user_id, exit_at DESC)` — 列表分页
- `orders(user_id, entry_at)` — 资金曲线时间序列
- `order_reviews(order_id)` — 复盘存在性检查

---

## 7. 状态管理（前端）

| 状态 | 存储位置 | 说明 |
|---|---|---|
| 订单列表 | TanStack Query cache | key: `['order', 'list', { hasReview }]`，游标分页 |
| 同步状态 | TanStack Query cache | key: `['order', 'syncStatus']`，同步触发后 invalidate |
| 复盘理由草稿 | React Hook Form local state | 提交后不持久化到 Query cache |
| AI 复盘流式状态 | useState（streaming chunks） | 流式内容逐步追加渲染 |
| 完整复盘报告 | TanStack Query cache | key: `['order', 'review', orderId]` |

---

## 8. 流式输出方案

**技术选型**：tRPC 支持 `httpSubscriptionLink`（HTTP SSE），适合 AI 流式场景。

```
前端调用 order.generateReview
  → 服务端建立 SSE 连接
  → 逐 chunk 推送 AI 输出
  → 前端累积显示文本
  → 收到 { done: true } 后解析最终 JSON，存入 order_reviews 表并缓存
```

**超时处理**：AI 生成上限 30 秒（PRD AC-010），超时后返回部分结果并提示"AI 分析超时，请重试"。

---

## 9. 错误处理

| 场景 | 处理方式 |
|---|---|
| Binance API Key 未配置 | 返回 `PRECONDITION_FAILED`，前端引导用户去设置页配置 |
| Binance API Key 无效 | Binance 返回 401，前端提示"API Key 无效，请重新配置" |
| Binance 限速（429） | 指数退避重试（最多 3 次），超出后返回已同步的数据 |
| AI 生成超时 | 30s 后 abort，返回已生成的部分，前端显示重试按钮 |
| AI 输出格式非法（非 JSON） | 服务端解析失败，记录原始输出到日志，返回 500 |

---

## 10. 安全

- Binance API Secret 仅在触发同步时解密，解密后的值不持久化到任何地方
- HMAC 签名计算在服务端内存中完成，签名结果不记录日志
- 订单数据查询均过滤 `user_id = session.user.id`，防止越权访问

---

## 11. monorepo 边界

| 包 | 职责 |
|---|---|
| `@trade-loop/db` | `orders`、`order_reviews` 表 schema |
| `@trade-loop/api` | `order.*` tRPC procedures 类型定义 |
| `apps/server` | order tRPC 实现、Binance API 客户端、AI 流式调用 |
| `apps/web` | 订单列表页、复盘页、流式 AI 渲染组件 |

---

## 12. 待确认问题

| # | 问题 | 当前假设 |
|---|---|---|
| Q3 | AI 大模型选型 | 假设 Claude API，流式输出 |
| — | 合约订单是否包含 COIN-M（币本位）？ | MVP 假设仅处理 USDT-M（U 本位合约）+ 现货 |
| — | Binance 历史订单最长可拉取多久？ | API 限制可能 < 90 天，以实际为准，数据库存储不限 |
