import type {
  ColorMode,
  ExpenseColorScheme,
  HomeLayout,
  IconPack,
  ThemePalette,
  ThemeStyle,
} from '@zest/shared';

export function usePreferenceSync() {
  const api = useApiClient();
  const theme = useTheme();
  const privacy = usePrivacyMask();

  async function updatePreferences(patch: {
    themeStyle?: ThemeStyle;
    themePalette?: ThemePalette;
    colorMode?: ColorMode;
    expenseColorScheme?: ExpenseColorScheme;
    iconPack?: IconPack;
    homeLayout?: HomeLayout;
    privacyMasked?: boolean;
    defaultAccountId?: string | null;
  }) {
    const payload = { ...patch };

    if (patch.themeStyle) {
      const resolvedPalette = theme.setThemeStyle(patch.themeStyle, patch.themePalette);
      payload.themePalette = resolvedPalette;
    } else if (patch.themePalette) {
      payload.themePalette = theme.setThemePalette(patch.themePalette);
    }

    if (patch.colorMode) theme.setColorMode(patch.colorMode);
    if (patch.expenseColorScheme) theme.setExpenseColorScheme(patch.expenseColorScheme);
    if (patch.iconPack) theme.setIconPack(patch.iconPack);
    if (patch.homeLayout) theme.setHomeLayout(patch.homeLayout);
    if (patch.privacyMasked !== undefined) privacy.setMasked(patch.privacyMasked);

    try {
      await api.patch('/api/v1/preferences', payload);
    } catch {
      // 未登录或弱网时保留本地状态
    }
  }

  return {
    updatePreferences,
  };
}
