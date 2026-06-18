# LESSONS — 跨任务经验沉淀

> 只记录非显而易见的架构决策、踩坑记录和业务规则确认，不写常规流水账。

## 架构决策

<!-- 示例格式：
### [ADR-001] 使用 tRPC 替代 REST
- **决策**：前后端通信统一走 tRPC，类型定义在 `@trade-loop/api`。
- **原因**：端到端类型安全，减少手写类型同步。
- **约束**：API 包不得引入业务逻辑，只做类型契约。
-->

## 踩坑记录

### [PIT-002] TypeScript strict 模式数组解构类型为 `T | undefined`

- **现象**：`const [a, b, c] = parts` 其中 `parts: string[]`，TypeScript 推断 `a/b/c` 为 `string | undefined`。
- **原因**：项目启用了 `noUncheckedIndexedAccess`（或类似配置）。
- **修复**：先做长度检查（`if (parts.length !== 3) throw`），再用 `parts[0] as string` 类型断言。长度检查前置保证断言安全。

### [PIT-001] `pnpm check`（ultracite）全局调用失败

- **现象**：`pnpm check` 报错 `Found a nested root configuration` in `apps/fumadocs/biome.json`，非任务引入。
- **影响**：无法直接用 `pnpm check` 验证变更是否合规。
- **绕过方式**：对修改的文件单独运行 `npx biome check <file>`；类型安全用 `pnpm check-types`。
- **根本修复**：需要在 `apps/fumadocs/biome.json` 中去掉 root 配置或运行 `biome migrate --write`，但这属于独立修复任务，不在 auth-config 范围内。

## 架构决策

### [ADR-001] 加解密函数放在 `@trade-loop/api/src/lib/` 而非仅在 `apps/server`

- **决策**：`packages/api/src/lib/crypto.ts` 包含加解密实现；`apps/server/src/lib/crypto.ts` 镜像（供 order-review 使用）。
- **原因**：`@trade-loop/api` 的路由实现（settings router）需要调用加解密，而 `AppRouter` 类型必须从 api 包导出供前端 `import type`。如果把实现移到 `apps/server`，需要重构整个 appRouter 架构。
- **约束**：前端只做 `import type { AppRouter }` —— api 包的运行时代码不会进入浏览器 bundle；`node:crypto` 只在服务端执行。
- **order-review 调用**：order-review 模块调用 `apps/server/src/lib/crypto.ts` 中的镜像版本。

### [ADR-002] market-research 模块的服务端 lib 文件放在 `packages/api/src/lib/`

- **决策**：`cache.ts`、`market-data.ts`、`ai-client.ts` 和 `macro-events.json` 均放在 `packages/api/src/`，而非规格书指定的 `apps/server/src/`。
- **原因**：与 ADR-001 相同——tRPC `appRouter` 定义在 `packages/api/src/routers/`，而路由实现需要导入这些 lib；`apps/server` 依赖 `packages/api`（单向依赖），api 包无法反向 import apps/server。
- **约束**：前端仍只做 `import type { AppRouter }`，这些 lib 的运行时代码不会进入浏览器 bundle。alpha-tracker 模块可直接 import `packages/api/src/lib/market-data.ts`（共享 CoinGecko 适配器）。

### [ADR-003] tRPC queryOptions 中的 staleTime 传参方式

- **现象**：`trpc.market.getHotSectors.queryOptions({ staleTime: ... })` 导致 TS2769 类型错误，因为无 input 的过程会把第一个参数当作 input。
- **正确写法**：`useQuery({ ...trpc.market.getHotSectors.queryOptions(), staleTime: ... })`（展开 queryOptions 后追加 staleTime）。

## 业务规则确认

<!-- 记录已与用户确认的业务规则，防止后续被误改 -->
