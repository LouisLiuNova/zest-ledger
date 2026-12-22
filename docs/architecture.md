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

## 3. 安全与发布架构

- **认证与会话防护**：单管理员口令采用 Argon2id 哈希；服务端仅存会话令牌 SHA-256 哈希；HTTPS 下自动启用 `__Host-zest_session`（`HttpOnly; Secure; SameSite=Lax`），写操作强制校验 `ZEST_PUBLIC_ORIGIN` 白名单与会话 `X-CSRF-Token`，登录接口具备按客户端 IP 的滑动窗口限流。
- **有序迁移与升级护航**：SQLite 迁移按严格递增的版本号在独立 `BEGIN IMMEDIATE` 事务中执行并记录至 `schema_migrations` 审计表；既有库升级前自动通过 `VACUUM INTO` 生成 `backups/pre-migrate-*.sqlite3` 快照，且内置 `SchemaVersionTooNewError` 降级保护。
- **单容器与只读探活**：生产镜像在 `runner` 阶段仅安装 `@zest/api` 生产依赖并托管静态 SPA；`/healthz` 采用只读探活避免 SQLite 写锁竞争；生产模式下 `/api/v1/openapi.json` 受管理员会话保护。
- **自动化发布流水线**：GitHub Actions 提供可复用 `CI`（版本一致性检查、类型检查、单元/API 测试、桌面+移动端 Playwright E2E 与生产容器冒烟）与 `Publish Docker Image`（通过完整 CI 门禁后构建并推送 `linux/amd64` / `linux/arm64` 多架构镜像；`main` 推 `:edge` / `:main`，仅稳定 `v*` 标签更新 `:latest` 并从 `CHANGELOG.md` 自动创建 GitHub Release）。
