<script setup lang="ts">
import {
  ArrowLeft,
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
const router = useRouter();
const api = useApiClient();
const { logout } = useAuth();
const { pushToast } = useToast();
const { themeStyle, colorMode } = useTheme();
const { categories, tags, templates, loadAccounts, loadCategories, loadTags, loadTemplates } =
  useLedgerData();

type SettingsTab = 'appearance' | 'categories' | 'tags' | 'templates' | 'security';

const VALID_TABS: readonly SettingsTab[] = [
  'appearance',
  'categories',
  'tags',
  'templates',
  'security',
];

const STYLE_LABELS: Record<string, string> = {
  bento: 'Bento 活力',
  candy: '潮玩糖果',
  glass: '果味通透',
  precision: '高效精密',
};

const COLOR_MODE_LABELS: Record<string, string> = {
  light: '浅色',
  dark: '深色',
  system: '跟随系统',
};

function parseTab(val: unknown): SettingsTab | null {
  if (typeof val === 'string' && (VALID_TABS as readonly string[]).includes(val)) {
    return val as SettingsTab;
  }
  return null;
}

const isMobile = ref(false);
const activeTab = ref<SettingsTab>(parseTab(route.query.tab) ?? 'appearance');
const mobileHasSection = computed(() => parseTab(route.query.tab) !== null);

function updateViewport() {
  if (!import.meta.client) return;
  isMobile.value = window.innerWidth < 768;
}

watch(
  () => route.query.tab,
  (val) => {
    const parsed = parseTab(val);
    if (parsed) {
      activeTab.value = parsed;
    }
  },
);

const tabMeta = computed(() => {
  const activeCatCount = categories.value.filter((c) => !c.isArchived).length;
  const activeTagCount = tags.value.filter((t) => !t.isArchived).length;
  const tplCount = templates.value.length;
  const appearanceSummary = `${STYLE_LABELS[themeStyle.value] ?? themeStyle.value} · ${
    COLOR_MODE_LABELS[colorMode.value] ?? colorMode.value
  }`;

  return [
    {
      id: 'appearance' as const,
      group: 'personalize',
      label: '外观与布局',
      desc: '主题风格、配色方案、图标与首页布局',
      summary: appearanceSummary,
      icon: Palette,
      iconBg: 'bg-violet-500/12 text-violet-600 dark:text-violet-300',
    },
    {
      id: 'categories' as const,
      group: 'ledger',
      label: '分类管理',
      desc: '管理收支一级与二级分类',
      summary: `${activeCatCount} 项`,
      icon: FolderTree,
      iconBg: 'bg-amber-500/12 text-amber-600 dark:text-amber-300',
    },
    {
      id: 'tags' as const,
      group: 'ledger',
      label: '标签管理',
      desc: '管理账单标签与回收站',
      summary: `${activeTagCount} 个`,
      icon: Tag,
      iconBg: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300',
    },
    {
      id: 'templates' as const,
      group: 'ledger',
      label: '记账模板',
      desc: '设置常用记账快捷模板',
      summary: `${tplCount} 个`,
      icon: Zap,
      iconBg: 'bg-sky-500/12 text-sky-600 dark:text-sky-300',
    },
    {
      id: 'security' as const,
      group: 'system',
      label: '安全与系统',
      desc: '管理员密码与服务运行状态',
      summary: healthInfo.value?.status === 'ok' ? '运行正常' : '',
      icon: KeyRound,
      iconBg: 'bg-rose-500/12 text-rose-600 dark:text-rose-300',
    },
  ];
});

const activeTabInfo = computed(
  () => tabMeta.value.find((t) => t.id === activeTab.value) ?? tabMeta.value[0]!,
);

const ledgerGroupTabs = computed(() => tabMeta.value.filter((t) => t.group === 'ledger'));
const personalizeGroupTabs = computed(() => tabMeta.value.filter((t) => t.group === 'personalize'));
const systemGroupTabs = computed(() => tabMeta.value.filter((t) => t.group === 'system'));

function selectTab(id: SettingsTab) {
  activeTab.value = id;
  if (isMobile.value) {
    void router.push({ query: { ...route.query, tab: id } });
  } else {
    void router.replace({ query: { ...route.query, tab: id } });
  }
}

function goBackToMobileIndex() {
  const query = { ...route.query };
  delete query.tab;
  void router.push({ query });
}

const currentPassword = ref('');
const newPassword = ref('');
const passwordError = ref('');
const changingPassword = ref(false);
const logoutConfirmOpen = ref(false);
const loggingOut = ref(false);
const healthInfo = ref<{ status: string; db?: { journalMode: string; schemaVersion: string } } | null>(
  null,
);

watch([currentPassword, newPassword], () => {
  if (passwordError.value) passwordError.value = '';
});

onMounted(async () => {
  updateViewport();
  window.addEventListener('resize', updateViewport, { passive: true });
  onUnmounted(() => {
    window.removeEventListener('resize', updateViewport);
  });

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
  passwordError.value = '';
  if (!currentPassword.value) {
    passwordError.value = '请输入当前密码';
    return;
  }
  if (newPassword.value.length < 12) {
    passwordError.value = '新密码长度不能少于 12 位';
    return;
  }
  changingPassword.value = true;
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
    const msg = err instanceof Error ? err.message : '修改密码失败';
    passwordError.value = msg;
    pushToast({ message: msg, variant: 'error' });
  } finally {
    changingPassword.value = false;
  }
}

async function confirmLogout() {
  if (loggingOut.value) return;
  loggingOut.value = true;
  try {
    await logout();
    logoutConfirmOpen.value = false;
  } finally {
    loggingOut.value = false;
  }
}
</script>

<template>
  <div class="space-y-5">
    <!-- ==================== 移动端 PWA：原生分组设置列表 + 二级详情视图 ==================== -->
    <template v-if="isMobile">
      <!-- 移动端一级设置清单 -->
      <div v-if="!mobileHasSection" class="space-y-4" data-testid="settings-mobile-index">
        <p class="text-xs text-[var(--zest-fg-muted)] px-1">
          管理账本配置、外观主题与安全选项
        </p>

        <!-- 分组 1：个性化 -->
        <section class="space-y-2">
          <h2 class="text-xs font-semibold text-[var(--zest-fg-muted)] px-1">个性化</h2>
          <div class="zest-card !p-0 overflow-hidden divide-y divide-[var(--zest-border)]">
            <button
              v-for="item in personalizeGroupTabs"
              :key="item.id"
              type="button"
              :data-testid="`settings-tab-${item.id}`"
              class="w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 text-left active:bg-[var(--zest-surface-2)]/70 transition-colors cursor-pointer"
              @click="selectTab(item.id)"
            >
              <div class="flex items-center gap-3 min-w-0">
                <div
                  class="w-9 h-9 rounded-[var(--zest-radius-sm)] flex items-center justify-center shrink-0"
                  :class="item.iconBg"
                >
                  <component :is="item.icon" class="w-4 h-4" />
                </div>
                <div class="min-w-0">
                  <div class="text-sm font-semibold text-[var(--zest-fg)]">{{ item.label }}</div>
                  <div class="text-xs text-[var(--zest-fg-muted)] truncate">{{ item.desc }}</div>
                </div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <span v-if="item.summary" class="text-xs text-[var(--zest-fg-muted)] max-w-[110px] truncate">
                  {{ item.summary }}
                </span>
                <ChevronRight class="w-4 h-4 text-[var(--zest-fg-muted)]" />
              </div>
            </button>
          </div>
        </section>

        <!-- 分组 2：账本配置 -->
        <section class="space-y-2">
          <h2 class="text-xs font-semibold text-[var(--zest-fg-muted)] px-1">账本配置</h2>
          <div class="zest-card !p-0 overflow-hidden divide-y divide-[var(--zest-border)]">
            <NuxtLink
              to="/budgets"
              class="w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 text-left active:bg-[var(--zest-surface-2)]/70 transition-colors"
            >
              <div class="flex items-center gap-3 min-w-0">
                <div
                  class="w-9 h-9 rounded-[var(--zest-radius-sm)] bg-[var(--zest-primary-soft)] text-[var(--zest-primary)] flex items-center justify-center shrink-0"
                >
                  <CalendarClock class="w-4 h-4" />
                </div>
                <div class="min-w-0">
                  <div class="text-sm font-semibold text-[var(--zest-fg)]">预算与周期</div>
                  <div class="text-xs text-[var(--zest-fg-muted)] truncate">月度预算与定期自动入账</div>
                </div>
              </div>
              <ChevronRight class="w-4 h-4 text-[var(--zest-fg-muted)] shrink-0" />
            </NuxtLink>

            <button
              v-for="item in ledgerGroupTabs"
              :key="item.id"
              type="button"
              :data-testid="`settings-tab-${item.id}`"
              class="w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 text-left active:bg-[var(--zest-surface-2)]/70 transition-colors cursor-pointer"
              @click="selectTab(item.id)"
            >
              <div class="flex items-center gap-3 min-w-0">
                <div
                  class="w-9 h-9 rounded-[var(--zest-radius-sm)] flex items-center justify-center shrink-0"
                  :class="item.iconBg"
                >
                  <component :is="item.icon" class="w-4 h-4" />
                </div>
                <div class="min-w-0">
                  <div class="text-sm font-semibold text-[var(--zest-fg)]">{{ item.label }}</div>
                  <div class="text-xs text-[var(--zest-fg-muted)] truncate">{{ item.desc }}</div>
                </div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <span v-if="item.summary" class="text-xs text-[var(--zest-fg-muted)] tabular-nums">
                  {{ item.summary }}
                </span>
                <ChevronRight class="w-4 h-4 text-[var(--zest-fg-muted)]" />
              </div>
            </button>
          </div>
        </section>

        <!-- 分组 3：安全与系统 -->
        <section class="space-y-2">
          <h2 class="text-xs font-semibold text-[var(--zest-fg-muted)] px-1">安全与系统</h2>
          <div class="zest-card !p-0 overflow-hidden divide-y divide-[var(--zest-border)]">
            <button
              v-for="item in systemGroupTabs"
              :key="item.id"
              type="button"
              :data-testid="`settings-tab-${item.id}`"
              class="w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 text-left active:bg-[var(--zest-surface-2)]/70 transition-colors cursor-pointer"
              @click="selectTab(item.id)"
            >
              <div class="flex items-center gap-3 min-w-0">
                <div
                  class="w-9 h-9 rounded-[var(--zest-radius-sm)] flex items-center justify-center shrink-0"
                  :class="item.iconBg"
                >
                  <component :is="item.icon" class="w-4 h-4" />
                </div>
                <div class="min-w-0">
                  <div class="text-sm font-semibold text-[var(--zest-fg)]">{{ item.label }}</div>
                  <div class="text-xs text-[var(--zest-fg-muted)] truncate">{{ item.desc }}</div>
                </div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <span v-if="item.summary" class="text-xs text-emerald-600 dark:text-emerald-400">
                  {{ item.summary }}
                </span>
                <ChevronRight class="w-4 h-4 text-[var(--zest-fg-muted)]" />
              </div>
            </button>
          </div>
        </section>

        <!-- 底部独立退出登录操作 -->
        <div class="pt-1">
          <button
            type="button"
            class="w-full min-h-[48px] zest-card !py-3 flex items-center justify-center gap-2 text-sm font-semibold text-rose-600 dark:text-rose-400 active:scale-[0.99] transition-transform cursor-pointer"
            @click="logoutConfirmOpen = true"
          >
            <LogOut class="w-4 h-4" />
            <span>退出登录</span>
          </button>
        </div>
      </div>

      <!-- 移动端二级详情视图 -->
      <div v-else class="space-y-4" data-testid="settings-mobile-detail">
        <div class="flex items-center gap-2.5">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-[var(--zest-surface-2)] text-xs font-semibold text-[var(--zest-fg)] active:scale-95 transition-transform cursor-pointer"
            data-testid="settings-mobile-back"
            @click="goBackToMobileIndex"
          >
            <ArrowLeft class="w-3.5 h-3.5" />
            <span>设置</span>
          </button>
          <h1 class="text-lg font-bold tracking-tight truncate">{{ activeTabInfo.label }}</h1>
        </div>

        <SettingsAppearancePanel v-if="activeTab === 'appearance'" />
        <SettingsCategoriesPanel v-else-if="activeTab === 'categories'" />
        <SettingsTagsPanel v-else-if="activeTab === 'tags'" />
        <SettingsTemplatesPanel v-else-if="activeTab === 'templates'" />
        <div v-else class="space-y-4">
          <UiCard glass class="space-y-4">
            <div class="flex items-center gap-2">
              <KeyRound class="w-4 h-4 text-[var(--zest-primary)]" />
              <h2 class="text-base font-bold">管理员密码与系统状态</h2>
            </div>
            <form class="space-y-2.5" @submit.prevent="handleChangePassword">
              <UiInput v-model="currentPassword" type="password" placeholder="当前密码" />
              <UiInput v-model="newPassword" type="password" placeholder="新密码（至少 12 位）" />
              <p v-if="passwordError" data-testid="settings-password-error" class="text-xs text-rose-600 dark:text-rose-400">
                {{ passwordError }}
              </p>
              <UiButton type="submit" size="sm" :disabled="changingPassword">
                {{ changingPassword ? '提交中...' : '修改密码并登出其他设备' }}
              </UiButton>
            </form>
            <div
              v-if="healthInfo"
              class="pt-3 border-t border-[var(--zest-border)] text-xs text-[var(--zest-fg-muted)] flex items-center gap-2"
            >
              <ShieldCheck class="w-4 h-4 text-emerald-500 shrink-0" />
              <span>
                {{ healthInfo.status === 'ok' ? '数据服务运行正常' : '数据服务状态异常' }}
              </span>
            </div>
          </UiCard>

          <SettingsAboutCard />
        </div>
      </div>
    </template>

    <!-- ==================== 桌面端：左侧垂直导航 + 右侧内容双栏 ==================== -->
    <template v-else>
      <div class="flex items-center justify-between gap-3">
        <div>
          <h1 class="text-2xl font-bold tracking-tight">设置</h1>
          <p class="text-xs text-[var(--zest-fg-muted)] mt-0.5">定制视觉风格、管理分类标签与账户安全</p>
        </div>
        <UiButton variant="secondary" size="sm" @click="logoutConfirmOpen = true">
          <LogOut class="w-4 h-4" />
          <span>退出登录</span>
        </UiButton>
      </div>

      <div class="flex items-start gap-6">
        <aside class="w-56 shrink-0 sticky top-20 space-y-2" role="tablist" aria-label="设置分组">
          <div class="zest-card !p-2 space-y-1">
            <button
              v-for="tab in tabMeta"
              :key="tab.id"
              type="button"
              role="tab"
              :aria-selected="activeTab === tab.id"
              :data-testid="`settings-tab-${tab.id}`"
              class="w-full h-10 px-3 rounded-[var(--zest-radius-sm)] flex items-center justify-between gap-2 text-sm font-medium transition-colors cursor-pointer"
              :class="
                activeTab === tab.id
                  ? 'bg-[var(--zest-primary-soft)] text-[var(--zest-primary)] font-semibold'
                  : 'text-[var(--zest-fg-muted)] hover:bg-[var(--zest-surface-2)] hover:text-[var(--zest-fg)]'
              "
              @click="selectTab(tab.id)"
            >
              <span class="flex items-center gap-2.5 truncate">
                <component :is="tab.icon" class="w-4 h-4 shrink-0" />
                <span class="truncate">{{ tab.label }}</span>
              </span>
              <span
                v-if="tab.summary && tab.id !== 'appearance'"
                class="text-[11px] opacity-75 tabular-nums shrink-0"
              >
                {{ tab.summary }}
              </span>
            </button>
          </div>

          <NuxtLink
            to="/budgets"
            class="flex items-center justify-between px-3.5 py-2.5 zest-card hover:border-[var(--zest-primary)]/60 transition-colors text-xs font-semibold text-[var(--zest-fg)]"
          >
            <span class="flex items-center gap-2">
              <CalendarClock class="w-4 h-4 text-[var(--zest-primary)]" />
              <span>预算与周期</span>
            </span>
            <ChevronRight class="w-3.5 h-3.5 text-[var(--zest-fg-muted)]" />
          </NuxtLink>
        </aside>

        <div class="flex-1 min-w-0">
          <SettingsAppearancePanel v-if="activeTab === 'appearance'" />
          <SettingsCategoriesPanel v-else-if="activeTab === 'categories'" />
          <SettingsTagsPanel v-else-if="activeTab === 'tags'" />
          <SettingsTemplatesPanel v-else-if="activeTab === 'templates'" />

          <div v-else class="space-y-4 max-w-2xl">
            <UiCard glass class="space-y-4">
              <div class="flex items-center gap-2">
                <KeyRound class="w-4 h-4 text-[var(--zest-primary)]" />
                <h2 class="text-base font-bold">管理员密码与系统状态</h2>
              </div>
              <form class="space-y-2.5" @submit.prevent="handleChangePassword">
                <UiInput v-model="currentPassword" type="password" placeholder="当前密码" />
                <UiInput v-model="newPassword" type="password" placeholder="新密码（至少 12 位）" />
                <p v-if="passwordError" data-testid="settings-password-error" class="text-xs text-rose-600 dark:text-rose-400">
                  {{ passwordError }}
                </p>
                <UiButton type="submit" size="sm" :disabled="changingPassword">
                  {{ changingPassword ? '提交中...' : '修改密码并登出其他设备' }}
                </UiButton>
              </form>

              <div
                v-if="healthInfo"
                class="pt-3 border-t border-[var(--zest-border)] text-xs text-[var(--zest-fg-muted)] flex items-center gap-2"
              >
                <ShieldCheck class="w-4 h-4 text-emerald-500" />
                <span>
                  {{ healthInfo.status === 'ok' ? '数据服务运行正常' : '数据服务状态异常' }}
                </span>
              </div>
            </UiCard>

            <SettingsAboutCard />
          </div>
        </div>
      </div>
    </template>

    <!-- 退出登录确认弹窗 -->
    <UiDialog
      v-model:open="logoutConfirmOpen"
      title="退出登录"
      description="确定退出当前登录？退出后需要重新输入管理员密码。"
      max-width-class="max-w-sm"
    >
      <div class="flex justify-end gap-2 pt-1">
        <UiButton variant="secondary" size="sm" :disabled="loggingOut" @click="logoutConfirmOpen = false">
          取消
        </UiButton>
        <UiButton
          variant="danger"
          size="sm"
          :disabled="loggingOut"
          data-testid="settings-confirm-logout"
          @click="confirmLogout"
        >
          {{ loggingOut ? '退出中...' : '确认退出' }}
        </UiButton>
      </div>
    </UiDialog>
  </div>
</template>
