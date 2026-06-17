# trade-plan — 技术架构

> 来源：`.wave/prd/INIT-PRD.md` | `.wave/specs/trade-plan/MODULE.md`
> 更新日期：2026-06-18

---

## 1. 架构概览

```
apps/web (React SPA)
  └── 交易计划创建页 / 列表页
      └── tRPC Client
          └── 风险计算（前端实时计算，纯函数）

apps/server (Hono)
  └── tRPC router: tradePlan.*
      └── @trade-loop/db  ← tradePlans 表
```

无外部 API 依赖，无 AI 调用。属于纯 CRUD + 前端计算模块。

---

## 2. 技术层定义

### 前端（apps/web）

| 职责 | 实现方式 |
|---|---|
| 创建表单 | React Hook Form + Zod schema 校验 |
| 止损缺失校验 | Zod `refine` + 自定义警告展示（非 error，允许提交） |
| 风险计算 | 纯函数，表单值变化时实时计算，不需要后端 |
| 计划列表 | TanStack Query `useQuery` 获取，状态筛选本地完成 |
| 关联订单 | 弹窗选择已同步订单，调用 `tradePlan.linkOrder` mutation |

### 后端（apps/server）

纯 CRUD tRPC router，无复杂业务逻辑。

### 数据层（@trade-loop/db）

见第 5 节数据模型。

---

## 3. 风险计算逻辑（前端纯函数）

```
输入: entryPrice, stopLossPrice, positionAmount

maxLoss = abs(entryPrice - stopLossPrice) / entryPrice * positionAmount
maxLossPercent = maxLoss / totalAssets * 100  // totalAssets 来自用户设置或手动输入

输出: { maxLossAmount: number, maxLossPercent: number }
```

**设计决策**：风险计算在前端实时执行，不经过后端，避免网络延迟影响用户体验。`totalAssets` 在 MVP 阶段由用户在设置页填写（固定值），不动态从 Binance 拉取（减少 API 依赖）。

---

## 4. API 契约（tRPC Procedures）

所有过程需要 session，否则抛出 `UNAUTHORIZED`。

```typescript
tradePlan.create
  input: {
    symbol: string;              // 如 "BTC", "ETH"
    direction: "long" | "short" | "dca";
    entryReason: string;         // 必填，最小 10 字符
    entryPrice: number | null;
    takeProfitPrice: number | null;
    stopLossPrice: number | null;
    positionAmount: number | null;   // 金额
    hasStopLoss: boolean;            // false 时记录无止损标记
    notes: string | null;
  }
  → { id: string; createdAt: string }

tradePlan.list
  input: {
    status?: "active" | "completed" | "cancelled";
    limit?: number;   // 默认 20
    cursor?: string;  // 游标分页
  }
  → { items: TradePlan[]; nextCursor: string | null }

tradePlan.getById
  input: { id: string }
  → TradePlan | null

tradePlan.updateStatus
  input: { id: string; status: "active" | "completed" | "cancelled" }
  → { success: boolean }

tradePlan.linkOrder
  input: { planId: string; orderId: string }
  → { success: boolean }

tradePlan.unlinkOrder
  input: { planId: string; orderId: string }
  → { success: boolean }

// TradePlan 类型
type TradePlan = {
  id: string;
  symbol: string;
  direction: "long" | "short" | "dca";
  entryReason: string;
  entryPrice: number | null;
  takeProfitPrice: number | null;
  stopLossPrice: number | null;
  positionAmount: number | null;
  hasStopLoss: boolean;
  notes: string | null;
  status: "active" | "completed" | "cancelled";
  linkedOrderIds: string[];
  createdAt: string;
  updatedAt: string;
}
```

---

## 5. 数据模型

```sql
trade_plans (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol           text NOT NULL,
  direction        text NOT NULL CHECK (direction IN ('long', 'short', 'dca')),
  entry_reason     text NOT NULL,
  entry_price      numeric(20,8),
  take_profit_price numeric(20,8),
  stop_loss_price  numeric(20,8),
  position_amount  numeric(20,8),
  has_stop_loss    boolean NOT NULL DEFAULT false,
  notes            text,
  status           text NOT NULL DEFAULT 'active'
                   CHECK (status IN ('active', 'completed', 'cancelled')),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
)

-- 计划与订单的多对多关联（一个计划可关联多个订单，一个订单可关联一个计划）
trade_plan_orders (
  plan_id   uuid NOT NULL REFERENCES trade_plans(id) ON DELETE CASCADE,
  order_id  text NOT NULL,  -- Binance 订单 ID（来自 order-review 模块）
  linked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (plan_id, order_id)
)
```

**索引**：`trade_plans(user_id, status)` 复合索引，支持按用户和状态高效查询。

---

## 6. 状态管理（前端）

| 状态 | 存储位置 | 说明 |
|---|---|---|
| 计划列表 | TanStack Query cache | key: `['tradePlan', 'list', { status }]` |
| 创建表单 | React Hook Form local state | 创建成功后 reset |
| 风险计算结果 | 表单 watch + useMemo 计算 | 随表单值变化实时更新，不存 Query cache |
| 关联订单弹窗 | 局部 useState（open/close） | 成功关联后 invalidate 计划详情 |

**创建成功后**：invalidate `tradePlan.list`，跳转到计划列表页。

---

## 7. 表单校验规则

| 字段 | 规则 |
|---|---|
| `symbol` | 必填，大写字母，1-20 字符 |
| `direction` | 必填，枚举值 |
| `entryReason` | 必填，最少 10 字符 |
| `stopLossPrice` | 选填；缺失时 `hasStopLoss = false`，表单显示警告但允许提交 |
| `positionAmount` | 选填；填写后启用风险计算展示 |

---

## 8. 错误处理

| 场景 | 处理方式 |
|---|---|
| `entryReason` 为空 | Zod 校验，提交前拦截 |
| 关联订单不存在 | 服务端返回 `NOT_FOUND`，前端 toast 提示 |
| 更新状态权限错误（非本人计划） | 服务端过滤 `user_id = session.user.id`，查不到即 `NOT_FOUND` |

---

## 9. monorepo 边界

| 包 | 职责 |
|---|---|
| `@trade-loop/db` | `tradePlans`、`tradePlanOrders` 表 schema |
| `@trade-loop/api` | `tradePlan.*` tRPC procedures 类型定义 |
| `apps/server` | `tradePlan.*` tRPC 实现 |
| `apps/web` | 创建计划页、计划列表页、风险计算纯函数 |
