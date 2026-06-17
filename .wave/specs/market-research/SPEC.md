# market-research 开发规格文档

## 1. 输入文档

- `.wave/prd/INIT-PRD.md` F-008 ~ F-012, AC-001 ~ AC-003, AC-017
- `.wave/specs/market-research/MODULE.md`
- `.wave/specs/market-research/DESIGN.md`
- `.wave/specs/market-research/UI.md`
- `.wave/specs/market-research/ARCH.md`

---

## 2. 功能拆解

| 功能 ID | 功能描述 | 对应需求 | 层次 |
|---|---|---|---|
| MR-F1 | 热门板块列表展示（≥5个，含热度趋势标签） | F-008, AC-001 | 后端 + 前端 |
| MR-F2 | 每个板块展示 ≥3 个龙头 Token（含价格和 24h 涨跌幅） | F-009, AC-002 | 后端 + 前端 |
| MR-F3 | 板块卡片展开/折叠（展开显示更多 Token） | F-009 | 前端 |
| MR-F4 | 宏观事件列表（≥5 条，含 AI 情绪标签） | F-010, AC-003 | 后端 + 前端 |
| MR-F5 | 宏观事件 AI 解读（按需展开） | F-011 | 后端 + 前端 |
| MR-F6 | 服务端内存缓存（热门板块 TTL 15min，宏观事件 AI 解读 TTL 1h） | F-008 ~ F-011 | 后端 |
| MR-F7 | Token 点击 ActionSheet（查看价格，跳转创建计划） | F-009 | 前端 |
| MR-F8 | 手动刷新（重新拉取服务端数据，清除前端缓存） | F-008 ~ F-011 | 前端 |
| MR-F9 | 免责声明横幅（所有 AI 分析必须展示） | F-012, AC-017 | 前端 |
| MR-F10 | Dashboard 市场概览摘要（`market.getOverview` 供 dashboard 复用） | F-004 | 后端 |

---

## 3. 模块边界

**此模块负责**：
- `market.*` tRPC procedures 的定义和实现
- 服务端内存缓存（`MemoryCache` 类）
- 行情数据 API 适配器（`apps/server/src/lib/marketData.ts`，供 `alpha-tracker` 复用）
- 宏观事件静态 JSON 数据文件的维护（`apps/server/src/data/macroEvents.json`）
- AI 宏观事件解读（服务端调用）
- `@trade-loop/ui` 中 `<DisclaimerBanner>` 组件

**此模块不负责**：
- Alpha 项目专项数据（由 `alpha-tracker` 负责）
- 用户认证（复用 `auth-config`）
- 行情数据的持久化（仅内存缓存）

---

## 4. 路由设计

| 路由 | 页面 | 访问规则 |
|---|---|---|
| `/market` | 行情调研页 | 需登录（TanStack Router 全局守卫） |

---

## 5. 组件设计

### 行情调研页组件树

```
<MarketPage>
  <DisclaimerBanner />         (@ @trade-loop/ui，页面顶部固定)
  <RefreshHeader title="行情调研" cachedAt={...} onRefresh={...} />
  <HotSectorsSection>
    <SectorCard × N>
      <TrendBadge />           (升温/降温/持平)
      <TokenRow × M />
      [展开/折叠]
    </SectorCard>
  </HotSectorsSection>
  <MacroEventsSection>
    <MacroEventCard × N>
      <SentimentLabel />       (利多/利空/中性/不确定)
      <AiReasoningCollapsible /> (展开 AI 解读)
    </MacroEventCard>
  </MacroEventsSection>
  <TokenActionSheet />         (Token 点击后的操作面板)
```

### 关键组件规格

**`<SectorCard>`**
- Props: `sector: { id, name, trend, topTokens }`
- 默认折叠（显示前 3 个 Token）
- 展开后显示最多 10 个 Token
- `aria-expanded` 状态联动

**`<MacroEventCard>`**
- Props: `event: { id, title, summary, occurredAt, aiSentiment, aiReasoning }`
- 默认折叠 AI 解读，点击展开
- `aiSentiment` 驱动 `<SentimentLabel>` 颜色（见 UI.md）

**`<TokenActionSheet>`**
- 点击 `<TokenRow>` 后显示，传入 `symbol + price + change24h`
- 操作：「创建交易计划」→ `navigate('/trade-plans/new?symbol=TOKEN')`
- ESC 或点击蒙层关闭

**`<RefreshHeader>`**
- Props: `title, cachedAt: string | null, onRefresh: () => void`
- `cachedAt` 计算「更新于 X 分钟前」

---

## 6. 界面与原型约束

- 免责声明横幅固定在行情页顶部（`sticky top-0 z-10`），不随页面内容滚动遮挡
- 热门板块卡片：桌面端 `grid-cols-3`，每列等宽
- 宏观事件：单列全宽，时间倒序
- `<SentimentLabel>` 颜色：利多=`text-green-600 bg-green-50`，利空=`text-red-600 bg-red-50`，中性=`text-gray-500 bg-gray-50`，不确定=`text-yellow-600 bg-yellow-50`
- `<TrendBadge>` 图标：升温=🔥，降温=↓，持平=→
- 涨跌幅颜色惯例：与项目全局保持一致（待确认 D3，MVP 假设绿涨红跌）

---

## 7. 状态管理

| 状态 | 位置 | Query Key | staleTime | 说明 |
|---|---|---|---|---|
| 热门板块数据 | TanStack Query | `['market', 'hotSectors']` | 15min | 与服务端 TTL 对齐 |
| 宏观事件数据 | TanStack Query | `['market', 'macroEvents']` | 60min | AI 解读缓存 1h |
| 市场概览摘要 | TanStack Query | `['market', 'overview']` | 15min | Dashboard 共享 |
| ActionSheet 当前 Token | `useState<Token | null>` | — | — | 组件内局部状态 |
| 板块展开/折叠 | `useState<Set<string>>` | — | — | 记录哪些板块已展开 |
| 宏观事件展开/折叠 | `useState<Set<string>>` | — | — | 记录哪些事件已展开 |

**手动刷新实现**：调用 `queryClient.invalidateQueries(['market'])` 使所有 market 相关缓存失效，触发重新 fetch。

---

## 8. API 使用方式

### 后端实现（`apps/server`）

**`market.getOverview`**（供 Dashboard 使用）
- 从内存缓存获取热门板块 top 3 + 调用 AI 生成一句话总结
- 返回：`{ topSectors: [{ name, trend }], aiOneLiner: string }`

**`market.getHotSectors`**
- 检查缓存 key `"market:hotSectors"`
- 缓存命中 → 直接返回
- 缓存未命中 → 调用行情 API（`marketData.ts` 适配器） → 写缓存 → 返回
- 返回包含 `cachedAt` 字段

**`market.getMacroEvents`**
- 读取 `apps/server/src/data/macroEvents.json`
- 检查缓存 key `"market:macroAiInterpretations"`
- AI 解读缓存未命中 → 批量调用 AI API → 合并结果 → 缓存 1h
- 返回包含 `disclaimer` 字段

### 前端调用

```
// 并行发起，不串行
const { data: sectors } = trpc.market.getHotSectors.useQuery(undefined, { staleTime: 15 * 60 * 1000 });
const { data: macroEvents } = trpc.market.getMacroEvents.useQuery(undefined, { staleTime: 60 * 60 * 1000 });
```

### `marketData.ts` 适配器（共享）

文件：`apps/server/src/lib/marketData.ts`

```
getHotCategories(): Promise<Category[]>       // 行情 API 调用（假设 CoinGecko /coins/categories）
getTokensByCategory(id: string): Promise<Token[]>  // 假设 CoinGecko /coins/markets?category=id
getTokenPrice(symbol: string): Promise<number>
getTokenOHLCV(symbol: string, days: number): Promise<OHLCV[]>  // Alpha 模块复用
```

---

## 9. 数据模型使用方式

此模块无持久化数据模型，所有数据来自外部 API + 内存缓存。

**`MemoryCache` 类**（`apps/server/src/lib/cache.ts`）：
- 所有模块共享同一个 `MemoryCache` 实例（单例）
- 缓存 key 格式：`"market:hotSectors"`, `"market:macroEvents"`, `"market:macroAiInterpretations"`

**宏观事件静态 JSON**（`apps/server/src/data/macroEvents.json`）格式：
```json
[
  {
    "id": "evt-001",
    "title": "...",
    "summary": "...",
    "occurredAt": "2026-06-18",
    "category": "macro"
  }
]
```
AI 解读字段（`aiSentiment`, `aiReasoning`）在运行时由 AI API 生成后合并。

---

## 10. Error / Loading / Empty 状态

| 场景 | 处理方式 |
|---|---|
| `getHotSectors` 加载中 | 3 个 Skeleton 卡片（同等高度占位）|
| `getMacroEvents` 加载中 | 3 条 Skeleton 事件行 |
| 行情 API 失败，缓存有数据 | 返回缓存数据，`RefreshHeader` 显示「数据可能不是最新」提示 |
| 行情 API 失败，缓存为空 | `getHotSectors` 返回 503，前端显示「市场数据暂时不可用 [重试]」|
| AI 解读生成失败 | `aiSentiment: null`，`aiReasoning: null`，前端 `<MacroEventCard>` 展开区显示「AI 解读暂不可用」|
| 刷新中 | `RefreshHeader` 刷新按钮旋转动画 |
| 宏观事件为空（JSON 为空数组）| 显示「暂无近期宏观事件」空态 |

---

## 11. 安全与权限约束

- 所有 `market.*` procedures 需要 session 认证（`UNAUTHORIZED` 保护）
- AI API Key 存储在服务端环境变量，通过 `@trade-loop/env` 验证
- 行情 API Key（如 CoinGecko）存储在服务端环境变量
- 所有响应的免责声明文字必须来自服务端返回（`disclaimer` 字段），不在前端硬编码

---

## 12. 性能约束

- 行情调研页首屏目标时间 < 3 秒（PRD 非功能需求）
- 服务端缓存命中时接口响应 < 100ms
- 前端 `getHotSectors` 和 `getMacroEvents` 并行发起（不串行）
- `marketData.ts` 适配器对外部 API 的每次调用都必须先检查缓存
- CoinGecko 请求频次控制：15min 缓存下，每 15min 最多触发一次实际 API 调用

---

## 13. 测试策略

| 测试类型 | 测试点 |
|---|---|
| 单元测试 | `MemoryCache`：`set` + `get`；TTL 过期后返回 null |
| 单元测试 | `market.getHotSectors`：缓存命中时不调用外部 API |
| 单元测试 | `market.getMacroEvents`：AI 失败时返回 `aiSentiment: null` 而非抛出 |
| 单元测试 | AI Prompt 构造：事件列表正确传入，输出 JSON 格式 |
| 集成测试 | 热门板块展示 ≥ 5 个板块，每个板块 ≥ 3 个 Token（AC-001, AC-002） |
| 集成测试 | 宏观事件展示 ≥ 5 条，每条含情绪标签（AC-003） |
| E2E 测试 | 刷新按钮点击 → 页面数据更新 |

---

## 14. 禁止修改范围

- 不在前端直接调用 AI API 或行情 API
- 不把 `marketData.ts` 适配器放在任何前端可引用的 package 中
- 不修改其他模块的 tRPC procedure 定义
- `<DisclaimerBanner>` 不允许从 UI 上隐藏或绕过

---

## 15. 验收标准

- [ ] 行情调研页展示 ≥ 5 个热门板块，每个板块含热度趋势标签（AC-001）
- [ ] 每个热门板块下展示 ≥ 3 个 Token，含价格和 24h 涨跌幅（AC-002）
- [ ] 宏观事件列表展示 ≥ 5 条，每条含 AI 情绪判断标签和理由（AC-003）
- [ ] 页面含「本内容仅作为辅助参考，不构成投资建议」免责声明（AC-017）
- [ ] 服务端缓存命中时接口响应 < 100ms；首次加载（缓存冷启动）< 3 秒
- [ ] AI 解读失败时页面不崩溃，显示「AI 解读暂不可用」提示
- [ ] Token 点击 ActionSheet 正确显示价格，「创建交易计划」跳转携带 `?symbol=TOKEN` 参数
- [ ] 手动刷新后 `RefreshHeader` 更新「更新于 0 分钟前」
