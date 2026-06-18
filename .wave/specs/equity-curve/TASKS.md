# equity-curve 任务清单

> 来源：`.wave/specs/equity-curve/SPEC.md`
> 交付顺序：第四批（依赖 auth-config + order-review 的 `orders` 表已存在）

## 任务概览

- [x] TASK-043：`equity.*` tRPC 类型定义
- [x] TASK-044：服务端统计计算函数（maxDrawdown / winRate / profitFactor / streaks）
- [x] TASK-045：`equity.getCurveData` + `equity.getStats` 完整实现
- [x] TASK-046：`equity.generateAiSummary` 实现
- [x] TASK-047：`<EquityCurveChart>` Recharts 封装
- [x] TASK-048：`<StatGrid>` + `<StatCard>` + `<PeriodSelector>` 组件
- [x] TASK-049：`<AiSummaryPanel>` + 资金曲线页组装

---

## TASK-043：`equity.*` tRPC 类型定义

- [x] TASK-043
预估：30min
依赖：TASK-034（`orders` 表已定义，类型可引用）
涉及范围：`packages/api/src/` 下 equity router 类型文件

### 目标

在 `@trade-loop/api` 中声明所有 `equity.*` procedure 的输入/输出类型。

### 输入文档

- `.wave/specs/equity-curve/SPEC.md` 第 8 节（API 使用方式）
- `.wave/specs/equity-curve/ARCH.md` 第 4 节（API 契约）

### 允许修改范围

- `packages/api/src/` 下 equity router 类型定义文件（新建）

### 禁止修改范围

- 不在 `@trade-loop/api` 中实现业务逻辑

### 实现说明

Procedure 清单：
- `equity.getCurveData` — Query，input: `{ period: '7d' | '30d' | '90d' | 'all' }`，返回 `{ dataPoints, stats, consecutiveStreaks, cachedAt }`
- `equity.getStats` — Query，input: `{ period }`, 返回 `EquityStats`（供 Dashboard 使用的精简接口）
- `equity.generateAiSummary` — Query（or Mutation），input: `{ period }`, 返回 `{ summary: string, generatedAt: string }`

导出类型：
- `EquityDataPoint`: `{ date: string, cumulativePnl: number, ordersOnDate: OrderSummary[] }`
- `EquityStats`: `{ totalPnl, winRate, maxDrawdown, profitFactor, consecutiveLossCount, tradeFrequency }`
- `ConsecutiveStreak`: `{ startDate: string, endDate: string, type: 'loss' | 'win', count: number }`

### 验收标准

- [ ] 3 个 procedure 全部声明
- [ ] `EquityDataPoint` 含 Tooltip 需要的 `ordersOnDate`（订单摘要列表）
- [ ] `pnpm check-types` 通过

### 验证命令

```bash
pnpm check-types
```

### 风险点

无。

---

## TASK-044：服务端统计计算函数（maxDrawdown / winRate / profitFactor / streaks）

- [x] TASK-044
预估：1h
依赖：TASK-043
涉及范围：`apps/server/src/features/equity/calculations.ts`

### 目标

实现 6 个统计计算纯函数，所有计算在服务端完成，不得在前端执行。

### 输入文档

- `.wave/specs/equity-curve/SPEC.md` 第 8 节（服务端统计计算）
- `.wave/specs/equity-curve/ARCH.md` 第 5 节（计算逻辑）

### 允许修改范围

- 新建 `apps/server/src/features/equity/calculations.ts`

### 禁止修改范围

- 不在前端执行这些计算
- 不修改 `orders` 表数据（只读）

### 实现说明

```typescript
// 最大回撤
function calculateMaxDrawdown(dataPoints: EquityDataPoint[]): number
// 从累计盈亏序列找峰值和谷值，maxDrawdown = (peak - trough) / peak * 100

// 连续盈亏
function calculateConsecutiveStreaks(orders: Order[]): ConsecutiveStreak[]
// 按 exit_at ASC 遍历 pnl，识别连续盈利/亏损序列，记录 startDate/endDate/count

// 胜率
function calculateWinRate(orders: Order[]): number
// 盈利订单数 / 总订单数 * 100

// 盈亏比
function calculateProfitFactor(orders: Order[]): number
// SUM(pnl WHERE pnl > 0) / ABS(SUM(pnl WHERE pnl < 0))
// 总亏损为 0 时返回 Infinity（前端显示「∞」或「—」）

// 平均持仓时长
function calculateAvgHoldingHours(orders: Order[]): number
// AVG(holding_duration_ms) / 3600000

// 交易频率
function calculateTradeFrequency(orders: Order[], periodDays: number): number
// 总订单数 / periodDays
```

边界情况：空数组返回 0（或 null），除以零安全处理。

### 验收标准

- [ ] `calculateMaxDrawdown`：给定 [10, -5, 8, -12] 累计值序列，返回正确最大回撤
- [ ] `calculateMaxDrawdown`：空数组返回 0
- [ ] `calculateConsecutiveStreaks`：交替盈亏序列，不产生 streak（每次长度 1 不算 streak）
- [ ] `calculateWinRate`：5 赢 5 输 → 50.0
- [ ] `calculateProfitFactor`：总盈利 100 / 总亏损 50 → 2.0

### 验证命令

```bash
pnpm check-types
pnpm check
```

### 风险点

最大回撤计算需使用「峰值到谷值」（peak-to-trough）算法（不是每日跌幅），需遍历累计盈亏序列动态维护最高点。

---

## TASK-045：`equity.getCurveData` + `equity.getStats` 完整实现

- [x] TASK-045
预估：1h
依赖：TASK-044，TASK-010（`MemoryCache` 已实现）
涉及范围：`apps/server/src/` 下 equity router 实现文件

### 目标

实现 `equity.getCurveData` 和 `equity.getStats` 两个 procedure，含服务端缓存（TTL 5min）。

### 输入文档

- `.wave/specs/equity-curve/SPEC.md` 第 8 节（`equity.getCurveData` 步骤）
- `.wave/specs/equity-curve/ARCH.md` 第 6 节（缓存策略）

### 允许修改范围

- `apps/server/src/` 下 equity router 实现（新建）

### 禁止修改范围

- 不为此模块创建独立数据表（直接读 `orders` 表）
- 不在前端执行统计计算

### 实现说明

**`equity.getCurveData`** 流程：
1. 检查 `cache.get("equity:curveData:{userId}:{period}")`
2. 缓存未命中 →
   - 查询 `orders WHERE user_id = ? AND exit_at >= <period_start> ORDER BY exit_at ASC`
   - 按日期聚合 `GROUP BY DATE(exit_at)`，计算每日累计 pnl
   - 调用 `calculateMaxDrawdown`、`calculateConsecutiveStreaks`、`calculateWinRate`、`calculateProfitFactor`
3. 组装返回值，写入缓存（TTL 5min）
4. 返回 `{ dataPoints, stats, consecutiveStreaks, cachedAt }`

`period` 到 `startDate` 映射：
- `'7d'` → `now - 7days`
- `'30d'` → `now - 30days`
- `'90d'` → `now - 90days`
- `'all'` → `1970-01-01`（全量）

**`equity.getStats`**：复用 `getCurveData` 中的计算结果（调用同样逻辑但只返回 `stats` 部分）；也可复用缓存。

### 验收标准

- [ ] 返回 `{ dataPoints, stats, consecutiveStreaks, cachedAt }`（一次请求包含所有数据）
- [ ] 切换 period 返回正确时间段数据（AC-013）
- [ ] 缓存命中时 `cachedAt` 不变
- [ ] 空 period（无订单）时 `dataPoints: []`，`stats` 各项为 0 或 null

### 验证命令

```bash
pnpm dev:server
pnpm check-types
```

### 风险点

`orders` 表尚未有真实数据时，需确认空数组情况下计算函数安全返回（TASK-044 已保证）。

---

## TASK-046：`equity.generateAiSummary` 实现

- [x] TASK-046
预估：30min
依赖：TASK-045（需要 `EquityStats` 数据），TASK-010（`MemoryCache`）
涉及范围：`apps/server/src/` 下 equity router 实现（扩展）

### 目标

实现 `equity.generateAiSummary` procedure：非流式 AI 调用，30s 超时，结果内存缓存 1h。

### 输入文档

- `.wave/specs/equity-curve/SPEC.md` 第 8 节（`equity.generateAiSummary`）
- `.wave/specs/equity-curve/ARCH.md` 第 7 节（AI 总结 Prompt 结构）

### 允许修改范围

- `apps/server/src/` 下 equity router 实现（扩展 `generateAiSummary` procedure）

### 禁止修改范围

- AI 总结不自动触发，必须由用户主动调用此接口
- AI 总结不持久化到 DB（只存内存缓存）

### 实现说明

流程：
1. 检查 `cache.get("equity:aiSummary:{userId}:{period}")` （TTL 1h）
2. 缓存未命中 → 调用 `equity.getCurveData` 获取 `stats`
3. 构建 Prompt（包含 period、stats 数据、分析要求）
4. 调用 `aiClient.generate(prompt, { timeout: 30_000 })`
5. 超时 → throw TRPCError（`{ code: 'TIMEOUT' }`）
6. 成功 → 写入缓存 1h → 返回 `{ summary, generatedAt }`

### 验收标准

- [ ] 超时 30s 后返回错误，不 hang 住
- [ ] 缓存 1h 内重复调用不重新请求 AI
- [ ] AI 失败（网络错误）→ 返回 TRPCError，前端显示「重试」

### 验证命令

```bash
pnpm dev:server
pnpm check-types
```

### 风险点

`aiClient.generate` 需支持 AbortController 超时（参考 TASK-039 中的实现）。

---

## TASK-047：`<EquityCurveChart>` Recharts 封装

- [x] TASK-047
预估：1h
依赖：TASK-045
涉及范围：`apps/web/src/features/equity/EquityCurveChart.tsx`

### 目标

用 Recharts 封装资金曲线图组件，含颜色区分、连续亏损区间高亮（`<ReferenceArea>`）和 Tooltip。

### 输入文档

- `.wave/specs/equity-curve/UI.md`（图表布局和颜色规则）
- `.wave/specs/equity-curve/SPEC.md` 第 5 节（`<EquityCurveChart>` 规格）

### 允许修改范围

- `apps/web/src/features/equity/EquityCurveChart.tsx`

### 禁止修改范围

- 不在此组件中执行任何统计计算

### 实现说明

Props: `{ dataPoints: EquityDataPoint[], consecutiveStreaks: ConsecutiveStreak[], isLoading: boolean }`

**Recharts 结构**：
```tsx
<ResponsiveContainer width="100%" height={224}>
  <LineChart data={dataPoints}>
    <CartesianGrid strokeDasharray="3 3" />
    <XAxis dataKey="date" />
    <YAxis />
    <Tooltip content={<CustomTooltip />} />
    {/* 连续亏损区间高亮 */}
    {consecutiveStreaks
      .filter(s => s.type === 'loss')
      .map(s => (
        <ReferenceArea
          key={s.startDate}
          x1={s.startDate}
          x2={s.endDate}
          fill="#fef2f2"
          fillOpacity={0.8}
        />
      ))}
    <Line
      type="monotone"
      dataKey="cumulativePnl"
      stroke="#22c55e"  // 正值段绿色（注：Recharts 折线不支持分段颜色，可接受单色+高亮区间方案）
      dot={false}
      strokeWidth={2}
    />
  </LineChart>
</ResponsiveContainer>
```

**`<CustomTooltip>`**：显示 `orders` 对应的 symbol + pnl + date（若当天有多笔订单，只显示汇总）

**loading 状态**：`<Skeleton className="h-56 w-full" />`

**空数据状态**：`<div className="h-56 flex items-center justify-center text-muted-foreground">该时间段内暂无交易</div>`

### 验收标准

- [ ] 连续亏损区间有淡红色 `<ReferenceArea>` 高亮
- [ ] Tooltip 显示当日订单 symbol + pnl
- [ ] loading 时 Skeleton 与图表同高（`h-56`）
- [ ] 空数据时显示提示文字，不 crash

### 验证命令

```bash
pnpm check-types
pnpm dev:web
pnpm dev:server
```

### 风险点

Recharts `LineChart` 本身不原生支持分段折线颜色（正值绿、负值红）。MVP 阶段使用单色折线（绿色）+ 连续亏损区间高亮背景来传达信息，满足 SPEC 要求即可。

---

## TASK-048：`<StatGrid>` + `<StatCard>` + `<PeriodSelector>` 组件

- [x] TASK-048
预估：30min
依赖：TASK-043
涉及范围：`apps/web/src/features/equity/` 下组件文件

### 目标

实现统计指标网格、单个指标卡片和时间周期选择器。

### 输入文档

- `.wave/specs/equity-curve/UI.md`（统计卡片布局和颜色规则）
- `.wave/specs/equity-curve/SPEC.md` 第 5 节

### 允许修改范围

- `apps/web/src/features/equity/StatGrid.tsx`
- `apps/web/src/features/equity/StatCard.tsx`
- `apps/web/src/features/equity/PeriodSelector.tsx`

### 禁止修改范围

- 不在此组件中发起网络请求

### 实现说明

**`<PeriodSelector>`**：
- Props: `{ value: '7d' | '30d' | '90d' | 'all', onChange: (period: string) => void }`
- 4 个按钮，当前选中 `variant="default"`，其余 `variant="outline"`
- `role="radiogroup"` + 各按钮 `role="radio" aria-checked`

**`<StatCard>`**：
- Props: `{ label: string, value: string | number | null, colorClass?: string, hasWarning?: boolean }`
- 语义化 `<dl><dt>{label}</dt><dd>{value ?? '—'}</dd></dl>`
- `hasWarning: true` → 卡片橙色边框 `border-orange-400 bg-orange-50`

**`<StatGrid>`**：
- Props: `{ stats: EquityStats | undefined, thresholds: UserRiskThresholds }`
- 2×3 网格 `grid grid-cols-3 gap-4`
- 6 张卡片：总收益（正/负色）、收益率（正/负色）、最大回撤（始终红色）、胜率（< 40% → 橙色警告）、盈亏比、连续亏损次数（≥ 阈值 → 橙色警告）
- loading 时每张卡片显示 Skeleton

### 验收标准

- [ ] 连续亏损 ≥ 阈值时对应卡片橙色边框
- [ ] 胜率 < 40% 时卡片橙色边框警告
- [ ] `null` 值显示「—」
- [ ] `<PeriodSelector>` `aria-checked` 正确

### 验证命令

```bash
pnpm check-types
pnpm check
```

### 风险点

`thresholds` 来自 `settings.getRiskThresholds`（auth-config 模块），需确认该 procedure 已存在并返回 `consecutiveLossThreshold` 字段。

---

## TASK-049：`<AiSummaryPanel>` + 资金曲线页组装

- [x] TASK-049
预估：30min
依赖：TASK-046, TASK-047, TASK-048
涉及范围：`apps/web/src/routes/equity.tsx`，`apps/web/src/features/equity/AiSummaryPanel.tsx`

### 目标

实现 AI 总结面板组件，并将所有组件组装成完整的 `/equity` 路由页面。

### 输入文档

- `.wave/specs/equity-curve/UI.md`（完整页面布局）
- `.wave/specs/equity-curve/SPEC.md` 第 5、7 节

### 允许修改范围

- `apps/web/src/routes/equity.tsx`
- `apps/web/src/features/equity/AiSummaryPanel.tsx`
- TanStack Router 路由配置（注册 `/equity` 路由）

### 禁止修改范围

- AI 总结不自动触发，必须用户点击「生成 AI 总结」

### 实现说明

**`<AiSummaryPanel>`**：
- Props: `{ period: string }`
- 内部使用 `equity.generateAiSummary` Query（`enabled: false`，手动 refetch）
- `idle`：引导文字 + 「生成 AI 总结」按钮 + 免责声明小字
- `loading/fetching`：按钮 loading 禁用 + 「AI 正在分析...」
- `done`：总结文本 + 「生成于 HH:mm」+ 「重新生成」按钮（触发 refetch）
- `error`：橙色提示 + 「重试」按钮

**页面组装**：
- URL param `?period=30d` 驱动 `<PeriodSelector>` 和 Query key
- 单个 `trpc.equity.getCurveData.useQuery({ period })` 返回所有数据（不拆分多个请求）
- `<StatGrid>` 的 `thresholds` 从 `settings.getRiskThresholds.useQuery()` 获取

### 验收标准

- [ ] 时间周期切换后图表和统计数据同步更新（AC-013）
- [ ] URL `?period=30d` 刷新后保留
- [ ] AI 总结手动触发，30s 内完整返回
- [ ] AI 总结区域展示免责声明（AC-017）
- [ ] 无订单数据时显示「请先同步 Binance 订单」引导（EC-F7）

### 验证命令

```bash
pnpm dev:web
pnpm dev:server
pnpm check-types
pnpm check
```

### 风险点

`enabled: false` 的 Query 手动 refetch 后，需正确更新 Query Key 缓存（按 period 区分），避免不同 period 的 AI 总结互相覆盖。
