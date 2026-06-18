# trade-plan 任务清单

> 来源：`.wave/specs/trade-plan/SPEC.md`
> 交付顺序：第二批（依赖 auth-config，可与 market-research/alpha-tracker 并行）

## 任务概览

- [x] TASK-026：`trade_plans` + `trade_plan_orders` Drizzle Schema + 迁移
- [x] TASK-027：`tradePlan.*` tRPC 类型定义
- [x] TASK-028：`tradePlan.create` + `tradePlan.list` 服务端实现
- [x] TASK-029：`tradePlan.getById` + `tradePlan.updateStatus` + `tradePlan.linkOrder` 实现
- [x] TASK-030：`calculateRisk` 前端纯函数
- [x] TASK-031：`<TradePlanCard>` + 计划列表页
- [x] TASK-032：创建计划页（`<DirectionSelector>` + `<StopLossWarning>` + `<RiskCalculator>`）
- [x] TASK-033：计划详情页 + `<LinkOrderModal>`

---

## TASK-026：`trade_plans` + `trade_plan_orders` Drizzle Schema + 迁移

- [x] TASK-026
预估：30min
依赖：TASK-002（`user_settings` 已建立，了解 Drizzle schema 模式）
涉及范围：`packages/db/src/` schema 文件，`pnpm db:generate`

### 目标

在 `@trade-loop/db` 中定义 `trade_plans` 和 `trade_plan_orders` 两张表，并生成迁移文件。

### 输入文档

- `.wave/specs/trade-plan/ARCH.md` 第 4 节（数据模型）

### 允许修改范围

- `packages/db/src/` 下新建 trade-plan schema 文件
- 运行 `pnpm db:generate` 生成迁移文件

### 禁止修改范围

- 不直接 `pnpm db:push`（使用迁移文件）
- 不修改 `user_settings` 表（sync 相关字段由 order-review 模块追加）

### 实现说明

**`trade_plans`** 字段：id, user_id, symbol, direction(enum: long/short/dca), entry_reason(text), notes(text nullable), entry_price(numeric nullable), take_profit_price(numeric nullable), stop_loss_price(numeric nullable), position_amount(numeric nullable), has_stop_loss(boolean default false), status(enum: active/completed/cancelled), created_at, updated_at

**`trade_plan_orders`** 字段：id, plan_id(→ trade_plans.id), order_id(→ orders.id), linked_at

索引：`trade_plans(user_id, status)`，`trade_plan_orders(plan_id)`。

### 验收标准

- [ ] `trade_plans` 表含全部字段，`has_stop_loss` 有默认值
- [ ] `trade_plan_orders` 含外键引用
- [ ] 迁移文件生成成功（`pnpm db:generate` 无报错）

### 验证命令

```bash
pnpm db:generate
pnpm check-types
```

### 风险点

`orders` 表在 order-review 模块中定义，需先确认 `orders` schema 文件已存在（如尚未创建，先在此任务中创建占位空表，order-review 任务再补完字段）。

---

## TASK-027：`tradePlan.*` tRPC 类型定义

- [x] TASK-027
预估：30min
依赖：TASK-026
涉及范围：`packages/api/src/` 下 trade-plan router 类型文件

### 目标

在 `@trade-loop/api` 中声明所有 `tradePlan.*` procedure 的输入/输出类型，共 6 个 procedure。

### 输入文档

- `.wave/specs/trade-plan/SPEC.md` 第 8 节（API 使用方式）

### 允许修改范围

- `packages/api/src/` 下 trade-plan router 类型定义文件（新建）

### 禁止修改范围

- 不在 `@trade-loop/api` 中实现业务逻辑

### 实现说明

6 个 procedure 类型签名（见 SPEC.md 第 8 节）：
- `tradePlan.create` — Mutation，input: TradePlanInput
- `tradePlan.list` — Query，input: `{ status?, limit?, cursor? }`，游标分页
- `tradePlan.getById` — Query，input: `{ id }`
- `tradePlan.updateStatus` — Mutation，input: `{ id, status }`
- `tradePlan.linkOrder` — Mutation，input: `{ planId, orderId }`
- `tradePlan.unlinkOrder` — Mutation，input: `{ planId, orderId }`

导出 `TradePlan` 类型，含 `hasStopLoss: boolean`。

### 验收标准

- [ ] 6 个 procedure 全部声明
- [ ] `TradePlan` 类型含 `hasStopLoss` 字段
- [ ] `pnpm check-types` 通过

### 验证命令

```bash
pnpm check-types
```

### 风险点

无。

---

## TASK-028：`tradePlan.create` + `tradePlan.list` 服务端实现

- [x] TASK-028
预估：1h
依赖：TASK-027
涉及范围：`apps/server/src/` 下 trade-plan router 实现文件

### 目标

实现 `tradePlan.create` 和 `tradePlan.list` 两个 procedure。

### 输入文档

- `.wave/specs/trade-plan/SPEC.md` 第 8、9 节

### 允许修改范围

- `apps/server/src/` 下 trade-plan router 实现（新建）

### 禁止修改范围

- 不在后端执行风险计算（风险计算是前端纯函数）
- `hasStopLoss` 由服务端根据 `stopLossPrice === null` 自动计算，不信任前端传入

### 实现说明

**`tradePlan.create`**：
1. Zod 校验 input（`entryReason` 必填且 ≥10 字符）
2. 服务端计算 `hasStopLoss = stopLossPrice !== null && stopLossPrice !== undefined`
3. INSERT 到 `trade_plans`，返回 `{ id, createdAt }`

**`tradePlan.list`**：
1. 校验 session
2. `SELECT WHERE user_id = ? AND status = ?`（status 为空则查全部）
3. 游标分页（按 `created_at DESC`，`limit` 默认 20）
4. 返回 `{ plans, nextCursor }`

### 验收标准

- [ ] `tradePlan.create` 提交 `stopLossPrice: null` → `hasStopLoss: false`
- [ ] `tradePlan.create` `entryReason` 空字符串 → Zod 校验报错
- [ ] `tradePlan.list` 返回当前用户数据，不泄露他人数据
- [ ] 游标分页正确（第二页从上次最后 id 开始）

### 验证命令

```bash
pnpm dev:server
pnpm check-types
```

### 风险点

无。

---

## TASK-029：`tradePlan.getById` + `tradePlan.updateStatus` + `tradePlan.linkOrder` 实现

- [x] TASK-029
预估：1h
依赖：TASK-028
涉及范围：`apps/server/src/` 下 trade-plan router 实现文件（继续补充）

### 目标

实现剩余 4 个 procedure：getById, updateStatus, linkOrder, unlinkOrder。

### 输入文档

- `.wave/specs/trade-plan/SPEC.md` 第 8、9、11 节

### 允许修改范围

- `apps/server/src/` 下 trade-plan router 实现文件

### 禁止修改范围

- 不修改 `orders` 表数据（只读关联）
- 不区分「不存在」和「无权限」，统一返回 NOT_FOUND

### 实现说明

**`tradePlan.getById`**：
- `SELECT WHERE id = ? AND user_id = ?`（同时过滤用户，避免越权）
- JOIN `trade_plan_orders` 获取关联订单 id 列表
- 不存在 → 返回 `null`，前端展示 404

**`tradePlan.updateStatus`**：
- 校验计划属于当前用户
- `UPDATE SET status = ?, updated_at = now()`
- 状态值只允许：`completed` | `cancelled`（`active` 为初始状态，不允许手动切换回）

**`tradePlan.linkOrder`**：
- 校验 planId 属于当前用户
- INSERT INTO `trade_plan_orders(plan_id, order_id)`
- 重复关联同一订单 → 静默忽略（ON CONFLICT DO NOTHING）

**`tradePlan.unlinkOrder`**：
- `DELETE WHERE plan_id = ? AND order_id = ?`（先验证 plan 属于当前用户）

### 验收标准

- [ ] `getById` 查询他人计划返回 `null`，不暴露数据
- [ ] `updateStatus` 传入非法状态值 → Zod 拦截
- [ ] `linkOrder` 重复关联不报错

### 验证命令

```bash
pnpm dev:server
pnpm check-types
```

### 风险点

`linkOrder` 需先确认 `orders` 表（order-review 模块）已存在，否则外键约束报错。如 order-review 尚未交付，暂时移除 `orders` 外键约束（TASK-026 中的风险点）。

---

## TASK-030：`calculateRisk` 前端纯函数

- [x] TASK-030
预估：15min
依赖：无
涉及范围：`apps/web/src/features/trade-plan/riskCalculator.ts`

### 目标

实现前端风险计算纯函数，实时将入场价/止损价/仓位换算为最大亏损金额和占比。

### 输入文档

- `.wave/specs/trade-plan/SPEC.md` 第 8 节（前端风险计算纯函数）

### 允许修改范围

- `apps/web/src/features/trade-plan/riskCalculator.ts`（新建）

### 禁止修改范围

- 不在后端重复计算
- 不发起任何网络请求

### 实现说明

```typescript
function calculateRisk(
  entryPrice: number,
  stopLossPrice: number,
  positionAmount: number,
  totalAssetsUsdt?: number
): { maxLossAmount: number; maxLossPercent: number | null }
```

`maxLossAmount = Math.abs(entryPrice - stopLossPrice) / entryPrice * positionAmount`

`maxLossPercent = totalAssetsUsdt ? maxLossAmount / totalAssetsUsdt * 100 : null`

特殊情况：`entryPrice === stopLossPrice` → `maxLossAmount: 0`

### 验收标准

- [ ] 给定 entryPrice=100, stopLossPrice=90, positionAmount=1000 → maxLossAmount=100
- [ ] entryPrice === stopLossPrice → maxLossAmount=0
- [ ] totalAssetsUsdt 未传 → maxLossPercent=null
- [ ] 无副作用，无网络请求

### 验证命令

```bash
pnpm check-types
pnpm check
```

### 风险点

无。

---

## TASK-031：`<TradePlanCard>` + 计划列表页

- [x] TASK-031
预估：1h
依赖：TASK-028
涉及范围：`apps/web/src/features/trade-plan/TradePlanCard.tsx`，`apps/web/src/routes/trade-plans.tsx`

### 目标

实现交易计划卡片组件和计划列表页，URL 状态 Tab 驱动筛选，无止损计划显示「⚠ 无止损」标注。

### 输入文档

- `.wave/specs/trade-plan/UI.md`（列表页布局）
- `.wave/specs/trade-plan/SPEC.md` 第 5 节

### 允许修改范围

- `apps/web/src/features/trade-plan/TradePlanCard.tsx`
- `apps/web/src/routes/trade-plans/index.tsx`
- TanStack Router 路由配置（注册 `/trade-plans` 路由）

### 禁止修改范围

- 不在卡片中直接调用 API

### 实现说明

**`<TradePlanCard>`**：
- Props: `{ plan: TradePlan }`
- 开仓理由摘要 2 行截断（`line-clamp-2`）
- `hasStopLoss: false` 时显示「⚠ 无止损」橙色小标注

列表页：
- `<StatusTabs>` URL param `?status=active`
- loading：3 个 Skeleton 卡片
- 空态：「暂无{状态}计划」+ 「创建计划」链接

### 验收标准

- [ ] 列表按状态筛选正确
- [ ] URL 状态刷新后保留
- [ ] `hasStopLoss: false` 的计划显示「⚠ 无止损」

### 验证命令

```bash
pnpm check-types
pnpm dev:web
pnpm dev:server
```

### 风险点

无。

---

## TASK-032：创建计划页（`<DirectionSelector>` + `<StopLossWarning>` + `<RiskCalculator>`）

- [x] TASK-032
预估：1h
依赖：TASK-028, TASK-030
涉及范围：`apps/web/src/routes/trade-plans/new.tsx`，`apps/web/src/features/trade-plan/` 下组件文件

### 目标

实现创建交易计划页，含双列布局、React Hook Form + Zod 校验、止损警告组件和实时风险计算器。

### 输入文档

- `.wave/specs/trade-plan/UI.md`（创建计划页布局）
- `.wave/specs/trade-plan/SPEC.md` 第 5、6 节

### 允许修改范围

- `apps/web/src/routes/trade-plans/new.tsx`
- `apps/web/src/features/trade-plan/DirectionSelector.tsx`
- `apps/web/src/features/trade-plan/StopLossWarning.tsx`
- `apps/web/src/features/trade-plan/RiskCalculator.tsx`

### 禁止修改范围

- 不在提交前阻断（`StopLossWarning` 仅警告，不 block 提交）

### 实现说明

**URL 预填**：`?symbol=TOKEN` → `symbolInput.defaultValue = symbol`，只读模式（`readOnly`）

**`<DirectionSelector>`**：`role="radiogroup"`，3 个按钮（做多/做空/定投）

**`<StopLossWarning>`**：onBlur 后且 `stopLossPrice` 为空时显示，`role="alert"`

**`<RiskCalculator>`**：`entryPrice + stopLossPrice + positionAmount` 均有值时 fade-in；调用 `calculateRisk()`；亏损占比超阈值 → 橙色边框

表单提交：调用 `tradePlan.create` mutation；成功后 invalidate `tradePlan.list` 缓存 + navigate `/trade-plans`

### 验收标准

- [ ] `entryReason` 空字符串提交 → 行内错误提示
- [ ] 止损为空时 `<StopLossWarning>` 出现，但表单可提交（AC-007）
- [ ] 填写三项价格参数后 `<RiskCalculator>` 显示正确最大亏损（AC-008）
- [ ] `?symbol=TOKEN` 预填且只读（AC-006 预填场景）

### 验证命令

```bash
pnpm check-types
pnpm dev:web
pnpm dev:server
```

### 风险点

React Hook Form `watch` 联动 `useMemo` 会产生每次渲染重算，需确保 `calculateRisk` 无副作用（已在 TASK-030 保证）。

---

## TASK-033：计划详情页 + `<LinkOrderModal>`

- [x] TASK-033
预估：1h
依赖：TASK-029, TASK-031
涉及范围：`apps/web/src/routes/trade-plans/[id].tsx`，`apps/web/src/features/trade-plan/LinkOrderModal.tsx`

### 目标

实现计划详情页（只读展示 + 状态操作 + 关联订单）和关联订单弹窗。

### 输入文档

- `.wave/specs/trade-plan/UI.md`（详情页布局）
- `.wave/specs/trade-plan/SPEC.md` 第 5、6、8 节

### 允许修改范围

- `apps/web/src/routes/trade-plans/[id].tsx`（或 `$id.tsx`，按 TanStack Router 命名规范）
- `apps/web/src/features/trade-plan/LinkOrderModal.tsx`

### 禁止修改范围

- 不修改 `orders` 数据（只读）

### 实现说明

**详情页**：
- `tradePlan.getById` 返回 `null` → 显示 404 空态
- 状态操作（标记完成/取消）→ `<AlertDialog>` 二次确认 → `tradePlan.updateStatus`
- 成功后 invalidate `tradePlan.list` + `tradePlan.detail`

**`<LinkOrderModal>`**：
- 从 `order.list` 获取已同步订单（同币种排前）
- 单选列表（选中高亮）
- 「关联订单」按钮 → `tradePlan.linkOrder` mutation
- ESC 可关闭（与风险弹窗不同），focus trap
- 关联成功后 invalidate `tradePlan.detail` + 关闭弹窗

### 验收标准

- [ ] 状态操作有二次确认 Dialog
- [ ] 关联订单后详情页刷新显示新关联
- [ ] `<LinkOrderModal>` ESC 可关闭
- [ ] 计划 id 不存在时显示 404 空态

### 验证命令

```bash
pnpm check-types
pnpm dev:web
pnpm dev:server
```

### 风险点

关联订单弹窗需要 `order.list` 已存在（order-review 模块），若尚未交付，弹窗可先展示空列表并显示「暂无已同步订单，请先同步 Binance 订单」。
