# market-research — 技术架构

> 来源：`.wave/prd/INIT-PRD.md` | `.wave/specs/market-research/MODULE.md`
> 更新日期：2026-06-18

---

## 1. 架构概览

```
apps/web (React SPA)
  └── 行情调研页
      └── tRPC Client（TanStack Query，staleTime 15min）

apps/server (Hono)
  └── tRPC router: market.*
      └── 服务端缓存层（内存 Map，TTL 15min）
          ├── 行情数据 API（CoinGecko / Binance，待确认 Q2）
          └── AI 大模型 API（宏观事件解读，待确认 Q3）
```

**核心设计**：所有外部数据拉取和 AI 调用均在服务端完成，前端只消费 tRPC 接口。外部 API 调用通过服务端缓存减少频次。

---

## 2. 技术层定义

### 前端（apps/web）

| 职责 | 实现方式 |
|---|---|
| 行情调研页渲染 | 读取 tRPC query 结果，无前端数据处理 |
| 数据刷新 | TanStack Query `staleTime: 15 * 60 * 1000`，与服务端 TTL 对齐 |
| AI 解读展示 | 非流式，等待服务端完整返回后展示 |
| 免责声明 | `@trade-loop/ui` 提供的 `<Disclaimer>` 组件 |
| 加载状态 | Skeleton 占位，避免布局抖动 |

### 后端（apps/server）

| 职责 | 实现方式 |
|---|---|
| 热门板块数据 | 调用行情数据 API，服务端内存缓存（TTL 15min） |
| 龙头币种价格 | 同一行情数据 API，与板块数据合并缓存 |
| 宏观事件来源 | 待确认（Q7）；MVP 假设：服务端维护一份手动整理的静态数据，定期更新 |
| 宏观事件 AI 解读 | 服务端调用 AI 大模型，结果缓存（TTL 1h，解读变化慢） |

### 服务端缓存（内存）

```typescript
// apps/server/src/lib/cache.ts
// 轻量内存缓存，MVP 阶段不引入 Redis

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

class MemoryCache {
  get<T>(key: string): T | null
  set<T>(key: string, data: T, ttlMs: number): void
}

// 缓存 key 设计
"market:hotSectors"      // TTL 15min
"market:topTokens:{sectorId}"  // TTL 15min
"market:macroEvents"     // TTL 1h（手动数据，刷新频次低）
"market:macroAiInterpretations"  // TTL 1h
```

---

## 3. API 契约（tRPC Procedures）

```typescript
market.getOverview
  // 返回 Dashboard 所需摘要（热门板块 top3 + AI 一句话总结）
  → {
      topSectors: { name: string; trend: "rising" | "falling" | "stable" }[];
      aiOneLiner: string;  // AI 生成的一句话市场总结
    }

market.getHotSectors
  → {
      sectors: {
        id: string;
        name: string;
        narrative: string;      // 叙事描述，如 "AI 赛道"
        trend: "rising" | "falling" | "stable";
        topTokens: {
          symbol: string;
          name: string;
          price: number;
          change24h: number;    // 百分比，如 3.5 表示 +3.5%
        }[];
      }[];
      cachedAt: string;         // ISO 时间，前端可显示"数据更新于 X 分钟前"
    }

market.getMacroEvents
  → {
      events: {
        id: string;
        title: string;
        summary: string;
        occurredAt: string;
        category: "macro" | "regulation" | "etf" | "liquidity" | "other";
        aiSentiment: "bullish" | "bearish" | "neutral" | "uncertain";
        aiReasoning: string;    // AI 判断理由（1-3 句）
      }[];
      disclaimer: string;       // 固定免责声明文本
    }
```

---

## 4. 数据模型

此模块**无持久化存储**，所有数据来自外部 API + 服务端内存缓存。

**MVP 宏观事件处理（假设）**：在服务端维护一个静态 JSON 文件（`apps/server/src/data/macroEvents.json`），定期手动更新。AI 解读在首次请求时生成并缓存 1h。待 Q7 确认后，可替换为新闻 API 自动拉取。

---

## 5. 状态管理（前端）

| 状态 | 存储位置 | 说明 |
|---|---|---|
| 热门板块数据 | TanStack Query cache | key: `['market', 'hotSectors']`，staleTime 15min |
| 宏观事件数据 | TanStack Query cache | key: `['market', 'macroEvents']`，staleTime 60min |
| 市场概览摘要 | TanStack Query cache | key: `['market', 'overview']`，供 Dashboard 共享 |

页面加载时并行发起 `getHotSectors` 和 `getMacroEvents` 两个查询。

---

## 6. 外部服务集成（假设，待 Q2 确认）

**行情数据 API（假设：CoinGecko Public API）**

| 所需数据 | CoinGecko 端点 |
|---|---|
| 热门板块列表 | `/coins/categories` |
| 板块内 Token 列表和价格 | `/coins/markets?category={id}` |

**限制**：CoinGecko 免费版限速 ~50 req/min。服务端 15min 缓存足以控制请求频次（每 15min 最多触发一次实际 API 调用）。

**AI 大模型（假设：Claude API，待 Q3 确认）**

宏观事件解读 Prompt 结构：
```
System: 你是一名加密货币市场分析师。
User: 以下是近期影响加密市场的宏观事件，请为每个事件给出简短的市场影响判断（利多/利空/中性/不确定）和 1-3 句理由。
Events: [...事件列表...]
```

输出格式约定为 JSON，避免流式返回（批量处理，一次返回全部事件的解读）。

---

## 7. 性能设计

- 行情调研页目标首屏时间 < 3 秒（PRD 非功能需求）
- 服务端缓存命中时，接口响应 < 100ms
- 缓存未命中时（首次请求或 TTL 过期）：外部 API 调用 + AI 调用总计约 2-5 秒，前端展示 Skeleton 加载状态
- `getHotSectors` 和 `getMacroEvents` 并行发起，不串行依赖

---

## 8. 错误处理

| 场景 | 处理方式 |
|---|---|
| 外部行情 API 超时 / 限速 | 返回缓存中的上次数据，前端显示"数据可能不是最新"提示 |
| AI 解读生成失败 | 事件展示不含 AI 解读（字段 `aiSentiment: null`），前端显示"AI 解读暂不可用" |
| 缓存完全为空且外部 API 失败 | 返回 503，前端显示友好错误页面 |

---

## 9. 安全与合规

- 此模块无用户敏感数据，接口仅需 session 认证
- AI API Key 存储在服务端环境变量，通过 `@trade-loop/env` 验证
- 所有响应包含 `disclaimer` 字段，前端必须展示

---

## 10. monorepo 边界

| 包 | 职责 |
|---|---|
| `@trade-loop/api` | `market.*` tRPC procedures 类型定义 |
| `@trade-loop/env` | `COINGECKO_API_KEY`（如需）、`AI_API_KEY` 环境变量验证 |
| `apps/server` | `market.*` tRPC 实现、外部 API 调用、内存缓存、AI 调用 |
| `apps/web` | 行情调研页、热门板块组件、宏观事件组件 |
| `@trade-loop/ui` | `<Disclaimer>` 组件（共享） |

---

## 11. 待确认问题

| # | 问题 | 当前假设 |
|---|---|---|
| Q2 | 行情数据来源 | 假设 CoinGecko Public API，接口抽象为可替换适配器 |
| Q3 | AI 大模型选型 | 假设 Claude API（服务端统一调用） |
| Q7 | 宏观事件来源 | MVP 假设手动维护静态 JSON，后续可替换为新闻 API |
