import type { ColorMode, ExpenseColorScheme, HomeLayout, IconPack, ThemeStyle } from '@zest/shared';

export function usePreferenceSync() {
  const api = useApiClient();
  const theme = useTheme();
  const privacy = usePrivacyMask();

  async function updatePreferences(patch: {
    themeStyle?: ThemeStyle;
    colorMode?: ColorMode;
    expenseColorScheme?: ExpenseColorScheme;
    iconPack?: IconPack;
    homeLayout?: HomeLayout;
    privacyMasked?: boolean;
    defaultAccountId?: string | null;
  }) {
    if (patch.themeStyle) theme.setThemeStyle(patch.themeStyle);
    if (patch.colorMode) theme.setColorMode(patch.colorMode);
    if (patch.expenseColorScheme) theme.setExpenseColorScheme(patch.expenseColorScheme);
    if (patch.iconPack) theme.setIconPack(patch.iconPack);
    if (patch.homeLayout) theme.setHomeLayout(patch.homeLayout);
    if (patch.privacyMasked !== undefined) privacy.setMasked(patch.privacyMasked);

    try {
      await api.patch('/api/v1/preferences', patch);
    } catch {
      // 未登录或弱网时保留本地状态
    }
  }

  return {
    updatePreferences,
  };
}
