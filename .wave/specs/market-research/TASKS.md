# market-research 任务清单

> 来源：`.wave/specs/market-research/SPEC.md`
> 交付顺序：第二批（依赖 auth-config）

## 任务概览

- [x] TASK-010：`MemoryCache` 服务端内存缓存类
- [x] TASK-011：`marketData.ts` 行情 API 适配器
- [x] TASK-012：宏观事件静态 JSON 文件 + `market.*` tRPC 类型定义
- [x] TASK-013：`market.getHotSectors` 服务端实现
- [x] TASK-014：`market.getMacroEvents` 服务端实现（含 AI 调用）
- [x] TASK-015：`market.getOverview` 服务端实现
- [x] TASK-016：`<HotSectorsSection>` + `<SectorCard>` + `<TokenRow>` 组件
- [x] TASK-017：`<MacroEventsSection>` + `<MacroEventCard>` + `<SentimentLabel>` 组件
- [x] TASK-018：行情调研页串联（页面组装 + `<TokenActionSheet>` + `<RefreshHeader>`）

---

## TASK-010：`MemoryCache` 服务端内存缓存类

- [x] TASK-010
预估：15min
依赖：无（可与 auth-config 并行）
涉及范围：`apps/server/src/lib/cache.ts`

### 目标

实现轻量级服务端内存缓存类，支持 `get`、`set`（含 TTL）和 `invalidate`，供 market-research 和 alpha-tracker 共享。

### 输入文档

- `.wave/specs/market-research/ARCH.md` 第 2 节（服务端缓存层）

### 允许修改范围

- 新建 `apps/server/src/lib/cache.ts`

### 禁止修改范围

- 不引入 Redis 或其他外部缓存（MVP 阶段仅内存缓存）

### 实现说明

```typescript
// 单例模式，整个服务端进程共享
class MemoryCache {
  get<T>(key: string): T | null  // TTL 过期返回 null
  set<T>(key: string, data: T, ttlMs: number): void
  invalidate(key: string): void
  invalidateByPrefix(prefix: string): void  // 用于批量清除，如 "equity:*"
}

export const cache = new MemoryCache();
```

### 验收标准

- [ ] `set` 后立即 `get` 返回数据
- [ ] TTL 过期后 `get` 返回 null
- [ ] 同 key 多次 `set` 覆盖旧数据
- [ ] `pnpm check-types` 通过

### 验证命令

```bash
pnpm check-types
pnpm check
```

### 风险点

Node.js 服务重启时缓存全部失效（冷启动时需回源拉取），属于预期行为。

---

## TASK-011：`marketData.ts` 行情 API 适配器

- [x] TASK-011
预估：1h
依赖：TASK-010
涉及范围：`apps/server/src/lib/marketData.ts`

### 目标

实现行情数据 API 适配器，封装外部 API（假设 CoinGecko）调用，供 market-research 和 alpha-tracker 共用。

### 输入文档

- `.wave/specs/market-research/ARCH.md` 第 6 节（外部服务集成）
- `.wave/specs/market-research/SPEC.md` 第 8 节（`marketData.ts` 接口定义）

### 允许修改范围

- 新建 `apps/server/src/lib/marketData.ts`
- `packages/env/src/index.ts`：添加 `COINGECKO_API_KEY`（可选，免费版无需 key）

### 禁止修改范围

- 不在前端调用此适配器

### 实现说明

导出以下函数（假设 CoinGecko API，待 Q2 确认后可替换实现）：

```typescript
getHotCategories(): Promise<Category[]>
// 调用 GET https://api.coingecko.com/api/v3/coins/categories
// 返回热门分类（名称、趋势等）

getTokensByCategory(categoryId: string): Promise<Token[]>
// 调用 GET https://api.coingecko.com/api/v3/coins/markets?category={id}&per_page=10
// 返回价格、24h 涨跌幅

getTokenPrice(symbol: string): Promise<number | null>

getTokenOHLCV(symbol: string, days: number): Promise<OHLCV[]>
// 供 alpha-tracker 的横盘时间计算使用
```

所有函数均先检查 `MemoryCache` 对应 key，缓存命中直接返回，未命中则调用外部 API 并写缓存。

### 验收标准

- [ ] `getHotCategories` 返回 ≥5 个分类
- [ ] `getTokensByCategory` 返回含 `price` 和 `change24h` 的 Token 列表
- [ ] 外部 API 失败时函数返回 `null` / 空数组，不抛出未捕获异常
- [ ] `pnpm check-types` 通过

### 验证命令

```bash
pnpm check-types
pnpm dev:server  # 启动后观察日志
```

### 风险点

CoinGecko 免费版有限速（~50 req/min）。确保 15min 缓存 TTL 被正确应用，避免超额请求。

---

## TASK-012：宏观事件静态 JSON + `market.*` tRPC 类型定义

- [x] TASK-012
预估：30min
依赖：无
涉及范围：`apps/server/src/data/macroEvents.json`，`packages/api/src/` 下 market router 定义

### 目标

创建宏观事件静态 JSON 数据文件（≥5 条真实或模拟宏观事件），并在 `@trade-loop/api` 中声明 `market.*` tRPC procedures 类型。

### 输入文档

- `.wave/specs/market-research/ARCH.md` 第 3 节（API 契约）
- `.wave/specs/market-research/SPEC.md` 第 9 节（数据模型使用方式）

### 允许修改范围

- 新建 `apps/server/src/data/macroEvents.json`
- `packages/api/src/` 下 market router 类型定义文件

### 禁止修改范围

- 不在 `@trade-loop/api` 中实现业务逻辑

### 实现说明

**`macroEvents.json`** 格式：
```json
[
  {
    "id": "evt-001",
    "title": "美联储释放降息信号，预计 9 月降息 25bp",
    "summary": "美联储主席讲话暗示 9 月降息可能性上升...",
    "occurredAt": "2026-06-18",
    "category": "macro"
  }
]
```
至少包含 5 条模拟事件（不同类别：macro / regulation / etf / liquidity）。

**`market.*` tRPC 类型**（详见 ARCH.md 第 3 节）：
- `market.getOverview`
- `market.getHotSectors`
- `market.getMacroEvents`

### 验收标准

- [ ] `macroEvents.json` 包含 ≥5 条事件，格式正确
- [ ] `@trade-loop/api` 导出 `marketRouter` 类型
- [ ] `pnpm check-types` 通过

### 验证命令

```bash
pnpm check-types
```

### 风险点

无。

---

## TASK-013：`market.getHotSectors` 服务端实现

- [x] TASK-013
预估：1h
依赖：TASK-010, TASK-011, TASK-012
涉及范围：`apps/server/src/` 下 market tRPC router 实现文件

### 目标

实现 `market.getHotSectors` procedure，从行情 API 获取热门板块数据，含 15min 缓存。

### 输入文档

- `.wave/specs/market-research/SPEC.md` 第 8 节
- `.wave/specs/market-research/ARCH.md` 第 3 节

### 允许修改范围

- `apps/server/src/` 下 market router 实现文件（新建）

### 禁止修改范围

- 不修改 `@trade-loop/api` 的类型定义
- 不在此 procedure 中调用 AI API

### 实现说明

```
1. 检查 cache.get("market:hotSectors")
2. 命中 → 直接返回（含 cachedAt）
3. 未命中 → 调用 marketData.getHotCategories() + getTokensByCategory()
4. 组装 sectors 数组（id, name, trend, topTokens）
5. cache.set("market:hotSectors", result, 15 * 60 * 1000)
6. 返回 { sectors, cachedAt: new Date().toISOString() }
```

趋势判断（trend）MVP 假设：根据类别的 24h 涨幅均值简单判断：>2% = rising，< -2% = falling，else = stable。

### 验收标准

- [ ] 返回 ≥5 个 sector，每个含 ≥3 个 Token
- [ ] 第二次请求在 15min 内命中缓存（不重新调用外部 API）
- [ ] 外部 API 失败时返回缓存数据；缓存也为空时返回 503

### 验证命令

```bash
pnpm dev:server
pnpm check-types
```

### 风险点

无。

---

## TASK-014：`market.getMacroEvents` 服务端实现（含 AI 调用）

- [x] TASK-014
预估：1h
依赖：TASK-010, TASK-012
涉及范围：`apps/server/src/` 下 market tRPC router 实现文件，`apps/server/src/lib/aiClient.ts`（新建）

### 目标

实现 `market.getMacroEvents` procedure，读取静态 JSON，批量调用 AI 生成情绪标签，结果缓存 1h。

### 输入文档

- `.wave/specs/market-research/ARCH.md` 第 6 节（AI Prompt 结构）、第 3 节
- `.wave/specs/market-research/SPEC.md` 第 8 节

### 允许修改范围

- `apps/server/src/` 下 market router 实现文件
- 新建 `apps/server/src/lib/aiClient.ts`（封装 AI API 调用，后续各模块复用）

### 禁止修改范围

- 不在前端调用 AI API
- AI API Key 必须来自服务端环境变量

### 实现说明

**`aiClient.ts`**：封装 Claude API（或假设任意 AI API）：
```typescript
async function callAi(prompt: string, options?: { maxTokens?: number }): Promise<string>
```

**`getMacroEvents` 逻辑**：
1. 读取 `macroEvents.json`
2. 检查 `cache.get("market:macroAiInterpretations")`
3. 缓存命中 → 合并 JSON 事件 + 缓存 AI 解读 → 返回
4. 缓存未命中 → 构建批量 Prompt → 调用 AI → 解析 JSON 输出
5. `cache.set("market:macroAiInterpretations", aiResults, 60 * 60 * 1000)`
6. 合并返回，含 `disclaimer` 字段

AI 失败时：`aiSentiment: null`，`aiReasoning: null`，不抛出异常。

### 验收标准

- [ ] 返回 ≥5 条事件，每条含 `aiSentiment` 字段（或 null）
- [ ] 返回含 `disclaimer` 字段
- [ ] AI 调用失败时不抛出异常，事件仍正常返回

### 验证命令

```bash
pnpm dev:server
pnpm check-types
```

### 风险点

AI API Key 环境变量需配置（`packages/env` 中添加 `AI_API_KEY`）。

---

## TASK-015：`market.getOverview` 服务端实现

- [x] TASK-015
预估：30min
依赖：TASK-013
涉及范围：`apps/server/src/` 下 market tRPC router 实现文件

### 目标

实现 `market.getOverview` procedure，复用热门板块数据，生成 AI 一句话市场总结，供 Dashboard 使用。

### 输入文档

- `.wave/specs/market-research/ARCH.md` 第 3 节
- `.wave/specs/dashboard/ARCH.md` 第 3 节

### 允许修改范围

- `apps/server/src/` 下 market router 实现文件（与 TASK-013、TASK-014 同文件）

### 禁止修改范围

- 不新增数据库表

### 实现说明

复用 `getHotSectors` 内部逻辑（或直接调用缓存）提取 top 3 sector，再调用 AI 生成一句话总结：

```
Prompt: 以下是当前加密市场热门板块：{topSectors}。请用一句话（20字以内）总结当前市场整体情绪。
```

AI 失败时返回 `aiOneLiner: "市场数据加载中..."`（降级处理）。

### 验收标准

- [ ] 返回 `{ topSectors: [...], aiOneLiner: "..." }`
- [ ] `topSectors` 包含 ≥3 项
- [ ] AI 失败时不抛出异常，返回降级文本

### 验证命令

```bash
pnpm dev:server
pnpm check-types
```

### 风险点

无。

---

## TASK-016：`<HotSectorsSection>` + `<SectorCard>` + `<TokenRow>` 组件

- [x] TASK-016
预估：1h
依赖：TASK-013
涉及范围：`apps/web/src/features/market/` 下组件文件

### 目标

实现热门板块展示区域的前端组件，包含展开/折叠、趋势图标和 Token 列表。

### 输入文档

- `.wave/specs/market-research/UI.md`（热门板块布局）
- `.wave/specs/market-research/SPEC.md` 第 5 节（组件规格）

### 允许修改范围

- `apps/web/src/features/market/HotSectorsSection.tsx`
- `apps/web/src/features/market/SectorCard.tsx`
- `apps/web/src/features/market/TokenRow.tsx`
- `apps/web/src/features/market/TrendBadge.tsx`

### 禁止修改范围

- 不在前端直接调用行情 API

### 实现说明

**`<SectorCard>`**：
- Props: `sector: { id, name, trend, topTokens }`
- 默认折叠（显示前 3 个 Token），展开显示最多 10 个
- `aria-expanded` 联动展开/折叠按钮
- Skeleton 占位（loading 状态）

**`<TokenRow>`**：
- 点击调用 `onTokenClick(token)` → 父级触发 `<TokenActionSheet>`
- 含价格和涨跌幅（`<PriceChangeChip>` 组件）

**趋势图标**（`<TrendBadge>`）：rising=🔥，falling=↓，stable=→

**布局**：桌面端 `grid-cols-3`，卡片等宽。

### 验收标准

- [ ] 展示 ≥5 个板块，每个 ≥3 个 Token（AC-001, AC-002）
- [ ] 展开/折叠动画正常，`aria-expanded` 正确更新
- [ ] loading 时显示 Skeleton，不显示布局抖动

### 验证命令

```bash
pnpm dev:web
pnpm dev:server
pnpm check-types
```

### 风险点

无。

---

## TASK-017：`<MacroEventsSection>` + `<MacroEventCard>` + `<SentimentLabel>` 组件

- [x] TASK-017
预估：1h
依赖：TASK-014
涉及范围：`apps/web/src/features/market/` 下组件文件

### 目标

实现宏观事件展示区域，包含 AI 情绪标签、可展开的 AI 解读和免责说明。

### 输入文档

- `.wave/specs/market-research/UI.md`（宏观事件布局）
- `.wave/specs/market-research/SPEC.md` 第 5 节（组件状态）

### 允许修改范围

- `apps/web/src/features/market/MacroEventsSection.tsx`
- `apps/web/src/features/market/MacroEventCard.tsx`
- `apps/web/src/features/market/SentimentLabel.tsx`

### 禁止修改范围

- 不修改 `@trade-loop/ui` 的 `<DisclaimerBanner>`（直接使用即可）

### 实现说明

**`<SentimentLabel>`** 颜色映射：
- `bullish` → `text-green-600 bg-green-50` + 🟢
- `bearish` → `text-red-600 bg-red-50` + 🔴
- `neutral` → `text-gray-500 bg-gray-50` + ⚪
- `uncertain` → `text-yellow-600 bg-yellow-50` + ❓
- `null` → `text-gray-400 bg-gray-50`（不可用状态）

**`<MacroEventCard>` AI 解读展开**：
- 默认折叠，摘要 2 行截断
- 展开显示 AI 解读 + 小号免责文字
- `aiReasoning: null` 时展开区显示「AI 解读暂不可用」
- `aria-expanded` 正确设置

### 验收标准

- [ ] 展示 ≥5 条事件，每条含情绪标签（AC-003）
- [ ] 情绪标签颜色符合 UI.md 定义
- [ ] 展开/折叠 AI 解读正常工作
- [ ] AI 不可用时显示降级文本，不崩溃

### 验证命令

```bash
pnpm dev:web
pnpm dev:server
pnpm check-types
```

### 风险点

无。

---

## TASK-018：行情调研页串联（`<TokenActionSheet>` + `<RefreshHeader>` + 页面组装）

- [x] TASK-018
预估：30min
依赖：TASK-016, TASK-017
涉及范围：`apps/web/src/routes/market.tsx`，`apps/web/src/features/market/TokenActionSheet.tsx`，`apps/web/src/features/market/RefreshHeader.tsx`

### 目标

组装完整行情调研页，实现 Token 点击 ActionSheet、刷新功能，并集成免责声明横幅。

### 输入文档

- `.wave/specs/market-research/UI.md`（完整页面布局）
- `.wave/specs/market-research/SPEC.md` 第 6 节（界面约束）

### 允许修改范围

- `apps/web/src/routes/market.tsx`
- `apps/web/src/features/market/TokenActionSheet.tsx`
- `apps/web/src/features/market/RefreshHeader.tsx`
- `apps/web/src/router.tsx`（或 TanStack Router 配置，注册 `/market` 路由）

### 禁止修改范围

- 不修改 `<DisclaimerBanner>` 组件

### 实现说明

**`<TokenActionSheet>`**：
- Token 点击后从中央淡入（非底部滑入），ESC 或蒙层点击可关闭
- 显示 symbol、价格、涨跌幅
- 「创建交易计划」→ `navigate('/trade-plans/new?symbol=TOKEN')`

**`<RefreshHeader>`**：
- 「更新于 X 分钟前」基于 `cachedAt` 计算
- 点击刷新 → `queryClient.invalidateQueries({ queryKey: ['market'] })`

**页面并行查询**：`getHotSectors` 和 `getMacroEvents` 同时发起，不串行。

### 验收标准

- [ ] 页面完整展示热门板块 + 宏观事件 + 免责声明
- [ ] Token 点击出现 ActionSheet，「创建计划」跳转携带 `?symbol=` 参数
- [ ] 刷新后「更新于 0 分钟前」正确显示
- [ ] 页面含 `<DisclaimerBanner>`（AC-017）

### 验证命令

```bash
pnpm dev:web
pnpm dev:server
pnpm check-types
pnpm check
```

### 风险点

TanStack Router 路由注册需添加 `/market` 路由，确保路由守卫覆盖该路径。
