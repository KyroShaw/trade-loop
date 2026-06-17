# alpha-tracker — 技术架构

> 来源：`.wave/prd/INIT-PRD.md` | `.wave/specs/alpha-tracker/MODULE.md`
> 更新日期：2026-06-18

---

## 1. 架构概览

```
apps/web (React SPA)
  └── Alpha 项目页
      └── tRPC Client（TanStack Query，staleTime 15min）

apps/server (Hono)
  └── tRPC router: alpha.*
      └── 服务端缓存层（内存 Map，TTL 15min）
          ├── Alpha 项目列表来源（待确认 Q4）
          ├── 行情数据 API（价格、成交量、ATH，待确认 Q2）
          └── AI 大模型 API（状态标签生成，待确认 Q3）
```

与 `market-research` 采用相同的外部 API + 服务端缓存模式，但数据聚焦于 Binance Alpha 项目专项。

---

## 2. 技术层定义

### 前端（apps/web）

| 职责 | 实现方式 |
|---|---|
| Alpha 项目列表渲染 | TanStack Query 获取，本地前端筛选（状态标签过滤） |
| 状态标签筛选 | 客户端过滤（数据量小，无需后端分页） |
| 免责声明 | `<Disclaimer>` 组件 |
| 跳转到创建计划 | 导航到 `/trade-plan/new?symbol={symbol}`，URL 参数预填 |

### 后端（apps/server）

| 职责 | 实现方式 |
|---|---|
| Alpha 项目列表维护 | 见第 4 节（待 Q4 确认） |
| 价格和成交量数据 | 行情 API（复用 market-research 的适配器） |
| ATH 和横盘时间计算 | 通过历史价格 K 线数据计算，服务端执行 |
| AI 状态标签生成 | 服务端调用 AI 大模型，结果缓存（TTL 1h） |

---

## 3. Alpha 项目列表数据源（待 Q4 确认）

**方案 A（推荐 MVP）**：服务端维护手动整理的 JSON 文件（`apps/server/src/data/alphaProjects.json`）

```json
[
  { "symbol": "TOKEN1", "name": "Project 1", "binanceAlphaId": "..." },
  ...
]
```

手动维护，Binance Alpha 项目变化时人工更新。优点：简单稳定；缺点：需要手动维护。

**方案 B（后续）**：对接 Binance 官方 API 或定时爬取 Binance Alpha 页面，自动同步项目列表。

**架构设计**：Alpha 项目列表数据抽象为 `AlphaProjectRepository` 接口，MVP 用 JSON 文件实现，后续可切换到数据库或 API。

---

## 4. API 契约（tRPC Procedures）

```typescript
alpha.getProjects
  input: {
    statusFilter?: "bottom-consolidation" | "early-launch" | "pumped" | "high-risk" | null;
  }
  → {
      projects: AlphaProject[];
      cachedAt: string;
      disclaimer: string;
    }

// AlphaProject 类型
type AlphaProject = {
  symbol: string;
  name: string;
  currentPrice: number;
  change24h: number;           // 百分比
  change7d: number;            // 百分比
  volume24h: number;
  allTimeHigh: number;
  athDrawdownPercent: number;  // (ATH - currentPrice) / ATH * 100
  consolidationDays: number;   // 估算横盘天数
  aiStatus: "bottom-consolidation" | "early-launch" | "pumped" | "high-risk";
  aiStatusReason: string;      // 1-2 句 AI 判断依据
}
```

---

## 5. 核心计算逻辑

### ATH 回撤（`athDrawdownPercent`）

```
数据来源：行情 API 的历史最高价
计算：(ATH - currentPrice) / ATH * 100
```

### 横盘时间估算（`consolidationDays`）

```
思路：获取过去 90 天的日线 K 线，
计算当前价格所在的价格区间（±15% 范围），
统计价格持续在该区间内的连续天数。

实现：调用行情 API 的 OHLCV 历史数据（90 天日线）。
缓存：每个 Token 的 K 线数据缓存 1h（数据量大，变化慢）。
```

### AI 状态判断 Prompt 结构

```
System: 你是一名加密货币分析师，专门分析 Binance Alpha 项目的价格状态。
User: 以下是 {N} 个 Binance Alpha 项目的数据，请为每个项目判断当前状态。

状态定义：
- bottom-consolidation: 距历史高点回撤 >50%，横盘时间 >30 天，无明显放量
- early-launch: 近期成交量开始放大，价格开始脱离底部区间
- pumped: 价格已大幅拉升，距历史高点 <20%
- high-risk: 近期大幅下跌或成交量萎缩严重

数据：[...项目数据列表...]

输出格式：JSON 数组，每项包含 symbol, status, reason（1-2 句）
```

**批量调用**：将所有 Alpha 项目打包成一次 AI 调用，而非逐个调用，降低 API 费用。

---

## 6. 服务端缓存策略

| 缓存 key | TTL | 说明 |
|---|---|---|
| `"alpha:projectList"` | 15min | 价格、涨跌幅、成交量 |
| `"alpha:klines:{symbol}"` | 1h | 90天日线 K 线（用于横盘计算） |
| `"alpha:aiStatus"` | 1h | 所有项目的 AI 状态标签 |

---

## 7. 数据模型

此模块**无持久化存储**（MVP 阶段）。Alpha 项目列表存在 JSON 文件，价格和 AI 状态存在服务端内存缓存。

---

## 8. 状态管理（前端）

| 状态 | 存储位置 | 说明 |
|---|---|---|
| Alpha 项目列表 | TanStack Query cache | key: `['alpha', 'projects']`，staleTime 15min |
| 当前筛选状态 | URL search param（`?status=bottom-consolidation`） | 刷新后保留筛选条件 |

筛选操作在前端进行（`projects.filter(p => p.aiStatus === filter)`），无需后端重新请求。

---

## 9. 性能设计

- Alpha 项目数量通常 < 100 个，前端筛选无性能问题
- K 线历史数据请求量较大（每个 Token 90 条 K 线），缓存 TTL 设为 1h
- AI 状态判断批量调用，单次 AI 请求处理所有项目，缓存 1h 后才重新调用

---

## 10. 错误处理

| 场景 | 处理方式 |
|---|---|
| 行情 API 失败 | 返回缓存数据，显示"数据可能不是最新" |
| AI 状态判断失败 | `aiStatus: null`，前端展示"状态分析暂不可用"，隐藏筛选功能 |
| 某个 Token 历史数据缺失 | `consolidationDays: null`，前端显示"—" |

---

## 11. monorepo 边界

| 包 | 职责 |
|---|---|
| `@trade-loop/api` | `alpha.*` tRPC procedures 类型定义 |
| `apps/server` | Alpha tRPC 实现、行情 API 调用（复用 market-research 适配器）、AI 调用 |
| `apps/web` | Alpha 项目页、状态标签筛选组件 |

**复用 market-research 的行情 API 适配器**：两个模块共享同一套行情数据接口封装（`apps/server/src/lib/marketData.ts`），避免重复实现。

---

## 12. 待确认问题

| # | 问题 | 当前假设 |
|---|---|---|
| Q2 | 行情数据来源 | 假设 CoinGecko，与 market-research 共用适配器 |
| Q3 | AI 大模型选型 | 假设 Claude API |
| Q4 | Alpha 项目列表来源 | MVP 假设手动维护 JSON，后续可接 API 或爬虫 |
