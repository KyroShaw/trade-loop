# dashboard 开发规格文档

## 1. 输入文档

- `.wave/prd/INIT-PRD.md` F-004 ~ F-007, US-001 ~ US-005
- `.wave/specs/dashboard/MODULE.md`
- `.wave/specs/dashboard/DESIGN.md`
- `.wave/specs/dashboard/UI.md`
- `.wave/specs/dashboard/ARCH.md`

---

## 2. 功能拆解

| 功能 ID | 功能描述 | 对应需求 | 层次 |
|---|---|---|---|
| DB-F1 | 市场概览卡片（AI 一句话总结 + 热门板块 Top 3） | F-004 | 前端（消费 market.getOverview） |
| DB-F2 | 交易状态卡片（今日盈亏 + 本周盈亏 + 总订单数 + 同步状态） | F-005 | 前端（消费 equity.getStats + order.getSyncStatus） |
| DB-F3 | 风险横幅（条件渲染，`hasHighRisk=true` 时显示） | F-006 | 前端（消费 riskAlert.getActive） |
| DB-F4 | 快速入口（行情调研 / Alpha / 创建计划 / 查看复盘，2×2 网格） | F-007 | 前端（仅导航，无数据请求） |
| DB-F5 | 新用户 Onboarding 步骤（API Key 未配置时显示引导） | F-005 | 前端（消费 settings.getBinanceApiStatus） |
| DB-F6 | 同步按钮（调用 `order.sync`，30s 冷却） | F-005 | 前端（mutation） |
| DB-F7 | 各卡片独立 Skeleton 加载，不等待全部完成 | F-004 ~ F-007 | 前端 |

---

## 3. 模块边界

**此模块负责**：
- Dashboard 页面组件（`/`）的实现
- 并行发起 4 个 tRPC queries（不新增任何 tRPC procedure）
- Onboarding 步骤引导组件

**此模块不负责**：
- 任何数据计算或存储（完全聚合层，只展示）
- 风险 Modal 的实现（由 `risk-alert` 提供 `<RiskAlertModal>`，Dashboard 只触发显示）
- 新增任何 tRPC 接口（所有数据来自其他模块的现有接口）

---

## 4. 路由设计

| 路由 | 页面 | 访问规则 |
|---|---|---|
| `/` | Dashboard 首页 | 需登录（TanStack Router 全局守卫） |

---

## 5. 组件设计

### Dashboard 页面结构

```
<DashboardPage>
  <RiskBanner hasHighRisk={riskData?.hasHighRisk} onViewDetail={openRiskModal} />
  <div className="grid grid-cols-2 gap-4">
    <MarketOverviewCard data={marketOverview} isLoading={...} />
    <TradingStatusCard
      stats={equityStats}
      syncStatus={syncStatus}
      onSync={handleSync}
      isLoading={...}
    />
  </div>
  <QuickNavGrid />
  <OnboardingSteps
    isConfigured={apiStatus?.isConfigured}  // 仅在 API Key 未配置时显示
  />
```

### 关键组件规格

**`<MarketOverviewCard>`**
- 数据：`trpc.market.getOverview.useQuery()`
- loading：卡片内 Skeleton（2 行文字 + 3 行列表项）
- error：「市场数据暂时不可用 [重试]」，卡片保持高度
- success：
  - AI 一句话总结（`aiOneLiner`）
  - 热门板块 Top 3（`topSectors`）：板块名 + 热度图标（🔥升温 / ↓降温 / →持平）
  - 右下「查看完整行情 →」链接 → `/market`

**`<TradingStatusCard>`**
- 数据：`equity.getStats("7d")` + `order.getSyncStatus`
- loading：数字区域 Skeleton
- 未配置 API Key：「请先配置 Binance API Key → 设置页」
- 无数据（已配置但未同步）：「暂无交易数据 [同步订单]」
- success：
  - 今日盈亏（`<PnlDisplay>` 组件，绿/红 + `+/-` 符号）
  - 本周盈亏（同上）
  - 总订单数 + 本周订单数
  - 同步状态：「↻ 同步于 X 分钟前」或「从未同步」
  - `<SyncButton>` 组件

**`<SyncButton>`**
- 默认：`variant="outline"` + `RefreshCw` 图标
- 点击 → 调用 `order.sync` mutation
- loading：spinner 替换图标，禁用，`aria-busy="true"`
- 成功：Toast「同步完成，新增 X 笔订单」+ 30s 冷却
- 冷却中：禁用 + `title="X 秒后可再次同步"`（tooltip）
- 失败：Toast 错误提示，重置为可用状态

**`<QuickNavGrid>`**
- 2×2 网格，4 个导航卡片：行情调研 → `/market`，Alpha 项目 → `/alpha`，创建计划 → `/trade-plans/new`，查看复盘 → `/orders`
- 每个卡片：图标 + 标题 + 描述
- `aria-label="前往行情调研页"` 等（可访问性）
- 固定高度 `h-24`

**`<OnboardingSteps>`**
- 仅当 `settings.getBinanceApiStatus` 返回 `isConfigured: false` 时渲染
- `<ol>` 有序列表：步骤 1（配置 API Key）+ 步骤 2（同步订单，步骤 1 完成前禁用）+ 步骤 3（查看曲线，步骤 2 完成前禁用）
- 步骤 1 完成（API Key 配置成功）→ 步骤 2 解锁（视觉上从灰色变为可点击）

**`<RiskBanner>`（由 risk-alert 模块提供，Dashboard 导入）**
- `hasHighRisk: false` → 不渲染（`null`，不占位）
- `hasHighRisk: true` → 全宽红色横幅，`role="alert"` + `aria-live="polite"`
- 点击 → 触发 risk-alert 模块的全局 Modal

---

## 6. 界面与原型约束

- 桌面端两列布局：`grid grid-cols-2 gap-4`（市场概览左 + 交易状态右）
- 快速入口：`grid grid-cols-2 gap-4`，卡片高度固定 `h-24`
- 各卡片独立 Skeleton，不等待全部数据就绪才渲染
- 风险横幅不占位（`hasHighRisk: false` 时 `display: none` 或 `null`）
- Onboarding 步骤在正式 Dashboard 下方，API Key 配置后整个区域消失

---

## 7. 状态管理

| 状态 | 位置 | Query Key | staleTime | 说明 |
|---|---|---|---|---|
| 市场概览 | TanStack Query | `['market', 'overview']` | 15min | 复用 market-research 缓存 |
| 今日/本周盈亏 | TanStack Query | `['equity', 'stats', '7d']` | 5min | — |
| 同步状态 | TanStack Query | `['order', 'syncStatus']` | 30s | 同步后 invalidate |
| 活跃风险 | TanStack Query | `['riskAlert', 'active']` | 30s | 驱动横幅显示 |
| API Key 状态 | TanStack Query | `['settings', 'binanceApiStatus']` | `Infinity` | 驱动 Onboarding 显示 |
| 同步冷却计时 | `useState` + `useEffect` | — | — | 同步成功后启动 30s 倒计时 |

**并行查询**：4 个查询同时发起，不等待任何一个完成。

```typescript
// Dashboard 页面并行发起
const { data: marketOverview } = trpc.market.getOverview.useQuery(...);
const { data: equityStats } = trpc.equity.getStats.useQuery({ period: '7d' }, ...);
const { data: syncStatus } = trpc.order.getSyncStatus.useQuery(...);
const { data: riskData } = trpc.riskAlert.getActive.useQuery(...);
```

---

## 8. API 使用方式

Dashboard 不新增任何 tRPC procedure，完全复用其他模块的现有接口：

| 接口 | 模块 | 用途 |
|---|---|---|
| `market.getOverview` | market-research | 市场概览卡片数据 |
| `equity.getStats({ period: '7d' })` | equity-curve | 今日/本周盈亏统计 |
| `order.getSyncStatus` | order-review | 上次同步时间 + 总订单数 |
| `riskAlert.getActive` | risk-alert | `hasHighRisk` 横幅判断 |
| `settings.getBinanceApiStatus` | auth-config | Onboarding 状态判断 |
| `order.sync` (mutation) | order-review | 同步按钮触发 |

---

## 9. 数据模型使用方式

此模块**无独立数据模型**，所有数据由其他模块的 tRPC 接口提供。

---

## 10. Error / Loading / Empty 状态

| 场景 | 处理方式 |
|---|---|
| `market.getOverview` 加载中 | `<MarketOverviewCard>` 内部 Skeleton |
| `market.getOverview` 失败 | 卡片显示「市场数据暂时不可用 [重试]」，保持卡片高度 |
| `equity.getStats` 加载中 | `<TradingStatusCard>` 数字区域 Skeleton |
| `equity.getStats` 失败 | 数字区域显示「—」，卡片不崩溃 |
| `riskAlert.getActive` 失败 | 静默失败，横幅不显示（不阻塞其他卡片）|
| API Key 未配置 | 交易状态卡片显示引导 + `<OnboardingSteps>` |
| 同步按钮 loading | 按钮 spinner + 冷却倒计时（同步完成后 30s） |
| 同步成功 | Toast「同步完成，新增 X 笔」+ invalidate sync/equity/risk cache |

---

## 11. 安全与权限约束

- Dashboard 路由需要 session（全局路由守卫，与其他受保护路由共享同一逻辑）
- Dashboard 不直接读取或展示任何敏感数据（Binance API Key 等）

---

## 12. 性能约束

- Dashboard 4 个并行查询，多数命中 TanStack Query 缓存（各模块设置的 staleTime）
- 首次加载（缓存冷启动）：4 个并行请求，各自独立 Skeleton，不等待最慢的请求
- 市场概览（staleTime 15min）通常命中缓存，用户感知加载时间 < 100ms
- 风险横幅（staleTime 30s）每次进入 Dashboard 会触发 refetch

---

## 13. 测试策略

| 测试类型 | 测试点 |
|---|---|
| 单元测试 | `<RiskBanner>`：`hasHighRisk=false` 时返回 `null` |
| 单元测试 | `<RiskBanner>`：`hasHighRisk=true` 时渲染并有 `role="alert"` |
| 单元测试 | `<SyncButton>` 冷却：同步成功后 30s 内按钮禁用 |
| 单元测试 | `<OnboardingSteps>`：`isConfigured=false` 时渲染；`isConfigured=true` 时不渲染 |
| 集成测试 | 4 个 query 并行发起，任意一个失败不影响其他卡片正常渲染 |
| 集成测试 | `market.getOverview` 数据到达后，`<MarketOverviewCard>` 正确展示 aiOneLiner 和 Top 3 板块 |

---

## 14. 禁止修改范围

- 不为 Dashboard 新增任何 tRPC procedure
- 不在 Dashboard 层实现任何数据计算逻辑（只展示）
- 不引入 `@trade-loop/db` 到 `apps/web`（前端不直接访问数据库）
- `<RiskBanner>` 不允许在 `hasHighRisk=false` 时占位（必须完全不渲染）

---

## 15. 验收标准

- [ ] Dashboard 展示市场概览卡片（AI 一句话总结 + 热门板块 Top 3）（F-004）
- [ ] Dashboard 展示交易状态（今日盈亏 + 本周盈亏 + 总订单数）（F-005）
- [ ] 有未确认高风险时，Dashboard 顶部显示红色横幅；无风险时横幅完全不渲染（F-006）
- [ ] 快速入口 2×2 网格正确跳转对应页面（F-007）
- [ ] API Key 未配置时，交易状态卡片显示 Onboarding 引导（不显示「—」数字）
- [ ] 同步按钮点击后 30s 冷却，冷却中提示「X 秒后可再次同步」
- [ ] 各卡片独立 Skeleton 加载，不相互阻塞
- [ ] `riskAlert.getActive` 失败时横幅静默不显示，其他卡片正常渲染
