<script setup lang="ts">
import {
  CalendarClock,
  ChevronRight,
  FolderTree,
  KeyRound,
  LogOut,
  Palette,
  ShieldCheck,
  Tag,
  Zap,
} from 'lucide-vue-next';

const route = useRoute();
const api = useApiClient();
const { logout } = useAuth();
const { pushToast } = useToast();
const { loadAccounts, loadCategories, loadTags, loadTemplates } = useLedgerData();

type SettingsTab = 'appearance' | 'categories' | 'tags' | 'templates' | 'security';

const tabItems = [
  { id: 'appearance', label: '外观与布局', icon: Palette },
  { id: 'categories', label: '分类管理', icon: FolderTree },
  { id: 'tags', label: '标签管理', icon: Tag },
  { id: 'templates', label: '交易模板', icon: Zap },
  { id: 'security', label: '安全与系统', icon: KeyRound },
] as const;

const initialTab = typeof route.query.tab === 'string' && tabItems.some((t) => t.id === route.query.tab)
  ? (route.query.tab as SettingsTab)
  : 'appearance';

const activeTab = ref<SettingsTab>(initialTab);

const currentPassword = ref('');
const newPassword = ref('');
const healthInfo = ref<{ status: string; db?: { journalMode: string; schemaVersion: string } } | null>(null);

onMounted(async () => {
  await Promise.all([
    loadAccounts(true),
    loadCategories(true),
    loadTags(true, true),
    loadTemplates(),
  ]);
  try {
    healthInfo.value = await api.get('/healthz');
  } catch {
    // ignore
  }
});

async function handleChangePassword() {
  try {
    await api.patch('/api/v1/auth/password', {
      currentPassword: currentPassword.value,
      newPassword: newPassword.value,
      revokeOtherSessions: true,
    });
    currentPassword.value = '';
    newPassword.value = '';
    pushToast({ message: '密码已更新，其余设备已强制登出', variant: 'success' });
  } catch (err: unknown) {
    pushToast({ message: err instanceof Error ? err.message : '修改密码失败', variant: 'error' });
  }
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex items-center justify-between gap-3">
      <h1 class="text-2xl font-bold tracking-tight">偏好设置</h1>
      <UiButton variant="secondary" size="sm" @click="logout">
        <LogOut class="w-4 h-4" />
        <span>退出登录</span>
      </UiButton>
    </div>

    <!-- 移动端直达预算与周期入口 -->
    <NuxtLink
      to="/budgets"
      class="flex items-center justify-between p-3.5 zest-card zest-glass-surface hover:border-[var(--zest-primary)] transition-colors"
    >
      <div class="flex items-center gap-3">
        <div class="w-9 h-9 rounded-[12px] bg-[var(--zest-primary-soft)] text-[var(--zest-primary)] flex items-center justify-center">
          <CalendarClock class="w-4 h-4" />
        </div>
        <div>
          <div class="text-sm font-bold">预算与周期记账</div>
          <div class="text-xs text-[var(--zest-fg-muted)]">月度预算限额与定期自动入账规则</div>
        </div>
      </div>
      <ChevronRight class="w-4 h-4 text-[var(--zest-fg-muted)]" />
    </NuxtLink>

    <!-- 分组子导航 -->
    <div
      class="flex items-center gap-1 p-1 rounded-[var(--zest-radius-control)] bg-[var(--zest-surface-2)] border border-[var(--zest-border)] overflow-x-auto w-full md:w-fit"
      role="tablist"
      aria-label="设置分组"
    >
      <button
        v-for="tab in tabItems"
        :key="tab.id"
        type="button"
        role="tab"
        :aria-selected="activeTab === tab.id"
        :data-testid="`settings-tab-${tab.id}`"
        class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[calc(var(--zest-radius-control)-4px)] text-xs font-medium whitespace-nowrap cursor-pointer transition-colors"
        :class="
          activeTab === tab.id
            ? 'bg-[var(--zest-surface)] text-[var(--zest-fg)] font-semibold shadow-sm'
            : 'text-[var(--zest-fg-muted)] hover:text-[var(--zest-fg)]'
        "
        @click="activeTab = tab.id"
      >
        <component :is="tab.icon" class="w-3.5 h-3.5 shrink-0" />
        <span>{{ tab.label }}</span>
      </button>
    </div>

    <SettingsAppearancePanel v-if="activeTab === 'appearance'" />
    <SettingsCategoriesPanel v-else-if="activeTab === 'categories'" />
    <SettingsTagsPanel v-else-if="activeTab === 'tags'" />
    <SettingsTemplatesPanel v-else-if="activeTab === 'templates'" />

    <!-- 安全与系统状态 -->
    <UiCard v-else glass class="space-y-4 max-w-xl">
      <div class="flex items-center gap-2">
        <KeyRound class="w-4 h-4 text-[var(--zest-primary)]" />
        <h2 class="text-base font-bold">管理员密码与系统状态</h2>
      </div>
      <form class="space-y-2.5" @submit.prevent="handleChangePassword">
        <UiInput v-model="currentPassword" type="password" placeholder="当前密码" />
        <UiInput v-model="newPassword" type="password" placeholder="新密码（至少 12 位）" />
        <UiButton type="submit" size="sm">修改密码并登出其他设备</UiButton>
      </form>

      <div
        v-if="healthInfo"
        class="pt-3 border-t border-[var(--zest-border)] text-xs text-[var(--zest-fg-muted)] flex items-center gap-2"
      >
        <ShieldCheck class="w-4 h-4 text-emerald-500" />
        <span>
          健康状态: {{ healthInfo.status }} · SQLite {{ healthInfo.db?.journalMode?.toUpperCase() }} · Schema v{{ healthInfo.db?.schemaVersion }}
        </span>
      </div>
    </UiCard>
  </div>
</template>
