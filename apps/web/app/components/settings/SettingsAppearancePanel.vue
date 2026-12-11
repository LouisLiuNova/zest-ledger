<script setup lang="ts">
import type { ColorMode, ExpenseColorScheme, ThemeStyle } from '@zest/shared';
import { Monitor, Moon, Sun, Check, LayoutGrid, Palette } from 'lucide-vue-next';
import {
  HOME_LAYOUT_OPTIONS,
  THEME_OPTIONS,
  THEME_PALETTE_OPTIONS,
} from '~/composables/useTheme';
import { ICON_PACK_OPTIONS } from '~/utils/iconCatalog';
import HomeLayoutPreview from './HomeLayoutPreview.vue';

const {
  themeStyle,
  themePalette,
  colorMode,
  expenseColorScheme,
  iconPack,
  homeLayout,
  resolvedDark,
  getRememberedPalette,
  getPaletteMeta,
} = useTheme();
const { updatePreferences } = usePreferenceSync();

const currentStyleName = computed(
  () => THEME_OPTIONS.find((item) => item.id === themeStyle.value)?.name ?? 'Bento 活力',
);

const currentPaletteOptions = computed(() => THEME_PALETTE_OPTIONS[themeStyle.value]);

function styleCardPreviewColors(styleId: ThemeStyle): [string, string, string] {
  const remembered = getRememberedPalette(styleId);
  const meta = getPaletteMeta(styleId, remembered);
  return resolvedDark.value ? meta.previewColors.dark : meta.previewColors.light;
}

const colorModeOptions = [
  { value: 'system', label: '跟随系统', icon: Monitor, testId: 'colormode-system' },
  { value: 'light', label: '浅色', icon: Sun, testId: 'colormode-light' },
  { value: 'dark', label: '深色', icon: Moon, testId: 'colormode-dark' },
] as const;

const colorModeModel = computed({
  get: () => colorMode.value,
  set: (val: string) => {
    void updatePreferences({ colorMode: val as ColorMode });
  },
});

const expenseSchemeOptions = [
  { value: 'red_expense_green_income', label: '红支绿收（常规消费）' },
  { value: 'green_expense_red_income', label: '绿支红收（A股涨红）' },
] as const;

const expenseSchemeModel = computed({
  get: () => expenseColorScheme.value,
  set: (val: string) => {
    void updatePreferences({ expenseColorScheme: val as ExpenseColorScheme });
  },
});
</script>

<template>
  <div class="space-y-5">
    <!-- 1. 视觉风格、专属配色与明暗/收支语义 -->
    <UiCard glass class="space-y-5">
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-base font-bold">视觉风格主题</h2>
        <span class="text-xs text-[var(--zest-fg-muted)]">4 套风格 × 6 套专属配色</span>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          v-for="item in THEME_OPTIONS"
          :key="item.id"
          type="button"
          :aria-pressed="themeStyle === item.id"
          :data-testid="`theme-option-${item.id}`"
          class="text-left p-3.5 zest-control transition-all cursor-pointer flex flex-col gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--zest-primary)]"
          :class="
            themeStyle === item.id
              ? 'ring-2 ring-[var(--zest-primary)] bg-[var(--zest-primary-soft)]'
              : 'bg-[var(--zest-surface)] hover:bg-[var(--zest-surface-2)]'
          "
          @click="updatePreferences({ themeStyle: item.id })"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="font-bold text-sm">{{ item.name }}</span>
            <Check v-if="themeStyle === item.id" class="w-4 h-4 text-[var(--zest-primary)] shrink-0" />
          </div>
          <div class="text-xs text-[var(--zest-fg-muted)] leading-snug">{{ item.subtitle }}</div>
          <div class="flex items-center gap-1.5 pt-0.5">
            <span
              v-for="color in styleCardPreviewColors(item.id)"
              :key="color"
              class="w-4 h-4 rounded-full border border-black/15"
              :style="{ backgroundColor: color }"
            />
          </div>
        </button>
      </div>

      <!-- 当前风格专属 6 套配色方案（4 日常 + 2 Lofi/蒸汽波/迷幻） -->
      <div class="space-y-3 pt-4 border-t border-[var(--zest-border)]">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-1.5">
            <Palette class="w-3.5 h-3.5 text-[var(--zest-primary)]" />
            <span class="text-xs font-semibold text-[var(--zest-fg-muted)]">
              {{ currentStyleName }} · 专属配色方案
            </span>
          </div>
          <span class="text-xs text-[var(--zest-fg-subtle)]">含 2 套 Lofi / 蒸汽波 / 迷幻配色，支持亮暗双模式</span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          <button
            v-for="pal in currentPaletteOptions"
            :key="pal.id"
            type="button"
            :aria-pressed="themePalette === pal.id"
            :data-testid="`palette-option-${pal.id}`"
            class="text-left p-3 zest-control transition-all cursor-pointer flex flex-col gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--zest-primary)]"
            :class="
              themePalette === pal.id
                ? 'ring-2 ring-[var(--zest-primary)] bg-[var(--zest-primary-soft)]'
                : 'bg-[var(--zest-surface)] hover:bg-[var(--zest-surface-2)]'
            "
            @click="updatePreferences({ themePalette: pal.id })"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="font-bold text-sm truncate">{{ pal.name }}</span>
                <span
                  v-if="pal.tag"
                  class="text-[10px] px-1.5 py-0.5 rounded-[var(--zest-radius-pill)] font-medium shrink-0"
                  :class="
                    pal.tag === '经典'
                      ? 'bg-[var(--zest-surface-2)] text-[var(--zest-fg-muted)]'
                      : 'bg-[var(--zest-primary-soft)] text-[var(--zest-primary)]'
                  "
                >
                  {{ pal.tag }}
                </span>
              </div>
              <Check v-if="themePalette === pal.id" class="w-4 h-4 text-[var(--zest-primary)] shrink-0" />
            </div>

            <div class="flex items-center justify-between gap-2">
              <span class="text-xs text-[var(--zest-fg-muted)] truncate">{{ pal.desc }}</span>
              <div class="flex items-center gap-1 shrink-0">
                <span
                  v-for="color in resolvedDark ? pal.previewColors.dark : pal.previewColors.light"
                  :key="color"
                  class="w-3.5 h-3.5 rounded-full border border-black/15"
                  :style="{ backgroundColor: color }"
                />
              </div>
            </div>
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-[var(--zest-border)]">
        <div class="space-y-2">
          <div class="text-xs font-semibold text-[var(--zest-fg-muted)]">明暗外观</div>
          <UiSegmentedControl
            v-model="colorModeModel"
            :options="colorModeOptions"
            size="md"
            aria-label="明暗外观"
          />
        </div>

        <div class="space-y-2">
          <div class="text-xs font-semibold text-[var(--zest-fg-muted)]">收支语义习惯</div>
          <UiSegmentedControl
            v-model="expenseSchemeModel"
            :options="expenseSchemeOptions"
            size="md"
            aria-label="收支语义习惯"
          />
        </div>
      </div>
    </UiCard>

    <!-- 2. 分类图标集合切换（4 套离线第三方图标风格） -->
    <UiCard glass class="space-y-4">
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-base font-bold">分类图标风格</h2>
        <span class="text-xs text-[var(--zest-fg-muted)]">全站一/二级分类同步生效</span>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          v-for="pack in ICON_PACK_OPTIONS"
          :key="pack.id"
          type="button"
          :data-testid="`icon-pack-${pack.id}`"
          class="text-left p-3.5 zest-control transition-all cursor-pointer space-y-3"
          :class="
            iconPack === pack.id
              ? 'ring-2 ring-[var(--zest-primary)] bg-[var(--zest-primary-soft)]'
              : 'bg-[var(--zest-surface)] hover:bg-[var(--zest-surface-2)]'
          "
          @click="updatePreferences({ iconPack: pack.id })"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="font-bold text-sm truncate">{{ pack.name }}</span>
            <Check v-if="iconPack === pack.id" class="w-4 h-4 text-[var(--zest-primary)] shrink-0" />
          </div>
          <div class="flex items-center gap-2">
            <UiCategoryIcon
              v-for="(sample, idx) in pack.samples"
              :key="sample"
              :icon="sample"
              :pack="pack.id"
              :color="['#FF6B4A', '#EA580C', '#3B82F6', '#8B5CF6'][idx]"
              size="sm"
            />
          </div>
        </button>
      </div>
    </UiCard>

    <!-- 3. 首页总览布局切换 -->
    <UiCard glass class="space-y-4">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <LayoutGrid class="w-4 h-4 text-[var(--zest-primary)]" />
          <h2 class="text-base font-bold">首页总览布局</h2>
        </div>
        <span class="text-xs text-[var(--zest-fg-muted)]">Web 与 Mobile PWA 同步适配</span>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          v-for="layout in HOME_LAYOUT_OPTIONS"
          :key="layout.id"
          type="button"
          :aria-pressed="homeLayout === layout.id"
          :data-testid="`home-layout-${layout.id}`"
          class="group text-left p-3 zest-control transition-all cursor-pointer flex flex-col gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--zest-primary)]"
          :class="
            homeLayout === layout.id
              ? 'ring-2 ring-[var(--zest-primary)] bg-[var(--zest-primary-soft)]'
              : 'bg-[var(--zest-surface)] hover:bg-[var(--zest-surface-2)]'
          "
          @click="updatePreferences({ homeLayout: layout.id })"
        >
          <HomeLayoutPreview :layout="layout.id" :active="homeLayout === layout.id" />
          <div class="space-y-1">
            <div class="flex items-center justify-between gap-2">
              <span class="font-bold text-sm truncate">{{ layout.name }}</span>
              <Check v-if="homeLayout === layout.id" class="w-4 h-4 text-[var(--zest-primary)] shrink-0" />
            </div>
            <div class="text-xs text-[var(--zest-fg-muted)] leading-snug">{{ layout.desc }}</div>
          </div>
        </button>
      </div>
    </UiCard>
  </div>
</template>
