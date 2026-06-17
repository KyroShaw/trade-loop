# auth-config — 技术架构

> 来源：`.wave/prd/INIT-PRD.md` | `.wave/specs/auth-config/MODULE.md`
> 更新日期：2026-06-18

---

## 1. 架构概览

```
apps/web (React SPA)
  └── 设置页 / 登录页
      └── tRPC Client (TanStack Query)

apps/server (Hono)
  └── better-auth handler (/api/auth/*)
  └── tRPC router: settings.*
      └── @trade-loop/auth  ← better-auth 配置
      └── @trade-loop/db    ← 用户、session、设置表
      └── API Key 加密/解密工具函数（仅服务端可用）
```

---

## 2. 技术层定义

### 前端（apps/web）

| 职责 | 实现方式 |
|---|---|
| 登录表单 | React Hook Form + Zod schema 校验 |
| 登录请求 | better-auth 官方 Client（`createAuthClient`） |
| Session 读取 | better-auth Client 提供的 `useSession` hook |
| 设置页表单 | React Hook Form，通过 tRPC mutation 提交 |
| API Key 展示 | 仅显示脱敏版本（前 4 位 + `****` + 后 4 位） |
| 路由守卫 | TanStack Router `beforeLoad` 检查 session，未登录重定向 `/login` |

### 后端（apps/server）

| 职责 | 实现方式 |
|---|---|
| 认证路由 | better-auth 的 `auth.handler`，挂载到 Hono `/api/auth/*` |
| Session 验证中间件 | better-auth `getSession`，在 tRPC context 中注入 user |
| API Key 加密 | AES-256-GCM，密钥来自环境变量 `BINANCE_KEY_ENCRYPTION_SECRET` |
| tRPC settings 路由 | 读写用户设置（API Key、风险阈值） |

### 数据层（@trade-loop/db）

新增表，见第 5 节数据模型。

---

## 3. API 契约（tRPC Procedures）

所有 `settings.*` 过程需要已登录 session，否则抛出 `UNAUTHORIZED`。

```typescript
// @trade-loop/api 中定义

settings.getBinanceApiStatus
  → { isConfigured: boolean; maskedKey: string | null }
  // maskedKey 格式："ABCD****WXYZ"

settings.setBinanceApi
  input: { apiKey: string; apiSecret: string }
  → { success: boolean }
  // 服务端加密后写入 DB；不返回解密后的值

settings.clearBinanceApi
  → { success: boolean }

settings.getRiskThresholds
  → {
      consecutiveLossThreshold: number;   // 默认 3
      consecutiveWinThreshold: number;    // 默认 5
      dailyLossLimitPercent: number;      // 默认 5
      positionSizeLimitPercent: number;   // 默认 20
      highFreqTradeCount: number;         // 默认 10（24h 内）
    }

settings.setRiskThresholds
  input: 同上结构（partial update）
  → { success: boolean }
```

### better-auth 端点（HTTP，非 tRPC）

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/auth/sign-in/email` | 邮箱密码登录 |
| POST | `/api/auth/sign-out` | 登出 |
| GET | `/api/auth/get-session` | 获取当前 session |

---

## 4. 加密方案

**算法**：AES-256-GCM（对称加密，可解密，比 hash 更适合需要还原明文的场景）

**密钥管理**：
- 加密密钥存储在服务端环境变量 `BINANCE_KEY_ENCRYPTION_SECRET`（32 字节随机字符串）
- 通过 `@trade-loop/env` 的 Zod schema 强制校验，服务器启动时若缺失则报错退出
- 密钥不写入数据库，不暴露给前端

**存储格式**：
```
binanceApiKeyEncrypted: "<iv_hex>:<authTag_hex>:<ciphertext_hex>"
binanceApiSecretEncrypted: "<iv_hex>:<authTag_hex>:<ciphertext_hex>"
```

**解密时机**：仅在 `order-review` 模块需要调用 Binance API 时，在服务端内存中解密，使用后即释放，不缓存解密后的明文。

**待确认（Q1）**：MVP 阶段使用环境变量管理加密密钥；若后续有多用户或合规要求，可迁移到 KMS（如 AWS KMS 或 HashiCorp Vault）。当前架构设计为密钥管理方式可替换（抽象为 `encryptApiKey(key)` / `decryptApiKey(encrypted)` 函数）。

---

## 5. 数据模型

```sql
-- better-auth 自动管理 users 和 sessions 表（不手写）

-- 用户设置表（Drizzle schema）
user_settings (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         text NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  -- Binance API（加密存储）
  binance_api_key_encrypted    text,
  binance_api_secret_encrypted text,
  -- 风险阈值配置
  consecutive_loss_threshold   integer NOT NULL DEFAULT 3,
  consecutive_win_threshold    integer NOT NULL DEFAULT 5,
  daily_loss_limit_percent     numeric(5,2) NOT NULL DEFAULT 5.00,
  position_size_limit_percent  numeric(5,2) NOT NULL DEFAULT 20.00,
  high_freq_trade_count        integer NOT NULL DEFAULT 10,
  -- 元数据
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
)
```

**设计决策**：`user_settings` 使用 `UNIQUE` 约束保证每个用户只有一条设置记录，通过 `INSERT ... ON CONFLICT DO UPDATE` 实现 upsert。

---

## 6. 状态管理（前端）

| 状态 | 存储位置 | 说明 |
|---|---|---|
| 登录 session | better-auth Client 内部（`useSession` hook） | 全局可用，TanStack Router 路由守卫读取 |
| Binance API 配置状态 | TanStack Query（`settings.getBinanceApiStatus`） | 设置页和 Dashboard 均可读取 |
| 风险阈值 | TanStack Query（`settings.getRiskThresholds`） | 设置页读取 + 修改后 invalidate |
| 表单状态 | React Hook Form local state | 仅在设置页组件内部 |

**路由守卫逻辑**：
```
TanStack Router beforeLoad:
  → session 存在 → 正常进入
  → session 不存在 → redirect('/login')
  → login 页：session 存在 → redirect('/dashboard')
```

---

## 7. 安全与约束

- **API Key 绝不出现在**：HTTP 响应 body、日志、错误信息、前端 bundle 中
- **登录失败处理**：better-auth 内置错误处理，MVP 阶段不做额外限速（后续可加 rate limit）
- **HTTPS**：所有生产环境请求强制 HTTPS（部署层配置，非应用层）
- **Cookie 安全**：better-auth session cookie 设置 `httpOnly: true`、`sameSite: 'lax'`、生产环境 `secure: true`
- **MVP 假设（A1）**：单用户模式，无需实现用户注册页面；直接在数据库 seed 一个初始用户，或通过 better-auth CLI 创建

---

## 8. 错误处理

| 场景 | 处理方式 |
|---|---|
| session 不存在 | tRPC context 注入时设 `user: null`，protected procedure 抛 `UNAUTHORIZED` |
| API Key 加密失败 | 服务端 500，不写入数据库，前端显示"保存失败，请重试" |
| 解密失败 | 视为 API Key 未配置，返回 `isConfigured: false` |
| 风险阈值非法值 | Zod input 校验拦截，返回 `BAD_REQUEST` |

---

## 9. monorepo 边界

| 包 | 职责 |
|---|---|
| `@trade-loop/auth` | better-auth 实例配置（`auth` 对象），导出给 `apps/server` 使用 |
| `@trade-loop/db` | `userSettings` Drizzle schema 定义 |
| `@trade-loop/api` | `settings.*` tRPC procedures 定义（类型契约） |
| `@trade-loop/env` | `BINANCE_KEY_ENCRYPTION_SECRET` 等环境变量验证 |
| `apps/server` | better-auth handler 挂载、tRPC settings 实现、加解密工具函数 |
| `apps/web` | 登录页、设置页、路由守卫 |

加解密工具函数写在 `apps/server/src/lib/crypto.ts`，**不放在任何可被前端引用的 package 中**。

---

## 10. 待确认问题

| # | 问题 | 当前假设 |
|---|---|---|
| Q1 | API Key 加密密钥管理方案 | MVP 使用环境变量，接口抽象为可替换 |
| Q5 | MVP 是否支持多用户 | 假设单用户，无注册页面，通过 seed 创建初始账户 |
