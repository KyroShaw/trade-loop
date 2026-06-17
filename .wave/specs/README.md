# specs/ — 模块开发规格

> 每个模块的规格文档存放在独立子目录，由 `/sw-arch`、`/sw-spec`、`/sw-task` 等命令生成。

## 目录结构

```
specs/
├── README.md          # 本文件
└── {module}/          # 由 /sw-map 创建，例如：
    ├── DESIGN.md      # 用户流程与页面地图（/sw-design）
    ├── UI.md          # 界面与原型设计（/sw-ui）
    ├── ARCH.md        # 技术架构与 API 契约（/sw-arch）
    ├── SPEC.md        # 开发规格（/sw-spec）
    └── TASKS.md       # 可执行任务列表（/sw-task）
```

## 已有模块

_待 `/sw-map` 运行后生成。_
