# SweetWave Module Map

> 更新日期：2026-06-18

## 来源 PRD

- `.wave/prd/INIT-PRD.md`（v1.0）

---

## 模块列表

| 模块 ID | 模块名 | 业务域 | 关联需求 | 优先级 | 状态 |
|---|---|---|---|---|---|
| `auth-config` | 用户认证与配置 | 基础设施 | F-001 ~ F-003 | P0 | planned |
| `market-research` | 行情调研 | 信息采集 | F-008 ~ F-012 | P0 | planned |
| `alpha-tracker` | Alpha 项目追踪 | 信息采集 | F-013 ~ F-017 | P0 | planned |
| `trade-plan` | 交易计划 | 交易管理 | F-018 ~ F-022 | P0 | planned |
| `order-review` | 订单同步与复盘 | 交易管理 | F-023 ~ F-028 | P0 | planned |
| `equity-curve` | 资金曲线分析 | 绩效分析 | F-029 ~ F-033 | P0 | planned |
| `risk-alert` | 风险提醒 | 风控 | F-034 ~ F-040 | P0 | planned |
| `dashboard` | 首页 Dashboard | 导航聚合 | F-004 ~ F-007 | P0 | planned |

---

## 推荐交付顺序

```
第一批（基础，无依赖）
  auth-config

第二批（并行，仅依赖 auth-config）
  market-research
  alpha-tracker
  trade-plan

第三批（依赖第二批）
  order-review  ← 依赖 trade-plan（计划关联）

第四批（依赖第三批）
  equity-curve  ← 依赖 order-review（订单数据）

第五批（依赖第二、三、四批）
  risk-alert    ← 依赖 order-review + trade-plan + equity-curve

第六批（聚合层）
  dashboard     ← 依赖 market-research + order-review + risk-alert
```

---

## 模块依赖

| 上游模块 | 下游模块 | 依赖说明 |
|---|---|---|
| `auth-config` | 所有模块 | 认证 session + Binance API Key 管理，所有接口需要认证 |
| `trade-plan` | `order-review` | 订单可关联到交易计划，复盘时自动填充开仓理由 |
| `order-review` | `equity-curve` | 资金曲线基于已同步的已平仓订单数据计算 |
| `order-review` | `risk-alert` | 风险提醒基于订单数据检测连续亏损/盈利/高频交易 |
| `trade-plan` | `risk-alert` | 风险提醒检测交易计划是否缺少止损 |
| `equity-curve` | `risk-alert` | 风险提醒参考资金曲线统计数据（单日亏损比例） |
| `market-research` | `dashboard` | Dashboard 展示行情摘要卡片 |
| `order-review` | `dashboard` | Dashboard 展示交易状态概览（今日盈亏） |
| `risk-alert` | `dashboard` | Dashboard 顶部显示风险横幅 |

---

## 跨模块约束

1. **AI 免责声明**：`market-research`、`alpha-tracker`、`order-review`（复盘页）、`equity-curve`（AI 总结）均需在 AI 分析区域展示免责声明文本。免责声明组件由 `@trade-loop/ui` 提供，统一样式。

2. **认证门控**：所有模块的后端接口均需用户登录态（better-auth session），未登录请求返回 401。

3. **API Key 访问边界**：Binance API Key 解密和调用仅在 `apps/server` 内进行，`auth-config` 负责存储，`order-review` 负责调用。前端任何接口响应不得返回完整 API Key 或 Secret。

4. **AI 调用统一入口**：所有 AI 大模型调用（行情解读、Alpha 状态判断、订单复盘、资金曲线总结）均由 `apps/server` 发起，不从前端直接调用 AI API。

5. **数据缓存策略**：外部行情数据（市场板块、Alpha 项目价格）需在服务端缓存，TTL 不低于 15 分钟，避免频繁触达外部 API 限流。

---

## 待确认问题

| # | 问题 | 影响模块 | 优先级 |
|---|---|---|---|
| Q1 | Binance API 密钥加密存储方案（AES+环境变量密钥 vs KMS） | `auth-config` | 高 |
| Q2 | 行情调研和 Alpha 项目价格数据来源（CoinGecko、Binance 行情 API 等） | `market-research`、`alpha-tracker` | 高 |
| Q3 | AI 大模型选型与调用方式（Claude API，服务端统一调用 vs 用户自带 Key） | `market-research`、`alpha-tracker`、`order-review`、`equity-curve` | 高 |
| Q4 | Binance Alpha 项目列表数据获取方式（官方 API、爬取、手动维护） | `alpha-tracker` | 高 |
| Q5 | MVP 是否支持多用户注册？ | `auth-config`、所有模块 | 中 |
| Q7 | 宏观事件来源（人工整理 vs 新闻 API vs AI 搜索） | `market-research` | 中 |
