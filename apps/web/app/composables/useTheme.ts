import {
  THEME_STYLES,
  normalizePaletteForStyle,
  type ColorMode,
  type ExpenseColorScheme,
  type HomeLayout,
  type IconPack,
  type ThemePalette,
  type ThemeStyle,
} from '@zest/shared';
import { buildBrandFaviconDataUrl } from '~/utils/brandLogo';

const STORAGE_THEME_KEY = 'zest:theme_style';
const STORAGE_PALETTE_KEY = 'zest:theme_palette';
const STORAGE_PALETTE_MAP_KEY = 'zest:theme_palette_by_style';
const STORAGE_COLOR_KEY = 'zest:color_mode';
const STORAGE_EXPENSE_KEY = 'zest:expense_scheme';
const STORAGE_ICON_PACK_KEY = 'zest:icon_pack';
const STORAGE_HOME_LAYOUT_KEY = 'zest:home_layout';

export type PaletteMoodTag = '经典' | 'Lofi' | '蒸汽波' | '迷幻' | 'Lofi 迷幻';

export interface ThemePaletteOption {
  id: ThemePalette;
  name: string;
  desc: string;
  tag?: PaletteMoodTag;
  previewColors: {
    light: [string, string, string];
    dark: [string, string, string];
  };
  themeColor: {
    light: string;
    dark: string;
  };
}

export const HOME_LAYOUT_OPTIONS: ReadonlyArray<{
  id: HomeLayout;
  name: string;
  desc: string;
}> = [
  { id: 'bento', name: '四维 Bento 驾驶舱', desc: '四维等宽可点卡片 + 预算主力 + 最近流水' },
  { id: 'command', name: '精简指挥中心', desc: '资产状态条 + 进度四维卡 + 高密度明细' },
  { id: 'split', name: '左右主从分栏', desc: '左常驻四维导览 + 右实时详情主面板' },
  { id: 'zen', name: '禅意留白日报', desc: '舒适单列留白 + 自然语言预算聚焦' },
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
    subtitle: '暖白圆角网格 · 柔和浮影纸感',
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
    subtitle: '扁平 Liquid Glass · 高透折射玻璃',
    previewColors: ['#F7F6FC', '#6D4CC9', '#2585B8'],
  },
  {
    id: 'precision',
    name: '高效精密',
    subtitle: '锐利 1px 网格 · 零渐变高密度终端',
    previewColors: ['#F8FAFC', '#4F46E5', '#0EA5E9'],
  },
];

export const THEME_PALETTE_OPTIONS: Record<ThemeStyle, ReadonlyArray<ThemePaletteOption>> = {
  bento: [
    {
      id: 'default',
      name: '轻柚珊瑚',
      desc: '暖米纸底 · 珊瑚橘与薄荷绿',
      tag: '经典',
      previewColors: { light: ['#FAF7F2', '#FF6B4A', '#10B981'], dark: ['#151413', '#FF785A', '#34D399'] },
      themeColor: { light: '#FAF7F2', dark: '#151413' },
    },
    {
      id: 'oat_honey',
      name: '燕麦焦糖',
      desc: '麦芽奶油底 · 柔焙焦糖与雾蓝灰',
      previewColors: { light: ['#FAF6EE', '#A66926', '#466F7A'], dark: ['#171511', '#DCAC52', '#74B1BF'] },
      themeColor: { light: '#FAF6EE', dark: '#171511' },
    },
    {
      id: 'matcha',
      name: '宇治抹茶',
      desc: '微暖和纸底 · 沉静抹茶与焙茶琥珀',
      previewColors: { light: ['#F5F7F3', '#357A56', '#B37424'], dark: ['#131714', '#68B88A', '#DBA554'] },
      themeColor: { light: '#F5F7F3', dark: '#131714' },
    },
    {
      id: 'blueberry',
      name: '海盐蓝莓',
      desc: '柔雾海盐白 · 蓝莓雾蓝与柔蜜桃',
      previewColors: { light: ['#F5F7FB', '#3F6BB8', '#CC775E'], dark: ['#13161E', '#7BA4E8', '#E09B85'] },
      themeColor: { light: '#F5F7FB', dark: '#13161E' },
    },
    {
      id: 'lofi_vinyl',
      name: '黑胶雨夜',
      desc: '胶片熏紫纸 · 黑胶暮紫与柔光琥珀',
      tag: 'Lofi',
      previewColors: { light: ['#F6F3F8', '#695096', '#C47838'], dark: ['#15131B', '#B39AE0', '#DDA16A'] },
      themeColor: { light: '#F6F3F8', dark: '#15131B' },
    },
    {
      id: 'vapor_sunset',
      name: '落日磁带',
      desc: '胶片落日粉 · 柔梅玫瑰与磁带青',
      tag: '蒸汽波',
      previewColors: { light: ['#FAF4F7', '#B54877', '#267E87'], dark: ['#17121D', '#E288B5', '#5EC2BE'] },
      themeColor: { light: '#FAF4F7', dark: '#17121D' },
    },
  ],
  candy: [
    {
      id: 'default',
      name: '奶油番茄',
      desc: '奶油黄底 · 番茄红与钴蓝',
      tag: '经典',
      previewColors: { light: ['#FFF9E6', '#FF4D4F', '#2563EB'], dark: ['#12131A', '#F26B6D', '#60A5FA'] },
      themeColor: { light: '#FFF9E6', dark: '#12131A' },
    },
    {
      id: 'soda',
      name: '薄荷苏打',
      desc: '冰薄荷底 · 复古汽水蓝与柔蜜瓜橘',
      previewColors: { light: ['#F1FAF7', '#1577B0', '#D46628'], dark: ['#11181B', '#5BB5E5', '#E89B62'] },
      themeColor: { light: '#F1FAF7', dark: '#11181B' },
    },
    {
      id: 'forest_block',
      name: '森林积木',
      desc: '嫩叶浅绿底 · 积木森绿与奶酪琥珀',
      previewColors: { light: ['#F2F8F2', '#247849', '#C2781A'], dark: ['#101914', '#5EC28E', '#E6B45A'] },
      themeColor: { light: '#F2F8F2', dark: '#101914' },
    },
    {
      id: 'arcade',
      name: '复古掌机',
      desc: '卡带暖灰 · 柔掌机紫与按键莓红',
      previewColors: { light: ['#F3F1EA', '#5E38A6', '#C8375A'], dark: ['#15151B', '#A992E6', '#E58096'] },
      themeColor: { light: '#F3F1EA', dark: '#15151B' },
    },
    {
      id: 'vapor_95',
      name: '蒸汽波 95',
      desc: '浅青紫底 · 柔雾洋红与复古窗口青',
      tag: '蒸汽波',
      previewColors: { light: ['#F1F6FA', '#A63AB5', '#1E829C'], dark: ['#151122', '#DA8AE8', '#5CC4D6'] },
      themeColor: { light: '#F1F6FA', dark: '#151122' },
    },
    {
      id: 'acid_dream',
      name: '迷幻酸果',
      desc: '淡柠奶纸 · 柔焦赤橘与暗色柔酸柠',
      tag: '迷幻',
      previewColors: { light: ['#F7F9EC', '#B85224', '#7642B8'], dark: ['#131612', '#A9D663', '#E39A64'] },
      themeColor: { light: '#F7F9EC', dark: '#131612' },
    },
  ],
  glass: [
    {
      id: 'default',
      name: '薰衣草雾',
      desc: '淡雅薰衣草微光 · 柔紫罗兰与雾天蓝',
      tag: '经典',
      previewColors: { light: ['#F7F6FC', '#6D4CC9', '#2585B8'], dark: ['#0F0F1A', '#A894E6', '#67B8E3'] },
      themeColor: { light: '#F7F6FC', dark: '#0F0F1A' },
    },
    {
      id: 'peach',
      name: '白桃乌龙',
      desc: '柔雾白桃光晕 · 柔珊瑚桃与淡杏金',
      previewColors: { light: ['#FCF7F5', '#C25460', '#B57422'], dark: ['#171113', '#E39099', '#DFB062'] },
      themeColor: { light: '#FCF7F5', dark: '#171113' },
    },
    {
      id: 'glacier',
      name: '冰川极光',
      desc: '淡冰蓝空气光晕 · 柔和海洋蓝与雾钴',
      previewColors: { light: ['#F4F8FC', '#1E6FA0', '#4170B8'], dark: ['#0B141E', '#67B4E3', '#84AEE6'] },
      themeColor: { light: '#F4F8FC', dark: '#0B141E' },
    },
    {
      id: 'lime_soda',
      name: '青提气泡',
      desc: '淡青提柔雾 · 柔翠青提与嫩芽绿',
      previewColors: { light: ['#F4FAF6', '#2A7A4E', '#628A30'], dark: ['#0C1611', '#66C295', '#9BC46E'] },
      themeColor: { light: '#F4FAF6', dark: '#0C1611' },
    },
    {
      id: 'vapor_miami',
      name: '迈阿密雾',
      desc: '粉青落日轻雾折射 · 柔梅洋红与冰青',
      tag: '蒸汽波',
      previewColors: { light: ['#FAF5FB', '#A83B8E', '#22839B'], dark: ['#110E1E', '#DF8AC0', '#67C2D4'] },
      themeColor: { light: '#FAF5FB', dark: '#110E1E' },
    },
    {
      id: 'lofi_amber',
      name: '落日梦核',
      desc: '淡金紫虹彩玻璃 · 落日柔琥珀与雾紫',
      tag: 'Lofi 迷幻',
      previewColors: { light: ['#FBF8F1', '#A66224', '#6B48B5'], dark: ['#15120E', '#DFB05A', '#B594E6'] },
      themeColor: { light: '#FBF8F1', dark: '#15120E' },
    },
  ],
  precision: [
    {
      id: 'default',
      name: '电光靛蓝',
      desc: '冷灰白底 · 电光靛蓝与冰蓝',
      tag: '经典',
      previewColors: { light: ['#F8FAFC', '#4F46E5', '#0EA5E9'], dark: ['#0B0F17', '#6366F1', '#38BDF8'] },
      themeColor: { light: '#F8FAFC', dark: '#0B0F17' },
    },
    {
      id: 'emerald',
      name: '深林松石',
      desc: '清冷微绿白 · 沉稳松石青与钢蓝',
      previewColors: { light: ['#F7FAF9', '#1A6E68', '#2275A8'], dark: ['#0C1211', '#52BEB2', '#64B2DE'] },
      themeColor: { light: '#F7FAF9', dark: '#0C1211' },
    },
    {
      id: 'graphite',
      name: '极简石墨',
      desc: '中性纯灰白 · 石墨单色与柔钢青',
      previewColors: { light: ['#F8F8F7', '#27272A', '#226E9C'], dark: ['#0D0D0F', '#D8D8DE', '#64B2DE'] },
      themeColor: { light: '#F8F8F7', dark: '#0D0D0F' },
    },
    {
      id: 'copper',
      name: '工业赤铜',
      desc: '暖岩灰白 · 精密赤铜与石板深青',
      previewColors: { light: ['#FAF8F5', '#A3561E', '#1F736B'], dark: ['#120F0D', '#DF9F46', '#56B8AD'] },
      themeColor: { light: '#FAF8F5', dark: '#120F0D' },
    },
    {
      id: 'lofi_tape',
      name: 'Lofi 胶片',
      desc: '复古旧纸网格 · 磷苔橄榄绿与暖陶',
      tag: 'Lofi',
      previewColors: { light: ['#F5F1E7', '#526B36', '#B56544'], dark: ['#171814', '#9EC078', '#D69876'] },
      themeColor: { light: '#F5F1E7', dark: '#171814' },
    },
    {
      id: 'synth_grid',
      name: '赛博终端',
      desc: '午夜紫精密网格 · 柔矢量洋红与冰青',
      tag: '蒸汽波',
      previewColors: { light: ['#F7F5FA', '#A33784', '#1E78AE'], dark: ['#100D1B', '#E285B8', '#5EC2D8'] },
      themeColor: { light: '#F7F5FA', dark: '#100D1B' },
    },
  ],
};

export function useTheme() {
  const themeStyle = useState<ThemeStyle>('zest-theme-style', () => 'bento');
  const themePalette = useState<ThemePalette>('zest-theme-palette', () => 'default');
  const paletteByStyle = useState<Partial<Record<ThemeStyle, ThemePalette>>>(
    'zest-theme-palette-by-style',
    () => ({}),
  );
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

  function getRememberedPalette(style: ThemeStyle): ThemePalette {
    return normalizePaletteForStyle(style, paletteByStyle.value[style]);
  }

  function getPaletteMeta(style: ThemeStyle, palette: ThemePalette): ThemePaletteOption {
    const list = THEME_PALETTE_OPTIONS[style];
    const normalized = normalizePaletteForStyle(style, palette);
    return list.find((item) => item.id === normalized) ?? list[0]!;
  }

  function applyToDom() {
    if (!import.meta.client) return;
    const html = document.documentElement;
    const normalizedPalette = normalizePaletteForStyle(themeStyle.value, themePalette.value);
    if (normalizedPalette !== themePalette.value) {
      themePalette.value = normalizedPalette;
    }

    html.setAttribute('data-style', themeStyle.value);
    html.setAttribute('data-palette', normalizedPalette);
    html.setAttribute('data-expense-scheme', expenseColorScheme.value);
    const isDark = computeIsDark(colorMode.value);
    resolvedDark.value = isDark;
    html.classList.toggle('dark', isDark);
    html.classList.toggle('light', !isDark);

    // 状态栏主题色实时联动（跟随风格 × 配色 × 明暗）
    const meta = getPaletteMeta(themeStyle.value, normalizedPalette);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? meta.themeColor.dark : meta.themeColor.light);
    }

    // 浏览器标签页 Favicon 实时联动（跟随风格纯色/渐变 × 配色 × 明暗）
    const iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (iconLink) {
      const computed = getComputedStyle(html);
      const fallbackColors = isDark ? meta.previewColors.dark : meta.previewColors.light;
      const primary = computed.getPropertyValue('--zest-primary').trim() || fallbackColors[1];
      const primaryFg = computed.getPropertyValue('--zest-primary-fg').trim() || '#FFFFFF';
      const secondary = computed.getPropertyValue('--zest-secondary').trim() || fallbackColors[2];
      const border = computed.getPropertyValue('--zest-border').trim() || '#18181B';
      const candyShadow = computed.getPropertyValue('--zest-candy-shadow').trim() || undefined;
      iconLink.setAttribute(
        'href',
        buildBrandFaviconDataUrl({
          style: themeStyle.value,
          primary,
          primaryFg,
          secondary,
          border,
          candyShadow,
          isDark,
          blendSecondaryRatio:
            themeStyle.value === 'bento' && normalizedPalette === 'vapor_sunset' ? 0.36 : undefined,
        }),
      );
    }
  }

  function persistLocal() {
    if (!import.meta.client) return;
    try {
      localStorage.setItem(STORAGE_THEME_KEY, themeStyle.value);
      localStorage.setItem(STORAGE_PALETTE_KEY, themePalette.value);
      localStorage.setItem(STORAGE_PALETTE_MAP_KEY, JSON.stringify(paletteByStyle.value));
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
      const p = localStorage.getItem(STORAGE_PALETTE_KEY);
      const rawMap = localStorage.getItem(STORAGE_PALETTE_MAP_KEY);
      const c = localStorage.getItem(STORAGE_COLOR_KEY) as ColorMode | null;
      const e = localStorage.getItem(STORAGE_EXPENSE_KEY) as ExpenseColorScheme | null;
      const ip = localStorage.getItem(STORAGE_ICON_PACK_KEY) as IconPack | null;
      const hl = localStorage.getItem(STORAGE_HOME_LAYOUT_KEY) as HomeLayout | null;

      if (rawMap) {
        const parsed = JSON.parse(rawMap) as Record<string, string>;
        const nextMap: Partial<Record<ThemeStyle, ThemePalette>> = {};
        for (const st of THEME_STYLES) {
          if (typeof parsed[st] === 'string') {
            nextMap[st] = normalizePaletteForStyle(st, parsed[st]);
          }
        }
        paletteByStyle.value = nextMap;
      }

      if (s && (THEME_STYLES as readonly string[]).includes(s)) {
        themeStyle.value = s;
      }
      themePalette.value = normalizePaletteForStyle(
        themeStyle.value,
        p ?? paletteByStyle.value[themeStyle.value],
      );
      paletteByStyle.value = {
        ...paletteByStyle.value,
        [themeStyle.value]: themePalette.value,
      };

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
    themePalette?: ThemePalette;
    colorMode?: ColorMode;
    expenseColorScheme?: ExpenseColorScheme;
    iconPack?: IconPack;
    homeLayout?: HomeLayout;
  }) {
    if (prefs.themeStyle) themeStyle.value = prefs.themeStyle;
    if (prefs.themePalette !== undefined || prefs.themeStyle !== undefined) {
      const normalized = normalizePaletteForStyle(
        themeStyle.value,
        prefs.themePalette ?? paletteByStyle.value[themeStyle.value],
      );
      themePalette.value = normalized;
      paletteByStyle.value = {
        ...paletteByStyle.value,
        [themeStyle.value]: normalized,
      };
    }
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

  function setThemeStyle(next: ThemeStyle, explicitPalette?: ThemePalette) {
    const resolvedPalette = normalizePaletteForStyle(
      next,
      explicitPalette ?? getRememberedPalette(next),
    );
    switchWithTransition(() => {
      themeStyle.value = next;
      themePalette.value = resolvedPalette;
      paletteByStyle.value = {
        ...paletteByStyle.value,
        [next]: resolvedPalette,
      };
      persistLocal();
      applyToDom();
    });
    return resolvedPalette;
  }

  function setThemePalette(next: ThemePalette) {
    const resolved = normalizePaletteForStyle(themeStyle.value, next);
    switchWithTransition(() => {
      themePalette.value = resolved;
      paletteByStyle.value = {
        ...paletteByStyle.value,
        [themeStyle.value]: resolved,
      };
      persistLocal();
      applyToDom();
    });
    return resolved;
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
    themePalette,
    paletteByStyle,
    colorMode,
    expenseColorScheme,
    iconPack,
    homeLayout,
    resolvedDark,
    getRememberedPalette,
    getPaletteMeta,
    hydrateFromLocal,
    applyToDom,
    setFromPreferences,
    setThemeStyle,
    setThemePalette,
    setColorMode,
    setExpenseColorScheme,
    setIconPack,
    setHomeLayout,
  };
}
