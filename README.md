# Zest 轻柚 (`zest-ledger`)

个人单用户私有部署的全栈现代记账应用，原生适配桌面浏览器与移动端 PWA。

## 核心特性

- **极速记账体验**：移动端「拇指一体化极速面板」（内置定点四则计算器键盘、固定分类顺序与近期精准预选、二级展开、一键模板胶囊、5 秒 Undo 撤回、弱网草稿防丢重试）；桌面端支持 `N` 键速录与 `⌘K` / `Ctrl+K` 全局检索。
- **严谨账务底座**：所有金额以整数「分」存储，写入严格通过 SQLite `BEGIN IMMEDIATE` 事务维护余额守恒；支持两级资产/负债账户、信用卡辅助账期与一键还款、两级收支分类、自由标签、周期记账（自动入账 / 待确认）与轻量月度预算。
- **4×6 主题配色与多布局**：内置 `bento`（默认 Bento 活力风）、`candy`（潮玩糖果微立体）、`glass`（果味通透叠卡）、`precision`（高效精密）4 套主题风格，各含 6 套风格专属配色（共 24 组）、亮/暗/跟随系统、自适应整果品牌 Logo、4 套可切换首页总览布局、收支红绿语义切换与跨设备持久化。
- **9 大统计视图**：分类占比下钻、收支结余趋势、原生月历账单、倒推净资产曲线、年度消费热力图（支持季度聚焦筛选）、现金流桑基图、预算燃尽与预测、两级资产结构树图、多标签聚合与单笔大额排行。
- **单容器低内存部署**：生产合并为单一 `Bun + Hono + bun:sqlite` 进程容器，提供在线热备份 `backup` 与全库余额核对 `verify-ledger` CLI。

## 快速开发启动

```bash
# 1. 安装依赖
bun install

# 2. 初始化管理员与演示账本数据（默认演示密码 ZestDemoPass!2026）
bun run cli init-admin --password "ZestDemoPass!2026"
bun run scripts/seed-demo.ts

# 3. 使用 50000~60000 随机空闲端口启动前后端热重载开发服务
bun run dev
```

## 常用运维 CLI

```bash
bun run cli init-admin                  # 首次初始化单管理员与默认中文本土分类
bun run cli reset-password              # 重置管理员密码并强制吊销所有在线会话
bun run cli revoke-sessions             # 吊销所有设备的在线会话
bun run cli backup ./data/bak.sqlite3   # 使用 SQLite VACUUM INTO 生成在线一致性热备份
bun run cli verify-ledger               # 全量核对 initial_balance + 流水聚合 == current_balance
```

## 生产构建与单容器部署

详见 [自托管与运维指南](docs/self-hosting.md)、[系统架构文档](docs/architecture.md) 与 [更新日志](CHANGELOG.md)（生产环境建议拉取稳定标签 `:latest` / `:X.Y.Z`，主干开发尝鲜使用 `:edge`）。

```bash
# 一键构建并启动单应用容器（默认仅绑定宿主机 127.0.0.1:3000，局域网直连可设 ZEST_BIND_HOST=0.0.0.0）
docker compose up -d --build

# 如需自动 HTTPS（Caddy 网关，需同时开启 ZEST_TRUST_PROXY=true）
ZEST_DOMAIN=ledger.example.com ZEST_PUBLIC_ORIGIN=https://ledger.example.com ZEST_TRUST_PROXY=true docker compose --profile caddy up -d --build
```
