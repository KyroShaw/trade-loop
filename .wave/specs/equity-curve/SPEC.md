# equity-curve 开发规格文档

## 1. 输入文档

- `.wave/prd/INIT-PRD.md` F-029 ~ F-033, AC-012 ~ AC-013, US-008
- `.wave/specs/equity-curve/MODULE.md`
- `.wave/specs/equity-curve/DESIGN.md`
- `.wave/specs/equity-curve/UI.md`
- `.wave/specs/equity-curve/ARCH.md`

---

## 2. 功能拆解

| 功能 ID | 功能描述 | 对应需求 | 层次 |
|---|---|---|---|
| EC-F1 | 资金曲线图（Recharts LineChart，累计盈亏曲线，含 Tooltip） | F-029, AC-012 | 后端 + 前端 |
| EC-F2 | 时间周期筛选（7d/30d/90d/all，URL param 驱动） | F-032, AC-013 | 后端 + 前端 |
| EC-F3 | 核心统计指标（总收益/收益率/最大回撤/胜率/盈亏比/连续亏损次数） | F-030, AC-012 | 后端 + 前端 |
| EC-F4 | 连续盈亏识别（高亮图表上的连续亏损区间） | F-031 | 后端 + 前端 |
| EC-F5 | AI 阶段性总结（手动触发，非流式，30s 超时） | F-033 | 后端 + 前端 |
| EC-F6 | 服务端统计计算（最大回撤/胜率/盈亏比/连续盈亏）：不在前端计算 | F-030 | 后端 |
| EC-F7 | 无数据时引导用户同步订单 | F-029 | 前端 |
| EC-F8 | 免责声明（AI 总结区域）| F-033, AC-017 | 前端 |

---

## 3. 模块边界

**此模块负责**：
- `equity.*` tRPC procedures 定义和实现
- 所有统计计算（最大回撤、胜率、盈亏比、连续盈亏）在服务端执行
- AI 总结生成（服务端，按需触发）
- 资金曲线页 + Recharts 图表封装
- 服务端结果缓存（key: `equity:curveData:{userId}:{period}`，TTL 5min）

**此模块不负责**：
- `orders` 表的定义（由 `order-review` 定义，此模块只读）
- 连续盈亏风险提醒弹窗（由 `risk-alert` 处理）
- 订单数据同步（由 `order-review` 处理）

**数据依赖**：直接查询 `orders` 表（DB 层），不通过 `order-review` 的 tRPC 接口（服务端内部直接访问 DB）。

---

## 4. 路由设计

| 路由 | 页面 | 访问规则 |
|---|---|---|
| `/equity` | 资金曲线页 | 需登录 |

**URL 状态**：时间周期保存在 URL search param `?period=30d`，刷新后保留。

---

## 5. 组件设计

### 资金曲线页组件树

```
<EquityPage>
  <PageHeader title="资金曲线" />
  <PeriodSelector
    value={urlPeriod}           // "7d" | "30d" | "90d" | "all"
    onChange={updateUrlPeriod}
  />
  <EquityCurveChart
    dataPoints={...}
    consecutiveStreaks={...}    // 连续亏损区间高亮
    isLoading={...}
  />
  <StatGrid stats={stats} />
  <AiSummaryPanel
    period={period}
    onGenerate={handleGenerateAiSummary}
    status={aiStatus}
    summary={aiSummary}
  />
  <DisclaimerBanner />
```

### 关键组件规格

**`<PeriodSelector>`**
- 4 个按钮：「本周」「本月」「本年」「全部」（对应 `7d | 30d | 90d | all`）
- 当前选中 `variant="default"`，其余 `variant="outline"`
- 切换后更新 URL，触发 Query refetch

**`<EquityCurveChart>`**
- 使用 Recharts `LineChart`
- X 轴：`date`（`YYYY-MM-DD`），Y 轴：`cumulativePnl`（USDT）
- 折线颜色：正值段 `stroke="#22c55e"`（green-500），负值段 `stroke="#ef4444"`（red-500）
- 连续亏损高亮：`<ReferenceArea>` 标注 `startDate` ~ `endDate`，`fill="#fef2f2"` 淡红色
- `<Tooltip>` 内容：`"BTC 订单 · +$235 · 2026-06-12"`
- loading 时：同等高度 Skeleton 占位（`h-56`）
- 无数据时（空 period）：灰色区域 + 「该时间段内暂无交易」

**`<StatGrid>`**
- 2×3 网格，6 张 `<StatCard>`
- 展示：总收益、收益率、最大回撤、胜率、盈亏比、连续亏损次数
- 颜色规则：
  - 总收益/收益率：正数 `text-green-600`，负数 `text-red-600`
  - 最大回撤：始终 `text-red-600`
  - 连续亏损 ≥ 阈值（来自用户设置）：卡片橙色边框 `border-orange-400 bg-orange-50`
  - 胜率 < 40%：卡片橙色边框警告
- 使用语义化 `<dl><dt>...</dt><dd>...</dd></dl>`

**`<AiSummaryPanel>`**
- `idle`（无总结）：引导文字 + 「生成 AI 总结」按钮 + 免责声明小字
- `loading`：按钮 loading + 文字「AI 正在分析...」（约 5-10s）
- `done`：文本内容 + 「生成于 HH:mm」小字 + 「重新生成」次要按钮
- `error`/`timeout`：橙色提示 + 「重试」按钮

---

## 6. 界面与原型约束

- 统计卡片：桌面端 `grid-cols-3`，2 行共 6 卡
- 资金曲线图高度固定 `h-56`（224px），宽度 100%
- `<PeriodSelector>` 单行水平排列，紧凑间距
- AI 总结非流式，等待完整返回后展示（不用打字机效果）
- AI 总结区域需展示免责声明（AC-017）

---

## 7. 状态管理

| 状态 | 位置 | Query Key | staleTime | 说明 |
|---|---|---|---|---|
| 当前时间周期 | URL search param `?period=30d` | — | — | 切换后触发 refetch |
| 曲线数据 + 统计 | TanStack Query | `['equity', 'curve', period]` | 5min | 包含 dataPoints + stats + streaks |
| AI 总结 | TanStack Query | `['equity', 'aiSummary', period]` | 1h | 按需触发，staleTime 1h |
| AI 总结加载状态 | TanStack Query `isFetching` | — | — | 驱动按钮 loading 显示 |

**同步完成后缓存失效**：`order.sync` 成功后，前端 invalidate `['equity', 'curve']` 相关 key；服务端端也主动清除 `equity:curveData:{userId}:*` 缓存。

---

## 8. API 使用方式

### 后端实现

**`equity.getCurveData`**（主接口，一次请求返回图表数据+统计）
- 检查缓存 `"equity:curveData:{userId}:{period}"`（TTL 5min）
- 缓存未命中 → 查询 `orders` 表 → 计算所有统计值 → 缓存 → 返回
- 返回：`{ dataPoints, stats, consecutiveStreaks, cachedAt }`

**`equity.generateAiSummary`**
- 从数据库（或缓存）获取当前 period 的 `EquityStats`
- 构建 AI 总结 Prompt（ARCH.md 第 7 节）
- 调用 AI API，等待完整响应（非流式）
- 服务端内存缓存结果 1h（key: `"equity:aiSummary:{userId}:{period}"`）
- 30s 超时返回错误

### 服务端统计计算（不在前端执行）

文件：`apps/server/src/features/equity/calculations.ts`

```
calculateMaxDrawdown(dataPoints): number
calculateConsecutiveStreaks(orders): ConsecutiveStreak[]
calculateWinRate(orders): number
calculateProfitFactor(orders): number
calculateAvgHoldingHours(orders): number
calculateTradeFrequency(orders, period): number
```

---

## 9. 数据模型使用方式

**此模块无独立表**，直接查询 `orders` 表（由 `order-review` 定义）。

| 查询操作 | 场景 |
|---|---|
| `SELECT * FROM orders WHERE user_id = ? AND exit_at >= ?` | 按 period 过滤订单 |
| `GROUP BY DATE(exit_at)` + `SUM(pnl)` | 计算每日盈亏 |
| 按 `exit_at ASC` 排序后遍历 | 计算最大回撤和连续盈亏 |

**AI 总结不持久化**（MVP）：服务端内存缓存 1h，重启后失效，用户重新触发即可。

---

## 10. Error / Loading / Empty 状态

| 场景 | 处理方式 |
|---|---|
| 曲线数据加载中 | 图表区域 Skeleton（`h-56`）+ 统计卡 Skeleton |
| 无订单数据（orders 表为空）| 「暂无交易数据，请先同步 Binance 订单 [前往订单页]」|
| 某 period 内无订单 | 图表空态「该时间段内暂无交易」，统计卡显示「—」或 0 |
| AI 总结生成中 | 按钮 loading + 禁用，文字「AI 正在分析...」 |
| AI 总结超时（30s）| 橙色提示「AI 总结生成超时，请稍后重试」+ 「重试」按钮 |
| 统计计算异常（除以零）| 服务端安全处理，返回 0 或 null，前端显示「—」 |

---

## 11. 安全与权限约束

- 所有 `equity.*` procedures 需要 session 认证
- 数据查询过滤 `user_id = session.user.id`
- AI API Key 仅在服务端环境变量，不下发前端

---

## 12. 性能约束

- 统计计算在服务端完成，结果缓存 5min，减少重复计算
- 前端 `getCurveData` 一次请求返回曲线数据 + 统计（不拆成多个请求）
- Recharts 图表数据量：90d 内最多 90 个数据点，无性能问题
- AI 总结调用上限 30 秒

---

## 13. 测试策略

| 测试类型 | 测试点 |
|---|---|
| 单元测试 | `calculateMaxDrawdown`：给定单调下跌序列，返回正确回撤值 |
| 单元测试 | `calculateMaxDrawdown`：空数组返回 0 |
| 单元测试 | `calculateConsecutiveStreaks`：交替盈亏序列，不产生 streak |
| 单元测试 | `calculateWinRate`：5 赢 5 输 → 50% |
| 单元测试 | `calculateProfitFactor`：总盈利 100 / 总亏损 50 → 2.0 |
| 集成测试 | 资金曲线页基于已同步订单绘制累计盈亏曲线，展示胜率/盈亏比/最大回撤（AC-012） |
| 集成测试 | 切换时间周期图表和指标同步更新（AC-013） |

---

## 14. 禁止修改范围

- 不在前端执行统计计算（胜率/最大回撤/盈亏比均在服务端计算）
- 不为此模块创建独立数据表（直接读 `orders` 表）
- 不在 `equity.*` 接口中修改 `orders` 表数据
- AI 总结不自动触发，必须由用户主动点击「生成 AI 总结」

---

## 15. 验收标准

- [ ] 资金曲线页基于已同步订单绘制累计盈亏曲线，展示胜率、盈亏比、最大回撤（AC-012）
- [ ] 切换时间周期（7d/30d/90d/全部），图表和指标同步更新（AC-013）
- [ ] 时间周期筛选保存在 URL，刷新后保留
- [ ] 连续亏损区间在图表上用淡红色背景高亮标注
- [ ] 连续亏损次数 ≥ 用户设置阈值时，对应统计卡显示橙色边框
- [ ] AI 总结手动触发，在 30s 内完整返回（含优势、问题、改进建议）
- [ ] AI 总结区域展示免责声明（AC-017）
- [ ] 无订单数据时页面显示引导，链接到订单页
