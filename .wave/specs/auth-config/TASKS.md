# auth-config 任务清单

> 来源：`.wave/specs/auth-config/SPEC.md`
> 交付顺序：第一批（无依赖，优先实现）

## 任务概览

- [ ] TASK-001：环境变量配置与 `@trade-loop/env` 扩展
- [ ] TASK-002：`user_settings` Drizzle Schema 定义
- [ ] TASK-003：AES-256-GCM 加解密工具函数
- [ ] TASK-004：`settings.*` tRPC Procedures 类型定义
- [ ] TASK-005：`settings.*` tRPC Procedures 服务端实现
- [ ] TASK-006：Better-auth 实例配置与 Hono 挂载
- [ ] TASK-007：TanStack Router 路由守卫
- [ ] TASK-008：登录页 `<LoginPage>` + `<LoginForm>`
- [ ] TASK-009：设置页 `<ApiKeySection>` + `<RiskThresholdsSection>`

---

## TASK-001：环境变量配置与 `@trade-loop/env` 扩展

- [ ] TASK-001
预估：15min
依赖：无
涉及范围：`packages/env/src/index.ts`，`.env.example`

### 目标

在 `@trade-loop/env` 的 Zod schema 中添加 `BINANCE_KEY_ENCRYPTION_SECRET` 字段验证，确保服务器启动时若缺失则报错退出。

### 输入文档

- `.wave/specs/auth-config/SPEC.md` 第 8 节（API 使用方式）
- `.wave/specs/auth-config/ARCH.md` 第 4 节（加密方案）

### 允许修改范围

- `packages/env/src/index.ts`：添加 `BINANCE_KEY_ENCRYPTION_SECRET: z.string().min(32)` 字段
- `.env.example`（若存在）：添加 `BINANCE_KEY_ENCRYPTION_SECRET=` 示例行

### 禁止修改范围

- 不修改现有已有的环境变量定义
- 不在 `apps/web` 的 env schema 中添加此字段（仅服务端用）

### 实现说明

`BINANCE_KEY_ENCRYPTION_SECRET` 必须在服务端 Zod schema（非前端 schema）中定义，要求长度 ≥ 32 字节（256-bit AES 密钥）。字段使用 `z.string().min(32)` 验证。启动时若未设置，Zod `parse` 抛出异常，服务进程退出。

### 验收标准

- [ ] `@trade-loop/env` 导出包含 `BINANCE_KEY_ENCRYPTION_SECRET` 的服务端环境变量 schema
- [ ] 缺少该变量时 `pnpm dev:server` 启动报错（Zod 校验失败提示）

### 验证命令

```bash
pnpm check-types
pnpm check
```

### 风险点

无。

---

## TASK-002：`user_settings` Drizzle Schema 定义

- [ ] TASK-002
预估：30min
依赖：TASK-001
涉及范围：`packages/db/src/schema.ts`（或对应 schema 文件），`pnpm db:generate`

### 目标

在 `@trade-loop/db` 中定义 `user_settings` 表 Drizzle schema，包含 Binance API Key 加密字段和风险阈值配置字段。

### 输入文档

- `.wave/specs/auth-config/ARCH.md` 第 5 节（数据模型）
- `.wave/specs/auth-config/SPEC.md` 第 9 节（数据模型使用方式）

### 允许修改范围

- `packages/db/src/schema.ts`（或对应 schema 文件）：添加 `userSettings` table 定义
- 运行 `pnpm db:generate` 生成迁移文件

### 禁止修改范围

- 不修改 better-auth 管理的 `users`、`sessions` 等表
- 不手动编辑迁移文件

### 实现说明

`userSettings` 表字段：
- `id uuid PK`
- `userId text NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE`
- `binanceApiKeyEncrypted text`
- `binanceApiSecretEncrypted text`
- `consecutiveLossThreshold integer NOT NULL DEFAULT 3`
- `consecutiveWinThreshold integer NOT NULL DEFAULT 5`
- `dailyLossLimitPercent numeric(5,2) NOT NULL DEFAULT 5.00`
- `positionSizeLimitPercent numeric(5,2) NOT NULL DEFAULT 20.00`
- `highFreqTradeCount integer NOT NULL DEFAULT 10`
- `createdAt / updatedAt timestamptz`

使用 Drizzle 的 `pgTable` 定义。生成迁移后**不要直接 `db:push` 到生产**，遵循 CLAUDE.md 规则。

### 验收标准

- [ ] `@trade-loop/db` 导出 `userSettings` Drizzle schema
- [ ] 迁移文件已生成（`pnpm db:generate` 无报错）
- [ ] `pnpm check-types` 通过

### 验证命令

```bash
pnpm db:generate
pnpm check-types
```

### 风险点

需确认项目中 `users` 表 ID 字段类型（better-auth 可能使用 `text` 而非 `uuid`），`userId` 的 `REFERENCES` 类型需与实际一致。

---

## TASK-003：AES-256-GCM 加解密工具函数

- [ ] TASK-003
预估：30min
依赖：TASK-001
涉及范围：`apps/server/src/lib/crypto.ts`

### 目标

实现 `encryptApiKey` 和 `decryptApiKey` 两个纯函数，使用 AES-256-GCM 算法，密钥来自环境变量 `BINANCE_KEY_ENCRYPTION_SECRET`。

### 输入文档

- `.wave/specs/auth-config/ARCH.md` 第 4 节（加密方案）
- `.wave/specs/auth-config/SPEC.md` 第 8 节

### 允许修改范围

- 新建 `apps/server/src/lib/crypto.ts`

### 禁止修改范围

- 不把加解密函数放在 `packages/` 下任何可被前端引用的 package 中
- 不在任何 HTTP 响应中返回解密后的明文

### 实现说明

使用 Node.js 内置 `crypto` 模块（`node:crypto`），无需额外依赖：
- `encryptApiKey(plaintext: string): string`
  - 生成随机 16 字节 IV
  - 使用 AES-256-GCM 加密
  - 返回格式：`"${iv_hex}:${authTag_hex}:${ciphertext_hex}"`
- `decryptApiKey(encrypted: string): string`
  - 解析 `iv_hex:authTag_hex:ciphertext_hex` 格式
  - 解密后返回明文
  - 格式错误时抛出 `Error`，调用方 catch 后视为 `isConfigured: false`

密钥从 `env.BINANCE_KEY_ENCRYPTION_SECRET` 读取，转为 `Buffer`。

### 验收标准

- [ ] `encryptApiKey('test') → decrypt(result)` 还原原文
- [ ] 同一明文两次加密结果不同（IV 随机）
- [ ] 加密字符串格式为 `"<iv_hex>:<authTag_hex>:<ciphertext_hex>"`
- [ ] `pnpm check-types` 通过

### 验证命令

```bash
pnpm check-types
pnpm check
```

### 风险点

无。

---

## TASK-004：`settings.*` tRPC Procedures 类型定义

- [ ] TASK-004
预估：30min
依赖：TASK-002
涉及范围：`packages/api/src/` 下相关 router 文件

### 目标

在 `@trade-loop/api` 中声明 `settings.*` tRPC procedures 的输入输出类型（仅类型契约，不含实现）。

### 输入文档

- `.wave/specs/auth-config/ARCH.md` 第 3 节（API 契约）
- `.wave/specs/auth-config/SPEC.md` 第 8 节

### 允许修改范围

- `packages/api/src/` 下新增或修改 settings 相关 router 定义文件

### 禁止修改范围

- 不在 `@trade-loop/api` 中实现业务逻辑
- 不在此 package 中引入 `@trade-loop/db` 或 `@trade-loop/auth`

### 实现说明

在 `@trade-loop/api` 中定义以下 procedures 的类型（使用 tRPC `router` + Zod input schema）：
- `settings.getBinanceApiStatus` → `{ isConfigured: boolean; maskedKey: string | null }`
- `settings.setBinanceApi` input: `{ apiKey: string; apiSecret: string }`
- `settings.clearBinanceApi`（无 input）
- `settings.getRiskThresholds` → 风险阈值对象（详见 ARCH.md）
- `settings.setRiskThresholds` input: partial 风险阈值对象

所有 procedures 标注为 `protectedProcedure`（需 session 认证），具体 session 验证在 `apps/server` 中实现。

### 验收标准

- [ ] `@trade-loop/api` 导出 `settingsRouter` 类型
- [ ] 前端和后端可通过 tRPC 类型推断使用这些 procedures
- [ ] `pnpm check-types` 通过

### 验证命令

```bash
pnpm check-types
```

### 风险点

需确认项目已有的 tRPC router 合并结构，避免命名冲突。

---

## TASK-005：`settings.*` tRPC Procedures 服务端实现

- [ ] TASK-005
预估：1h
依赖：TASK-002, TASK-003, TASK-004
涉及范围：`apps/server/src/` 下 settings router 实现文件

### 目标

在 `apps/server` 中实现 `settings.*` tRPC procedures 的完整业务逻辑，包括加密存储、脱敏返回和风险阈值 CRUD。

### 输入文档

- `.wave/specs/auth-config/SPEC.md` 第 8 节、第 9 节、第 11 节

### 允许修改范围

- `apps/server/src/` 下 settings 相关实现文件（新建）

### 禁止修改范围

- 不在响应中返回完整 API Key 或 Secret
- 不修改 `@trade-loop/api` 的类型定义

### 实现说明

- `getBinanceApiStatus`：SELECT `user_settings WHERE user_id = session.user.id`；若存在且 `binanceApiKeyEncrypted` 不为 null，返回 `isConfigured: true, maskedKey: "XXXX****XXXX"` —— 取加密前 Key 的前 4 和后 4 位需要在 `setBinanceApi` 时额外存储一个 `maskedKey` 字段（或在加密时提取原文前 4 / 后 4 存 metadata）
- `setBinanceApi`：调用 `encryptApiKey` 分别加密 Key 和 Secret → UPSERT `user_settings`
- `clearBinanceApi`：UPDATE `user_settings SET binanceApiKeyEncrypted = NULL, binanceApiSecretEncrypted = NULL`
- `getRiskThresholds`：SELECT 风险阈值字段
- `setRiskThresholds`：UPSERT 风险阈值字段（partial update）

**脱敏 Key 的实现**：在 `setBinanceApi` 时，额外将原始 Key 的前 4 位和后 4 位明文保存到 `userSettings` 的 `binanceApiKeyMasked text` 字段（仅供展示，不含加密信息）。

### 验收标准

- [ ] `setBinanceApi` 存储的是加密字符串，不是明文
- [ ] `getBinanceApiStatus` 返回 `maskedKey`（格式 `XXXX****XXXX`），不返回完整 key
- [ ] `setRiskThresholds` 支持 partial update（只传部分字段时其他字段保持不变）
- [ ] `pnpm check-types` 通过

### 验证命令

```bash
pnpm check-types
pnpm dev:server  # 启动后手动验证接口
```

### 风险点

脱敏展示需要在保存时额外存储 `maskedKey`，注意迁移文件需同步更新（在 TASK-002 基础上追加字段或新建迁移）。

---

## TASK-006：Better-auth 实例配置与 Hono 挂载

- [ ] TASK-006
预估：30min
依赖：TASK-002
涉及范围：`packages/auth/src/index.ts`，`apps/server/src/index.ts`（或 app entry）

### 目标

配置 `@trade-loop/auth` 中的 better-auth 实例，并在 `apps/server` 的 Hono app 中挂载 `/api/auth/*` 路由。

### 输入文档

- `.wave/specs/auth-config/ARCH.md` 第 3 节（better-auth 端点）、第 7 节（安全约束）

### 允许修改范围

- `packages/auth/src/index.ts`：配置 better-auth 实例（`betterAuth({ ... })`）
- `apps/server/src/index.ts`（或 app entry）：挂载 `auth.handler`

### 禁止修改范围

- 不修改 `@trade-loop/db` schema（better-auth 自动管理 users/sessions 表）

### 实现说明

- `packages/auth` 使用 `betterAuth({ database: { ... }, emailAndPassword: { enabled: true } })` 初始化
- `apps/server` Hono app 挂载：`app.on(['POST', 'GET'], '/api/auth/**', (c) => auth.handler(c.req.raw))`
- Session Cookie 配置：`httpOnly: true`，`sameSite: 'lax'`，生产环境 `secure: true`
- tRPC context 中注入 session：调用 `auth.api.getSession({ headers: c.req.raw.headers })`

### 验收标准

- [ ] `POST /api/auth/sign-in/email` 可正常登录，返回 session cookie
- [ ] `GET /api/auth/get-session` 已登录时返回 session 信息
- [ ] `pnpm check-types` 通过

### 验证命令

```bash
pnpm dev:server
# 手动 curl 测试登录端点
curl -X POST http://localhost:3000/api/auth/sign-in/email \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password"}'
```

### 风险点

需确认 better-auth 与 Hono 的集成方式（参考 better-auth 官方 Hono 适配器文档）。

---

## TASK-007：TanStack Router 路由守卫

- [ ] TASK-007
预估：30min
依赖：TASK-006
涉及范围：`apps/web/src/routes/` 路由文件，`apps/web/src/main.tsx`（或 router 入口）

### 目标

在 `apps/web` 中配置 TanStack Router 的 `beforeLoad` 路由守卫，实现「未登录重定向 `/login`」和「已登录访问 `/login` 重定向 `/`」。

### 输入文档

- `.wave/specs/auth-config/ARCH.md` 第 6 节（状态管理 - 路由守卫逻辑）
- `.wave/specs/auth-config/SPEC.md` 第 4 节（路由设计）

### 允许修改范围

- `apps/web/src/routes/` 下路由文件（根路由或受保护路由 group）
- `apps/web/src/routes/login.tsx` 路由定义

### 禁止修改范围

- 不修改 `apps/server` 的认证逻辑

### 实现说明

- 受保护路由（`/`、`/settings`、`/market` 等）：在根 Layout 路由的 `beforeLoad` 中调用 better-auth Client 的 session 获取；session 为 null → `throw redirect({ to: '/login' })`
- `/login` 路由：`beforeLoad` 中检查 session；session 存在 → `throw redirect({ to: '/' })`
- better-auth Client 初始化：`apps/web/src/lib/authClient.ts`，使用 `createAuthClient()`

### 验收标准

- [ ] 未登录访问 `/` 或 `/settings` 自动跳转 `/login`
- [ ] 已登录访问 `/login` 自动跳转 `/`
- [ ] `pnpm check-types` 通过

### 验证命令

```bash
pnpm dev:web
# 手动测试：未登录直接访问 / → 应跳转到 /login
pnpm check-types
```

### 风险点

TanStack Router 与 better-auth Client 的 session 读取可能有异步时序问题，注意 `beforeLoad` 中使用 `async/await`。

---

## TASK-008：登录页 `<LoginPage>` + `<LoginForm>`

- [ ] TASK-008
预估：30min
依赖：TASK-006, TASK-007
涉及范围：`apps/web/src/routes/login.tsx`，`apps/web/src/features/auth/LoginForm.tsx`

### 目标

实现登录页面，包含邮箱+密码表单，使用 React Hook Form + Zod 校验，调用 better-auth Client 登录。

### 输入文档

- `.wave/specs/auth-config/UI.md`（登录页布局）
- `.wave/specs/auth-config/SPEC.md` 第 5 节（`<LoginForm>` 逻辑）

### 允许修改范围

- `apps/web/src/routes/login.tsx`
- `apps/web/src/features/auth/LoginForm.tsx`

### 禁止修改范围

- 不在前端存储 session token（由 better-auth Cookie 管理）

### 实现说明

- 页面布局：居中卡片 `max-w-sm`，`shadow-sm`
- `<LoginForm>` Zod schema：`{ email: z.string().email(), password: z.string().min(1) }`
- 提交调用 `authClient.signIn.email({ email, password, callbackURL: '/' })`
- loading 时按钮禁用 + `aria-busy="true"`
- 错误时表单顶部显示 `text-destructive` 错误文字（不清空密码字段）
- 成功后 TanStack Router 自动重定向（`callbackURL` 处理）

### 验收标准

- [ ] 填写正确邮箱密码后登录成功，跳转到 `/`
- [ ] 错误密码显示错误提示，不跳转
- [ ] 登录按钮 loading 期间禁用
- [ ] `aria-busy="true"` 在 loading 时设置

### 验证命令

```bash
pnpm dev:web
pnpm dev:server
# 手动测试登录流程
pnpm check-types
```

### 风险点

无。

---

## TASK-009：设置页 `<ApiKeySection>` + `<RiskThresholdsSection>`

- [ ] TASK-009
预估：1h
依赖：TASK-005, TASK-007
涉及范围：`apps/web/src/routes/settings.tsx`，`apps/web/src/features/settings/` 下组件文件

### 目标

实现设置页，包含 Binance API Key 配置区块和风险阈值配置区块，两个区块各自独立保存。

### 输入文档

- `.wave/specs/auth-config/UI.md`（设置页布局）
- `.wave/specs/auth-config/SPEC.md` 第 5 节（组件规格）

### 允许修改范围

- `apps/web/src/routes/settings.tsx`
- `apps/web/src/features/settings/ApiKeySection.tsx`
- `apps/web/src/features/settings/RiskThresholdsSection.tsx`

### 禁止修改范围

- 不在任何位置展示完整 API Key 或 Secret
- Secret 输入框必须使用 `type="password"`

### 实现说明

**`<ApiKeySection>`**：
- 加载 `settings.getBinanceApiStatus`
- 已配置：显示脱敏 key `ABCD****WXYZ` + 「重新配置」按钮
- 未配置：API Key 输入框 + Secret 输入框（`type="password"`）+ 「保存」按钮
- 「重新配置」切换为输入模式
- 「清除 API 配置」按钮调用 `clearBinanceApi`
- 保存成功 → Toast「保存成功」+ invalidate query

**`<RiskThresholdsSection>`**：
- 加载 `settings.getRiskThresholds`
- 各字段有默认值提示
- 「保存风险设置」调用 `setRiskThresholds`，成功 → Toast「保存成功」

### 验收标准

- [ ] API Key 已配置时展示脱敏格式 `XXXX****XXXX`
- [ ] 「重新配置」后可重新输入，保存后脱敏展示
- [ ] 「清除」后 `isConfigured: false`，展示未配置状态
- [ ] 风险阈值保存成功后刷新页面数据仍保持

### 验证命令

```bash
pnpm dev:web
pnpm dev:server
pnpm check-types
pnpm check
```

### 风险点

无。
