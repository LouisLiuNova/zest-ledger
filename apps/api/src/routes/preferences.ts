import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import {
  PreferencesSchema,
  UpdatePreferencesSchema,
  isPaletteValidForStyle,
  normalizePaletteForStyle,
  type ThemeStyle,
} from '@zest/shared';
import { eq } from 'drizzle-orm';
import { accounts, userPreferences } from '../db/schema.js';
import { authMiddleware } from '../middleware/auth.js';
import { csrfTokenMiddleware, originGuardMiddleware } from '../middleware/csrf.js';
import type { AppBindings, AppDeps } from '../types.js';
import { badRequest, notFound } from '../utils/errors.js';

export function createPreferencesRouter(deps: AppDeps): OpenAPIHono<AppBindings> {
  const router = new OpenAPIHono<AppBindings>();
  router.use('*', authMiddleware(deps.dbCtx, deps.config));
  router.use('*', originGuardMiddleware(deps.config), csrfTokenMiddleware());

  router.openapi(
    createRoute({
      method: 'get',
      path: '/',
      tags: ['Preferences'],
      responses: {
        200: {
          description: 'Get user preferences',
          content: { 'application/json': { schema: z.object({ preferences: PreferencesSchema }) } },
        },
      },
    }),
    (c) => {
      const adminId = c.get('adminId');
      const row = deps.dbCtx.db
        .select()
        .from(userPreferences)
        .where(eq(userPreferences.adminId, adminId))
        .get();

      const resolvedStyle = (row?.themeStyle ?? 'bento') as ThemeStyle;
      const preferences = PreferencesSchema.parse({
        themeStyle: resolvedStyle,
        themePalette: normalizePaletteForStyle(resolvedStyle, row?.themePalette),
        colorMode: row?.colorMode ?? 'system',
        expenseColorScheme: row?.expenseColorScheme ?? 'red_expense_green_income',
        iconPack: row?.iconPack ?? 'lucide',
        homeLayout: row?.homeLayout ?? 'bento',
        privacyMasked: Boolean(row?.privacyMasked ?? false),
        defaultAccountId: row?.defaultAccountId ?? null,
        timezone: row?.timezone ?? deps.config.defaultTimezone,
      });
      return c.json({ preferences }, 200);
    },
  );

  router.openapi(
    createRoute({
      method: 'patch',
      path: '/',
      tags: ['Preferences'],
      request: { body: { content: { 'application/json': { schema: UpdatePreferencesSchema } } } },
      responses: {
        200: {
          description: 'Update user preferences',
          content: { 'application/json': { schema: z.object({ preferences: PreferencesSchema }) } },
        },
      },
    }),
    (c) => {
      const adminId = c.get('adminId');
      const body = c.req.valid('json');
      if (body.defaultAccountId) {
        const acc = deps.dbCtx.db
          .select()
          .from(accounts)
          .where(eq(accounts.id, body.defaultAccountId))
          .get();
        if (!acc) throw notFound('默认账户不存在');
      }

      const now = Date.now();
      const existing = deps.dbCtx.db
        .select()
        .from(userPreferences)
        .where(eq(userPreferences.adminId, adminId))
        .get();

      const nextStyle = (body.themeStyle ?? existing?.themeStyle ?? 'bento') as ThemeStyle;
      if (body.themePalette !== undefined && !isPaletteValidForStyle(nextStyle, body.themePalette)) {
        throw badRequest('所选配色方案不适用于当前视觉风格');
      }
      const nextPalette =
        body.themePalette !== undefined
          ? body.themePalette
          : normalizePaletteForStyle(nextStyle, existing?.themePalette);

      if (!existing) {
        deps.dbCtx.db
          .insert(userPreferences)
          .values({
            adminId,
            themeStyle: nextStyle,
            themePalette: nextPalette,
            colorMode: body.colorMode ?? 'system',
            expenseColorScheme: body.expenseColorScheme ?? 'red_expense_green_income',
            iconPack: body.iconPack ?? 'lucide',
            homeLayout: body.homeLayout ?? 'bento',
            privacyMasked: body.privacyMasked ?? false,
            defaultAccountId: body.defaultAccountId ?? null,
            timezone: body.timezone ?? deps.config.defaultTimezone,
            updatedAt: now,
          })
          .run();
      } else {
        const shouldUpdatePalette =
          body.themePalette !== undefined || nextPalette !== existing.themePalette;
        deps.dbCtx.db
          .update(userPreferences)
          .set({
            ...(body.themeStyle !== undefined ? { themeStyle: body.themeStyle } : {}),
            ...(shouldUpdatePalette ? { themePalette: nextPalette } : {}),
            ...(body.colorMode !== undefined ? { colorMode: body.colorMode } : {}),
            ...(body.expenseColorScheme !== undefined
              ? { expenseColorScheme: body.expenseColorScheme }
              : {}),
            ...(body.iconPack !== undefined ? { iconPack: body.iconPack } : {}),
            ...(body.homeLayout !== undefined ? { homeLayout: body.homeLayout } : {}),
            ...(body.privacyMasked !== undefined ? { privacyMasked: body.privacyMasked } : {}),
            ...(body.defaultAccountId !== undefined
              ? { defaultAccountId: body.defaultAccountId }
              : {}),
            ...(body.timezone !== undefined ? { timezone: body.timezone } : {}),
            updatedAt: now,
          })
          .where(eq(userPreferences.adminId, adminId))
          .run();
      }

      const updated = deps.dbCtx.db
        .select()
        .from(userPreferences)
        .where(eq(userPreferences.adminId, adminId))
        .get()!;

      const updatedStyle = updated.themeStyle as ThemeStyle;
      return c.json(
        {
          preferences: PreferencesSchema.parse({
            themeStyle: updatedStyle,
            themePalette: normalizePaletteForStyle(updatedStyle, updated.themePalette),
            colorMode: updated.colorMode,
            expenseColorScheme: updated.expenseColorScheme,
            iconPack: updated.iconPack,
            homeLayout: updated.homeLayout,
            privacyMasked: Boolean(updated.privacyMasked),
            defaultAccountId: updated.defaultAccountId,
            timezone: updated.timezone,
          }),
        },
        200,
      );
    },
  );

  return router;
}
