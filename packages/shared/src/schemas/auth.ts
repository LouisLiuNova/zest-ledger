import { z } from 'zod';
import {
  COLOR_MODES,
  EXPENSE_COLOR_SCHEMES,
  HOME_LAYOUTS,
  ICON_PACKS,
  THEME_PALETTES,
  THEME_STYLES,
} from '../constants/index.js';

export const LoginSchema = z.object({
  username: z.string().trim().min(1).max(64).default('admin'),
  password: z.string().min(1, '请输入管理员口令').max(256),
});

export const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(256),
  newPassword: z.string().min(12, '新密码至少需要 12 个字符').max(256),
  revokeOtherSessions: z.boolean().default(true),
});

export const PreferencesSchema = z.object({
  themeStyle: z.enum(THEME_STYLES),
  themePalette: z.enum(THEME_PALETTES).default('default'),
  colorMode: z.enum(COLOR_MODES),
  expenseColorScheme: z.enum(EXPENSE_COLOR_SCHEMES),
  iconPack: z.enum(ICON_PACKS).default('lucide'),
  homeLayout: z.enum(HOME_LAYOUTS).default('bento'),
  privacyMasked: z.boolean(),
  defaultAccountId: z.string().nullable(),
  timezone: z.string().min(1).max(64),
});

export const UpdatePreferencesSchema = PreferencesSchema.partial();

export const AuthMeResponseSchema = z.object({
  authenticated: z.literal(true),
  admin: z.object({
    id: z.string(),
    username: z.string(),
  }),
  csrfToken: z.string(),
  preferences: PreferencesSchema,
});
