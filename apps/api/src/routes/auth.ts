import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import {
  AuthMeResponseSchema,
  ChangePasswordSchema,
  LoginSchema,
  PreferencesSchema,
  normalizePaletteForStyle,
  type ThemeStyle,
} from '@zest/shared';
import { eq } from 'drizzle-orm';
import { deleteCookie, setCookie } from 'hono/cookie';
import { admins, userPreferences } from '../db/schema.js';
import { authMiddleware, buildSessionCookieOptions } from '../middleware/auth.js';
import { csrfTokenMiddleware, originGuardMiddleware } from '../middleware/csrf.js';
import {
  SlidingWindowRateLimiter,
  loginRateLimitMiddleware,
} from '../middleware/rate-limit.js';
import {
  authenticateAndCreateSession,
  changeAdminPassword,
  deleteSessionById,
} from '../services/auth.service.js';
import type { AppBindings, AppDeps } from '../types.js';

const LoginResponseSchema = z.object({
  authenticated: z.literal(true),
  admin: z.object({ id: z.string(), username: z.string() }),
  csrfToken: z.string(),
});

const StatusResponseSchema = z.object({
  ok: z.boolean(),
});

const SetupStatusResponseSchema = z.object({
  initialized: z.boolean(),
});

export function createAuthRouter(deps: AppDeps): OpenAPIHono<AppBindings> {
  const router = new OpenAPIHono<AppBindings>();
  const limiter = new SlidingWindowRateLimiter(5, 5 * 60 * 1000);

  router.use('/login', originGuardMiddleware(deps.config));
  router.use('/login', loginRateLimitMiddleware(limiter, deps.config));

  const setupStatusRoute = createRoute({
    method: 'get',
    path: '/status',
    tags: ['Auth'],
    responses: {
      200: {
        description: 'System initialization status',
        content: { 'application/json': { schema: SetupStatusResponseSchema } },
      },
    },
  });

  router.openapi(setupStatusRoute, (c) => {
    const admin = deps.dbCtx.db.select({ id: admins.id }).from(admins).get();
    return c.json({ initialized: Boolean(admin) }, 200);
  });

  const loginRoute = createRoute({
    method: 'post',
    path: '/login',
    tags: ['Auth'],
    request: {
      body: {
        content: { 'application/json': { schema: LoginSchema } },
      },
    },
    responses: {
      200: {
        description: 'Login succeeded',
        content: { 'application/json': { schema: LoginResponseSchema } },
      },
    },
  });

  router.openapi(loginRoute, async (c) => {
    const body = c.req.valid('json');
    const result = await authenticateAndCreateSession(deps.dbCtx, deps.config, {
      username: body.username,
      password: body.password,
      userAgent: c.req.header('user-agent') || '',
    });

    setCookie(
      c,
      deps.config.cookieName,
      result.sessionToken,
      buildSessionCookieOptions(deps.config, Math.floor(deps.config.sessionTtlMs / 1000)),
    );

    return c.json(
      {
        authenticated: true as const,
        admin: result.admin,
        csrfToken: result.csrfToken,
      },
      200,
    );
  });

  // 以下路由需要登录 + Origin + CSRF 校验
  const authGuard = authMiddleware(deps.dbCtx, deps.config);
  const originGuard = originGuardMiddleware(deps.config);
  const csrfGuard = csrfTokenMiddleware();

  router.use('/me', authGuard);
  router.use('/logout', authGuard, originGuard, csrfGuard);
  router.use('/password', authGuard, originGuard, csrfGuard);

  const meRoute = createRoute({
    method: 'get',
    path: '/me',
    tags: ['Auth'],
    responses: {
      200: {
        description: 'Current admin session and preferences',
        content: { 'application/json': { schema: AuthMeResponseSchema } },
      },
    },
  });

  router.openapi(meRoute, (c) => {
    const adminId = c.get('adminId');
    const admin = deps.dbCtx.db.select().from(admins).where(eq(admins.id, adminId)).get()!;
    const prefs = deps.dbCtx.db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.adminId, adminId))
      .get();

    const resolvedStyle = (prefs?.themeStyle ?? 'bento') as ThemeStyle;
    const parsedPrefs = PreferencesSchema.parse({
      themeStyle: resolvedStyle,
      themePalette: normalizePaletteForStyle(resolvedStyle, prefs?.themePalette),
      colorMode: prefs?.colorMode ?? 'system',
      expenseColorScheme: prefs?.expenseColorScheme ?? 'red_expense_green_income',
      iconPack: prefs?.iconPack ?? 'lucide',
      homeLayout: prefs?.homeLayout ?? 'bento',
      privacyMasked: Boolean(prefs?.privacyMasked ?? false),
      defaultAccountId: prefs?.defaultAccountId ?? null,
      timezone: prefs?.timezone ?? deps.config.defaultTimezone,
    });

    return c.json(
      {
        authenticated: true as const,
        admin: { id: admin.id, username: admin.username },
        csrfToken: c.get('csrfToken'),
        preferences: parsedPrefs,
      },
      200,
    );
  });

  const logoutRoute = createRoute({
    method: 'post',
    path: '/logout',
    tags: ['Auth'],
    responses: {
      200: {
        description: 'Logout succeeded',
        content: { 'application/json': { schema: StatusResponseSchema } },
      },
    },
  });

  router.openapi(logoutRoute, (c) => {
    deleteSessionById(deps.dbCtx, c.get('sessionId'));
    deleteCookie(c, deps.config.cookieName, {
      path: '/',
      secure: deps.config.cookieSecure,
    });
    return c.json({ ok: true }, 200);
  });

  const passwordRoute = createRoute({
    method: 'patch',
    path: '/password',
    tags: ['Auth'],
    request: {
      body: {
        content: { 'application/json': { schema: ChangePasswordSchema } },
      },
    },
    responses: {
      200: {
        description: 'Password updated',
        content: {
          'application/json': {
            schema: z.object({ ok: z.boolean(), revokedCount: z.number() }),
          },
        },
      },
    },
  });

  router.openapi(passwordRoute, async (c) => {
    const body = c.req.valid('json');
    const result = await changeAdminPassword(deps.dbCtx, {
      adminId: c.get('adminId'),
      currentPassword: body.currentPassword,
      newPassword: body.newPassword,
      currentSessionId: c.get('sessionId'),
      revokeOtherSessions: body.revokeOtherSessions,
    });
    return c.json({ ok: true, revokedCount: result.revokedCount }, 200);
  });

  return router;
}
