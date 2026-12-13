<script setup lang="ts">
import {
  BarChart3,
  CalendarClock,
  CreditCard,
  Eye,
  EyeOff,
  Home,
  ListOrdered,
  Monitor,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
} from 'lucide-vue-next';
import type { ColorMode } from '@zest/shared';

const route = useRoute();
const { colorMode } = useTheme();
const { masked, toggleMasked } = usePrivacyMask();
const { updatePreferences } = usePreferenceSync();

const colorModeOptions = [
  { value: 'light', label: '浅色', icon: Sun },
  { value: 'dark', label: '暗色', icon: Moon },
  { value: 'system', label: '系统', icon: Monitor },
] as const;

const sidebarColorMode = computed({
  get: () => colorMode.value,
  set: (val: string) => {
    void updatePreferences({ colorMode: val as ColorMode });
  },
});

const navItems = [
  { to: '/', label: '总览', icon: Home },
  { to: '/transactions', label: '流水', icon: ListOrdered },
  { to: '/analytics', label: '统计', icon: BarChart3 },
  { to: '/accounts', label: '账户', icon: CreditCard },
  { to: '/budgets', label: '预算与周期', icon: CalendarClock },
  { to: '/settings', label: '设置', icon: Settings },
];

const mobileItemsLeft = [
  { to: '/', label: '总览', icon: Home },
  { to: '/transactions', label: '流水', icon: ListOrdered },
];

const mobileItemsRight = [
  { to: '/analytics', label: '统计', icon: BarChart3 },
  { to: '/accounts', label: '账户', icon: CreditCard },
];

function isActive(path: string) {
  if (path === '/') return route.path === '/';
  return route.path.startsWith(path);
}

const mobileHeaderTitle = computed(() => {
  if (route.path.startsWith('/transactions')) return '收支流水';
  if (route.path.startsWith('/analytics')) return '统计与洞察';
  if (route.path.startsWith('/accounts')) return '资产与账户';
  if (route.path.startsWith('/budgets')) return '预算与周期';
  if (route.path.startsWith('/settings')) return '偏好设置';
  return 'Zest 轻柚';
});

const openQuickAddEvent = () => {
  window.dispatchEvent(new CustomEvent('zest:open-quick-add'));
};

const openSpotlightEvent = () => {
  window.dispatchEvent(new CustomEvent('zest:open-spotlight'));
};

function handleToggleMask() {
  toggleMasked();
  void updatePreferences({ privacyMasked: masked.value });
}
</script>

<template>
  <div class="min-h-dvh zest-canvas flex flex-col md:flex-row">
    <!-- 桌面端固定左侧导航栏 -->
    <aside
      class="hidden md:flex md:w-64 md:shrink-0 md:flex-col md:sticky md:top-0 md:h-dvh p-4 border-r border-[var(--zest-border)] bg-[var(--zest-surface-glass)] zest-glass-surface zest-shell-sidebar z-30"
    >
      <div class="flex items-center gap-2.5 px-2 py-3 mb-4">
        <CommonBrandLogo size="md" />
        <div>
          <div class="text-[17px] font-semibold tracking-tight leading-tight">Zest 轻柚</div>
          <div class="text-xs text-[var(--zest-fg-muted)] leading-snug mt-0.5">个人轻盈账本</div>
        </div>
      </div>

      <UiButton class="w-full mb-5 h-11" @click="openQuickAddEvent">
        <Plus class="w-4 h-4" />
        <span>记一笔</span>
        <kbd class="ml-auto text-[11px] px-1.5 py-0.5 rounded bg-black/15">N</kbd>
      </UiButton>

      <nav class="flex-1 flex flex-col gap-1.5" aria-label="主导航">
        <NuxtLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          class="flex items-center gap-3 px-3.5 py-2.5 rounded-[var(--zest-radius-control)] text-sm font-medium transition-colors duration-150"
          :class="
            isActive(item.to)
              ? 'bg-[var(--zest-primary-soft)] text-[var(--zest-primary)] font-semibold'
              : 'text-[var(--zest-fg-muted)] hover:bg-[var(--zest-surface-2)] hover:text-[var(--zest-fg)]'
          "
        >
          <component :is="item.icon" class="w-4 h-4 shrink-0" />
          <span>{{ item.label }}</span>
        </NuxtLink>
      </nav>

      <div class="pt-3 border-t border-[var(--zest-border)]">
        <UiSegmentedControl
          v-model="sidebarColorMode"
          :options="colorModeOptions"
          size="sm"
          aria-label="侧边栏明暗模式切换"
        />
      </div>
    </aside>

    <!-- 主内容区 -->
    <div class="flex-1 flex flex-col min-w-0">
      <!-- 顶部栏 -->
      <header
        class="sticky top-0 z-20 px-4 md:px-6 h-14 flex items-center justify-between gap-3 border-b border-[var(--zest-border)] bg-[var(--zest-surface-glass)] zest-glass-surface zest-shell-topbar"
      >
        <div class="flex items-center gap-2.5 md:hidden min-w-0">
          <CommonBrandLogo size="sm" />
          <span class="text-[15px] font-semibold tracking-tight leading-none truncate">
            {{ mobileHeaderTitle }}
          </span>
        </div>

        <div class="hidden md:flex items-center flex-1 max-w-md">
          <button
            type="button"
            class="w-full h-9 px-3 zest-control bg-[var(--zest-surface)] text-xs text-[var(--zest-fg-muted)] flex items-center justify-between hover:border-[var(--zest-primary)] cursor-pointer"
            @click="openSpotlightEvent"
          >
            <span class="flex items-center gap-2">
              <Search class="w-3.5 h-3.5" />
              <span>搜索备注、金额、标签或账户...</span>
            </span>
            <kbd class="px-1.5 py-0.5 rounded bg-[var(--zest-surface-2)] text-[10px]">⌘K</kbd>
          </button>
        </div>

        <div class="flex items-center gap-1 ml-auto shrink-0">
          <button
            type="button"
            class="md:hidden w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--zest-surface-2)] text-[var(--zest-fg-muted)] cursor-pointer"
            aria-label="全局搜索"
            title="全局搜索"
            @click="openSpotlightEvent"
          >
            <Search class="w-4 h-4" />
          </button>
          <button
            type="button"
            class="h-9 rounded-full flex items-center justify-center gap-1 cursor-pointer transition-colors"
            :class="
              masked
                ? 'px-2.5 bg-[var(--zest-primary-soft)] text-[var(--zest-primary)]'
                : 'w-9 hover:bg-[var(--zest-surface-2)] text-[var(--zest-fg-muted)]'
            "
            :aria-label="masked ? '显示金额（当前已隐藏）' : '隐藏金额'"
            :title="masked ? '点击显示金额' : '隐藏金额'"
            data-testid="privacy-toggle"
            @click="handleToggleMask"
          >
            <EyeOff v-if="masked" class="w-4 h-4 shrink-0" />
            <Eye v-else class="w-4 h-4 shrink-0" />
            <span v-if="masked" class="text-[11px] font-semibold leading-none whitespace-nowrap">
              已隐藏
            </span>
          </button>
          <NuxtLink
            to="/settings"
            class="md:hidden w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--zest-surface-2)] text-[var(--zest-fg-muted)]"
            aria-label="设置"
            title="偏好设置"
          >
            <Settings class="w-4 h-4" />
          </NuxtLink>
        </div>
      </header>

      <main class="flex-1 p-3.5 sm:p-4 md:p-6 pb-[calc(7.5rem+env(safe-area-inset-bottom))] md:pb-8 max-w-6xl w-full mx-auto">
        <slot />
      </main>
    </div>

    <!-- 移动端悬浮胶囊底部导航栏 -->
    <nav
      class="md:hidden fixed bottom-3 left-3 right-3 z-30 zest-shell-bottom-nav"
      style="padding-bottom: env(safe-area-inset-bottom)"
      aria-label="移动端底部导航"
    >
      <div
        class="h-16 px-3 rounded-[24px] border border-[var(--zest-border)] bg-[var(--zest-surface-glass)] zest-glass-surface shadow-lg flex items-center justify-around"
      >
        <NuxtLink
          v-for="item in mobileItemsLeft"
          :key="item.to"
          :to="item.to"
          class="flex flex-col items-center justify-center min-w-[48px] min-h-[44px] gap-0.5 text-[11px] font-medium transition-transform duration-[90ms] active:scale-95"
          :class="isActive(item.to) ? 'text-[var(--zest-primary)] font-semibold' : 'text-[var(--zest-fg-muted)]'"
        >
          <component :is="item.icon" class="w-5 h-5" />
          <span>{{ item.label }}</span>
        </NuxtLink>

        <button
          type="button"
          class="w-13 h-13 -mt-5 rounded-full zest-btn-primary flex items-center justify-center shadow-lg cursor-pointer"
          aria-label="记一笔"
          data-testid="mobile-quick-add-btn"
          @click="openQuickAddEvent"
        >
          <Plus class="w-6 h-6" />
        </button>

        <NuxtLink
          v-for="item in mobileItemsRight"
          :key="item.to"
          :to="item.to"
          class="flex flex-col items-center justify-center min-w-[48px] min-h-[44px] gap-0.5 text-[11px] font-medium transition-transform duration-[90ms] active:scale-95"
          :class="isActive(item.to) ? 'text-[var(--zest-primary)] font-semibold' : 'text-[var(--zest-fg-muted)]'"
        >
          <component :is="item.icon" class="w-5 h-5" />
          <span>{{ item.label }}</span>
        </NuxtLink>
      </div>
    </nav>
  </div>
</template>
