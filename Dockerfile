# Stage 1: 构建 Nuxt 4 SPA + PWA 静态产物（使用 Node 22 确保 Vite/Workbox 构建稳定）
FROM node:22-slim AS web-builder

WORKDIR /app
COPY --from=oven/bun:1.3-slim /usr/local/bin/bun /usr/local/bin/bun

COPY package.json bun.lock tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/

RUN bun install --frozen-lockfile

COPY packages/shared packages/shared
COPY apps/web apps/web

ARG ZEST_APP_VERSION=""
ARG ZEST_RELEASE_CHANNEL=""
ARG ZEST_BUILD_DATE=""
ARG ZEST_COMMIT_SHA=""
ENV NUXT_TELEMETRY_DISABLED=1 \
    ZEST_APP_VERSION=${ZEST_APP_VERSION} \
    ZEST_RELEASE_CHANNEL=${ZEST_RELEASE_CHANNEL} \
    ZEST_BUILD_DATE=${ZEST_BUILD_DATE} \
    ZEST_COMMIT_SHA=${ZEST_COMMIT_SHA}
RUN ./apps/web/node_modules/.bin/nuxt prepare apps/web && \
    ./apps/web/node_modules/.bin/nuxt generate apps/web

# Stage 2: 极简 Bun + Hono 单进程运行镜像
FROM oven/bun:1.3-slim AS runner

WORKDIR /app
ENV NODE_ENV=production \
    ZEST_PORT=3000 \
    ZEST_HOST=0.0.0.0 \
    ZEST_DB_PATH=/data/zest.sqlite3 \
    ZEST_STATIC_DIR=/app/apps/web/.output/public \
    ZEST_TIMEZONE=Asia/Shanghai

COPY package.json bun.lock tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/

RUN bun install --frozen-lockfile --production --ignore-scripts --filter '@zest/api'

COPY packages/shared/src ./packages/shared/src
COPY packages/shared/tsconfig.json ./packages/shared/tsconfig.json
COPY apps/api/src ./apps/api/src
COPY apps/api/tsconfig.json ./apps/api/tsconfig.json
COPY --from=web-builder /app/apps/web/.output/public ./apps/web/.output/public

RUN mkdir -p /data && chown -R bun:bun /app /data

USER bun
VOLUME ["/data"]
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD bun -e "fetch('http://127.0.0.1:3000/healthz').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["bun", "run", "apps/api/src/index.ts"]
