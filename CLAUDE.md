# trade-loop — 项目规则

## 包管理器

pnpm@11.5.3（monorepo，workspace 协议）

## 常用命令

| 用途 | 命令 |
|---|---|
| 启动所有应用 | `pnpm dev` |
| 启动前端 | `pnpm dev:web` |
| 启动后端 | `pnpm dev:server` |
| 构建 | `pnpm build` |
| 类型检查 | `pnpm check-types` |
| Lint 检查 | `pnpm check` |
| 自动修复 Lint | `pnpm fix` |
| 推送 DB schema | `pnpm db:push` |
| 生成迁移文件 | `pnpm db:generate` |
| 执行迁移 | `pnpm db:migrate` |
| 打开 Drizzle Studio | `pnpm db:studio` |

## 架构

```
trade-loop/
├── apps/
│   ├── web/          # React SPA（Vite 8 + TanStack Router + TanStack Query + tRPC + Tailwind v4）
│   ├── server/       # Hono HTTP 服务端（tRPC + better-auth + Drizzle ORM）
│   └── fumadocs/     # 文档站（Next.js 16 + Fumadocs）
└── packages/
    ├── api/          # tRPC 路由定义（共享类型，前后端均引用）
    ├── auth/         # better-auth 配置
    ├── db/           # Drizzle ORM 模型 + PostgreSQL
    ├── config/       # 共享 TypeScript/工具链配置
    ├── env/          # Zod 环境变量验证
    └── ui/           # 共享 UI 组件库
```

### 架构边界

- `@trade-loop/api` 是前后端共享的类型契约，不得在此引入业务逻辑。
- `@trade-loop/db` 仅由 `@trade-loop/api` 和 `apps/server` 引用，不得从前端直接访问。
- `apps/web` 只通过 tRPC 调用后端，不得直接访问数据库或 auth 内部。
- 环境变量统一由 `@trade-loop/env` 验证后导出，不得直接读取 `process.env`（未验证）。

## AI Coding 规则

- 修改 schema 后必须运行 `pnpm db:generate`，不要直接 push 到生产。
- 所有代码提交前运行 `pnpm fix` 确保 Ultracite/Biome 合规。
- 新包必须遵循现有 workspace 导出格式（`exports` 字段 + `.` 和 `./*`）。
- 新增路由在 `@trade-loop/api` 中定义，前后端通过 tRPC 类型推断保持同步。
- 详细代码风格规则见 `.claude/CLAUDE.md`（Ultracite 标准）。

## 禁止操作

- 禁止直接修改 `.env` 文件内容提交到 git。
- 禁止跳过 husky hooks（`--no-verify`）。
- 禁止在 `apps/web` 中直接 import `@trade-loop/db` 或 `@trade-loop/auth`。
- 禁止在生产环境直接执行 `pnpm db:push`（应通过迁移文件）。
- 禁止使用 `any` 类型（用 `unknown` 替代）。
