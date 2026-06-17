# dashboard — 技术架构

> 来源：`.wave/prd/INIT-PRD.md` | `.wave/specs/dashboard/MODULE.md`
> 更新日期：2026-06-18

---

## 1. 架构概览

```
apps/web (React SPA)
  └── Dashboard 页（/）
      └── TanStack Query（并行发起多个 tRPC queries）
          ├── market.getOverview        ← market-research 模块
          ├── order.getSyncStatus       ← order-review 模块
          ├── equity.getStats("7d")     ← equity-curve 模块（今日/本周盈亏）
          └── riskAlert.getActive       ← risk-alert 模块
```

**核心设计**：Dashboard 无独立后端接口，通过前端并行发起各模块已有的 tRPC query 聚合数据。数据完全来自其他模块，Dashboard 只负责展示。

---

## 2. 数据聚合方案

**方案选择**：前端并行 tRPC 查询（vs BFF 合并查询）

| 方案 | 优点 | 缺点 |
|---|---|---|
| 前端并行查询（选用） | 复用各模块缓存，无需新增接口，各模块独立缓存更新 | 多个网络请求 |
| BFF 合并查询 | 减少请求数 | 绕过各模块缓存，增加维护成本 |

**决策**：MVP 阶段数据量小，前端并行查询足够。Dashboard 的各卡片数据来自不同 TTL 的缓存，并行查询可以独立更新各卡片而不影响其他。

---

## 3. API 契约

Dashboard 不新增 tRPC procedures，完全复用以下已有接口：

| 数据来源接口 | 展示卡片 | Query key | staleTime |
|---|---|---|---|
| `market.getOverview` | 市场概览卡片 | `['market', 'overview']` | 15min |
| `equity.getStats("7d")` | 今日/本周盈亏 | `['equity', 'stats', '7d']` | 5min |
| `order.getSyncStatus` | 持仓数量 + 上次同步时间 | `['order', 'syncStatus']` | 30s |
| `riskAlert.getActive` | 风险横幅 | `['riskAlert', 'active']` | 30s |

---

## 4. 数据模型

无独立数据模型。

---

## 5. 状态管理（前端）

| 状态 | 存储位置 | 说明 |
|---|---|---|
| 各卡片数据 | TanStack Query cache（各模块 key） | 复用各模块已有缓存 |
| 页面整体加载状态 | 各 Query 的 `isLoading` 组合 | 使用 `Promise.all` 模拟，或每个卡片独立 Skeleton |

**加载策略**：各卡片独立显示 Skeleton，不等待所有数据就绪才渲染页面。这样市场概览卡片（15min 缓存，通常已有缓存）可以立即展示，而风险横幅（30s staleTime，会 refetch）延迟略高但不阻塞其他内容。

---

## 6. 页面结构（基于 PRD 需求推导）

```
Dashboard (/)
├── [条件渲染] 风险横幅（hasHighRisk = true 时显示）
├── 市场概览卡片
│   ├── AI 一句话市场总结
│   └── 热门板块 Top 3（简版）
├── 交易状态卡片
│   ├── 今日盈亏
│   ├── 本周盈亏
│   └── 总订单数 / 持仓数
└── 快速入口
    ├── → /market-research  行情调研
    ├── → /trade-plan/new   创建交易计划
    └── → /order-review     查看复盘
```

---

## 7. 错误处理

| 场景 | 处理方式 |
|---|---|
| 某个 query 失败 | 对应卡片显示错误状态，其余卡片正常展示 |
| 全部 query 失败（无网络）| 显示全局错误 toast，卡片显示"数据加载失败" |
| `riskAlert.getActive` 失败 | 不显示风险横幅（静默失败，不阻塞主内容） |

---

## 8. 性能设计

- Dashboard 无独立后端接口，前端直接命中各模块 TanStack Query cache
- 首次加载时 4 个并行请求，后续访问大多数可命中 cache
- 风险横幅和订单同步状态 staleTime 较短（30s），确保状态时效性

---

## 9. monorepo 边界

| 包 | 职责 |
|---|---|
| `@trade-loop/api` | 无需新增 procedure |
| `apps/web` | Dashboard 页面组件，复用各模块的 tRPC hooks |
| `@trade-loop/ui` | 卡片、Skeleton、横幅等通用 UI 组件 |

Dashboard 组件只 import 各模块已有的 tRPC hooks（如 `useMarketOverview`、`useRiskAlerts`），不引入任何数据计算逻辑。
