# equity-curve — 技术架构

> 来源：`.wave/prd/INIT-PRD.md` | `.wave/specs/equity-curve/MODULE.md`
> 更新日期：2026-06-18

---

## 1. 架构概览

```
apps/web (React SPA)
  └── 资金曲线页
      ├── tRPC Client（统计数据 + AI 总结）
      └── 图表库（Recharts，服务端返回数据，前端渲染）

apps/server (Hono)
  └── tRPC router: equity.*
      ├── @trade-loop/db  ← orders 表（来自 order-review 模块）
      └── AI 大模型 API（阶段性总结，按需调用）
```

此模块无独立数据源，完全基于 `order-review` 模块已同步的订单数据进行统计计算。

---

## 2. 技术层定义

### 前端（apps/web）

| 职责 | 实现方式 |
|---|---|
| 资金曲线图 | Recharts `LineChart`（推荐，轻量且 React-native） |
| 连续盈亏高亮区间 | Recharts `ReferenceArea` 标注连续亏损段 |
| 时间周期筛选 | URL search param（`?period=30d`），切换时重新 fetch |
| 核心指标卡片 | 服务端返回，前端只负责展示 |
| AI 总结 | 手动触发按钮，非流式（完整返回后展示） |
| 免责声明 | `<Disclaimer>` 组件 |

**图表库选型决策**：选择 Recharts（已在 React 生态广泛使用，支持自定义区间标注），无需新增依赖即可安装 `recharts`。如项目已有其他图表库则优先复用。

### 后端（apps/server）

所有统计计算在服务端完成（而非前端），原因：
1. 订单数量可能较多（90天 × 多笔/天）
2. 服务端计算结果可缓存，减少重复计算

---

## 3. API 契约（tRPC Procedures）

```typescript
equity.getCurveData
  input: {
    period: "7d" | "30d" | "90d" | "all";
  }
  → {
      dataPoints: {
        date: string;           // "YYYY-MM-DD"
        cumulativePnl: number;  // 累计盈亏（USDT）
        dailyPnl: number;       // 当日盈亏
        orderCount: number;     // 当日订单数
      }[];
      stats: EquityStats;
      consecutiveStreaks: ConsecutiveStreak[];
      cachedAt: string;
    }

equity.getStats
  input: { period: "7d" | "30d" | "90d" | "all" }
  → EquityStats

equity.generateAiSummary
  // 按需触发，非流式，AI 返回后一次性返回
  input: { period: "7d" | "30d" | "90d" | "all" }
  → {
      summary: string;
      strengths: string[];
      weaknesses: string[];
      suggestions: string[];
      disclaimer: string;
      generatedAt: string;
    }

// EquityStats 类型
type EquityStats = {
  totalPnl: number;
  totalPnlPercent: number;        // 相对初始资金百分比
  maxDrawdown: number;            // 最大回撤绝对值
  maxDrawdownPercent: number;     // 最大回撤百分比
  winRate: number;                // 胜率百分比
  profitFactor: number;           // 盈亏比（平均盈利 / 平均亏损）
  avgHoldingHours: number;        // 平均持仓时长（小时）
  totalTrades: number;
  winTrades: number;
  lossTrades: number;
  tradeFrequencyPerDay: number;   // 平均每日交易次数
  currentConsecutiveLoss: number; // 当前连续亏损次数（实时）
  currentConsecutiveWin: number;  // 当前连续盈利次数（实时）
}

// ConsecutiveStreak 类型（用于图表区间高亮）
type ConsecutiveStreak = {
  type: "loss" | "win";
  startDate: string;
  endDate: string;
  count: number;
}
```

---

## 4. 统计计算逻辑

以下计算在服务端 `equity.*` tRPC handler 中实现，直接查询 `orders` 表。

### 累计盈亏曲线数据点生成

```
1. 按 period 过滤 orders（exit_at 范围）
2. 按 exit_at 日期分组，计算每日 PnL 总和
3. 按日期排序，计算累计盈亏（running sum）
4. 返回 dataPoints 数组
```

### 最大回撤（Max Drawdown）

```
遍历累计盈亏曲线：
  记录当前峰值 peak
  当 currentPnl < peak 时：
    drawdown = (peak - currentPnl) / peak * 100
    更新 maxDrawdown
  当 currentPnl > peak 时：
    更新 peak
```

### 连续盈亏识别

```
按 exit_at 排序所有订单：
  当 pnl > 0 时：
    增加 currentWinStreak，重置 currentLossStreak
  当 pnl < 0 时：
    增加 currentLossStreak，重置 currentWinStreak
  记录每个 streak 的起止日期和次数
```

### 资金曲线服务端缓存

```
缓存 key: `"equity:curveData:{userId}:{period}"`
TTL: 5min（订单同步后自动 invalidate）
```

---

## 5. 数据模型

此模块**无独立表**，直接查询 `order-review` 模块的 `orders` 表。

**AI 总结不持久化**（MVP 阶段）：每次用户触发 AI 总结都实时生成，不缓存到数据库。服务端内存缓存结果 1h。

---

## 6. 状态管理（前端）

| 状态 | 存储位置 | 说明 |
|---|---|---|
| 当前时间周期 | URL search param `?period=30d` | 切换 period 时更新 URL，触发 refetch |
| 曲线数据 | TanStack Query cache | key: `['equity', 'curve', period]`，staleTime 5min |
| 统计指标 | 包含在曲线数据响应中（一次请求） | 不单独 query |
| AI 总结 | TanStack Query cache | key: `['equity', 'aiSummary', period]`，staleTime 1h |
| AI 总结加载状态 | TanStack Query `isFetching` | 触发后显示加载状态 |

---

## 7. AI 总结 Prompt 设计

```
System: 你是一位专业的交易绩效分析师。

User: 请对以下交易账户在近期 {period} 的表现进行总结分析。

账户数据：
- 总盈亏：{totalPnl} USDT（{totalPnlPercent}%）
- 胜率：{winRate}%
- 盈亏比：{profitFactor}
- 最大回撤：{maxDrawdownPercent}%
- 总交易次数：{totalTrades}
- 平均每日交易频率：{tradeFrequencyPerDay} 笔

连续表现：
- 最长连续盈利：{maxConsecutiveWin} 笔
- 最长连续亏损：{maxConsecutiveLoss} 笔

请指出：
1. 主要优势（2-3点）
2. 主要问题（2-3点）
3. 改进建议（2-3点）

重要提示：本分析仅供参考，不构成投资建议。
```

---

## 8. 错误处理

| 场景 | 处理方式 |
|---|---|
| 无订单数据（未同步） | 返回空数据 + 提示"暂无订单数据，请先同步 Binance 订单" |
| AI 总结生成超时 | 30s 后返回错误，前端显示"AI 总结生成超时，请稍后重试" |
| 统计计算异常（除以零等） | 服务端安全处理，返回 0 或 null，前端显示"—" |

---

## 9. monorepo 边界

| 包 | 职责 |
|---|---|
| `@trade-loop/db` | 查询 `orders` 表（由 order-review 定义，equity 只读） |
| `@trade-loop/api` | `equity.*` tRPC procedures 类型定义 |
| `apps/server` | equity tRPC 实现、统计计算逻辑、AI 总结调用 |
| `apps/web` | 资金曲线页、Recharts 图表组件、指标卡片组件 |

**依赖边界**：equity 模块直接查询 `orders` 表，不通过 `order-review` 的 tRPC 接口（服务端内部直接访问 DB，避免不必要的网络调用）。

---

## 10. 待确认问题

| # | 问题 | 当前假设 |
|---|---|---|
| Q3 | AI 大模型选型 | 假设 Claude API |
| — | `totalPnlPercent` 的基准是什么？ | 假设用户在设置页手动填写的 `totalAssetsUsdt` |
| — | 图表库 | 假设 Recharts（需安装），如项目已有其他库则优先复用 |
