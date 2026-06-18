# market-research 验证报告

> 生成时间：2026-06-18

## 验证命令执行结果

| 命令 | 结果 |
|---|---|
| `pnpm check-types` | ✅ 3/3 packages 通过 |
| `npx biome check <修改文件>` | ✅ 所有新建/修改文件通过 |

## TASK 完成状态

| 任务 | 状态 | 验证 |
|---|---|---|
| TASK-010：MemoryCache 缓存类 | ✅ | check-types, biome check |
| TASK-011：market-data.ts CoinGecko 适配器 | ✅ | check-types, biome check |
| TASK-012：macro-events.json + market.* tRPC 类型 | ✅ | check-types, biome check |
| TASK-013：market.getHotSectors 服务端实现 | ✅ | check-types, biome check |
| TASK-014：market.getMacroEvents + ai-client.ts | ✅ | check-types, biome check |
| TASK-015：market.getOverview 服务端实现 | ✅ | check-types, biome check |
| TASK-016：HotSectorsSection + SectorCard + TokenRow | ✅ | check-types, biome check |
| TASK-017：MacroEventsSection + MacroEventCard + SentimentLabel | ✅ | check-types, biome check |
| TASK-018：市场调研页组装 + TokenActionSheet + RefreshHeader + DisclaimerBanner | ✅ | check-types, biome check |

## 架构偏差说明

遵循 ADR-002（同 ADR-001），以下文件放在 `packages/api/src/lib/` 而非规格书指定的 `apps/server/src/lib/`：
- `cache.ts` → `packages/api/src/lib/cache.ts`
- `market-data.ts` → `packages/api/src/lib/market-data.ts`
- `ai-client.ts` → `packages/api/src/lib/ai-client.ts`
- `macro-events.json` → `packages/api/src/data/macro-events.json`

原因：tRPC appRouter 定义在 `packages/api`，无法 import `apps/server`（破坏 monorepo 边界）。

## 注意事项

- 运行时需要 PostgreSQL 数据库、`BINANCE_KEY_ENCRYPTION_SECRET`、CoinGecko（免费版无需 key）和 `ANTHROPIC_API_KEY` 环境变量。
- `ANTHROPIC_API_KEY` 未配置时，AI 解读返回 null，页面显示「AI 解读暂不可用」，不崩溃。
- CoinGecko 免费版限速 ~50 req/min，15min 缓存正确配置。
- 新增路由：`/_auth/market`，`/_auth/trade-plans/new`（存根，供 trade-plan 模块实现）。
