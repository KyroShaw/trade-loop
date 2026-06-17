# alpha-tracker 开发规格文档

## 1. 输入文档

- `.wave/prd/INIT-PRD.md` F-013 ~ F-017, AC-004 ~ AC-005, AC-017
- `.wave/specs/alpha-tracker/MODULE.md`
- `.wave/specs/alpha-tracker/DESIGN.md`
- `.wave/specs/alpha-tracker/UI.md`
- `.wave/specs/alpha-tracker/ARCH.md`

---

## 2. 功能拆解

| 功能 ID | 功能描述 | 对应需求 | 层次 |
|---|---|---|---|
| AT-F1 | Alpha 项目列表展示（≥10 个，含价格/涨跌幅/成交量） | F-013, AC-004 | 后端 + 前端 |
| AT-F2 | 历史高点回撤展示（ATH drawdown %） | F-014 | 后端 + 前端 |
| AT-F3 | 横盘时间展示（consolidationDays 估算值） | F-015 | 后端 + 前端 |
| AT-F4 | AI 状态判断（底部盘整/启动初期/已拉升/高风险） | F-016 | 后端 + 前端 |
| AT-F5 | 按 AI 状态标签筛选（前端过滤，无后端请求） | F-017, AC-005 | 前端 |
| AT-F6 | 项目卡片展开 AI 判断依据 | F-016 | 前端 |
| AT-F7 | 「创建交易计划」跳转（携带 `?symbol=TOKEN`） | F-016 | 前端 |
| AT-F8 | 服务端内存缓存（项目列表 TTL 15min，AI 状态 TTL 1h，K 线 TTL 1h） | F-013 ~ F-016 | 后端 |
| AT-F9 | Alpha 项目列表来源（MVP：手动维护 JSON 文件） | F-013 | 后端 |
| AT-F10 | 免责声明横幅 | F-013 ~ F-016, AC-017 | 前端 |

---

## 3. 模块边界

**此模块负责**：
- `alpha.*` tRPC procedures 的定义和实现
- Alpha 项目列表 JSON 文件（`apps/server/src/data/alphaProjects.json`）
- ATH 回撤和横盘时间的计算逻辑（服务端）
- AI 状态标签批量生成（服务端）
- 复用 `market-research` 的 `marketData.ts` 适配器（不重复实现）

**此模块不负责**：
- `marketData.ts` 适配器的实现（由 `market-research` 模块创建，此模块复用）
- 用户认证
- 数据持久化（MVP 阶段）

---

## 4. 路由设计

| 路由 | 页面 | 访问规则 |
|---|---|---|
| `/alpha` | Alpha 项目页 | 需登录 |

**URL 状态**：当前筛选状态保存在 URL search param `?status=bottom-consolidation`，刷新后保留。

---

## 5. 组件设计

### Alpha 项目页组件树

```
<AlphaPage>
  <DisclaimerBanner />
  <RefreshHeader title="Alpha 项目追踪" cachedAt={...} onRefresh={...} />
  <StatusFilterBar
    filters={["all", "bottom-consolidation", "early-launch", "pumped", "high-risk"]}
    counts={...}           // 各状态数量
    selected={urlParam}
    onChange={updateUrl}
  />
  <ProjectGrid>
    <AlphaProjectCard × N>
      <AiStatusBadge status={...} />
      <DrawdownBadge drawdownPercent={...} />
      <ConsolidationBadge days={...} />
      [展开 AI 判断依据]
      <Button onClick={() => navigate(`/trade-plans/new?symbol=${symbol}`)}>
        创建交易计划
      </Button>
    </AlphaProjectCard>
  </ProjectGrid>
```

### 关键组件规格

**`<StatusFilterBar>`**
- Props: `filters, counts, selected, onChange`
- `role="tablist"` + 每个 Tab `role="tab" aria-selected`
- 使用 URL search param 驱动（不用 useState，避免刷新丢失）
- AI 状态不可用时（`aiStatus: null`）非 `all` 标签置灰，`title="AI 状态分析暂不可用"`

**`<AlphaProjectCard>`**
- Props: `project: AlphaProject`
- 默认折叠 AI 理由（`aria-expanded={false}`）
- 展开区有 `bg-muted/50` 背景区分
- loading 状态：整体 Skeleton（卡片同等高度）
- 价格数据缺失时显示「—」

**`<AiStatusBadge>`**
- Props: `status: "bottom-consolidation" | "early-launch" | "pumped" | "high-risk" | null`
- 颜色映射（见 UI.md）：底部盘整=蓝，启动初期=绿，已拉升=琥珀，高风险=红
- `null` 时显示「—」灰色

**`<DrawdownBadge>`**
- Props: `percent: number | null`
- 格式：`▼78.3%`，始终红色（下跌指标）
- `aria-label="距历史最高点下跌78.3%"`

**`<ConsolidationBadge>`**
- Props: `days: number | null`
- 格式：`~45 天（估算）`，`null` 时显示 `—`

---

## 6. 界面与原型约束

- 项目列表：桌面端 `grid-cols-2`，等宽双列
- 筛选标签栏：`overflow-x-auto no-scrollbar` 水平滚动
- 卡片排序：底部盘整优先（服务端返回时按 `aiStatus` 排序，`bottom-consolidation` 排最前）
- 筛选在前端完成，不重新请求服务端
- 筛选无结果时显示「暂无「XX」状态的项目 [查看全部项目]」

---

## 7. 状态管理

| 状态 | 位置 | Query Key | staleTime | 说明 |
|---|---|---|---|---|
| Alpha 项目列表 | TanStack Query | `['alpha', 'projects']` | 15min | 全量拉取，前端筛选 |
| 当前筛选状态 | URL search param `?status=...` | — | — | 刷新保留 |
| 展开的卡片 IDs | `useState<Set<string>>` | — | — | 局部状态 |

**筛选逻辑**（前端纯函数）：
```
const filtered = projects.filter(p =>
  selectedStatus === 'all' || p.aiStatus === selectedStatus
);
```

**状态计数**（前端计算）：
```
const counts = {
  'bottom-consolidation': projects.filter(p => p.aiStatus === 'bottom-consolidation').length,
  ...
}
```

---

## 8. API 使用方式

### 后端实现

**`alpha.getProjects`**
- 步骤：
  1. 读取 `alphaProjects.json`（项目基础信息）
  2. 检查缓存 `"alpha:projectList"`（15min TTL）
  3. 缓存未命中 → 批量调用 `marketData.getTokenPrice` + `getTokenOHLCV` → 计算 ATH 回撤和横盘时间
  4. 检查缓存 `"alpha:aiStatus"`（1h TTL）
  5. AI 状态缓存未命中 → 批量 AI 调用（所有项目一次性调用）→ 缓存结果
  6. 合并数据，按 `bottom-consolidation` 优先排序后返回
- 返回：`{ projects: AlphaProject[], cachedAt, disclaimer }`

**ATH 回撤计算**：
- 从 OHLCV 历史数据提取最大高点
- `athDrawdownPercent = (ATH - currentPrice) / ATH * 100`

**横盘时间计算**：
- 获取 90 天日线 K 线
- 当前价格 ±15% 为价格区间
- 从最近一天向前统计，连续在该区间内的天数即为 `consolidationDays`

**AI 状态判断批量 Prompt**（详见 ARCH.md 第 5 节）：
- 状态定义内置于 Prompt
- 输出格式：JSON 数组 `[{ symbol, status, reason }]`

### 前端调用

```
const { data, isLoading } = trpc.alpha.getProjects.useQuery(undefined, {
  staleTime: 15 * 60 * 1000,
});
```

筛选在客户端完成，无 `input` 参数传服务端。

---

## 9. 数据模型使用方式

此模块无持久化数据模型（MVP 阶段）。

**`alphaProjects.json`** 格式（`apps/server/src/data/alphaProjects.json`）：
```json
[
  {
    "symbol": "TOKEN1",
    "name": "Project One",
    "binanceAlphaId": "optional"
  }
]
```

**`MemoryCache` 缓存 key**：
- `"alpha:projectList"` — TTL 15min，存价格/成交量/ATH 数据
- `"alpha:klines:{symbol}"` — TTL 1h，存 90 天日线 K 线
- `"alpha:aiStatus"` — TTL 1h，存所有项目 AI 状态标签结果

---

## 10. Error / Loading / Empty 状态

| 场景 | 处理方式 |
|---|---|
| 项目列表加载中 | 6 个 Skeleton 卡片（`grid-cols-2`，3 行） |
| 行情 API 失败 | 返回缓存数据或价格字段显示「—」，页面不崩溃 |
| AI 状态判断失败 | `aiStatus: null`，`<StatusFilterBar>` 非全部标签置灰，提示「AI 状态分析暂不可用」|
| 某 Token K 线缺失 | `consolidationDays: null`，`<ConsolidationBadge>` 显示「—」|
| 筛选结果为空 | 内容区「暂无「XX」状态的项目」+ 「查看全部项目」按钮 |
| 手动刷新中 | `RefreshHeader` 刷新按钮旋转动画 |

---

## 11. 安全与权限约束

- 所有 `alpha.*` procedures 需要 session 认证
- AI API Key 和行情 API Key 仅在服务端环境变量，不下发前端
- `disclaimer` 字段由服务端返回，前端必须展示，不可绕过

---

## 12. 性能约束

- Alpha 项目总量 < 100 个，前端筛选无性能问题
- K 线历史数据请求量大，缓存 TTL 1h（减少 API 调用）
- AI 批量调用：所有项目一次性打包到单个 AI 请求，不逐项调用
- 服务端缓存命中时响应 < 200ms

---

## 13. 测试策略

| 测试类型 | 测试点 |
|---|---|
| 单元测试 | ATH 回撤计算：给定价格历史，返回正确 `athDrawdownPercent` |
| 单元测试 | 横盘时间计算：给定 K 线数组，返回连续在区间内的天数 |
| 单元测试 | `alpha.getProjects` 缓存命中时不调用外部 API |
| 单元测试 | AI 状态失败时 `aiStatus: null`，不抛出异常 |
| 集成测试 | 展示 ≥ 10 个 Alpha 项目，含价格/涨跌幅/历史高点回撤（AC-004） |
| 集成测试 | 按「底部盘整」筛选后列表正确过滤，计数正确（AC-005） |

---

## 14. 禁止修改范围

- 不重复实现 `marketData.ts` 适配器，直接从 `market-research` 模块复用
- 不在前端执行 ATH 回撤或横盘时间计算
- 不在前端直接调用行情 API 或 AI API
- `<DisclaimerBanner>` 不允许从 UI 上移除

---

## 15. 验收标准

- [ ] Alpha 项目页展示 ≥ 10 个项目，含价格、涨跌幅、历史高点回撤（AC-004）
- [ ] 按 AI 状态标签筛选后列表正确更新，计数徽章正确（AC-005）
- [ ] AI 状态标签的颜色符合 UI.md 定义（底部盘整=蓝/启动初期=绿/已拉升=琥珀/高风险=红）
- [ ] 「创建交易计划」按钮跳转到 `/trade-plans/new?symbol=TOKEN`，symbol 正确传参
- [ ] 筛选状态保存在 URL，刷新后筛选条件不丢失
- [ ] AI 状态不可用时非 `all` 筛选标签置灰，页面不崩溃
- [ ] 页面含免责声明（AC-017）
