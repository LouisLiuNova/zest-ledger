import type { ColorMode, ExpenseColorScheme, HomeLayout, IconPack, ThemeStyle } from '@zest/shared';

const STORAGE_THEME_KEY = 'zest:theme_style';
const STORAGE_COLOR_KEY = 'zest:color_mode';
const STORAGE_EXPENSE_KEY = 'zest:expense_scheme';
const STORAGE_ICON_PACK_KEY = 'zest:icon_pack';
const STORAGE_HOME_LAYOUT_KEY = 'zest:home_layout';

export const HOME_LAYOUT_OPTIONS: ReadonlyArray<{
  id: HomeLayout;
  name: string;
  desc: string;
}> = [
  { id: 'bento', name: 'A · 四维 Bento 驾驶舱', desc: '四维等宽可点卡片 + 预算主力 + 最近流水' },
  { id: 'command', name: 'C · 精简指挥中心', desc: '资产状态条 + 进度四维卡 + 高密度明细' },
  { id: 'split', name: 'E · 左右主从分栏', desc: '左常驻四维导览 + 右实时详情主面板' },
  { id: 'zen', name: 'F · 禅意留白日报', desc: '舒适单列留白 + 自然语言预算聚焦' },
];

export const THEME_OPTIONS: ReadonlyArray<{
  id: ThemeStyle;
  name: string;
  subtitle: string;
  previewColors: [string, string, string];
}> = [
  {
    id: 'bento',
    name: 'Bento 活力',
    subtitle: '暖白圆角网格 · 珊瑚橘与薄荷绿',
    previewColors: ['#FAF7F2', '#FF6B4A', '#10B981'],
  },
  {
    id: 'candy',
    name: '潮玩糖果',
    subtitle: '2px 深墨描边 · 3D 实体按键回弹',
    previewColors: ['#FFF9E6', '#FF4D4F', '#2563EB'],
  },
  {
    id: 'glass',
    name: '果味通透',
    subtitle: '薰衣草弥散光晕 · 叠卡毛玻璃',
    previewColors: ['#F3F0FF', '#7C3AED', '#0EA5E9'],
  },
  {
    id: 'precision',
    name: '高效精密',
    subtitle: '锐利 1px 网格 · 电光靛蓝高密度',
    previewColors: ['#F8FAFC', '#4F46E5', '#0EA5E9'],
  },
];

export function useTheme() {
  const themeStyle = useState<ThemeStyle>('zest-theme-style', () => 'bento');
  const colorMode = useState<ColorMode>('zest-color-mode', () => 'system');
  const expenseColorScheme = useState<ExpenseColorScheme>(
    'zest-expense-scheme',
    () => 'red_expense_green_income',
  );
  const iconPack = useState<IconPack>('zest-icon-pack', () => 'lucide');
  const homeLayout = useState<HomeLayout>('zest-home-layout', () => 'bento');
  const resolvedDark = useState<boolean>('zest-resolved-dark', () => false);

  function computeIsDark(mode: ColorMode): boolean {
    if (!import.meta.client) return false;
    if (mode === 'dark') return true;
    if (mode === 'light') return false;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  }

  function applyToDom() {
    if (!import.meta.client) return;
    const html = document.documentElement;
    html.setAttribute('data-style', themeStyle.value);
    html.setAttribute('data-expense-scheme', expenseColorScheme.value);
    const isDark = computeIsDark(colorMode.value);
    resolvedDark.value = isDark;
    html.classList.toggle('dark', isDark);
    html.classList.toggle('light', !isDark);

    // 状态栏主题色实时联动
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      const bgMap: Record<ThemeStyle, { light: string; dark: string }> = {
        bento: { light: '#FAF7F2', dark: '#151413' },
        candy: { light: '#FFF9E6', dark: '#12131A' },
        glass: { light: '#F3F0FF', dark: '#0F0E1E' },
        precision: { light: '#F8FAFC', dark: '#0B0F17' },
      };
      metaTheme.setAttribute('content', isDark ? bgMap[themeStyle.value].dark : bgMap[themeStyle.value].light);
    }
  }

  function persistLocal() {
    if (!import.meta.client) return;
    try {
      localStorage.setItem(STORAGE_THEME_KEY, themeStyle.value);
      localStorage.setItem(STORAGE_COLOR_KEY, colorMode.value);
      localStorage.setItem(STORAGE_EXPENSE_KEY, expenseColorScheme.value);
      localStorage.setItem(STORAGE_ICON_PACK_KEY, iconPack.value);
      localStorage.setItem(STORAGE_HOME_LAYOUT_KEY, homeLayout.value);
    } catch {
      // ignore storage errors
    }
  }

  function hydrateFromLocal() {
    if (!import.meta.client) return;
    try {
      const s = localStorage.getItem(STORAGE_THEME_KEY) as ThemeStyle | null;
      const c = localStorage.getItem(STORAGE_COLOR_KEY) as ColorMode | null;
      const e = localStorage.getItem(STORAGE_EXPENSE_KEY) as ExpenseColorScheme | null;
      const ip = localStorage.getItem(STORAGE_ICON_PACK_KEY) as IconPack | null;
      const hl = localStorage.getItem(STORAGE_HOME_LAYOUT_KEY) as HomeLayout | null;
      if (s && ['bento', 'candy', 'glass', 'precision'].includes(s)) themeStyle.value = s;
      if (c && ['light', 'dark', 'system'].includes(c)) colorMode.value = c;
      if (e && ['red_expense_green_income', 'green_expense_red_income'].includes(e)) {
        expenseColorScheme.value = e;
      }
      if (ip && ['lucide', 'solar', 'fluent-emoji-flat', 'mingcute'].includes(ip)) {
        iconPack.value = ip;
      }
      if (hl && ['bento', 'command', 'split', 'zen'].includes(hl)) {
        homeLayout.value = hl;
      }
    } catch {
      // ignore
    }
    applyToDom();
  }

  function setFromPreferences(prefs: {
    themeStyle?: ThemeStyle;
    colorMode?: ColorMode;
    expenseColorScheme?: ExpenseColorScheme;
    iconPack?: IconPack;
    homeLayout?: HomeLayout;
  }) {
    if (prefs.themeStyle) themeStyle.value = prefs.themeStyle;
    if (prefs.colorMode) colorMode.value = prefs.colorMode;
    if (prefs.expenseColorScheme) expenseColorScheme.value = prefs.expenseColorScheme;
    if (prefs.iconPack) iconPack.value = prefs.iconPack;
    if (prefs.homeLayout) homeLayout.value = prefs.homeLayout;
    persistLocal();
    applyToDom();
  }

  function switchWithTransition(updater: () => void) {
    if (
      import.meta.client &&
      typeof document !== 'undefined' &&
      'startViewTransition' in document &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      (document as Document & { startViewTransition: (cb: () => void) => void }).startViewTransition(
        () => {
          updater();
        },
      );
    } else {
      updater();
    }
  }

  function setThemeStyle(next: ThemeStyle) {
    switchWithTransition(() => {
      themeStyle.value = next;
      persistLocal();
      applyToDom();
    });
  }

  function setColorMode(next: ColorMode) {
    switchWithTransition(() => {
      colorMode.value = next;
      persistLocal();
      applyToDom();
    });
  }

  function setExpenseColorScheme(next: ExpenseColorScheme) {
    expenseColorScheme.value = next;
    persistLocal();
    applyToDom();
  }

  function setIconPack(next: IconPack) {
    iconPack.value = next;
    persistLocal();
  }

  function setHomeLayout(next: HomeLayout) {
    homeLayout.value = next;
    persistLocal();
  }

  return {
    themeStyle,
    colorMode,
    expenseColorScheme,
    iconPack,
    homeLayout,
    resolvedDark,
    hydrateFromLocal,
    applyToDom,
    setFromPreferences,
    setThemeStyle,
    setColorMode,
    setExpenseColorScheme,
    setIconPack,
    setHomeLayout,
  };
}
