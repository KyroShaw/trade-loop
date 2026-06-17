# alpha-tracker 任务清单

> 来源：`.wave/specs/alpha-tracker/SPEC.md`
> 交付顺序：第二批（依赖 auth-config，可与 market-research 并行）

## 任务概览

- [ ] TASK-019：`alphaProjects.json` 静态数据文件 + `alpha.*` tRPC 类型定义
- [ ] TASK-020：ATH 回撤与横盘时间计算逻辑
- [ ] TASK-021：AI 状态标签批量生成
- [ ] TASK-022：`alpha.getProjects` 服务端完整实现
- [ ] TASK-023：`<StatusFilterBar>` + `<AiStatusBadge>` 组件
- [ ] TASK-024：`<AlphaProjectCard>` + `<DrawdownBadge>` + `<ConsolidationBadge>` 组件
- [ ] TASK-025：Alpha 项目页串联（URL 筛选 + 前端过滤 + 页面组装）

---

## TASK-019：`alphaProjects.json` 静态数据文件 + `alpha.*` tRPC 类型定义

- [ ] TASK-019
预估：30min
依赖：无
涉及范围：`apps/server/src/data/alphaProjects.json`，`packages/api/src/` 下 alpha router 定义

### 目标

创建 Binance Alpha 项目静态 JSON 列表（≥10 个模拟项目），并在 `@trade-loop/api` 中声明 `alpha.*` tRPC procedures 类型。

### 输入文档

- `.wave/specs/alpha-tracker/ARCH.md` 第 3 节（Alpha 项目列表数据源）、第 4 节（API 契约）

### 允许修改范围

- 新建 `apps/server/src/data/alphaProjects.json`
- `packages/api/src/` 下 alpha router 类型定义文件

### 禁止修改范围

- 不在 `@trade-loop/api` 中实现业务逻辑

### 实现说明

**`alphaProjects.json`** 格式（≥10 个项目）：
```json
[
  { "symbol": "TOKEN1", "name": "Project One" },
  { "symbol": "TOKEN2", "name": "Project Two" }
]
```

**`alpha.*` tRPC 类型**（详见 ARCH.md 第 4 节）：
- `alpha.getProjects` → `{ projects: AlphaProject[], cachedAt, disclaimer }`
- `AlphaProject` 类型含：symbol, name, currentPrice, change24h, change7d, volume24h, allTimeHigh, athDrawdownPercent, consolidationDays, aiStatus, aiStatusReason

### 验收标准

- [ ] `alphaProjects.json` 含 ≥10 个项目
- [ ] `@trade-loop/api` 导出 `alphaRouter` 类型及 `AlphaProject` 类型
- [ ] `pnpm check-types` 通过

### 验证命令

```bash
pnpm check-types
```

### 风险点

无。

---

## TASK-020：ATH 回撤与横盘时间计算逻辑

- [ ] TASK-020
预估：1h
依赖：TASK-010, TASK-011（复用 `marketData.ts` 和 `MemoryCache`）
涉及范围：`apps/server/src/features/alpha/calculations.ts`

### 目标

实现两个核心计算函数：ATH 回撤百分比计算 和 横盘时间估算，供 `alpha.getProjects` 调用。

### 输入文档

- `.wave/specs/alpha-tracker/ARCH.md` 第 5 节（核心计算逻辑）
- `.wave/specs/alpha-tracker/SPEC.md` 第 8 节

### 允许修改范围

- 新建 `apps/server/src/features/alpha/calculations.ts`

### 禁止修改范围

- 不在前端执行这些计算

### 实现说明

**ATH 回撤**：
```typescript
function calcAthDrawdown(currentPrice: number, ohlcvHistory: OHLCV[]): number {
  const ath = Math.max(...ohlcvHistory.map(k => k.high));
  return (ath - currentPrice) / ath * 100;
}
```

**横盘时间**：
```typescript
function calcConsolidationDays(currentPrice: number, ohlcvHistory: OHLCV[]): number {
  // 当前价格的 ±15% 区间
  const lower = currentPrice * 0.85;
  const upper = currentPrice * 1.15;
  // 从最近一天向前统计，连续在该区间内的天数
  let days = 0;
  for (let i = ohlcvHistory.length - 1; i >= 0; i--) {
    if (ohlcvHistory[i].close >= lower && ohlcvHistory[i].close <= upper) {
      days++;
    } else {
      break;
    }
  }
  return days;
}
```

`ohlcvHistory` 来自 `marketData.getTokenOHLCV(symbol, 90)`，缓存 key `"alpha:klines:{symbol}"`，TTL 1h。

### 验收标准

- [ ] 给定单调下跌历史，`calcAthDrawdown` 返回正确回撤百分比
- [ ] 给定全部在区间内的历史，`calcConsolidationDays` 返回总天数
- [ ] 给定最近一条超出区间，`calcConsolidationDays` 返回 0
- [ ] `pnpm check-types` 通过

### 验证命令

```bash
pnpm check-types
pnpm check
```

### 风险点

K 线历史数据中某些 Token 可能数据不完整，需处理 `null` / 空数组情况，返回 0 而非抛出异常。

---

## TASK-021：AI 状态标签批量生成

- [ ] TASK-021
预估：1h
依赖：TASK-010, TASK-019（需要 `aiClient.ts`，复用 TASK-014 中创建的）
涉及范围：`apps/server/src/features/alpha/aiStatus.ts`

### 目标

实现批量 AI 状态标签生成函数，将所有 Alpha 项目的数据一次性打包调用 AI，缓存结果 1h。

### 输入文档

- `.wave/specs/alpha-tracker/ARCH.md` 第 5 节（AI 状态判断 Prompt）、第 6 节（缓存策略）

### 允许修改范围

- 新建 `apps/server/src/features/alpha/aiStatus.ts`

### 禁止修改范围

- 不逐个项目单独调用 AI（必须批量打包）
- 不在前端调用 AI API

### 实现说明

```typescript
type AiStatusResult = {
  symbol: string;
  status: "bottom-consolidation" | "early-launch" | "pumped" | "high-risk";
  reason: string;
}

async function generateAiStatus(projects: AlphaProjectData[]): Promise<AiStatusResult[]>
```

Prompt 结构（见 ARCH.md 第 5 节）：系统提示定义 4 种状态，用户消息包含所有项目数据（JSON 格式），要求返回 JSON 数组。

缓存：`cache.set("alpha:aiStatus", results, 60 * 60 * 1000)`

AI 失败或解析失败时返回空数组，各项目的 `aiStatus` 设为 `null`。

### 验收标准

- [ ] 单次 AI 调用处理所有项目（不逐项调用）
- [ ] AI 失败时返回空数组，不抛出未捕获异常
- [ ] 结果缓存 1h，第二次调用在缓存期内不重新请求 AI

### 验证命令

```bash
pnpm check-types
pnpm dev:server
```

### 风险点

AI 输出可能不是有效 JSON，需 `try-catch` 包裹 `JSON.parse`，解析失败时降级返回空数组。

---

## TASK-022：`alpha.getProjects` 服务端完整实现

- [ ] TASK-022
预估：1h
依赖：TASK-019, TASK-020, TASK-021
涉及范围：`apps/server/src/` 下 alpha tRPC router 实现文件

### 目标

实现完整的 `alpha.getProjects` procedure，整合项目列表、价格数据、计算结果和 AI 状态，按「底部盘整优先」排序返回。

### 输入文档

- `.wave/specs/alpha-tracker/SPEC.md` 第 8 节（API 使用方式）
- `.wave/specs/alpha-tracker/ARCH.md` 第 4 节

### 允许修改范围

- `apps/server/src/` 下 alpha router 实现文件（新建）

### 禁止修改范围

- 不新增数据库表
- 不在此 procedure 中接收 `statusFilter` 参数（筛选在前端完成）

### 实现说明

```
1. 读取 alphaProjects.json（项目基础列表）
2. 检查 cache.get("alpha:projectList")（TTL 15min）
3. 缓存未命中 → 批量调用 marketData 获取价格/成交量/ATH
4. 调用 calcAthDrawdown + calcConsolidationDays（复用 TASK-020）
5. 检查 cache.get("alpha:aiStatus")（TTL 1h）
6. AI 状态缓存未命中 → 调用 generateAiStatus（TASK-021）
7. 合并所有数据，组装 AlphaProject[]
8. 按 aiStatus 排序：bottom-consolidation 优先
9. 返回 { projects, cachedAt, disclaimer }
```

`disclaimer` 字段固定文本：「本内容仅作为辅助参考，不构成投资建议。」

### 验收标准

- [ ] 返回 ≥10 个项目（AC-004）
- [ ] 每个项目含 `currentPrice`、`athDrawdownPercent`、`aiStatus`
- [ ] 返回结果 `bottom-consolidation` 类型的项目排在最前

### 验证命令

```bash
pnpm dev:server
pnpm check-types
```

### 风险点

多步异步操作中任何一步失败均需降级处理，避免整个 procedure 报错。

---

## TASK-023：`<StatusFilterBar>` + `<AiStatusBadge>` 组件

- [ ] TASK-023
预估：30min
依赖：TASK-022
涉及范围：`apps/web/src/features/alpha/StatusFilterBar.tsx`，`apps/web/src/features/alpha/AiStatusBadge.tsx`

### 目标

实现状态筛选标签栏和 AI 状态徽章组件，筛选状态通过 URL search param 驱动。

### 输入文档

- `.wave/specs/alpha-tracker/UI.md`（组件状态定义）
- `.wave/specs/alpha-tracker/SPEC.md` 第 5 节（组件规格）

### 允许修改范围

- `apps/web/src/features/alpha/StatusFilterBar.tsx`
- `apps/web/src/features/alpha/AiStatusBadge.tsx`

### 禁止修改范围

- 不在此组件中发起网络请求

### 实现说明

**`<StatusFilterBar>`**：
- Props: `{ filters, counts, selected, onChange, isDisabled? }`
- `role="tablist"`，各 Tab `role="tab" aria-selected`
- AI 状态不可用时（`isDisabled=true`）非 `all` 标签置灰，`title="AI 状态分析暂不可用"`
- 横向滚动容器 `overflow-x-auto`

**`<AiStatusBadge>`**：
- Props: `{ status: AlphaProject['aiStatus'] | null }`
- 颜色映射（见 UI.md 和 SPEC.md 第 6 节）

### 验收标准

- [ ] 点击标签更新 URL search param，不触发网络请求
- [ ] `role="tablist"` + `aria-selected` 可访问性正确
- [ ] AI 不可用时非 `all` 标签置灰

### 验证命令

```bash
pnpm check-types
pnpm check
```

### 风险点

无。

---

## TASK-024：`<AlphaProjectCard>` + `<DrawdownBadge>` + `<ConsolidationBadge>` 组件

- [ ] TASK-024
预估：1h
依赖：TASK-023
涉及范围：`apps/web/src/features/alpha/AlphaProjectCard.tsx`，`apps/web/src/features/alpha/` 下 badge 文件

### 目标

实现 Alpha 项目卡片组件，含展开/折叠 AI 判断依据、回撤徽章和横盘时间徽章。

### 输入文档

- `.wave/specs/alpha-tracker/UI.md`（卡片展开状态）
- `.wave/specs/alpha-tracker/SPEC.md` 第 5 节

### 允许修改范围

- `apps/web/src/features/alpha/AlphaProjectCard.tsx`
- `apps/web/src/features/alpha/DrawdownBadge.tsx`
- `apps/web/src/features/alpha/ConsolidationBadge.tsx`

### 禁止修改范围

- 不在卡片中直接调用任何 API

### 实现说明

**`<AlphaProjectCard>`**：
- Props: `{ project: AlphaProject, onCreatePlan: (symbol: string) => void }`
- 默认折叠 AI 理由（`aria-expanded={false}`），展开区 `bg-muted/50`
- loading 状态：Skeleton（与卡片同等高度）
- 价格字段为 null 时显示「—」

**`<DrawdownBadge>`**：
- `aria-label="距历史最高点下跌X%"` → 可访问
- 始终红色（下跌指标）

**`<ConsolidationBadge>`**：
- 格式「~X 天（估算）」；null 时显示「—」

### 验收标准

- [ ] 展开/折叠 AI 理由正常，`aria-expanded` 正确
- [ ] `null` 数据字段显示「—」不报错
- [ ] loading 时 Skeleton 占位无布局抖动
- [ ] 「创建交易计划」按钮触发 `onCreatePlan(symbol)`

### 验证命令

```bash
pnpm check-types
pnpm dev:web
pnpm dev:server
```

### 风险点

无。

---

## TASK-025：Alpha 项目页串联（URL 筛选 + 前端过滤 + 页面组装）

- [ ] TASK-025
预估：30min
依赖：TASK-023, TASK-024
涉及范围：`apps/web/src/routes/alpha.tsx`，TanStack Router 路由注册

### 目标

组装完整的 Alpha 项目页，实现 URL 状态驱动的前端筛选、状态计数和页面级骨架屏。

### 输入文档

- `.wave/specs/alpha-tracker/UI.md`（完整页面布局）
- `.wave/specs/alpha-tracker/SPEC.md` 第 7 节（状态管理）

### 允许修改范围

- `apps/web/src/routes/alpha.tsx`
- TanStack Router 路由配置（注册 `/alpha` 路由）

### 禁止修改范围

- 不向服务端传递筛选参数（筛选在前端完成）

### 实现说明

```typescript
// 前端筛选逻辑
const filtered = useMemo(
  () => projects?.filter(p => selectedStatus === 'all' || p.aiStatus === selectedStatus) ?? [],
  [projects, selectedStatus]
);

// 状态计数
const counts = useMemo(() => ({
  'bottom-consolidation': projects?.filter(p => p.aiStatus === 'bottom-consolidation').length ?? 0,
  // ...
}), [projects]);
```

「创建交易计划」点击：`navigate({ to: '/trade-plans/new', search: { symbol } })`。

手动刷新：`queryClient.invalidateQueries({ queryKey: ['alpha'] })`。

### 验收标准

- [ ] Alpha 项目展示 ≥10 个，含价格/回撤（AC-004）
- [ ] 按状态标签筛选结果正确（AC-005）
- [ ] 筛选状态保存在 URL，刷新后保留
- [ ] 筛选无结果显示空态
- [ ] 页面含 `<DisclaimerBanner>`（AC-017）

### 验证命令

```bash
pnpm dev:web
pnpm dev:server
pnpm check-types
pnpm check
```

### 风险点

URL search param 与 TanStack Router 的集成方式（`useSearch` / `useNavigate`），需按项目已有模式实现。
