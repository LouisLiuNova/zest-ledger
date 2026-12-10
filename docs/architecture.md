# Zest 轻柚 — 系统架构说明

## 1. Monorepo 分层

- `packages/shared`：纯 TypeScript 领域包，包含枚举常量、中文本土默认分类与账户种子、Zod 校验模型、整数分金额格式化器、定点 BigInt 四则运算解析器与 `Asia/Shanghai` 业务日工具。
- `apps/api`：Hono + `@hono/zod-openapi` + Drizzle ORM + `bun:sqlite` 后端，兼顾 REST API、OpenAPI 3.1 规范输出、SPA 静态壳层托管、北京时间周期记账调度器与 CLI 运维工具。
- `apps/web`：Nuxt 4 (`ssr: false`) + Vue 3.5 + Tailwind CSS 4 + Reka UI + `@vite-pwa/nuxt` + Apache ECharts 5 前端。

## 2. 账务不变式

1. **金额整型化**：全链路以有符号整数「分」存储与运算，彻底避免浮点误差。
2. **原子余额守恒**：所有交易新增、编辑、删除与余额调整在 SQLite `BEGIN IMMEDIATE` 事务中同步更新 `accounts.current_balance`，并可随时通过 `bun run cli verify-ledger` 全量校验。
3. **口径隔离**：`expense` 与 `income` 计入收支报表与预算；`transfer` 仅变动账户余额；`balance_adjustment` 仅调整余额与净资产。
4. **净资产历史倒推**：以 `current_balance` 为锚点，按月汇总并倒减历史净变动，O(N) 复杂度还原任意历史月份总资产、总负债与净资产。
