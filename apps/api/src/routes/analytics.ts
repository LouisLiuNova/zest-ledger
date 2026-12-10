import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import {
  AnalyticsDateRangeQuerySchema,
  getCurrentYearMonth,
  getMonthBounds,
  getTodayBizDate,
} from '@zest/shared';
import { authMiddleware } from '../middleware/auth.js';
import {
  getAnnualHeatmap,
  getAssetAllocation,
  getBudgetPace,
  getCalendarMonth,
  getCashflowSankey,
  getCashflowTrend,
  getCategoryBreakdown,
  getNetWorthTrend,
  getTagsAndTopTransactions,
} from '../services/analytics.service.js';
import type { AppBindings, AppDeps } from '../types.js';

export function createAnalyticsRouter(deps: AppDeps): OpenAPIHono<AppBindings> {
  const router = new OpenAPIHono<AppBindings>();
  router.use('*', authMiddleware(deps.dbCtx, deps.config));

  function resolveBounds(q: { startDate?: string; endDate?: string; month?: string }, tz: string) {
    if (q.startDate && q.endDate) {
      return { startDate: q.startDate, endDate: q.endDate };
    }
    const ym = q.month || getCurrentYearMonth(tz);
    const bounds = getMonthBounds(ym);
    return { startDate: q.startDate || bounds.startDate, endDate: q.endDate || bounds.endDate };
  }

  router.openapi(
    createRoute({
      method: 'get',
      path: '/category-breakdown',
      tags: ['Analytics'],
      request: { query: AnalyticsDateRangeQuerySchema },
      responses: {
        200: { description: '01 Category breakdown', content: { 'application/json': { schema: z.any() } } },
      },
    }),
    (c) => {
      const q = c.req.valid('query');
      const tz = c.get('timezone') || deps.config.defaultTimezone;
      const { startDate, endDate } = resolveBounds(q, tz);
      return c.json(
        getCategoryBreakdown(deps.dbCtx, {
          startDate,
          endDate,
          type: q.type ?? 'expense',
          accountId: q.accountId,
        }),
        200,
      );
    },
  );

  router.openapi(
    createRoute({
      method: 'get',
      path: '/cashflow-trend',
      tags: ['Analytics'],
      request: { query: AnalyticsDateRangeQuerySchema },
      responses: {
        200: { description: '02 Cashflow trend', content: { 'application/json': { schema: z.any() } } },
      },
    }),
    (c) => {
      const q = c.req.valid('query');
      const tz = c.get('timezone') || deps.config.defaultTimezone;
      const granularity = q.granularity ?? 'month';
      let startDate = q.startDate;
      let endDate = q.endDate;
      if (!startDate || !endDate) {
        if (granularity === 'month') {
          const ym = getCurrentYearMonth(tz);
          const bounds = getMonthBounds(ym);
          const startYm = getMonthBounds(
            (() => {
              const dt = new Date(Date.UTC(bounds.year, bounds.month - 6, 1));
              return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
            })(),
          );
          startDate = startDate || startYm.startDate;
          endDate = endDate || bounds.endDate;
        } else {
          const resolved = resolveBounds(q, tz);
          startDate = resolved.startDate;
          endDate = resolved.endDate;
        }
      }
      return c.json(
        getCashflowTrend(deps.dbCtx, {
          startDate,
          endDate,
          granularity,
          accountId: q.accountId,
        }),
        200,
      );
    },
  );

  router.openapi(
    createRoute({
      method: 'get',
      path: '/calendar-month',
      tags: ['Analytics'],
      request: { query: AnalyticsDateRangeQuerySchema },
      responses: {
        200: { description: '03 Calendar month', content: { 'application/json': { schema: z.any() } } },
      },
    }),
    (c) => {
      const q = c.req.valid('query');
      const tz = c.get('timezone') || deps.config.defaultTimezone;
      const month = q.month || getCurrentYearMonth(tz);
      return c.json(getCalendarMonth(deps.dbCtx, { month, accountId: q.accountId }), 200);
    },
  );

  router.openapi(
    createRoute({
      method: 'get',
      path: '/net-worth-trend',
      tags: ['Analytics'],
      request: { query: AnalyticsDateRangeQuerySchema },
      responses: {
        200: { description: '04 Net worth trend', content: { 'application/json': { schema: z.any() } } },
      },
    }),
    (c) => {
      const q = c.req.valid('query');
      const tz = c.get('timezone') || deps.config.defaultTimezone;
      return c.json(
        getNetWorthTrend(deps.dbCtx, { months: q.months ?? 6, timezone: tz }),
        200,
      );
    },
  );

  router.openapi(
    createRoute({
      method: 'get',
      path: '/annual-heatmap',
      tags: ['Analytics'],
      request: { query: AnalyticsDateRangeQuerySchema },
      responses: {
        200: { description: '05 Annual heatmap', content: { 'application/json': { schema: z.any() } } },
      },
    }),
    (c) => {
      const q = c.req.valid('query');
      const tz = c.get('timezone') || deps.config.defaultTimezone;
      const year = q.year ?? Number(getTodayBizDate(tz).slice(0, 4));
      return c.json(
        getAnnualHeatmap(deps.dbCtx, { year, accountId: q.accountId }),
        200,
      );
    },
  );

  router.openapi(
    createRoute({
      method: 'get',
      path: '/cashflow-sankey',
      tags: ['Analytics'],
      request: { query: AnalyticsDateRangeQuerySchema },
      responses: {
        200: { description: '06 Cashflow sankey', content: { 'application/json': { schema: z.any() } } },
      },
    }),
    (c) => {
      const q = c.req.valid('query');
      const tz = c.get('timezone') || deps.config.defaultTimezone;
      const { startDate, endDate } = resolveBounds(q, tz);
      return c.json(
        getCashflowSankey(deps.dbCtx, { startDate, endDate, accountId: q.accountId }),
        200,
      );
    },
  );

  router.openapi(
    createRoute({
      method: 'get',
      path: '/budget-pace',
      tags: ['Analytics'],
      request: { query: AnalyticsDateRangeQuerySchema },
      responses: {
        200: { description: '07 Budget pace', content: { 'application/json': { schema: z.any() } } },
      },
    }),
    (c) => {
      const q = c.req.valid('query');
      const tz = c.get('timezone') || deps.config.defaultTimezone;
      const month = q.month || getCurrentYearMonth(tz);
      return c.json(getBudgetPace(deps.dbCtx, { month, timezone: tz }), 200);
    },
  );

  router.openapi(
    createRoute({
      method: 'get',
      path: '/asset-allocation',
      tags: ['Analytics'],
      responses: {
        200: { description: '08 Asset allocation treemap', content: { 'application/json': { schema: z.any() } } },
      },
    }),
    (c) => {
      return c.json(getAssetAllocation(deps.dbCtx), 200);
    },
  );

  router.openapi(
    createRoute({
      method: 'get',
      path: '/tags-and-top',
      tags: ['Analytics'],
      request: { query: AnalyticsDateRangeQuerySchema },
      responses: {
        200: { description: '11 Tags & Top transactions', content: { 'application/json': { schema: z.any() } } },
      },
    }),
    (c) => {
      const q = c.req.valid('query');
      const tz = c.get('timezone') || deps.config.defaultTimezone;
      const { startDate, endDate } = resolveBounds(q, tz);
      return c.json(
        getTagsAndTopTransactions(deps.dbCtx, {
          startDate,
          endDate,
          accountId: q.accountId,
          topN: q.topN ?? 10,
        }),
        200,
      );
    },
  );

  return router;
}
