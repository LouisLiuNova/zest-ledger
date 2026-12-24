# 更新日志（Changelog）

本文件记录 Zest 轻柚（`zest-ledger`）的所有重要版本变更。格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [语义化版本 2.0.0](https://semver.org/lang/zh-CN/)。

## [Unreleased]

## [0.5.0] - 2026-12-24

### Added
- 共享包新增 `normalizeExpression`、`appendCalculatorToken`、`sanitizeAmountInput` 与 `validateAmountExpression` 工具，支持自动清洗货币符号、千分位逗号与全角字符，并严格约束纯数字两位小数精度（保留乘除算式系数运算精度）。
- 补充余额调整异常算式、转账手续费内置键盘 `Esc` 嵌套弹窗隔离、桌面物理键盘输入约束与预算零值拦截等端到端回归用例。

### Changed
- 调整 CI 与容器发布策略：Docker 多架构镜像构建与推送改为仅在发布 GitHub Release（`published`）并通过完整 CI 门禁后触发，`main` 分支合入仅运行质量门禁；同步更新 README、架构文档与自托管运维指南。
- 收紧账户信用额度（`creditLimit`）校验为严格大于 0，并在服务端对余额调整施加单次 90 亿元差额上限。

### Fixed
- 统一全站数字金额输入的内置计算器键盘覆盖、实时输入校验、行内错误提示与业务语义约束（记一笔手续费、账户余额调整、月度/分类预算、模板表单等）。
- 创建与更新非信用卡账户时自动清理 `creditLimit` / `statementDay` / `dueDay` 专属字段，防止跨类型脏数据残留。
- 修复 `docker-publish.yml` 在发布 Pre-release 时未依据 `RELEASE_IS_PRERELEASE` 将 `ZEST_RELEASE_CHANNEL` 设为 `dev` 的问题。

## [0.4.1] - 2026-12-22

### Added
- 新增分版本有序 SQLite 迁移框架与 `schema_migrations` 审计表，在既有文件库升级前自动调用 `VACUUM INTO` 生成 `backups/pre-migrate-*.sqlite3` 快照，并内置 `SchemaVersionTooNewError` 降级保护。
- 新增 `scripts/release.ts`（`bun run release:check` / `release:version`）支持多包版本与文档一致性检查、一键版本号同步及 `CHANGELOG.md` 章节提取。
- 新增 `CHANGELOG.md` 完整记录历史版本变更，CI 流水线新增 Playwright 桌面与移动端 E2E 门禁，并为 `v*` 标签自动创建或更新 GitHub Release。

### Changed
- 将 OpenAPI 规范版本号改为从 `apps/api/package.json` 动态读取，消除硬编码同步点。
- 分离 Docker Hub 镜像通道：`main` 分支仅推送 `:edge` / `:main` / `:sha-*`，仅稳定 `v*` 版本标签更新 `:latest`；`docker-publish.yml` 通过 `workflow_call` 复用 `ci.yml` 消除重复验证。
- 同步更新自托管指南、系统架构文档与 README，补充双镜像渠道与升级前自动快照恢复说明。

## [0.4.0] - 2026-12-22

### Added
- 年度消费热力图支持季度聚焦筛选并与统计卡片联动。
- 设置页新增「关于与版本构建信息」卡片，统一展示版本号、发布渠道、构建时间与 Commit SHA。
- 统一收支分类确定性排序（`sortOrder` → `createdAt` → 码点 `id`），并重规划默认中文本土两级收支分类体系。
- 新增多组 E2E 回归用例，覆盖分类排序持久化、归档级联、一级直选防误覆写与编辑回显。

### Changed
- 统一全局认证与设置术语为「管理员密码」等非技术化中文表达，补齐流水统计口径提示与删除二次确认。

### Fixed
- 修复分类码点排序、归档级联、跨父级移动重算、预设补全防插队以及桌面端窄宽下二级分类卡片名称被挤压的问题。
- 修复 `bun-types` 版本范围并同步刷新 `bun.lock`，为 Docker 构建与发布流水线注入完整版本构建元数据。

## [0.3.0] - 2026-12-13

### Added
- 流水页支持分页无限加载、移动端筛选抽屉、URL 下钻参数同步与月历联动编辑。
- 打通热力图、分类、标签、Top10 与资产结构的统计下钻闭环，并修复窄屏图表适配。
- 抽出统一可交互流水行组件，打磨首页四布局、账户、预算与全局检索的窄屏交互体验。

### Fixed
- 修复记一笔编辑分类回显与残留，重构窄屏三段固定计算器键盘布局与安全删除确认。
- 修复果味通透主题下移动端底栏记账按钮透出框线、弹窗层级及移动端冗余桌面端按钮问题。

## [0.2.0] - 2026-12-12

### Added
- 统计页重构为零 Tab 单页阅读流，支持视口懒加载、热力图置顶、收支/净资产纯折线切换与近一周/一月视图。
- 设置页重构为移动端原生分组列表与桌面双栏导航。
- 新增通用计算器金额输入组件，并接入余额调整、账户、预算与模板表单。
- 优化移动端月历紧凑排版与金额格式，补齐当日合计并支持隐私模式留白。

### Changed
- 停用全局 View Transition 冻结，升级记一笔手势、弹窗与加载态动效。

### Fixed
- 修复视觉令牌、Bottom Sheet 穿底圆角、流水筛选挤压与首页月份选择器问题。

## [0.1.0] - 2026-12-11

### Added
- 初始化 `packages/shared` + `apps/api`（Hono OpenAPI + Drizzle `bun:sqlite` WAL）+ `apps/web`（Nuxt 4 SPA + Tailwind CSS 4 + Reka UI + PWA）全栈 Monorepo。
- 实现单管理员 Argon2id 认证、滑动会话、Origin/CSRF 防护与按客户端 IP 滑动窗口登录限流。
- 实现整数「分」金额与 `BEGIN IMMEDIATE` 原子余额守恒账务底座，覆盖两级账户/信用卡辅助、两级分类、自由标签、模板、月度预算与北京时间周期记账调度器。
- 实现 4×6 主题配色体系、自适应整果刻 Z 品牌 Logo、4 套首页总览布局与 9 大统计视图。
- 提供 `init-admin` / `reset-password` / `revoke-sessions` / `backup` / `verify-ledger` 运维 CLI、单容器 Docker/Caddy 部署与 GitHub Actions 多架构镜像构建流水线。
