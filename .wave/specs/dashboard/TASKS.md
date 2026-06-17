# dashboard 任务清单

> 来源：`.wave/specs/dashboard/SPEC.md`
> 交付顺序：最后一批（依赖所有其他模块的 tRPC procedures 已存在）

## 任务概览

- [ ] TASK-057：`<MarketOverviewCard>` 组件
- [ ] TASK-058：`<TradingStatusCard>` + `<SyncButton>` + `<PnlDisplay>` 组件
- [ ] TASK-059：`<QuickNavGrid>` + `<OnboardingSteps>` 组件
- [ ] TASK-060：Dashboard 页面组装（4 并行 Query + 布局 + 路由注册）

---

## TASK-057：`<MarketOverviewCard>` 组件

- [ ] TASK-057
预估：30min
依赖：TASK-015（`market.getOverview` 已实现）
涉及范围：`apps/web/src/features/dashboard/MarketOverviewCard.tsx`

### 目标

实现市场概览卡片组件，展示 AI 一句话总结和热门板块 Top 3，含三态显示（loading / error / success）。

### 输入文档

- `.wave/specs/dashboard/SPEC.md` 第 5 节（`<MarketOverviewCard>` 规格）

### 允许修改范围

- `apps/web/src/features/dashboard/MarketOverviewCard.tsx`

### 禁止修改范围

- 不在卡片内直接调用 tRPC（数据由父组件传入）
- 不为 Dashboard 新增任何 tRPC procedure

### 实现说明

Props: `{ data?: MarketOverview, isLoading: boolean, error?: unknown, onRetry: () => void }`

**loading 状态**：卡片内 Skeleton（2 行文字 Skeleton + 3 行列表项 Skeleton，卡片高度固定）

**error 状态**：「市场数据暂时不可用」文字 + 「[重试]」按钮（`onClick={onRetry}`），卡片保持高度不变

**success 状态**：
- 顶部：`aiOneLiner` 文字（斜体或引用样式）
- 中部：热门板块 Top 3 列表，每项含板块名 + 热度图标
  - `trend === 'up'` → 「🔥升温」；`trend === 'down'` → 「↓降温」；`trend === 'neutral'` → 「→持平」
- 底部链接：「查看完整行情 →」→ `/market`

卡片容器：`<article>` 语义化，`aria-label="市场概览"`

### 验收标准

- [ ] loading 时 Skeleton 占位，卡片高度不变
- [ ] error 时保持卡片高度 + 显示「[重试]」
- [ ] 热门板块 Top 3 显示板块名 + 正确热度图标
- [ ] `data` 为空（market API 返回空板块）时不崩溃，显示「暂无板块数据」

### 验证命令

```bash
pnpm check-types
pnpm check
```

### 风险点

无。

---

## TASK-058：`<TradingStatusCard>` + `<SyncButton>` + `<PnlDisplay>` 组件

- [ ] TASK-058
预估：1h
依赖：TASK-045（`equity.getStats` 已实现），TASK-038（`order.getSyncStatus` 已实现），TASK-037（`order.sync` 已实现）
涉及范围：`apps/web/src/features/dashboard/` 下相关组件文件

### 目标

实现交易状态卡片、同步按钮（含 30s 冷却逻辑）和盈亏显示组件。

### 输入文档

- `.wave/specs/dashboard/SPEC.md` 第 5 节（`<TradingStatusCard>` + `<SyncButton>` 规格）

### 允许修改范围

- `apps/web/src/features/dashboard/TradingStatusCard.tsx`
- `apps/web/src/features/dashboard/SyncButton.tsx`
- `apps/web/src/features/dashboard/PnlDisplay.tsx`

### 禁止修改范围

- 不在组件内直接调用 tRPC（由父组件或 Dashboard 页传入数据/回调）

### 实现说明

**`<PnlDisplay>`**：
- Props: `{ value: number | null | undefined, label?: string }`
- `value > 0` → `text-green-600` + 「+」前缀
- `value < 0` → `text-red-600`（负号已含在数字中）
- `value === null/undefined` → 「—」
- 含 `aria-label`（可访问性）

**`<SyncButton>`**：
- 30s 冷却：同步成功后 `useState<number>(0)` 倒计时，`useEffect` 每秒递减
- 冷却中：`disabled` + `title="X 秒后可再次同步"`
- loading 中：spinner 替换 RefreshCw 图标 + `aria-busy="true"`
- 成功：Toast「同步完成，新增 X 笔订单」
- 失败：Toast 错误提示，重置为可用

**`<TradingStatusCard>`**：
- Props: `{ stats?, syncStatus?, isApiConfigured, isLoadingStats, isLoadingSync, onSync }`
- `isApiConfigured=false` → 显示「请先配置 Binance API Key → 设置页」，不显示数字
- 无数据（已配置但未同步）→「暂无交易数据 [同步订单]」
- success：今日盈亏 + 本周盈亏（`<PnlDisplay>`）+ 总订单数 + 同步状态 + `<SyncButton>`

### 验收标准

- [ ] 盈亏正数绿色+「+」，负数红色
- [ ] 同步成功后 30s 内按钮禁用，tooltip 显示剩余秒数（DB-F6）
- [ ] API Key 未配置时显示引导，不显示数字「—」
- [ ] loading 中 `aria-busy="true"`

### 验证命令

```bash
pnpm check-types
pnpm check
```

### 风险点

30s 倒计时需在组件卸载时清除 `setInterval`，避免 memory leak（`useEffect` return cleanup）。

---

## TASK-059：`<QuickNavGrid>` + `<OnboardingSteps>` 组件

- [ ] TASK-059
预估：30min
依赖：TASK-005（`settings.getBinanceApiStatus` 已实现）
涉及范围：`apps/web/src/features/dashboard/QuickNavGrid.tsx`，`apps/web/src/features/dashboard/OnboardingSteps.tsx`

### 目标

实现快速入口 2×2 网格和新用户 Onboarding 引导步骤组件。

### 输入文档

- `.wave/specs/dashboard/SPEC.md` 第 5 节（`<QuickNavGrid>` + `<OnboardingSteps>` 规格）

### 允许修改范围

- `apps/web/src/features/dashboard/QuickNavGrid.tsx`
- `apps/web/src/features/dashboard/OnboardingSteps.tsx`

### 禁止修改范围

- `<QuickNavGrid>` 仅做导航，不发起任何数据请求

### 实现说明

**`<QuickNavGrid>`**：
- 2×2 网格（`grid grid-cols-2 gap-4`），4 个 `<Link>` 卡片
- 固定高度 `h-24`，每卡含图标 + 标题 + 描述
- `aria-label` 描述跳转目标，例如 `aria-label="前往行情调研页"`
- 4 个入口：行情调研（`/market`）/ Alpha 项目（`/alpha`）/ 创建计划（`/trade-plans/new`）/ 查看复盘（`/orders`）

**`<OnboardingSteps>`**：
- Props: `{ isConfigured: boolean }`
- `isConfigured: true` → 不渲染（`null`）
- `isConfigured: false` → 显示 `<ol>` 有序列表，3 个步骤：
  1. 配置 Binance API Key（链接到 `/settings`）
  2. 同步 Binance 订单（步骤 1 未完成时灰色 + `aria-disabled="true"`）
  3. 查看资金曲线（步骤 2 未完成时灰色 + `aria-disabled="true"`）
- 步骤 1 完成（`isConfigured: true`）→ 整个 `<OnboardingSteps>` 不再渲染

### 验收标准

- [ ] 4 个入口跳转路由正确，`aria-label` 已设置
- [ ] `isConfigured: false` 显示 Onboarding；`isConfigured: true` 完全不渲染（DB-F5）
- [ ] 步骤 1 未完成时步骤 2/3 视觉上灰色 + `aria-disabled="true"`

### 验证命令

```bash
pnpm check-types
pnpm check
```

### 风险点

无。

---

## TASK-060：Dashboard 页面组装（4 并行 Query + 布局 + 路由注册）

- [ ] TASK-060
预估：1h
依赖：TASK-057, TASK-058, TASK-059，以及所有模块的 tRPC procedures（market/equity/order/riskAlert/settings）
涉及范围：`apps/web/src/routes/index.tsx`，TanStack Router 根路由配置

### 目标

组装完整的 Dashboard 首页，4 个并行 Query 同时发起，各卡片独立 Skeleton 加载，集成 `<RiskBanner>` 和 `<RiskAlertModal>`。

### 输入文档

- `.wave/specs/dashboard/SPEC.md` 第 5、7 节（完整页面结构和状态管理）

### 允许修改范围

- `apps/web/src/routes/index.tsx`
- TanStack Router 根路由配置（`/` 路由注册，`beforeLoad` 守卫）

### 禁止修改范围

- 不为 Dashboard 新增任何 tRPC procedure（完全复用现有接口）
- 不在 Dashboard 层实现任何数据计算
- `<RiskBanner>` 在 `hasHighRisk=false` 时必须不占位

### 实现说明

**4 个并行 Query**（同时发起，不等待任何一个）：
```typescript
const { data: marketOverview, isLoading: isLoadingMarket, error: marketError, refetch: refetchMarket } =
  trpc.market.getOverview.useQuery(undefined, { staleTime: 15 * 60_000 });

const { data: equityStats, isLoading: isLoadingEquity } =
  trpc.equity.getStats.useQuery({ period: '7d' }, { staleTime: 5 * 60_000 });

const { data: syncStatus, isLoading: isLoadingSync } =
  trpc.order.getSyncStatus.useQuery(undefined, { staleTime: 30_000 });

const { data: riskData } =
  trpc.riskAlert.getActive.useQuery(undefined, { staleTime: 30_000 });

const { data: apiStatus } =
  trpc.settings.getBinanceApiStatus.useQuery(undefined, { staleTime: Infinity });
```

**页面布局**：
```tsx
<>
  <RiskBanner
    hasHighRisk={riskData?.hasHighRisk ?? false}
    onViewDetail={openRiskModal}
  />
  <main className="container mx-auto px-4 py-6 space-y-6">
    <div className="grid grid-cols-2 gap-4">
      <MarketOverviewCard
        data={marketOverview}
        isLoading={isLoadingMarket}
        error={marketError}
        onRetry={refetchMarket}
      />
      <TradingStatusCard
        stats={equityStats}
        syncStatus={syncStatus}
        isApiConfigured={apiStatus?.isConfigured ?? false}
        isLoadingStats={isLoadingEquity}
        isLoadingSync={isLoadingSync}
        onSync={handleSync}
      />
    </div>
    <QuickNavGrid />
    <OnboardingSteps isConfigured={apiStatus?.isConfigured ?? false} />
  </main>
</>
```

**`handleSync`**：
- 调用 `order.sync` mutation
- 成功后 invalidate `['order', 'syncStatus']`、`['equity']`、`['riskAlert']`

**`<RiskAlertModal>`** 在 `App.tsx` 全局挂载（非 Dashboard 层），Dashboard 只负责触发 `openRiskModal`（通过 Context 或 Zustand 全局状态）。

### 验收标准

- [ ] Dashboard 展示市场概览卡片（AI 一句话总结 + 热门板块 Top 3）（F-004）
- [ ] Dashboard 展示交易状态（今日盈亏 + 本周盈亏 + 总订单数）（F-005）
- [ ] `riskAlert.getActive` 失败时横幅不显示，其他卡片正常渲染（静默失败）
- [ ] 快速入口 2×2 网格正确跳转（F-007）
- [ ] 4 个 Query 并行发起，各卡片独立 Skeleton，不相互阻塞（DB-F7）
- [ ] API Key 未配置时，交易状态卡片显示 Onboarding 引导（DB-F5）
- [ ] 同步按钮 30s 冷却后恢复可用（DB-F6）

### 验证命令

```bash
pnpm dev:web
pnpm dev:server
pnpm check-types
pnpm check
```

### 风险点

`<RiskAlertModal>` 的全局显示状态（`isRiskModalOpen`）需要在 `App.tsx` 层维护（Context 或 Zustand），Dashboard 的「查看详情」按钮通过 `openRiskModal()` 触发。如项目未引入 Zustand，可在 App.tsx 中用 React Context 实现简单的全局状态传递。
