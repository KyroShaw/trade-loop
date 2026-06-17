# auth-config 开发规格文档

## 1. 输入文档

- `.wave/prd/INIT-PRD.md` F-001 ~ F-003, AC-016, US-010
- `.wave/specs/auth-config/MODULE.md`
- `.wave/specs/auth-config/DESIGN.md`
- `.wave/specs/auth-config/UI.md`
- `.wave/specs/auth-config/ARCH.md`

---

## 2. 功能拆解

| 功能 ID | 功能描述 | 对应需求 | 层次 |
|---|---|---|---|
| AC-F1 | 邮箱 + 密码登录（better-auth） | F-001 | 后端 + 前端 |
| AC-F2 | 路由守卫（未登录重定向 `/login`，已登录重定向 `/`） | F-001 | 前端 |
| AC-F3 | Binance API Key / Secret 加密存储（AES-256-GCM） | F-002, AC-016 | 后端 |
| AC-F4 | Binance API Key 脱敏展示（前 4 + `****` + 后 4） | F-002, AC-016 | 前端 |
| AC-F5 | 风险阈值配置（连续亏损/盈利阈值、单日亏损比例、仓位上限、高频次数） | F-003 | 后端 + 前端 |
| AC-F6 | 设置页表单（API Key 配置 + 风险阈值，可独立保存） | F-002, F-003 | 前端 |
| AC-F7 | `user_settings` 表 Drizzle schema 定义及 upsert 逻辑 | F-002, F-003 | 后端/DB |
| AC-F8 | `@trade-loop/env` 中添加 `BINANCE_KEY_ENCRYPTION_SECRET` 验证 | F-002 | 基础设施 |

---

## 3. 模块边界

**此模块负责**：
- `users` / `sessions` 表由 better-auth 自动管理，无需手写
- `user_settings` 表定义和 CRUD（在 `@trade-loop/db` 中）
- 加解密工具函数（仅在 `apps/server/src/lib/crypto.ts`）
- `settings.*` tRPC procedures 定义（`@trade-loop/api`）和实现（`apps/server`）
- 登录页（`apps/web`）和设置页（`apps/web`）
- better-auth 实例配置（`@trade-loop/auth`）

**此模块不负责**：
- Binance API 的实际调用（由 `order-review` 负责）
- API Key 的解密（只在 `order-review` 需要时调用，`auth-config` 不提供解密接口给前端）
- 风险检测逻辑（由 `risk-alert` 负责）

---

## 4. 路由设计

| 路由 | 页面 | 访问规则 |
|---|---|---|
| `/login` | 登录页 | 仅未登录可访问；已登录自动跳转 `/` |
| `/settings` | 设置页 | 需登录，TanStack Router `beforeLoad` 守卫 |

**TanStack Router 守卫实现要点**：
- 在根路由或受保护路由 group 的 `beforeLoad` 中调用 better-auth 的 `getSession`（或 `useSession`）
- session 为 null → `throw redirect({ to: '/login' })`
- 登录页 `beforeLoad`：session 存在 → `throw redirect({ to: '/' })`

---

## 5. 组件设计

### 登录页组件

| 组件 | 文件路径（建议） | 说明 |
|---|---|---|
| `<LoginPage>` | `apps/web/src/routes/login.tsx` | 路由页面，居中 400px 宽卡片 |
| `<LoginForm>` | `apps/web/src/features/auth/LoginForm.tsx` | React Hook Form + Zod + better-auth Client |

**`<LoginForm>` 逻辑**：
- Zod schema: `{ email: z.string().email(), password: z.string().min(1) }`
- 提交调用 `authClient.signIn.email({ email, password })`
- loading 时禁用按钮 + `aria-busy="true"`
- 错误：better-auth 返回错误 → 表单顶部显示 `text-destructive` 错误文字
- 成功：better-auth 成功 → TanStack Router `navigate({ to: '/' })`

### 设置页组件

| 组件 | 文件路径（建议） | 说明 |
|---|---|---|
| `<SettingsPage>` | `apps/web/src/routes/settings.tsx` | 路由页面 |
| `<ApiKeySection>` | `apps/web/src/features/settings/ApiKeySection.tsx` | Binance API Key 配置区块 |
| `<RiskThresholdsSection>` | `apps/web/src/features/settings/RiskThresholdsSection.tsx` | 风险阈值配置区块 |

**`<ApiKeySection>` 逻辑**：
- 加载时调用 `settings.getBinanceApiStatus` 获取 `{ isConfigured, maskedKey }`
- 已配置时：显示 `ABCD****WXYZ` 脱敏文本 + 「重新配置」按钮
- 未配置时：显示输入框（API Key + Secret）+ 「保存」按钮
- 「重新配置」点击后切换为输入模式
- 「清除 API 配置」按钮调用 `settings.clearBinanceApi`
- Secret 输入框使用 `type="password"`
- 不在任何位置展示完整 API Key 或 Secret

**`<RiskThresholdsSection>` 逻辑**：
- 加载时调用 `settings.getRiskThresholds`
- 各字段有默认值提示（默认值见 ARCH.md 第 3 节）
- 「保存风险设置」调用 `settings.setRiskThresholds`，传入修改后的值

---

## 6. 界面与原型约束

- 登录卡片居中，最大宽度 `max-w-sm`（400px），`shadow-sm` 边框
- 设置页分 3 个 Section：账号信息（只读 email）、Binance API 配置、风险阈值
- API Key 始终脱敏展示，格式 `ABCD****WXYZ`（前 4 位 + `****` + 后 4 位）
- 设置页的「保存」按钮各区块独立，不共享一个全局保存按钮
- 保存成功 → Toast 提示「保存成功」
- 无「删除账号」功能（MVP 范围外）

---

## 7. 状态管理

| 状态 | 位置 | Query Key | staleTime | 说明 |
|---|---|---|---|---|
| 当前 session | better-auth `useSession` | — | N/A | 全局可用，路由守卫依赖 |
| API Key 配置状态 | TanStack Query | `['settings', 'binanceApiStatus']` | `Infinity`（手动 invalidate） | 设置成功后 invalidate |
| 风险阈值 | TanStack Query | `['settings', 'riskThresholds']` | `Infinity` | 设置成功后 invalidate |
| 登录表单 | React Hook Form local state | — | — | 不持久化 |
| API Key 输入表单 | React Hook Form local state | — | — | 不持久化 |

---

## 8. API 使用方式

### 后端（`apps/server` 实现，`@trade-loop/api` 声明）

所有 `settings.*` procedure 须校验 session，未登录抛 `UNAUTHORIZED`。

```
settings.getBinanceApiStatus  → Query（无 input）
settings.setBinanceApi        → Mutation（input: { apiKey, apiSecret }）
settings.clearBinanceApi      → Mutation（无 input）
settings.getRiskThresholds    → Query（无 input）
settings.setRiskThresholds    → Mutation（input: partial settings）
```

### better-auth 端点（HTTP，非 tRPC）

| 操作 | 调用方式 |
|---|---|
| 登录 | `authClient.signIn.email({ email, password })` |
| 登出 | `authClient.signOut()` |
| 读取 session | `authClient.useSession()` hook |

### 加解密工具（仅服务端内部）

文件：`apps/server/src/lib/crypto.ts`

```
encryptApiKey(plaintext: string): string  // 返回 "<iv_hex>:<authTag_hex>:<ciphertext_hex>"
decryptApiKey(encrypted: string): string  // 输入上述格式，返回明文
```

- 密钥从 `process.env.BINANCE_KEY_ENCRYPTION_SECRET` 读取（经 `@trade-loop/env` 验证）
- 仅在 `apps/server` 中调用，不在任何 package 中导出

---

## 9. 数据模型使用方式

### `user_settings` 表（在 `@trade-loop/db` 定义）

| 操作 | 场景 |
|---|---|
| `INSERT ... ON CONFLICT (user_id) DO UPDATE` | `setBinanceApi`、`setRiskThresholds`（upsert） |
| `SELECT WHERE user_id = ?` | `getBinanceApiStatus`、`getRiskThresholds` |
| `UPDATE SET binance_api_key_encrypted = NULL` | `clearBinanceApi` |

**Schema 要点**（详见 ARCH.md 第 5 节）：
- `binance_api_key_encrypted` 和 `binance_api_secret_encrypted` 存储加密字符串
- 风险阈值字段均有 DB 层面的默认值

---

## 10. Error / Loading / Empty 状态

| 场景 | 处理方式 |
|---|---|
| 登录中 | 按钮 spinner + 禁用，`aria-busy="true"` |
| 登录失败（错误密码）| 表单顶部显示 `text-destructive` 错误提示，不清空密码 |
| 设置页加载 API Key 状态 | Section 内 Skeleton（1 行） |
| 保存 API Key 中 | 「保存」按钮 loading + 禁用 |
| 保存 API Key 失败 | Toast 「保存失败，请重试」，不清空已填内容 |
| API Key 加密失败（服务端） | 500 → 前端 Toast「保存失败，请重试」，不写库 |
| 解密失败（已存在损坏数据） | `getBinanceApiStatus` 返回 `isConfigured: false`，前端展示未配置状态 |

---

## 11. 安全与权限约束

- API Key 和 Secret 完整值**不得出现**在：HTTP 响应 body、任何日志、前端 bundle、TanStack Query cache
- `settings.getBinanceApiStatus` 只返回 `maskedKey`（`ABCD****WXYZ`），不返回完整 key
- `settings.setBinanceApi` 接收原始值，服务端加密后写库，不返回加密后的字符串
- 加解密函数只在 `apps/server` 内部调用
- Session Cookie：`httpOnly: true`、`sameSite: 'lax'`、生产环境 `secure: true`
- 所有 `settings.*` procedures 须验证 `session.user.id`，数据操作仅针对当前用户

---

## 12. 性能约束

- 设置页数据量极小，无分页需求
- `getBinanceApiStatus` 和 `getRiskThresholds` 响应时间 < 200ms（仅查数据库）
- API Key 加密/解密不做缓存（每次操作都重新加解密，数据量极小）

---

## 13. 测试策略

| 测试类型 | 测试点 |
|---|---|
| 单元测试 | `crypto.ts`：加密 → 解密 → 还原原文；加密同一值两次结果不同（IV 随机） |
| 单元测试 | `settings.setBinanceApi`：验证存库的值为加密格式，不是明文 |
| 单元测试 | `settings.getBinanceApiStatus`：返回脱敏 key，不返回完整 key |
| 单元测试 | Zod input 校验：`setRiskThresholds` 传入负数或超界值时返回 `BAD_REQUEST` |
| 集成测试 | 登录流程：邮箱 + 密码 → session 创建 → 受保护路由可访问 |
| 集成测试 | 路由守卫：未登录访问 `/settings` → 重定向 `/login` |

---

## 14. 禁止修改范围

- 不修改 better-auth 自动管理的 `users` 和 `sessions` 表结构
- 不在 `@trade-loop/api`、`@trade-loop/auth`、`@trade-loop/db` 等 package 中放置加解密工具函数（只放 `apps/server`）
- 不在前端 bundle 中包含加密密钥（环境变量只注入服务端）
- 不暴露 `decryptApiKey` 函数给 `order-review` 以外的模块

---

## 15. 验收标准

- [ ] 用户可通过邮箱 + 密码成功登录，session 持久化（刷新后保持登录态）
- [ ] 未登录访问受保护路由自动跳转 `/login`，已登录访问 `/login` 自动跳转 `/`
- [ ] 用户填写 API Key 和 Secret 后点击保存，服务端加密存储，返回脱敏展示 `XXXX****XXXX`
- [ ] 前端任何接口响应均不返回完整 API Key 或 Secret（AC-016）
- [ ] 用户修改风险阈值后保存，设置页刷新后数据一致
- [ ] `BINANCE_KEY_ENCRYPTION_SECRET` 缺失时服务器启动报错（不静默失败）
- [ ] API Key 加密字段使用格式 `<iv_hex>:<authTag_hex>:<ciphertext_hex>`，解密后还原原文
