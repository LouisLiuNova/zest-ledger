<script setup lang="ts">
import type { ColorMode, ExpenseColorScheme } from '@zest/shared';
import { THEME_OPTIONS } from '~/composables/useTheme';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Check,
  KeyRound,
  LogOut,
  Plus,
  RotateCcw,
  ShieldCheck,
  Tag,
  CalendarClock,
  ChevronRight,
} from 'lucide-vue-next';

const api = useApiClient();
const { themeStyle, colorMode, expenseColorScheme } = useTheme();
const { updatePreferences } = usePreferenceSync();
const { logout } = useAuth();
const { pushToast } = useToast();
const { categories, tags, loadCategories, loadTags } = useLedgerData();

const catTypeTab = ref<'expense' | 'income'>('expense');
const newParentCatName = ref('');
const newChildParentId = ref('');
const newChildCatName = ref('');
const newTagName = ref('');

const currentPassword = ref('');
const newPassword = ref('');
const healthInfo = ref<{ status: string; db?: { journalMode: string; schemaVersion: string } } | null>(null);

const topCategories = computed(() =>
  categories.value
    .filter((c) => c.type === catTypeTab.value && !c.parentId)
    .sort((a, b) => a.sortOrder - b.sortOrder),
);

function getChildCategories(parentId: string) {
  return categories.value
    .filter((c) => c.parentId === parentId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

onMounted(async () => {
  await Promise.all([loadCategories(true), loadTags(true)]);
  if (topCategories.value[0]) {
    newChildParentId.value = topCategories.value[0].id;
  }
  try {
    healthInfo.value = await api.get('/healthz');
  } catch {
    // ignore
  }
});

watch(catTypeTab, () => {
  newChildParentId.value = topCategories.value[0]?.id ?? '';
});

async function createCategory(parentId: string | null) {
  const name = (parentId ? newChildCatName.value : newParentCatName.value).trim();
  if (!name) return;
  try {
    await api.post('/api/v1/categories', {
      parentId,
      type: catTypeTab.value,
      name,
      icon: parentId ? 'circle-dot' : 'folder',
      color: catTypeTab.value === 'expense' ? '#FF6B4A' : '#10B981',
      sortOrder: 999,
    });
    if (parentId) newChildCatName.value = '';
    else newParentCatName.value = '';
    await loadCategories(true);
    pushToast({ message: '分类已添加', variant: 'success' });
  } catch (err: unknown) {
    pushToast({ message: err instanceof Error ? err.message : '添加失败', variant: 'error' });
  }
}

async function moveCategory(idx: number, delta: -1 | 1) {
  const list = [...topCategories.value];
  const targetIdx = idx + delta;
  if (targetIdx < 0 || targetIdx >= list.length) return;
  const current = list[idx]!;
  const swap = list[targetIdx]!;
  list[idx] = swap;
  list[targetIdx] = current;

  const items = list.map((item, i) => ({ id: item.id, sortOrder: (i + 1) * 10 }));
  await api.put('/api/v1/categories/reorder', { items });
  await loadCategories(true);
}

async function toggleArchiveCategory(id: string, currentArchived: boolean) {
  await api.post(`/api/v1/categories/${id}/archive`, { archived: !currentArchived });
  await loadCategories(true);
}

async function addTag() {
  const name = newTagName.value.trim();
  if (!name) return;
  try {
    await api.post('/api/v1/tags', { name, color: '#6366F1' });
    newTagName.value = '';
    await loadTags(true);
    pushToast({ message: '标签已创建', variant: 'success' });
  } catch (err: unknown) {
    pushToast({ message: err instanceof Error ? err.message : '创建标签失败', variant: 'error' });
  }
}

async function toggleArchiveTag(id: string, currentArchived: boolean) {
  await api.patch(`/api/v1/tags/${id}`, { isArchived: !currentArchived });
  await loadTags(true);
}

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
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold tracking-tight">偏好设置与主数据</h1>
        <p class="text-xs text-[var(--zest-fg-muted)] mt-0.5">
          4 套内置主题热切换、收支语义配色、两级分类排序、标签与账号安全
        </p>
      </div>
      <UiButton variant="secondary" size="sm" @click="logout">
        <LogOut class="w-4 h-4" />
        <span>退出登录</span>
      </UiButton>
    </div>

    <!-- 移动端直达预算/周期/模板入口 -->
    <NuxtLink
      to="/budgets"
      class="flex items-center justify-between p-4 zest-card zest-glass-surface hover:border-[var(--zest-primary)] transition-colors"
    >
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-[14px] bg-[var(--zest-primary-soft)] text-[var(--zest-primary)] flex items-center justify-center">
          <CalendarClock class="w-5 h-5" />
        </div>
        <div>
          <div class="text-sm font-bold">预算、周期记账与交易模板</div>
          <div class="text-xs text-[var(--zest-fg-muted)]">管理月度总预算/分类预算、定期自动扣款与一键模板</div>
        </div>
      </div>
      <ChevronRight class="w-4 h-4 text-[var(--zest-fg-muted)]" />
    </NuxtLink>

    <!-- 1. 四套主题切换与明暗模式 -->
    <UiCard glass class="space-y-5">
      <div>
        <h2 class="text-base font-bold">视觉风格主题（4 套内置方案实时热切换）</h2>
        <p class="text-xs text-[var(--zest-fg-muted)] mt-0.5">
          切换后自动同步至服务端，跨设备保持一致
        </p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          v-for="item in THEME_OPTIONS"
          :key="item.id"
          type="button"
          :data-testid="`theme-option-${item.id}`"
          class="text-left p-3.5 zest-control transition-all cursor-pointer flex flex-col gap-2"
          :class="
            themeStyle === item.id
              ? 'ring-2 ring-[var(--zest-primary)] bg-[var(--zest-primary-soft)]'
              : 'bg-[var(--zest-surface)] hover:bg-[var(--zest-surface-2)]'
          "
          @click="updatePreferences({ themeStyle: item.id })"
        >
          <div class="flex items-center justify-between">
            <span class="font-bold text-sm">{{ item.name }}</span>
            <Check v-if="themeStyle === item.id" class="w-4 h-4 text-[var(--zest-primary)]" />
          </div>
          <div class="flex items-center gap-1.5">
            <span
              v-for="color in item.previewColors"
              :key="color"
              class="w-5 h-5 rounded-full border border-black/15"
              :style="{ backgroundColor: color }"
            />
          </div>
          <p class="text-[11px] text-[var(--zest-fg-muted)] leading-snug">{{ item.subtitle }}</p>
        </button>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[var(--zest-border)]">
        <div class="space-y-2">
          <div class="text-xs font-semibold text-[var(--zest-fg-muted)]">明暗外观</div>
          <div class="flex gap-2">
            <button
              v-for="mode in ([
                { id: 'system', label: '跟随系统' },
                { id: 'light', label: '浅色模式' },
                { id: 'dark', label: '深色模式' },
              ] as Array<{ id: ColorMode; label: string }>)"
              :key="mode.id"
              type="button"
              :data-testid="`colormode-${mode.id}`"
              class="flex-1 h-9 text-xs font-medium zest-control cursor-pointer"
              :class="
                colorMode === mode.id
                  ? 'bg-[var(--zest-primary)] text-[var(--zest-primary-fg)] border-transparent'
                  : 'bg-[var(--zest-surface-2)] text-[var(--zest-fg)]'
              "
              @click="updatePreferences({ colorMode: mode.id })"
            >
              {{ mode.label }}
            </button>
          </div>
        </div>

        <div class="space-y-2">
          <div class="text-xs font-semibold text-[var(--zest-fg-muted)]">收支红绿语义习惯</div>
          <div class="flex gap-2">
            <button
              v-for="scheme in ([
                { id: 'red_expense_green_income', label: '红支绿收（常规消费）' },
                { id: 'green_expense_red_income', label: '绿支红收（A股涨红）' },
              ] as Array<{ id: ExpenseColorScheme; label: string }>)"
              :key="scheme.id"
              type="button"
              class="flex-1 h-9 text-xs font-medium zest-control cursor-pointer px-2"
              :class="
                expenseColorScheme === scheme.id
                  ? 'bg-[var(--zest-primary)] text-[var(--zest-primary-fg)] border-transparent'
                  : 'bg-[var(--zest-surface-2)] text-[var(--zest-fg)]'
              "
              @click="updatePreferences({ expenseColorScheme: scheme.id })"
            >
              {{ scheme.label }}
            </button>
          </div>
        </div>
      </div>
    </UiCard>

    <!-- 2. 两级收支分类管理 -->
    <UiCard glass class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="text-base font-bold">两级收支分类管理</h2>
          <p class="text-xs text-[var(--zest-fg-muted)]">支持增改、同级排序与软归档保护历史流水</p>
        </div>
        <div class="flex gap-1.5 p-1 rounded-[var(--zest-radius-control)] bg-[var(--zest-surface-2)]">
          <button
            type="button"
            class="px-3 py-1 rounded-[10px] text-xs font-semibold cursor-pointer"
            :class="catTypeTab === 'expense' ? 'bg-[var(--zest-surface)] shadow-sm' : 'text-[var(--zest-fg-muted)]'"
            @click="catTypeTab = 'expense'"
          >
            支出分类
          </button>
          <button
            type="button"
            class="px-3 py-1 rounded-[10px] text-xs font-semibold cursor-pointer"
            :class="catTypeTab === 'income' ? 'bg-[var(--zest-surface)] shadow-sm' : 'text-[var(--zest-fg-muted)]'"
            @click="catTypeTab = 'income'"
          >
            收入分类
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div class="flex gap-2">
          <UiInput v-model="newParentCatName" placeholder="新增一级大类名称..." />
          <UiButton size="sm" class="shrink-0 h-11" @click="createCategory(null)">
            <Plus class="w-4 h-4" />
            <span>添加大类</span>
          </UiButton>
        </div>
        <div class="flex gap-2 items-center">
          <div class="w-32 shrink-0">
            <UiSelect
              v-model="newChildParentId"
              size="md"
              class="!h-11"
              :options="topCategories.map((p) => ({ value: p.id, label: p.name }))"
              aria-label="选择父分类"
            />
          </div>
          <UiInput v-model="newChildCatName" placeholder="新增二级子类名称..." />
          <UiButton
            variant="secondary"
            size="sm"
            class="shrink-0 h-11"
            @click="newChildParentId && createCategory(newChildParentId)"
          >
            添加子类
          </UiButton>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div
          v-for="(parent, idx) in topCategories"
          :key="parent.id"
          class="p-3 zest-control bg-[var(--zest-surface)] space-y-2"
          :class="parent.isArchived ? 'opacity-55' : ''"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 font-semibold text-sm">
              <span class="w-3 h-3 rounded-full" :style="{ backgroundColor: parent.color }" />
              <span>{{ parent.name }}</span>
              <span v-if="parent.isArchived" class="text-[10px] text-[var(--zest-fg-muted)]">(已归档)</span>
            </div>
            <div class="flex items-center gap-1">
              <button
                type="button"
                class="p-1 rounded hover:bg-[var(--zest-surface-2)] cursor-pointer disabled:opacity-30"
                :disabled="idx === 0"
                aria-label="上移"
                @click="moveCategory(idx, -1)"
              >
                <ArrowUp class="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                class="p-1 rounded hover:bg-[var(--zest-surface-2)] cursor-pointer disabled:opacity-30"
                :disabled="idx === topCategories.length - 1"
                aria-label="下移"
                @click="moveCategory(idx, 1)"
              >
                <ArrowDown class="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                class="p-1 rounded hover:bg-[var(--zest-surface-2)] cursor-pointer text-[var(--zest-fg-muted)]"
                @click="toggleArchiveCategory(parent.id, parent.isArchived)"
              >
                <RotateCcw v-if="parent.isArchived" class="w-3.5 h-3.5" />
                <Archive v-else class="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="child in getChildCategories(parent.id)"
              :key="child.id"
              type="button"
              class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-[var(--zest-surface-2)] hover:opacity-80 cursor-pointer"
              :class="child.isArchived ? 'line-through opacity-50' : ''"
              :title="child.isArchived ? '点击恢复子分类' : '点击归档子分类'"
              @click="toggleArchiveCategory(child.id, child.isArchived)"
            >
              <span>{{ child.name }}</span>
            </button>
          </div>
        </div>
      </div>
    </UiCard>

    <!-- 3. 自由标签管理 + 4. 修改密码与运维状态 -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <UiCard glass class="space-y-4">
        <div class="flex items-center gap-2">
          <Tag class="w-4 h-4 text-[var(--zest-primary)]" />
          <h2 class="text-base font-bold">账单标签</h2>
        </div>
        <div class="flex gap-2">
          <UiInput v-model="newTagName" placeholder="例如：国庆旅行、咖啡续命..." />
          <UiButton size="sm" class="h-11 shrink-0" @click="addTag">新增标签</UiButton>
        </div>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="tag in tags"
            :key="tag.id"
            type="button"
            class="px-3 py-1.5 rounded-full text-xs font-medium border border-[var(--zest-border)] cursor-pointer"
            :class="tag.isArchived ? 'opacity-45 line-through' : 'bg-[var(--zest-surface)]'"
            @click="toggleArchiveTag(tag.id, tag.isArchived)"
          >
            # {{ tag.name }}
          </button>
          <span v-if="tags.length === 0" class="text-xs text-[var(--zest-fg-muted)]">
            暂无标签，可通过上方输入框创建
          </span>
        </div>
      </UiCard>

      <UiCard glass class="space-y-4">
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
  </div>
</template>
