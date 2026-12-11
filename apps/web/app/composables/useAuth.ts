import type {
  ColorMode,
  ExpenseColorScheme,
  HomeLayout,
  IconPack,
  ThemePalette,
  ThemeStyle,
} from '@zest/shared';

export interface AuthState {
  checked: boolean;
  authenticated: boolean;
  initialized: boolean;
  username: string;
}

export function useAuth() {
  const api = useApiClient();
  const theme = useTheme();
  const privacy = usePrivacyMask();

  const authState = useState<AuthState>('zest-auth-state', () => ({
    checked: false,
    authenticated: false,
    initialized: true,
    username: 'admin',
  }));

  async function fetchMe(force = false): Promise<boolean> {
    if (authState.value.checked && !force && authState.value.authenticated) {
      return true;
    }

    try {
      const me = await api.get<{
        authenticated: true;
        admin: { id: string; username: string };
        csrfToken: string;
        preferences: {
          themeStyle: ThemeStyle;
          themePalette: ThemePalette;
          colorMode: ColorMode;
          expenseColorScheme: ExpenseColorScheme;
          iconPack: IconPack;
          homeLayout: HomeLayout;
          privacyMasked: boolean;
          defaultAccountId: string | null;
          timezone: string;
        };
      }>('/api/v1/auth/me');

      api.csrfToken.value = me.csrfToken;
      authState.value = {
        checked: true,
        authenticated: true,
        initialized: true,
        username: me.admin.username,
      };
      theme.setFromPreferences(me.preferences);
      privacy.setMasked(me.preferences.privacyMasked);
      return true;
    } catch {
      api.csrfToken.value = '';
      authState.value.checked = true;
      authState.value.authenticated = false;
      try {
        const status = await api.get<{ initialized: boolean }>('/api/v1/auth/status');
        authState.value.initialized = status.initialized;
      } catch {
        // ignore
      }
      return false;
    }
  }

  async function login(password: string) {
    const res = await api.post<{
      authenticated: true;
      admin: { id: string; username: string };
      csrfToken: string;
    }>('/api/v1/auth/login', { password });

    api.csrfToken.value = res.csrfToken;
    authState.value = {
      checked: true,
      authenticated: true,
      initialized: true,
      username: res.admin.username,
    };
    await fetchMe(true);
  }

  async function logout() {
    try {
      await api.post('/api/v1/auth/logout', {});
    } finally {
      api.csrfToken.value = '';
      authState.value = {
        checked: true,
        authenticated: false,
        initialized: true,
        username: 'admin',
      };
      await navigateTo('/login');
    }
  }

  return {
    authState,
    fetchMe,
    login,
    logout,
  };
}
