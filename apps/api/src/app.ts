import { readFileSync } from 'node:fs';
import { OpenAPIHono } from '@hono/zod-openapi';
import { ERROR_CODES } from '@zest/shared';
import { ZodError } from 'zod';
import type { AppConfig } from './config.js';
import type { DbContext } from './db/client.js';
import { authMiddleware } from './middleware/auth.js';
import { requestLoggerMiddleware } from './middleware/logger.js';
import { securityHeadersMiddleware } from './middleware/security-headers.js';
import { createAccountGroupsRouter } from './routes/account-groups.js';
import { createAccountsRouter } from './routes/accounts.js';
import { createAnalyticsRouter } from './routes/analytics.js';
import { createAuthRouter } from './routes/auth.js';
import { createBudgetsRouter } from './routes/budgets.js';
import { createCategoriesRouter } from './routes/categories.js';
import { createDashboardRouter } from './routes/dashboard.js';
import { createHealthRouter } from './routes/health.js';
import { createPreferencesRouter } from './routes/preferences.js';
import {
  createRecurringExecutionsRouter,
  createRecurringRulesRouter,
} from './routes/recurring.js';
import { registerStaticRoutes } from './routes/static.js';
import { createTagsRouter } from './routes/tags.js';
import { createTemplatesRouter } from './routes/templates.js';
import { createTransactionsRouter } from './routes/transactions.js';
import type { AppBindings, AppDeps, SchedulerStatus } from './types.js';
import { AppError } from './utils/errors.js';

const apiPkg = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
) as { version?: string };
const API_VERSION = apiPkg.version ?? '0.0.0';

export interface CreateAppOptions {
  config: AppConfig;
  dbCtx: DbContext;
  schedulerStatus?: SchedulerStatus;
}

export function createApp(options: CreateAppOptions): OpenAPIHono<AppBindings> {
  const schedulerStatus: SchedulerStatus = options.schedulerStatus ?? {
    startedAt: Date.now(),
    lastRunAt: null,
    lastBizDate: null,
    isAlive: true,
  };

  const deps: AppDeps = {
    config: options.config,
    dbCtx: options.dbCtx,
    schedulerStatus,
  };

  const app = new OpenAPIHono<AppBindings>({
    defaultHook: (result, c) => {
      if (!result.success) {
        return c.json(
          {
            error: {
              code: ERROR_CODES.VALIDATION_ERROR,
              message: result.error.issues[0]?.message ?? '请求参数校验失败',
              details: result.error.issues,
            },
          },
          400,
        );
      }
    },
  });

  app.use('*', requestLoggerMiddleware(options.config.logLevel));
  app.use('*', securityHeadersMiddleware(options.config));

  app.onError((err, c) => {
    if (err instanceof AppError) {
      return c.json(
        {
          error: {
            code: err.code,
            message: err.message,
            details: err.details,
          },
        },
        err.status as 400 | 401 | 403 | 404 | 409 | 429 | 500 | 503,
      );
    }

    if (err instanceof ZodError) {
      return c.json(
        {
          error: {
            code: ERROR_CODES.VALIDATION_ERROR,
            message: err.issues[0]?.message ?? '请求参数不合法',
            details: err.issues,
          },
        },
        400,
      );
    }

    console.error('[api] unhandled error:', err);
    return c.json(
      {
        error: {
          code: ERROR_CODES.INTERNAL_ERROR,
          message: '服务器内部错误',
        },
      },
      500,
    );
  });

  // 健康检查
  app.route('/', createHealthRouter(deps));

  // 认证与会话路由
  app.route('/api/v1/auth', createAuthRouter(deps));

  // 基础主数据与偏好设置路由
  app.route('/api/v1/account-groups', createAccountGroupsRouter(deps));
  app.route('/api/v1/accounts', createAccountsRouter(deps));
  app.route('/api/v1/categories', createCategoriesRouter(deps));
  app.route('/api/v1/tags', createTagsRouter(deps));
  app.route('/api/v1/preferences', createPreferencesRouter(deps));
  app.route('/api/v1/transactions', createTransactionsRouter(deps));
  app.route('/api/v1/templates', createTemplatesRouter(deps));
  app.route('/api/v1/budgets', createBudgetsRouter(deps));
  app.route('/api/v1/recurring-rules', createRecurringRulesRouter(deps));
  app.route('/api/v1/recurring-executions', createRecurringExecutionsRouter(deps));
  app.route('/api/v1/dashboard', createDashboardRouter(deps));
  app.route('/api/v1/analytics', createAnalyticsRouter(deps));

  // OpenAPI 3.1 规范文档（生产环境需登录后访问）
  if (options.config.isProduction) {
    app.use('/api/v1/openapi.json', authMiddleware(deps.dbCtx, deps.config));
  }
  app.doc('/api/v1/openapi.json', {
    openapi: '3.1.0',
    info: {
      title: 'Zest 轻柚 API',
      version: API_VERSION,
      description: '个人单用户私有部署记账应用 REST API',
    },
  });

  // /api/* 未命中路由严格返回 JSON 404
  app.all('/api/*', (c) =>
    c.json(
      {
        error: {
          code: ERROR_CODES.NOT_FOUND,
          message: `接口路径不存在: ${c.req.path}`,
        },
      },
      404,
    ),
  );

  // 单容器静态 SPA 托管（开发模式下即使不存在产物也安全返回 JSON/404）
  registerStaticRoutes(app, options.config);

  return app;
}
