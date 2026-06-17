# risk-alert 任务清单

> 来源：`.wave/specs/risk-alert/SPEC.md`
> 交付顺序：第四批（依赖 auth-config + order-review 的 `orders` 表 + `user_settings` 已存在）

## 任务概览

- [ ] TASK-050：`risk_alerts` Drizzle Schema + 迁移
- [ ] TASK-051：`riskAlert.*` tRPC 类型定义
- [ ] TASK-052：`riskCheck.ts` 内部检测函数（连续亏损/盈利/单日超限/高频）
- [ ] TASK-053：`riskAlert.getActive` + `riskAlert.acknowledge` + `riskAlert.dismissAll` 实现
- [ ] TASK-054：`<RiskAlertModal>` 全局不可关闭弹窗
- [ ] TASK-055：`<RiskBanner>` + `<RiskTypeBadge>` 组件
- [ ] TASK-056：`order.sync` 后置钩子集成（调用 `checkRisksAfterSync`）

---

## TASK-050：`risk_alerts` Drizzle Schema + 迁移

- [ ] TASK-050
预估：15min
依赖：TASK-002（`user_settings` 已存在，了解 Drizzle schema 模式）
涉及范围：`packages/db/src/` schema 文件，`pnpm db:generate`

### 目标

在 `@trade-loop/db` 中定义 `risk_alerts` 表，生成迁移文件。

### 输入文档

- `.wave/specs/risk-alert/ARCH.md` 第 4 节（数据模型）
- `.wave/specs/risk-alert/SPEC.md` 第 9 节

### 允许修改范围

- `packages/db/src/` 下新建 risk-alert schema 文件
- 运行 `pnpm db:generate`

### 禁止修改范围

- 不在 `risk_alerts` 表上创建 `(user_id, type, date)` 唯一约束（应用层实现 UPSERT）
- 不直接 `pnpm db:push`

### 实现说明

**`risk_alerts`** 字段：
- `id` text PK（UUID）
- `user_id` text（→ users.id）
- `type` text（`consecutive_loss` | `consecutive_win` | `daily_loss_exceeded` | `high_frequency`）
- `severity` text（`high` | `medium`）
- `message` text（触发原因描述）
- `suggestion` text（建议操作）
- `metadata` jsonb（触发时的数值，如连续亏损次数）
- `is_acknowledged` boolean default false
- `continue_reason` text nullable（用户填写的继续交易理由）
- `acknowledged_at` timestamptz nullable
- `created_at` timestamptz

索引：`risk_alerts(user_id, is_acknowledged, created_at DESC)`

注意：**没有** `(user_id, type, date)` 唯一约束（UPSERT 由应用层 SELECT + INSERT/UPDATE 实现）。

### 验收标准

- [ ] `risk_alerts` 表含全部字段
- [ ] 无 `(user_id, type, date)` 唯一约束（见 SPEC.md 第 9 节）
- [ ] `pnpm db:generate` 成功

### 验证命令

```bash
pnpm db:generate
pnpm check-types
```

### 风险点

无。

---

## TASK-051：`riskAlert.*` tRPC 类型定义

- [ ] TASK-051
预估：15min
依赖：TASK-050
涉及范围：`packages/api/src/` 下 risk-alert router 类型文件

### 目标

在 `@trade-loop/api` 中声明所有 `riskAlert.*` procedure 的类型。

### 输入文档

- `.wave/specs/risk-alert/SPEC.md` 第 8 节（API 使用方式）

### 允许修改范围

- `packages/api/src/` 下 risk-alert router 类型定义文件（新建）

### 禁止修改范围

- `checkRisksAfterSync` 是内部函数，不声明为 tRPC procedure

### 实现说明

3 个 procedure：
- `riskAlert.getActive` — Query，无 input，返回 `{ alerts: RiskAlert[], hasHighRisk: boolean }`
- `riskAlert.acknowledge` — Mutation，input: `{ alertId: string, continueReason?: string }`
- `riskAlert.dismissAll` — Mutation，input: `{ continueReason?: string }`

导出 `RiskAlert` 类型：`{ id, type, severity, message, suggestion, metadata, isAcknowledged, createdAt }`

### 验收标准

- [ ] 3 个 procedure 全部声明
- [ ] `RiskAlert` 含 `severity`（用于 `hasHighRisk` 判断）
- [ ] `pnpm check-types` 通过

### 验证命令

```bash
pnpm check-types
```

### 风险点

无。

---

## TASK-052：`riskCheck.ts` 内部检测函数（连续亏损/盈利/单日超限/高频）

- [ ] TASK-052
预估：1h
依赖：TASK-050（`risk_alerts` 表已存在），TASK-034（`orders` 表已存在）
涉及范围：`apps/server/src/lib/riskCheck.ts`

### 目标

实现 `checkRisksAfterSync` 内部函数及其 4 个子检测函数（连续亏损/连续盈利/单日亏损超限/高频交易）。

### 输入文档

- `.wave/specs/risk-alert/SPEC.md` 第 8 节（`checkRisksAfterSync` 逻辑 + UPSERT 策略）
- `.wave/specs/risk-alert/ARCH.md` 第 5 节（风险检测实现细节）

### 允许修改范围

- 新建 `apps/server/src/lib/riskCheck.ts`

### 禁止修改范围

- `checkRisksAfterSync` 失败不得向上传播（整体在 `try-catch` 内）
- 未设止损提醒（F-038）不在此处实现（属于 trade-plan 前端）
- 不暴露为 tRPC procedure（内部函数）
- 不在前端执行风险检测

### 实现说明

```typescript
export async function checkRisksAfterSync(userId: string): Promise<void>
// 整体 try-catch：失败只 logger.error，不 throw
```

**子检测函数**（读 `orders` 表 + `user_settings`）：

```typescript
// 连续亏损检测
async function checkConsecutiveLoss(userId: string, thresholds: RiskThresholds): Promise<void>
// 查最近 N 笔订单按 exit_at DESC，找连续亏损（pnl < 0）次数
// 达到 consecutive_loss_threshold → upsertRiskAlert(userId, 'consecutive_loss', severity: 'high')

// 连续盈利检测
async function checkConsecutiveWin(userId: string, thresholds: RiskThresholds): Promise<void>
// 同上，pnl > 0，达到 consecutive_win_threshold → severity: 'medium'

// 单日亏损超限
async function checkDailyLoss(userId: string, thresholds: RiskThresholds): Promise<void>
// SUM(pnl WHERE exit_at::date = today AND user_id = ?)
// / total_assets_usdt * 100 > daily_loss_limit_percent
// → upsertRiskAlert(userId, 'daily_loss_exceeded', severity: 'high')

// 高频交易
async function checkHighFrequency(userId: string, thresholds: RiskThresholds): Promise<void>
// COUNT(orders WHERE exit_at > now - 24h AND user_id = ?)
// > high_freq_trade_count → upsertRiskAlert(userId, 'high_frequency', severity: 'medium')
```

**`upsertRiskAlert`**（应用层 UPSERT）：
```typescript
async function upsertRiskAlert(userId: string, type: RiskType, data: UpsertData): Promise<void>
// SELECT WHERE user_id = ? AND type = ? AND DATE(created_at) = today AND is_acknowledged = false
// 存在 → UPDATE metadata + message
// 不存在 → INSERT
// 已确认（is_acknowledged = true）→ 跳过（当天不重复提醒）
```

### 验收标准

- [ ] 连续亏损达到阈值 → `risk_alerts` 表插入 `consecutive_loss` 记录
- [ ] 同天同类型第二次调用 → 更新不新增（UPSERT 逻辑正确）
- [ ] 已确认（`is_acknowledged=true`）的风险当天不覆盖
- [ ] `checkRisksAfterSync` 内任何异常不向上传播

### 验证命令

```bash
pnpm check-types
pnpm dev:server
```

### 风险点

`total_assets_usdt` 可能为 null（用户未设置），此时跳过单日亏损超限检测，不 crash。

---

## TASK-053：`riskAlert.getActive` + `riskAlert.acknowledge` + `riskAlert.dismissAll` 实现

- [ ] TASK-053
预估：30min
依赖：TASK-051, TASK-052
涉及范围：`apps/server/src/` 下 risk-alert router 实现文件

### 目标

实现 3 个 `riskAlert.*` tRPC procedure 服务端实现。

### 输入文档

- `.wave/specs/risk-alert/SPEC.md` 第 8、11 节

### 允许修改范围

- `apps/server/src/` 下 risk-alert router 实现（新建）

### 禁止修改范围

- `riskAlert.acknowledge` 必须验证 alertId 属于当前用户
- `riskAlert.dismissAll` 只确认当前用户的活跃风险

### 实现说明

**`riskAlert.getActive`**：
- `SELECT WHERE user_id = ? AND is_acknowledged = false ORDER BY created_at DESC`
- 计算 `hasHighRisk = alerts.some(a => a.severity === 'high')`
- 返回 `{ alerts, hasHighRisk }`

**`riskAlert.acknowledge`**：
- 验证 `alertId` 对应记录的 `user_id === session.user.id`
- `UPDATE SET is_acknowledged = true, continue_reason = ?, acknowledged_at = now()`

**`riskAlert.dismissAll`**：
- `UPDATE SET is_acknowledged = true, continue_reason = ?, acknowledged_at = now() WHERE user_id = ? AND is_acknowledged = false`

### 验收标准

- [ ] `getActive` 只返回当前用户未确认风险
- [ ] `acknowledge` 传入他人 alertId → NOT_FOUND（不透露是否存在）
- [ ] `dismissAll` 只处理当前用户数据

### 验证命令

```bash
pnpm dev:server
pnpm check-types
```

### 风险点

无。

---

## TASK-054：`<RiskAlertModal>` 全局不可关闭弹窗

- [ ] TASK-054
预估：1h
依赖：TASK-053
涉及范围：`apps/web/src/features/risk-alert/RiskAlertModal.tsx`，`apps/web/src/App.tsx`（或根布局）

### 目标

实现全局风险提醒 Modal，严格遵循 AC-015：不可通过 ESC、背景点击、× 按钮关闭。

### 输入文档

- `.wave/specs/risk-alert/SPEC.md` 第 5 节（`<RiskAlertModal>` 实现细节）
- `.wave/specs/risk-alert/ARCH.md` 第 5 节（AC-015 实现方案）

### 允许修改范围

- `apps/web/src/features/risk-alert/RiskAlertModal.tsx`
- `apps/web/src/App.tsx` 或根布局（挂载 Modal + 轮询 `riskAlert.getActive`）

### 禁止修改范围

- **绝对禁止**：添加任何可以绕过确认的关闭方式（× 按钮、ESC 关闭、蒙层点击关闭）
- 不暴露「跳过」接口

### 实现说明

**AC-015 实现**（全部必须实现）：
1. 蒙层 `onClick` 无处理器（不绑定关闭）
2. `onKeyDown` 捕获 ESC（`e.key === 'Escape'`）并 `e.preventDefault(); e.stopPropagation()`
3. 不渲染 × 关闭按钮
4. `role="alertdialog"` + `aria-modal="true"` + focus trap（Tab 键不离开弹窗）
5. 弹窗打开时立即将焦点移入弹窗内第一个可聚焦元素

**弹窗结构**（见 SPEC.md 第 5 节）：
- 遍历所有未确认风险（`alerts.map`）
- 每项：`<RiskTypeBadge>` + 触发原因 + 建议操作
- 继续理由 `<Textarea>`（选填）
- 「我已了解，继续交易」确认按钮（loading 中禁用）
- 免责声明小字

**弹窗自动显示逻辑**（挂载在 App 根）：
```typescript
useEffect(() => {
  if (data?.alerts && data.alerts.length > 0 && !isModalOpen) {
    setIsModalOpen(true);
  }
  if (data?.alerts && data.alerts.length === 0) {
    setIsModalOpen(false);
  }
}, [data?.alerts]);
```

**确认逻辑**：
- 点击「我已了解，继续交易」→ 调用 `riskAlert.dismissAll`
- 成功后 invalidate `['riskAlert', 'active']` → Query 刷新 → `alerts` 变空 → Modal 自动卸载

### 验收标准

- [ ] ESC 无法关闭 Modal（AC-015）
- [ ] 点击蒙层无法关闭（AC-015）
- [ ] 无 × 按钮（AC-015）
- [ ] focus trap 生效（Tab 键在弹窗内循环）
- [ ] 确认成功后弹窗关闭（是唯一合法关闭方式）

### 验证命令

```bash
pnpm dev:web
pnpm dev:server
pnpm check-types
```

### 风险点

focus trap 实现：可使用 `focus-trap-react` 库（如已在依赖中）或手动实现（监听 Tab/Shift+Tab + 循环到弹窗内首尾可聚焦元素）。

---

## TASK-055：`<RiskBanner>` + `<RiskTypeBadge>` 组件

- [ ] TASK-055
预估：15min
依赖：TASK-051
涉及范围：`apps/web/src/features/risk-alert/RiskBanner.tsx`，`apps/web/src/features/risk-alert/RiskTypeBadge.tsx`

### 目标

实现 Dashboard 顶部风险横幅和风险类型徽章，`hasHighRisk=false` 时完全不渲染。

### 输入文档

- `.wave/specs/risk-alert/SPEC.md` 第 5 节（`<RiskBanner>` + `<RiskTypeBadge>` 规格）

### 允许修改范围

- `apps/web/src/features/risk-alert/RiskBanner.tsx`
- `apps/web/src/features/risk-alert/RiskTypeBadge.tsx`

### 禁止修改范围

- `hasHighRisk=false` 时必须返回 `null`，不渲染任何 DOM（不占位）

### 实现说明

**`<RiskBanner>`**：
- Props: `{ hasHighRisk: boolean, onViewDetail: () => void }`
- `hasHighRisk === false` → `return null`（不渲染，不占位）
- `hasHighRisk === true` →
  ```html
  <div role="alert" aria-live="polite" className="w-full bg-destructive/10 border-b border-destructive px-4 py-2 flex items-center justify-between">
    <span>⚠ 当前存在高风险交易状态，点击查看详情</span>
    <button onClick={onViewDetail} aria-label="查看风险详情">→</button>
  </div>
  ```

**`<RiskTypeBadge>`**：
- Props: `{ type: RiskAlert['type'] }`
- `consecutive_loss` | `daily_loss_exceeded` → `text-red-700 bg-red-100`
- `consecutive_win` | `high_frequency` → `text-amber-700 bg-amber-100`

### 验收标准

- [ ] `hasHighRisk=false` → `null`，不占任何空间（DB-F3 + SPEC 14 节禁止修改范围）
- [ ] `hasHighRisk=true` → `role="alert"` + `aria-live="polite"`
- [ ] 「查看详情」按钮触发 `onViewDetail`（不跳转页面）
- [ ] `<RiskTypeBadge>` 颜色映射正确

### 验证命令

```bash
pnpm check-types
pnpm check
```

### 风险点

无。

---

## TASK-056：`order.sync` 后置钩子集成

- [ ] TASK-056
预估：15min
依赖：TASK-037（`order.sync` 已实现），TASK-052（`checkRisksAfterSync` 已实现）
涉及范围：`apps/server/src/` 下 order router 实现（修改 TASK-037 的文件）

### 目标

在 `order.sync` 主逻辑完成后调用 `checkRisksAfterSync`，确保在 `try-catch` 中调用，失败不影响同步结果返回。

### 输入文档

- `.wave/specs/order-review/SPEC.md` 第 8 节（`order.sync` 步骤 7）
- `.wave/specs/risk-alert/SPEC.md` 第 3 节（模块边界）

### 允许修改范围

- `apps/server/src/` 下 order router 实现（修改 TASK-037 的 `order.sync` 实现，追加最后一步）

### 禁止修改范围

- `checkRisksAfterSync` 的失败不得中断 `order.sync` 的正常返回
- 不在此文件中实现风险检测逻辑（逻辑在 `riskCheck.ts`）

### 实现说明

在 `order.sync` 现有实现末尾（已 UPSERT + 已更新 `lastSyncedAt` 之后），追加：

```typescript
// 非阻塞风险检测（不 await，也可以 await 但必须在 try-catch 内）
try {
  await checkRisksAfterSync(session.user.id);
} catch (e) {
  logger.error('checkRisksAfterSync failed:', e);
  // 不 rethrow，不影响 sync 返回
}

return { syncedCount, totalOrders, lastSyncedAt };
```

### 验收标准

- [ ] `order.sync` 成功后，`risk_alerts` 表有对应风险记录（若达到阈值）
- [ ] `checkRisksAfterSync` 抛出异常时，`order.sync` 仍正常返回（SPEC.md 14 节禁止修改范围）

### 验证命令

```bash
pnpm dev:server
pnpm check-types
```

### 风险点

如 `checkRisksAfterSync` 尚未完成（TASK-052），可先写占位调用（空函数），避免编译报错。
