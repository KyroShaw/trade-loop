# trade-plan 开发规格文档

## 1. 输入文档

- `.wave/prd/INIT-PRD.md` F-018 ~ F-022, AC-006 ~ AC-008, US-004 ~ US-005
- `.wave/specs/trade-plan/MODULE.md`
- `.wave/specs/trade-plan/DESIGN.md`
- `.wave/specs/trade-plan/UI.md`
- `.wave/specs/trade-plan/ARCH.md`

---

## 2. 功能拆解

| 功能 ID | 功能描述 | 对应需求 | 层次 |
|---|---|---|---|
| TP-F1 | 创建交易计划（必填：币种/方向/开仓理由；选填：价格参数/仓位/备注） | F-018, AC-006 | 后端 + 前端 |
| TP-F2 | 止损缺失警告（未填止损时展示黄色警告，不阻断提交） | F-019, AC-007 | 前端 |
| TP-F3 | 风险计算（入场价+止损价+仓位 → 最大亏损金额+占比，前端实时计算） | F-020, AC-008 | 前端 |
| TP-F4 | 计划列表（按状态筛选：进行中/已完成/已取消，Tab 切换） | F-021 | 后端 + 前端 |
| TP-F5 | 计划详情查看（只读） | F-021 | 后端 + 前端 |
| TP-F6 | 计划状态操作（标记为已完成/取消，需二次确认） | F-021 | 后端 + 前端 |
| TP-F7 | 关联 Binance 订单（弹窗选择已同步订单，手动关联） | F-022 | 后端 + 前端 |
| TP-F8 | Alpha 页 `?symbol=TOKEN` URL 参数预填币种 | F-018 | 前端 |
| TP-F9 | 计划列表无止损标注「⚠ 无止损」 | F-019 | 前端 |

---

## 3. 模块边界

**此模块负责**：
- `tradePlan.*` tRPC procedures 定义（`@trade-loop/api`）和实现（`apps/server`）
- `trade_plans` 和 `trade_plan_orders` 表 schema（`@trade-loop/db`）
- 风险计算纯函数（前端，`apps/web/src/features/trade-plan/riskCalculator.ts`）
- 创建计划页、计划列表页、计划详情页、关联订单弹窗

**此模块不负责**：
- Binance 订单数据（来自 `order-review`，只读引用）
- 风险检测和风险提醒弹窗（由 `risk-alert` 在计划创建后处理）
- Alpha 页中「创建计划」按钮（导航操作，`alpha-tracker` 实现）

---

## 4. 路由设计

| 路由 | 页面 | 访问规则 |
|---|---|---|
| `/trade-plans` | 计划列表页 | 需登录 |
| `/trade-plans/new` | 创建计划页 | 需登录；支持 `?symbol=TOKEN` 预填 |
| `/trade-plans/:id` | 计划详情页 | 需登录；`:id` 不存在时显示 404 |

---

## 5. 组件设计

### 计划列表页

```
<TradePlansPage>
  <PageHeader title="交易计划" action={<Button onClick={navigate('/trade-plans/new')}>+ 创建计划</Button>} />
  <StatusTabs value={urlStatus} onChange={updateUrl}>
    [进行中] [已完成] [已取消] [全部]
  </StatusTabs>
  <TradePlanList>
    <TradePlanCard × N />
    <EmptyState />   (无计划时)
  </TradePlanList>
```

**`<TradePlanCard>`**
- Props: `plan: TradePlan`
- 显示：symbol + 方向 + 开仓理由摘要（2 行截断） + 价格参数 + 状态徽章
- `hasStopLoss: false` 时显示「⚠ 无止损」橙色小标注

### 创建计划页

```
<CreateTradePlanPage>
  <PageHeader title="创建交易计划" backLink="/trade-plans" />
  <form onSubmit={handleSubmit}>
    <div className="grid grid-cols-2">
      <LeftColumn>                          // w-3/5
        <SymbolInput />                     // 若有 ?symbol URL 参数则只读
        <DirectionSelector />               // 做多/做空/定投
        <EntryReasonTextarea />             // 必填，min 10 字符
        <NotesTextarea />                   // 选填
      </LeftColumn>
      <RightColumn>                         // w-2/5
        <EntryPriceInput />
        <TakeProfitPriceInput />
        <StopLossPriceInput />
        <PositionAmountInput />
        <StopLossWarning />                 // 条件显示
        <RiskCalculator />                  // 条件显示
      </RightColumn>
    </div>
    <SubmitButton>确认创建</SubmitButton>
  </form>
```

**`<DirectionSelector>`**
- 3 个按钮组：做多 / 做空 / 定投
- `role="radiogroup"`，各按钮 `role="radio" aria-checked`
- 已选中：`variant="default"`；未选中：`variant="outline"`

**`<StopLossWarning>`**
- 仅在 `stopLossPrice` 为空且用户已经离开该字段后显示
- 样式：`bg-amber-50 border border-amber-400 text-amber-800`
- `role="alert"` 确保屏幕阅读器播报

**`<RiskCalculator>`**
- 仅在 `entryPrice + stopLossPrice + positionAmount` 均有值时显示（fade in）
- 调用 `calculateRisk(entryPrice, stopLossPrice, positionAmount)` 纯函数
- 显示：最大亏损 $XXX（占账户 X.X%）
- 亏损占比 > 用户设置的 `positionSizeLimitPercent` 时，卡片出现橙色边框

### 计划详情页

```
<TradePlanDetailPage>
  <BackLink to="/trade-plans" />
  <PlanHeader symbol plan.direction status={<PlanStatusBadge />} />
  <EntryReasonCard />        // 只读展示
  <PriceParamsGrid />        // 入场/止盈/止损/仓位/最大亏损
  <LinkedOrdersSection>
    <LinkedOrderList />
    <Button onClick={openLinkModal}>关联 Binance 订单</Button>
  </LinkedOrdersSection>
  <PlanActionsSection>
    <Button onClick={markCompleted}>标记为已完成</Button>
    <Button variant="outline" onClick={cancelPlan}>取消计划</Button>
  </PlanActionsSection>
  <LinkOrderModal open={...} onClose={...} planId={id} symbol={plan.symbol} />
```

**`<LinkOrderModal>`**
- 从 `order.list` 获取已同步订单（同币种排前）
- 单选（一次关联一个订单）
- 确认按钮调用 `tradePlan.linkOrder`
- 弹窗有 focus trap，ESC 可关闭（与风险弹窗不同，此弹窗允许关闭）

---

## 6. 界面与原型约束

- 创建计划页桌面端双列布局：左 `w-3/5`，右 `w-2/5`
- `<RiskCalculator>` fade in 动画（`transition-opacity duration-200`）
- 状态操作按钮（标记完成/取消）需二次确认 Dialog（`<AlertDialog>`）
- 计划列表状态 Tab 使用 URL search param `?status=active`，刷新保留
- 关联订单弹窗最大宽度 600px，居中
- `<EntryReasonTextarea>` 需有 `aria-required="true"` + `aria-describedby` 指向错误文字

---

## 7. 状态管理

| 状态 | 位置 | Query Key | staleTime | 说明 |
|---|---|---|---|---|
| 计划列表 | TanStack Query | `['tradePlan', 'list', { status }]` | 5min | 创建/更新后 invalidate |
| 计划详情 | TanStack Query | `['tradePlan', 'detail', id]` | 5min | 关联订单后 invalidate |
| 创建表单 | React Hook Form | — | — | 提交成功后 reset |
| 风险计算结果 | `useMemo` 基于表单 `watch` | — | — | 实时计算，不存 cache |
| 关联订单弹窗 | `useState<boolean>` | — | — | 局部状态 |
| 列表状态筛选 | URL search param `?status=active` | — | — | 刷新保留 |

---

## 8. API 使用方式

### 后端实现

所有 procedure 须校验 `session.user.id`，且查询时过滤 `user_id = session.user.id`。

```
tradePlan.create     → Mutation（input: TradePlanInput，返回 { id, createdAt }）
tradePlan.list       → Query（input: { status?, limit?, cursor? }，游标分页）
tradePlan.getById    → Query（input: { id }，不存在返回 null）
tradePlan.updateStatus → Mutation（input: { id, status }）
tradePlan.linkOrder  → Mutation（input: { planId, orderId }）
tradePlan.unlinkOrder → Mutation（input: { planId, orderId }）
```

### 前端风险计算纯函数

文件：`apps/web/src/features/trade-plan/riskCalculator.ts`

```typescript
function calculateRisk(
  entryPrice: number,
  stopLossPrice: number,
  positionAmount: number
): { maxLossAmount: number; maxLossPercent: number | null }

// maxLossAmount = abs(entryPrice - stopLossPrice) / entryPrice * positionAmount
// maxLossPercent = maxLossAmount / totalAssetsUsdt * 100（totalAssetsUsdt 来自 settings）
```

`totalAssetsUsdt` 从 `settings.getRiskThresholds` 返回的用户配置中读取（MVP 用户手动设置账户总资产）。

---

## 9. 数据模型使用方式

### `trade_plans` 表（`@trade-loop/db`）

| 操作 | 场景 |
|---|---|
| `INSERT` | `tradePlan.create`（创建计划） |
| `SELECT WHERE user_id = ? AND status = ?` | `tradePlan.list` |
| `SELECT WHERE id = ? AND user_id = ?` | `tradePlan.getById`（过滤保证只能看自己的） |
| `UPDATE SET status = ?` | `tradePlan.updateStatus` |

### `trade_plan_orders` 表（`@trade-loop/db`）

| 操作 | 场景 |
|---|---|
| `INSERT INTO (plan_id, order_id)` | `tradePlan.linkOrder` |
| `DELETE WHERE plan_id = ? AND order_id = ?` | `tradePlan.unlinkOrder` |
| `SELECT order_id WHERE plan_id = ?` | `tradePlan.getById`（获取关联订单列表）|

**索引**：`trade_plans(user_id, status)` 复合索引（ARCH.md 已定义）。

---

## 10. Error / Loading / Empty 状态

| 场景 | 处理方式 |
|---|---|
| 计划列表加载中 | 3 个 Skeleton 卡片 |
| 创建计划提交中 | 「确认创建」按钮 loading + 禁用 |
| `entryReason` 为空提交 | Zod 校验拦截，`<EntryReasonTextarea>` 下方显示错误提示 |
| `entryReason` < 10 字符 | 同上 |
| 计划列表为空（某状态） | 「暂无{状态}计划 [创建计划]」空态组件 |
| `tradePlan.getById` 返回 null | 显示 404 空态（「计划不存在」）|
| 关联订单失败（NOT_FOUND） | Toast「关联失败，请重试」，弹窗不关闭 |
| 更新状态失败 | Toast「操作失败，请重试」|

---

## 11. 安全与权限约束

- `tradePlan.getById`、`tradePlan.updateStatus`、`tradePlan.linkOrder` 均过滤 `user_id = session.user.id`
- 不存在或不属于当前用户的计划统一返回 `NOT_FOUND`，不区分「不存在」和「无权限」
- `tradePlan.create` 的 `hasStopLoss` 字段由服务端根据 `stopLossPrice` 是否为 null 自动计算，不信任前端传入

---

## 12. 性能约束

- 计划列表默认返回 20 条，支持游标分页
- 风险计算在前端实时执行，无网络请求，响应即时
- `tradePlan.create` 完成后：invalidate `tradePlan.list` 缓存，导航到 `/trade-plans`

---

## 13. 测试策略

| 测试类型 | 测试点 |
|---|---|
| 单元测试 | `calculateRisk`：给定入场/止损/仓位，返回正确的最大亏损金额和占比 |
| 单元测试 | `calculateRisk`：entryPrice === stopLossPrice 时返回 `maxLossAmount: 0` |
| 单元测试 | `tradePlan.create`：`hasStopLoss` 由服务端自动计算，`stopLossPrice: null` → `hasStopLoss: false` |
| 单元测试 | Zod 校验：`entryReason` 空字符串被拦截；< 10 字符被拦截 |
| 集成测试 | 创建包含所有必填字段的计划，返回 id，出现在列表中（AC-006） |
| 集成测试 | 未填止损价时，`<StopLossWarning>` 出现，但表单仍可提交（AC-007） |
| 集成测试 | 填写入场/止损/仓位后，`<RiskCalculator>` 显示正确最大亏损（AC-008） |

---

## 14. 禁止修改范围

- 不在后端重复执行风险计算（风险计算是前端纯函数）
- 不向前端返回其他用户的计划数据
- 不修改 `order-review` 模块的 `orders` 表（只读引用用于关联弹窗）

---

## 15. 验收标准

- [ ] 用户可创建包含必填字段（币种/方向/开仓理由 ≥10字符）的计划，成功后出现在列表（AC-006）
- [ ] 未填写止损价时，表单显示明确警告提示，但不阻断提交；计划记录中标注 `hasStopLoss: false`（AC-007）
- [ ] 填写入场价、止损价和仓位后，自动展示最大损失金额和账户占比（AC-008）
- [ ] Alpha 页跳转携带 `?symbol=TOKEN` 时，创建页币种字段自动预填
- [ ] 计划列表按状态 Tab 正确筛选，URL 状态刷新后保留
- [ ] 关联订单弹窗正确显示已同步订单，关联成功后详情页更新
- [ ] 标记完成/取消操作有二次确认 Dialog
- [ ] 计划只属于当前登录用户，无法访问他人计划
