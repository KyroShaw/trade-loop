# risk-alert — 技术架构

> 来源：`.wave/prd/INIT-PRD.md` | `.wave/specs/risk-alert/MODULE.md`
> 更新日期：2026-06-18

---

## 1. 架构概览

```
apps/web (React SPA)
  └── 全局风险提醒弹窗（全局挂载，所有页面可触发）
  └── Dashboard 风险横幅
      └── tRPC Client（轮询或页面切换时查询活跃风险）

apps/server (Hono)
  └── tRPC router: riskAlert.*
      └── @trade-loop/db  ← risk_alerts 表
          ├── orders 表（来自 order-review）
          ├── trade_plans 表（来自 trade-plan）
          └── user_settings 表（来自 auth-config）
```

**核心设计**：风险检测在服务端触发（订单同步完成后 / 计划创建后），结果持久化到 `risk_alerts` 表，前端通过轮询或页面加载时查询活跃风险状态。

---

## 2. 触发时机与检测逻辑

### 触发点

| 触发事件 | 触发方 | 检测内容 |
|---|---|---|
| 订单同步完成后 | `order.sync` tRPC handler 内部调用 | 连续亏损/盈利、单日亏损超限、高频交易 |
| 交易计划创建时 | `tradePlan.create` tRPC handler 内部调用 | 未设止损 |
| 前端主动轮询 | 页面加载时 / Dashboard 进入时 | 查询当前活跃风险（不重新检测） |

**设计决策**：风险检测不在前端执行，而是在服务端订单同步 / 计划创建的后处理钩子中触发，确保逻辑集中可维护。`riskAlert.check()` 作为服务端内部函数，不暴露为 tRPC procedure。

### 检测函数逻辑

```typescript
// apps/server/src/lib/riskCheck.ts

async function checkRisksAfterSync(userId: string): Promise<void> {
  const settings = await getUserSettings(userId);
  const orders = await getRecentOrders(userId);

  // F-034: 连续亏损
  const consecutiveLoss = calcCurrentConsecutiveLoss(orders);
  if (consecutiveLoss >= settings.consecutiveLossThreshold) {
    await upsertRiskAlert(userId, 'consecutive_loss', { count: consecutiveLoss });
  }

  // F-035: 连续盈利（过度自信）
  const consecutiveWin = calcCurrentConsecutiveWin(orders);
  if (consecutiveWin >= settings.consecutiveWinThreshold) {
    await upsertRiskAlert(userId, 'consecutive_win', { count: consecutiveWin });
  }

  // F-036: 单日亏损超限
  const todayLossPercent = calcTodayLossPercent(orders, settings.totalAssetsUsdt);
  if (todayLossPercent >= settings.dailyLossLimitPercent) {
    await upsertRiskAlert(userId, 'daily_loss_exceeded', { percent: todayLossPercent });
  }

  // F-037: 高频交易（24h 内超过阈值）
  const last24hCount = calcLast24hTradeCount(orders);
  if (last24hCount >= settings.highFreqTradeCount) {
    await upsertRiskAlert(userId, 'high_frequency', { count: last24hCount });
  }
}

async function checkRisksAfterPlanCreate(userId: string, plan: TradePlan): Promise<void> {
  // F-038: 未设止损（由 trade-plan 模块内部 toast 提醒，risk-alert 不重复写入）
  // 设计决策：F-038 属于表单级校验，在 trade-plan 模块内通过前端 warn 处理，
  // 不写入 risk_alerts 表（避免产生持久化的无止损提醒，那是表单行为）
}
```

---

## 3. API 契约（tRPC Procedures）

```typescript
riskAlert.getActive
  // 获取当前用户的所有未处理活跃风险（前端轮询使用）
  → {
      alerts: RiskAlert[];
      hasHighRisk: boolean;  // Dashboard 横幅判断依据
    }

riskAlert.acknowledge
  input: {
    alertId: string;
    continueReason?: string;  // 用户填写的继续交易理由（可为空）
  }
  → { success: boolean }

riskAlert.dismissAll
  // 批量确认所有活跃风险（用户点击"我知道了"全部确认）
  → { success: boolean }

// RiskAlert 类型
type RiskAlert = {
  id: string;
  type: "consecutive_loss" | "consecutive_win" | "daily_loss_exceeded" | "high_frequency";
  severity: "medium" | "high";
  title: string;              // 人类可读标题，服务端生成
  message: string;            // 触发原因描述
  suggestion: string;         // 建议操作（暂停交易 / 先完成复盘）
  metadata: Record<string, unknown>;  // { count: 3 } 等上下文数据
  createdAt: string;
  isAcknowledged: boolean;
}
```

---

## 4. 风险等级定义

| 风险类型 | 等级 | 触发条件（默认） |
|---|---|---|
| `consecutive_loss` | high | 连续亏损 ≥ 3 笔 |
| `consecutive_win` | medium | 连续盈利 ≥ 5 笔（过度自信） |
| `daily_loss_exceeded` | high | 单日亏损 ≥ 5% |
| `high_frequency` | medium | 24h 内 ≥ 10 笔 |

**`hasHighRisk`** 逻辑：存在任意 `severity: "high"` 的未确认风险 → `true`。

---

## 5. 数据模型

```sql
risk_alerts (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type             text NOT NULL,
  severity         text NOT NULL CHECK (severity IN ('medium', 'high')),
  title            text NOT NULL,
  message          text NOT NULL,
  suggestion       text NOT NULL,
  metadata         jsonb NOT NULL DEFAULT '{}',
  is_acknowledged  boolean NOT NULL DEFAULT false,
  continue_reason  text,               -- 用户填写的继续理由
  acknowledged_at  timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now()
)
```

**UPSERT 策略**（`upsertRiskAlert`）：
- 每种 `type` 同一天只写入一条记录（避免重复弹窗）
- 若当天已存在同类型未确认记录，更新 `metadata` 和 `message`，不新建
- 已确认的记录不覆盖（用户确认后该类型风险当天不再弹窗）

**索引**：`risk_alerts(user_id, is_acknowledged, created_at DESC)`

---

## 6. 状态管理（前端）

| 状态 | 存储位置 | 说明 |
|---|---|---|
| 活跃风险列表 | TanStack Query cache | key: `['riskAlert', 'active']`，staleTime 30s |
| 弹窗显示状态 | Zustand 或 Context（全局） | 监听 Query 结果，有活跃风险时自动弹出 |
| 继续理由文本 | 弹窗内 useState | 提交后清空 |

**弹窗触发逻辑**：
```
useEffect:
  当 alerts 数组不为空 且 弹窗未显示 → showModal()
  用户点击确认 → riskAlert.acknowledge mutation → invalidate cache
  所有风险确认后 → 自动关闭弹窗
```

**轮询策略**：`staleTime: 30s`，用户切换页面时 refetch，不做持续轮询（避免过多请求）。

---

## 7. 弹窗交互规则（AC-015）

- 弹窗不能通过点击背景或按 ESC 关闭（强制用户面对风险）
- 弹窗必须显示所有当前活跃风险（可能同时多个）
- 每条风险下方有"我知道了"按钮（无理由确认）
- 高等级风险额外显示"继续理由"文本框（选填，但显示提示）
- 全部风险确认后弹窗自动关闭

---

## 8. Dashboard 风险横幅

从 `riskAlert.getActive` 返回的 `hasHighRisk: true` 时，Dashboard 顶部显示横幅：

```
[⚠ 当前存在高风险交易状态，点击查看详情]
```

点击横幅 → 打开风险提醒弹窗。

---

## 9. 错误处理

| 场景 | 处理方式 |
|---|---|
| 风险检测计算错误 | 静默失败，记录错误日志，不影响订单同步主流程 |
| 确认接口失败 | 前端 toast 提示"确认失败，请重试"，弹窗保持显示 |

**设计原则**：风险检测是辅助功能，绝不能因风险检测失败而阻断订单同步或计划创建的主流程。所有风险检测代码应在 `try-catch` 中包裹，错误只记录日志。

---

## 10. monorepo 边界

| 包 | 职责 |
|---|---|
| `@trade-loop/db` | `risk_alerts` 表 schema；查询 `orders`、`trade_plans`、`user_settings` |
| `@trade-loop/api` | `riskAlert.*` tRPC procedures 类型定义 |
| `apps/server` | riskAlert tRPC 实现、`riskCheck.ts` 内部检测函数 |
| `apps/web` | 全局风险弹窗组件（布局根级挂载）、Dashboard 横幅组件 |

**内部调用**：`order.sync` 和 `tradePlan.create` 在完成主逻辑后，调用 `checkRisksAfterSync(userId)` / `checkRisksAfterPlanCreate(userId)`，均为服务端内部函数调用，不经过 tRPC。
