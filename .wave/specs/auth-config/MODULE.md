# auth-config 模块

## 来源 PRD

`.wave/prd/INIT-PRD.md` — 第 7.1 节：用户认证与配置

## 关联需求

- **[F-001]** 用户登录：邮箱 + 密码登录（better-auth）
- **[F-002]** Binance API 配置：服务端加密存储 API Key 和 Secret（只读权限）
- **[F-003]** 风险阈值配置：连续亏损阈值、单日亏损比例、仓位上限

## 关联验收标准

- **[AC-016]** Binance API Key 服务端加密存储，前端仅显示脱敏信息，接口响应不返回完整 Secret
- **[AC-009]**（依赖此模块）连接 API 后可拉取 90 天订单

## 模块目标

为整个应用提供用户身份验证和账户配置能力：
1. 控制应用访问入口（登录门控）
2. 安全地存储和管理 Binance API 密钥
3. 存储用户个性化的风险提醒阈值

## 模块边界

**包含：**
- 登录/登出页面和逻辑
- 设置页（API Key 填写、风险阈值配置）
- 服务端 API Key 加密存储与读取
- better-auth 会话管理

**不包含：**
- Binance 数据拉取（属于 `order-review`）
- 风险触发逻辑（属于 `risk-alert`）
- 用户注册流程（MVP 假设：单用户，无注册页面；若需多用户则补充）

## 上游依赖

无（基础模块，无上游依赖）

## 下游影响

- **所有模块**：所有后端接口需要 better-auth session 认证
- **`order-review`**：Binance API Key 解密由此模块提供
- **`risk-alert`**：风险阈值配置由此模块存储和读取

## 待生成文档

- [ ] DESIGN.md — 登录流程、设置页用户流程
- [ ] UI.md — 登录页、设置页界面原型
- [ ] ARCH.md — better-auth 配置、API Key 加密方案、数据模型
- [ ] SPEC.md — 开发规格
- [ ] TASKS.md — 可执行任务列表
- [ ] TEST_REPORT.md — 测试报告
