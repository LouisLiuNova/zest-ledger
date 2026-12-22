# Zest 轻柚 — 自托管与运维指南

## 1. 初始化与启动（Docker Compose）

### 方式 A：源码本地构建启动

```bash
docker compose up -d --build
docker compose exec app bun run cli init-admin
```

### 方式 B：直接拉取 Docker Hub 多架构预构建镜像（`linux/amd64` / `linux/arm64`）

CI 仅在发布 GitHub Release 并通过全部质量门禁后，才会自动构建并推送多架构镜像至 Docker Hub：
- **正式 Release**：推送 `<DOCKERHUB_USERNAME>/zest-ledger:latest`、次版本标签（如 `:0.4`）与精确版本标签（如 `:0.4.1`）；
- **预发布 Release（Pre-release）**：仅推送对应预发布标签与 `:sha-<短提交>`，不会覆盖 `:latest`。

`main` 分支合入仅运行 CI 门禁验证，不触发镜像推送。可在 `compose.yaml` 中将 `image` 替换为对应镜像地址后执行：

```bash
docker compose pull
docker compose up -d
docker compose exec app bun run cli init-admin
```

终端将打印一次性的 20 位随机强密码，登录后可在「设置」页面修改密码。

## 2. 启用内置 Caddy 自动 HTTPS

```bash
export ZEST_DOMAIN=ledger.example.com
export ZEST_PUBLIC_ORIGIN=https://ledger.example.com
export ZEST_TRUST_PROXY=true
docker compose --profile caddy up -d --build
```

当 `ZEST_PUBLIC_ORIGIN` 使用 `https://` 时，服务端自动启用 `__Host-zest_session`（`HttpOnly; Secure; SameSite=Lax; Path=/`）。

## 3. 在线热备份与恢复演练

```bash
# 1. 不停机生成一致性 SQLite 热备份
docker compose exec app bun run cli backup /data/backup-$(date +%F).sqlite3

# 2. 对备份或当前库执行全量余额守恒核对
docker compose exec app bun run cli verify-ledger
```

恢复时只需停止容器，将备份文件替换 `./data/zest.sqlite3`（并清理旧的 `.sqlite3-wal` / `.sqlite3-shm`），然后重新启动即可。

### 升级前自动快照与降级保护

- 当已有数据库发生 Schema 版本升级时，应用启动迁移前会自动调用 `VACUUM INTO` 在数据目录生成一致性快照：`./data/backups/pre-migrate-v<from>-to-v<to>-<timestamp>.sqlite3`。
- 若误用旧版本镜像打开已升级的数据库（数据库 `schema_version` 高于程序支持版本），服务会拒绝启动以防止元数据被覆写；此时可升级回对应镜像，或使用 `./data/backups/` 中对应升级前快照执行回滚恢复。

## 4. 关键环境变量

| 变量名 | 默认值 | 说明 |
| --- | --- | --- |
| `ZEST_BIND_HOST` | `127.0.0.1` | Docker Compose 宿主机绑定地址（启用 Caddy/Nginx 时保持 `127.0.0.1` 避免绕过 HTTPS 网关；局域网直连可设为 `0.0.0.0`） |
| `ZEST_LISTEN_PORT` | `3000` | Docker Compose 宿主机映射端口 |
| `ZEST_PORT` | `3000` | 容器内服务监听端口 |
| `ZEST_DB_PATH` | `./data/zest.sqlite3` | SQLite 数据库路径 |
| `ZEST_PUBLIC_ORIGIN` | `http://localhost:3000` | 逗号分隔的允许 Origin 白名单（用于写操作防 CSRF） |
| `ZEST_TRUST_PROXY` | `false` | 置于 Caddy/Nginx 后时设为 `true` |
| `ZEST_COOKIE_SECURE` | 按 Origin 自动推断 | 显式控制 Cookie `Secure` 与 `__Host-` 前缀 |
| `ZEST_TIMEZONE` | `Asia/Shanghai` | 业务日与周期记账调度时区 |

## 5. 生产安全与探活说明

- **只读健康检查**：`/healthz` 仅执行只读查询与数据库文件写权限检查，不会触发 SQLite 写入。
- **OpenAPI 鉴权**：生产模式（`NODE_ENV=production`）下 `/api/v1/openapi.json` 需要管理员登录后方可访问。
- **登录限流 IP 提取**：启用反代时设置 `ZEST_TRUST_PROXY=true` 以读取上游 `X-Real-IP` / `X-Forwarded-For`；直连模式下默认忽略代理头并直接读取连接远端 IP。
