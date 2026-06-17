# risk-alert 开发规格文档

## 1. 输入文档

- `.wave/prd/INIT-PRD.md` F-034 ~ F-040, AC-014 ~ AC-015, US-009
- `.wave/specs/risk-alert/MODULE.md`
- `.wave/specs/risk-alert/DESIGN.md`
- `.wave/specs/risk-alert/UI.md`
- `.wave/specs/risk-alert/ARCH.md`

---

## 2. 功能拆解

| 功能 ID | 功能描述 | 对应需求 | 层次 |
|---|---|---|---|
| RA-F1 | 连续亏损风险检测（≥阈值时写入 `risk_alerts`） | F-034, AC-014 | 后端 |
| RA-F2 | 连续盈利风险检测（过度自信提醒） | F-035 | 后端 |
| RA-F3 | 单日亏损超限检测（> `dailyLossLimitPercent`） | F-036 | 后端 |
| RA-F4 | 高频交易检测（24h 内 > `highFreqTradeCount`） | F-037 | 后端 |
| RA-F5 | 未设止损提醒（交易计划创建时前端 warn，不写 `risk_alerts`）| F-038 | 前端（trade-plan 模块） |
| RA-F6 | 全局风险 Modal（不可关闭，ESC 无效，蒙层点击无效） | F-039, AC-015 | 前端 |
| RA-F7 | Dashboard 风险横幅（`hasHighRisk=true` 时显示） | F-040 | 前端（dashboard 消费）|
| RA-F8 | 风险确认接口（用户填写理由后确认，标记 `is_acknowledged=true`） | F-039 | 后端 + 前端 |
| RA-F9 | UPSERT 策略（同类型每天只写一条，已确认不覆盖） | F-034 ~ F-037 | 后端 |
| RA-F10 | 前端轮询（`staleTime: 30s`，页面切换时 refetch） | F-039, F-040 | 前端 |

---

## 3. 模块边界

**此模块负责**：
- `riskAlert.*` tRPC procedures 定义和实现
- `checkRisksAfterSync` 内部函数（在 `order.sync` 完成后被调用）
- `risk_alerts` 表 schema
- `<RiskAlertModal>` 全局组件（在 App 根层挂载）
- `<RiskBanner>` 组件（由 `dashboard` 模块导入使用）

**此模块不负责**：
- 未设止损提醒（F-038）：属于 `trade-plan` 模块的表单级别提示（`<StopLossWarning>`），不写 `risk_alerts` 表
- 订单同步主流程（风险检测是 `order.sync` 的后处理钩子）
- 风险检测不暴露为 tRPC procedure（只在服务端内部调用）

---

## 4. 路由设计

此模块**无独立路由**。UI 以两种形态存在：

| 形态 | 宿主 | 挂载方式 |
|---|---|---|
| `<RiskAlertModal>` | App 根组件（所有页面共享） | `apps/web/src/App.tsx` 或根布局 |
| `<RiskBanner>` | Dashboard 页 | `apps/web/src/routes/index.tsx` 中引入 |

---

## 5. 组件设计

### `<RiskAlertModal>`（全局，App 根级）

```
// 挂载位置：App 根组件，使用 React Portal 渲染到 document.body
<RiskAlertModal>
  // 当 alerts.length > 0 时渲染
  <Overlay />                          // 全屏蒙层，不可点击关闭
  <ModalContent>
    <ModalTitle>⚠ 交易风险提醒</ModalTitle>
    {alerts.map(alert => (
      <RiskAlertItem key={alert.id}>
        <RiskTypeBadge type={alert.type} />
        <AlertMessage>{alert.message}</AlertMessage>
        <AlertSuggestion>{alert.suggestion}</AlertSuggestion>
      </RiskAlertItem>
    ))}
    <ContinueReasonTextarea />         // 选填，高风险时显示提示
    <ConfirmButton onClick={handleAcknowledge}>
      我已了解，继续交易
    </ConfirmButton>
    <DisclaimerText />
  </ModalContent>
```

**不可关闭约束（AC-015）的实现**：
- 蒙层 `onClick` 事件不绑定关闭处理器
- `onKeyDown` 捕获 `Escape` 键并 `preventDefault + stopPropagation`
- 不渲染 `×` 关闭按钮
- `aria-modal="true"` + focus trap 确保 Tab 键不离开弹窗
- `role="alertdialog"` 替代 `role="dialog"`

**多条风险显示**：所有未确认风险在同一 Modal 中展示，一次确认全部标记。

**确认逻辑**：
- 点击「我已了解，继续交易」→ 调用 `riskAlert.dismissAll`（批量确认）
- 或逐条点击「我知道了」→ 调用 `riskAlert.acknowledge({ alertId })`
- 完成后 invalidate `['riskAlert', 'active']` → Query 刷新 → `alerts` 变空 → Modal 卸载

### `<RiskBanner>`

```
// 消费 riskAlert.getActive 的 hasHighRisk 字段
// hasHighRisk === false：不渲染（null）
// hasHighRisk === true：
<div
  role="alert"
  aria-live="polite"
  className="w-full bg-destructive/10 border-b border-destructive px-4 py-2"
>
  <span>⚠ 当前存在高风险交易状态，点击查看详情</span>
  <button onClick={() => openRiskModal()}>→</button>
</div>
```

**「查看详情」实现**：通过全局状态（Context 或 Zustand）触发 `<RiskAlertModal>` 显示，不跳转新页面。

### `<RiskTypeBadge>`

- Props: `type: "consecutive_loss" | "consecutive_win" | "daily_loss_exceeded" | "high_frequency"`
- 颜色：`consecutive_loss` / `daily_loss_exceeded` → `text-red-700 bg-red-100`；`consecutive_win` / `high_frequency` → `text-amber-700 bg-amber-100`（参照 UI.md）

---

## 6. 界面与原型约束

- Modal 最大宽度 520px，居中，窄屏 `mx-4`
- Modal 打开时焦点立即移入弹窗内（focus trap）
- 蒙层背景 `bg-black/60`
- 继续理由文本框：选填，无最小长度限制
- 「我已了解，继续交易」是弹窗内唯一可关闭弹窗的操作
- 确认按钮 loading 时禁用，防止重复提交

---

## 7. 状态管理

| 状态 | 位置 | Query Key | staleTime | 说明 |
|---|---|---|---|---|
| 活跃风险列表 | TanStack Query | `['riskAlert', 'active']` | 30s | 页面切换时 refetch |
| Modal 显示状态 | Context 或 Zustand（全局） | — | — | 有活跃风险时自动弹出；「查看详情」也可触发 |
| 继续理由文本 | 弹窗内 `useState<string>` | — | — | 确认后清空 |

**Modal 自动弹出逻辑**：
```typescript
// App 根组件中
const { data } = trpc.riskAlert.getActive.useQuery(undefined, { staleTime: 30_000 });
useEffect(() => {
  if (data?.alerts.length > 0 && !isModalOpen) {
    setIsModalOpen(true);
  }
  if (data?.alerts.length === 0) {
    setIsModalOpen(false);
  }
}, [data?.alerts]);
```

---

## 8. API 使用方式

### 后端实现

**`riskAlert.getActive`**（轮询主接口）
- 返回所有 `is_acknowledged = false` 且为当日的活跃风险
- 计算 `hasHighRisk = alerts.some(a => a.severity === 'high')`
- 返回：`{ alerts: RiskAlert[], hasHighRisk: boolean }`

**`riskAlert.acknowledge`**
- 更新 `is_acknowledged = true`，写入 `continue_reason` 和 `acknowledged_at`

**`riskAlert.dismissAll`**
- 批量更新所有未确认风险为已确认

**`checkRisksAfterSync(userId)` 内部函数**（不是 tRPC procedure）

文件：`apps/server/src/lib/riskCheck.ts`

```typescript
// 被 order.sync 在完成主逻辑后调用
// 整体包裹在 try-catch 中，失败只记日志，不抛出

async function checkRisksAfterSync(userId: string): Promise<void>

// UPSERT 逻辑：upsertRiskAlert(userId, type, metadata)
// - SELECT 当天同 type 未确认记录
// - 存在 → UPDATE metadata + message
// - 不存在 → INSERT
// - 已确认 → 不覆盖（当天不重复提醒）
```

---

## 9. 数据模型使用方式

### `risk_alerts` 表（此模块定义）

| 操作 | 场景 |
|---|---|
| `INSERT` + 冲突检查 | `upsertRiskAlert`（每类型每天一条） |
| `SELECT WHERE user_id = ? AND is_acknowledged = false` | `riskAlert.getActive` |
| `UPDATE SET is_acknowledged = true` | `riskAlert.acknowledge` / `dismissAll` |

**UPSERT 唯一键设计**：
- 没有基于 `(user_id, type, date)` 的数据库唯一约束（避免 UPSERT 复杂性）
- 应用层 SELECT + INSERT/UPDATE 逻辑保证每天每类型只有一条未确认记录

**索引**：`risk_alerts(user_id, is_acknowledged, created_at DESC)`

### 风险检测数据来源

| 检测项 | 读取表 | 字段 |
|---|---|---|
| 连续亏损/盈利 | `orders` | `pnl`, `exit_at`（按时间排序，找最近连续序列）|
| 单日亏损比例 | `orders` + `user_settings` | `SUM(pnl WHERE exit_at::date = today)` / `total_assets_usdt` |
| 高频交易（24h） | `orders` | `COUNT WHERE exit_at > now - 24h` |
| 风险阈值 | `user_settings` | `consecutive_loss_threshold` 等字段 |

---

## 10. Error / Loading / Empty 状态

| 场景 | 处理方式 |
|---|---|
| `riskAlert.getActive` 加载中 | 不显示横幅（静默加载，不显示骨架屏） |
| `riskAlert.getActive` 失败 | 静默失败，不显示横幅（不阻断页面） |
| 确认接口失败 | Toast「确认失败，请重试」；弹窗保持显示 |
| 风险检测计算异常 | 整个 `checkRisksAfterSync` 在 try-catch 中，失败只记日志，不影响 `order.sync` |
| 无活跃风险 | Modal 不渲染（`null`），横幅不渲染（`null`）|

---

## 11. 安全与权限约束

- `riskAlert.*` procedures 需要 session 认证
- `riskAlert.acknowledge` 验证 `alertId` 属于当前用户（`user_id = session.user.id`）
- `riskAlert.dismissAll` 只确认当前用户的活跃风险，不影响其他用户
- **弹窗强制确认（AC-015）**：服务端不提供「跳过」接口，唯一关闭方式是调用确认接口

---

## 12. 性能约束

- `riskAlert.getActive` 响应时间 < 100ms（简单 SELECT + WHERE）
- `staleTime: 30s`，不做持续长轮询（页面切换时自动 refetch）
- `checkRisksAfterSync` 在 `order.sync` 后异步执行，不阻塞同步结果返回

---

## 13. 测试策略

| 测试类型 | 测试点 |
|---|---|
| 单元测试 | `calcCurrentConsecutiveLoss`：给定 [+, -, -, -] 序列 → 返回 3 |
| 单元测试 | `calcCurrentConsecutiveLoss`：末尾为 + 时 → 返回 0 |
| 单元测试 | `upsertRiskAlert`：同天同类型第二次调用 → 更新不新增 |
| 单元测试 | `upsertRiskAlert`：已确认风险不覆盖 |
| 单元测试 | `checkRisksAfterSync` 抛出异常 → 异常不向上传播 |
| 集成测试 | 连续亏损达到阈值后，`riskAlert.getActive` 返回风险，弹窗显示（AC-014） |
| 集成测试 | 弹窗显示后，ESC 无法关闭，点击蒙层无法关闭（AC-015） |
| 集成测试 | 点击「我已了解」后弹窗关闭，Dashboard 横幅消失 |

---

## 14. 禁止修改范围

- 不在 `<RiskAlertModal>` 上添加任何可绕过确认的关闭方式（×按钮、ESC、蒙层点击）
- `checkRisksAfterSync` 的失败不得向上传播，不得影响 `order.sync` 的主流程
- F-038（未设止损提醒）不写入 `risk_alerts` 表，只在 `trade-plan` 模块前端展示
- 不在前端执行风险检测逻辑（检测在服务端执行）

---

## 15. 验收标准

- [ ] 系统检测到连续亏损达到用户设定阈值时，显示风险提醒弹窗，含触发原因和建议操作（AC-014）
- [ ] 风险提醒弹窗不可通过点击背景、按 ESC 或其他方式关闭，必须用户主动点击「我已了解，继续交易」（AC-015）
- [ ] 用户确认后弹窗关闭，同一类型风险当天不再重复弹出
- [ ] Dashboard 顶部在有未确认高风险时显示红色横幅，无风险时横幅不渲染（不占位）
- [ ] 横幅「查看详情」触发风险 Modal 显示（不跳转页面）
- [ ] `checkRisksAfterSync` 失败不影响订单同步的主流程和返回结果
- [ ] 风险检测结果按每类型每天 UPSERT 一条，已确认风险当天不覆盖
