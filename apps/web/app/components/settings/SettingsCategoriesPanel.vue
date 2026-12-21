<script setup lang="ts">
import { sortChildCategories, sortTopCategories } from '@zest/shared';
import type { CategoryItem } from '~/composables/useLedgerData';
import { ICON_CATALOG } from '~/utils/iconCatalog';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-vue-next';

const api = useApiClient();
const { pushToast } = useToast();
const { categories, loadCategories } = useLedgerData();

const catTypeTab = ref<'expense' | 'income'>('expense');
const showArchived = ref(false);
const selectedParentId = ref<string>('');
const seedingDefaults = ref(false);
const reordering = ref(false);

const typeSegmentedOptions = [
  { value: 'expense', label: '支出分类' },
  { value: 'income', label: '收入分类' },
] as const;

const COLOR_PRESETS = [
  '#FF6B4A', '#EA580C', '#F59E0B', '#10B981', '#06B6D4',
  '#3B82F6', '#6366F1', '#8B5CF6', '#EC4899', '#F43F5E', '#64748B',
];

const topCategories = computed(() =>
  sortTopCategories(categories.value, {
    type: catTypeTab.value,
    includeArchived: showArchived.value,
  }),
);

const activeParent = computed(
  () => topCategories.value.find((c) => c.id === selectedParentId.value) ?? topCategories.value[0] ?? null,
);

function getChildCategories(parentId: string) {
  return sortChildCategories(categories.value, parentId, {
    includeArchived: showArchived.value,
  });
}

watch(
  [catTypeTab, topCategories],
  () => {
    if (!topCategories.value.some((c) => c.id === selectedParentId.value)) {
      selectedParentId.value = topCategories.value[0]?.id ?? '';
    }
  },
  { immediate: true },
);

// 新建/编辑分类弹窗
const modalOpen = ref(false);
const editingCat = ref<CategoryItem | null>(null);
const iconSearch = ref('');
const catForm = reactive({
  name: '',
  parentId: '' as string, // '' 表示一级大类
  icon: 'utensils',
  color: '#FF6B4A',
});

const filteredIcons = computed(() => {
  const q = iconSearch.value.trim().toLowerCase();
  if (!q) return ICON_CATALOG;
  return ICON_CATALOG.filter(
    (item) =>
      item.label.toLowerCase().includes(q) ||
      item.group.toLowerCase().includes(q) ||
      item.key.toLowerCase().includes(q),
  );
});

const parentSelectOptions = computed(() => [
  { value: '', label: '设为一级大类' },
  ...sortTopCategories(categories.value, {
    type: catTypeTab.value,
    preserveIds: catForm.parentId ? [catForm.parentId] : [],
  })
    .filter((c) => c.id !== editingCat.value?.id)
    .map((p) => ({
      value: p.id,
      label: `归属于：${p.name}${p.isArchived ? ' (已归档)' : ''}`,
    })),
]);

function openCreateModal(parentId = '') {
  editingCat.value = null;
  catForm.name = '';
  catForm.parentId = parentId;
  catForm.icon = parentId ? 'circle-dot' : 'folder';
  catForm.color = activeParent.value?.color || (catTypeTab.value === 'expense' ? '#FF6B4A' : '#10B981');
  iconSearch.value = '';
  modalOpen.value = true;
}

function openEditModal(cat: CategoryItem) {
  editingCat.value = cat;
  catForm.name = cat.name;
  catForm.parentId = cat.parentId || '';
  catForm.icon = cat.icon || 'tag';
  catForm.color = cat.color || '#FF6B4A';
  iconSearch.value = '';
  modalOpen.value = true;
}

async function saveCategory() {
  const name = catForm.name.trim();
  if (!name) {
    pushToast({ message: '请输入分类名称', variant: 'error' });
    return;
  }
  try {
    if (editingCat.value) {
      await api.patch(`/api/v1/categories/${editingCat.value.id}`, {
        name,
        icon: catForm.icon,
        color: catForm.color,
        parentId: catForm.parentId || null,
      });
      pushToast({ message: '分类已更新', variant: 'success' });
    } else {
      const res = await api.post<{ item: CategoryItem }>('/api/v1/categories', {
        parentId: catForm.parentId || null,
        type: catTypeTab.value,
        name,
        icon: catForm.icon,
        color: catForm.color,
      });
      if (!catForm.parentId) {
        selectedParentId.value = res.item.id;
      }
      pushToast({ message: '分类已创建', variant: 'success' });
    }
    modalOpen.value = false;
    await loadCategories(true);
  } catch (err: unknown) {
    pushToast({ message: err instanceof Error ? err.message : '保存分类失败', variant: 'error' });
  }
}

async function moveCategory(idx: number, delta: -1 | 1) {
  if (reordering.value) return;
  const visibleList = topCategories.value;
  const targetIdx = idx + delta;
  if (targetIdx < 0 || targetIdx >= visibleList.length) return;
  const current = visibleList[idx]!;
  const swap = visibleList[targetIdx]!;

  // 在完整同级列表内原地交换两项，确保隐藏的已归档分类保持原相对位置且不发生序号碰撞
  const fullOrder = sortTopCategories(categories.value, {
    type: catTypeTab.value,
    includeArchived: true,
  });
  const currentFullIdx = fullOrder.findIndex((item) => item.id === current.id);
  const swapFullIdx = fullOrder.findIndex((item) => item.id === swap.id);
  if (currentFullIdx === -1 || swapFullIdx === -1) return;
  fullOrder[currentFullIdx] = swap;
  fullOrder[swapFullIdx] = current;

  const items = fullOrder.map((item, i) => ({ id: item.id, sortOrder: (i + 1) * 10 }));
  reordering.value = true;
  try {
    await api.put('/api/v1/categories/reorder', { items });
    await loadCategories(true);
  } catch (err: unknown) {
    pushToast({ message: err instanceof Error ? err.message : '分类排序保存失败', variant: 'error' });
    await loadCategories(true).catch(() => {});
  } finally {
    reordering.value = false;
  }
}

async function moveChildCategory(parentId: string, idx: number, delta: -1 | 1) {
  if (reordering.value) return;
  const visibleList = getChildCategories(parentId);
  const targetIdx = idx + delta;
  if (targetIdx < 0 || targetIdx >= visibleList.length) return;
  const current = visibleList[idx]!;
  const swap = visibleList[targetIdx]!;

  const fullOrder = sortChildCategories(categories.value, parentId, {
    includeArchived: true,
  });
  const currentFullIdx = fullOrder.findIndex((item) => item.id === current.id);
  const swapFullIdx = fullOrder.findIndex((item) => item.id === swap.id);
  if (currentFullIdx === -1 || swapFullIdx === -1) return;
  fullOrder[currentFullIdx] = swap;
  fullOrder[swapFullIdx] = current;

  const items = fullOrder.map((item, i) => ({ id: item.id, sortOrder: (i + 1) * 10 }));
  reordering.value = true;
  try {
    await api.put('/api/v1/categories/reorder', { items });
    await loadCategories(true);
  } catch (err: unknown) {
    pushToast({ message: err instanceof Error ? err.message : '二级分类排序保存失败', variant: 'error' });
    await loadCategories(true).catch(() => {});
  } finally {
    reordering.value = false;
  }
}

// 归档/删除确认弹窗（防止误触）
const confirmOpen = ref(false);
const confirmTarget = ref<CategoryItem | null>(null);
const confirmAction = ref<'archive' | 'delete'>('archive');

function requestArchiveToggle(cat: CategoryItem) {
  if (cat.isArchived) {
    // 恢复操作可直接执行并提示
    void executeArchiveToggle(cat);
    return;
  }
  confirmTarget.value = cat;
  confirmAction.value = 'archive';
  confirmOpen.value = true;
}

function requestDeleteCategory(cat: CategoryItem) {
  confirmTarget.value = cat;
  confirmAction.value = 'delete';
  confirmOpen.value = true;
}

async function executeArchiveToggle(cat: CategoryItem) {
  try {
    await api.post(`/api/v1/categories/${cat.id}/archive`, { archived: !cat.isArchived });
    await loadCategories(true);
    pushToast({
      message: cat.isArchived ? `已恢复「${cat.name}」` : `已归档「${cat.name}」`,
      variant: 'success',
    });
  } catch (err: unknown) {
    pushToast({ message: err instanceof Error ? err.message : '操作失败', variant: 'error' });
  }
}

async function submitConfirmAction() {
  const target = confirmTarget.value;
  if (!target) return;
  try {
    if (confirmAction.value === 'archive') {
      await executeArchiveToggle(target);
    } else {
      await api.del(`/api/v1/categories/${target.id}`);
      await loadCategories(true);
      pushToast({ message: `已删除「${target.name}」`, variant: 'success' });
    }
    confirmOpen.value = false;
  } catch (err: unknown) {
    pushToast({ message: err instanceof Error ? err.message : '操作失败', variant: 'error' });
  }
}

async function handleSeedDefaults() {
  seedingDefaults.value = true;
  try {
    const res = await api.post<{ addedCount: number }>('/api/v1/categories/seed-defaults', {});
    await loadCategories(true);
    pushToast({
      message: res.addedCount > 0 ? `已补全 ${res.addedCount} 个默认分类` : '当前已包含全部默认分类，无需补全',
      variant: 'success',
    });
  } catch (err: unknown) {
    pushToast({ message: err instanceof Error ? err.message : '补全失败', variant: 'error' });
  } finally {
    seedingDefaults.value = false;
  }
}
</script>

<template>
  <UiCard glass class="space-y-4">
    <!-- 顶部工具栏 -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-wrap items-center gap-3">
        <UiSegmentedControl
          v-model="catTypeTab"
          :options="typeSegmentedOptions"
          :full-width="false"
          size="md"
          aria-label="收支分类类型"
        />
        <label class="flex items-center gap-2 text-xs text-[var(--zest-fg-muted)] cursor-pointer select-none">
          <UiSwitch v-model="showArchived" aria-label="显示已归档分类" />
          <span>显示已归档</span>
        </label>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <UiButton variant="secondary" size="sm" :disabled="seedingDefaults" @click="handleSeedDefaults">
          <Sparkles class="w-3.5 h-3.5" />
          <span>{{ seedingDefaults ? '补全中...' : '补全官方预设' }}</span>
        </UiButton>
        <UiButton size="sm" @click="openCreateModal('')">
          <Plus class="w-4 h-4" />
          <span>新建分类</span>
        </UiButton>
      </div>
    </div>

    <!-- Master-Detail 主从交互结构 -->
    <div v-if="topCategories.length === 0" class="py-10 text-center text-xs text-[var(--zest-fg-muted)]">
      当前无可展示分类，可点击右上角「新建分类」或「补全官方预设」
    </div>

    <div v-else class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <!-- 左侧：一级大类列表 -->
      <div class="lg:col-span-5 space-y-2">
        <div class="text-xs font-semibold text-[var(--zest-fg-muted)] px-1">
          一级分类（{{ topCategories.length }}）
        </div>
        <div class="space-y-1.5 max-h-[520px] overflow-y-auto pr-1">
          <div
            v-for="(parent, idx) in topCategories"
            :key="parent.id"
            class="p-2.5 zest-control transition-all flex items-center justify-between gap-2 cursor-pointer"
            :class="[
              activeParent?.id === parent.id
                ? 'border-[var(--zest-primary)] bg-[var(--zest-primary-soft)] ring-1 ring-[var(--zest-primary)]'
                : 'bg-[var(--zest-surface)] hover:bg-[var(--zest-surface-2)]',
              parent.isArchived ? 'opacity-55' : '',
            ]"
            @click="selectedParentId = parent.id"
          >
            <div class="flex items-center gap-2.5 min-w-0">
              <UiCategoryIcon :icon="parent.icon" :color="parent.color" :name="parent.name" size="sm" />
              <div class="min-w-0">
                <div class="text-sm font-semibold truncate flex items-center gap-1.5">
                  <span>{{ parent.name }}</span>
                  <span v-if="parent.isArchived" class="text-[10px] px-1.5 py-0.5 rounded bg-[var(--zest-surface-2)]">已归档</span>
                </div>
                <div class="text-[11px] text-[var(--zest-fg-muted)] tabular-nums">
                  {{ getChildCategories(parent.id).length }} 个二级分类
                </div>
              </div>
            </div>

            <div class="flex items-center gap-0.5 shrink-0" @click.stop>
              <button
                type="button"
                class="w-7 h-7 rounded-[8px] flex items-center justify-center hover:bg-[var(--zest-surface-2)] cursor-pointer disabled:opacity-30"
                :disabled="reordering || idx === 0"
                aria-label="上移"
                @click="moveCategory(idx, -1)"
              >
                <ArrowUp class="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                class="w-7 h-7 rounded-[8px] flex items-center justify-center hover:bg-[var(--zest-surface-2)] cursor-pointer disabled:opacity-30"
                :disabled="reordering || idx === topCategories.length - 1"
                aria-label="下移"
                @click="moveCategory(idx, 1)"
              >
                <ArrowDown class="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                class="w-7 h-7 rounded-[8px] flex items-center justify-center hover:bg-[var(--zest-surface-2)] text-[var(--zest-fg-muted)] cursor-pointer"
                aria-label="编辑一级分类"
                @click="openEditModal(parent)"
              >
                <Pencil class="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- 右侧：当前一级分类详情 + 二级子类网格 -->
      <div
        v-if="activeParent"
        class="lg:col-span-7 p-4 rounded-[var(--zest-radius-control)] border border-[var(--zest-border)] bg-[var(--zest-surface)] space-y-4"
      >
        <div class="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--zest-border)]">
          <div class="flex items-center gap-3 min-w-0">
            <UiCategoryIcon :icon="activeParent.icon" :color="activeParent.color" :name="activeParent.name" size="lg" />
            <div class="min-w-0">
              <div class="font-bold text-base truncate">{{ activeParent.name }}</div>
              <div class="text-xs text-[var(--zest-fg-muted)]">
                {{ getChildCategories(activeParent.id).length }} 个二级分类
              </div>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            <UiButton variant="ghost" size="sm" @click="openEditModal(activeParent)">
              <Pencil class="w-3.5 h-3.5" />
              <span>编辑分类</span>
            </UiButton>
            <UiButton variant="ghost" size="sm" @click="requestArchiveToggle(activeParent)">
              <RotateCcw v-if="activeParent.isArchived" class="w-3.5 h-3.5" />
              <Archive v-else class="w-3.5 h-3.5" />
              <span>{{ activeParent.isArchived ? '恢复' : '归档' }}</span>
            </UiButton>
            <UiButton
              v-if="getChildCategories(activeParent.id).length === 0"
              variant="ghost"
              size="sm"
              @click="requestDeleteCategory(activeParent)"
            >
              <Trash2 class="w-3.5 h-3.5 text-rose-500" />
              <span class="text-rose-500">删除</span>
            </UiButton>
          </div>
        </div>

        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold text-[var(--zest-fg-muted)]">二级分类</span>
          <UiButton size="sm" variant="secondary" @click="openCreateModal(activeParent.id)">
            <Plus class="w-3.5 h-3.5" />
            <span>添加二级分类</span>
          </UiButton>
        </div>

        <div
          v-if="getChildCategories(activeParent.id).length === 0"
          class="py-8 text-center text-xs text-[var(--zest-fg-muted)] rounded-[var(--zest-radius-control)] bg-[var(--zest-surface-2)]/50"
        >
          该一级分类下暂无二级分类
        </div>

        <div v-else class="grid grid-cols-1 2xl:grid-cols-2 gap-2.5">
          <div
            v-for="(child, childIdx) in getChildCategories(activeParent.id)"
            :key="child.id"
            class="p-2.5 zest-control bg-[var(--zest-surface-2)]/45 flex flex-wrap items-center justify-between gap-2"
            :class="child.isArchived ? 'opacity-55' : ''"
          >
            <div class="flex items-center gap-2.5 min-w-0">
              <UiCategoryIcon :icon="child.icon" :color="child.color" :name="child.name" size="sm" />
              <div class="min-w-0">
                <div class="text-xs font-semibold truncate" :class="child.isArchived ? 'line-through' : ''">
                  {{ child.name }}
                </div>
                <div v-if="child.isArchived" class="text-[10px] text-[var(--zest-fg-muted)]">已归档</div>
              </div>
            </div>

            <div class="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                class="w-7 h-7 rounded-[8px] flex items-center justify-center hover:bg-[var(--zest-surface)] text-[var(--zest-fg-muted)] cursor-pointer disabled:opacity-30"
                :disabled="reordering || childIdx === 0"
                aria-label="上移二级分类"
                @click="moveChildCategory(activeParent.id, childIdx, -1)"
              >
                <ArrowUp class="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                class="w-7 h-7 rounded-[8px] flex items-center justify-center hover:bg-[var(--zest-surface)] text-[var(--zest-fg-muted)] cursor-pointer disabled:opacity-30"
                :disabled="reordering || childIdx === getChildCategories(activeParent.id).length - 1"
                aria-label="下移二级分类"
                @click="moveChildCategory(activeParent.id, childIdx, 1)"
              >
                <ArrowDown class="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                class="w-7 h-7 rounded-[8px] flex items-center justify-center hover:bg-[var(--zest-surface)] text-[var(--zest-fg-muted)] cursor-pointer"
                aria-label="编辑二级分类"
                @click="openEditModal(child)"
              >
                <Pencil class="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                class="w-7 h-7 rounded-[8px] flex items-center justify-center hover:bg-[var(--zest-surface)] text-[var(--zest-fg-muted)] cursor-pointer"
                :aria-label="child.isArchived ? '恢复二级分类' : '归档二级分类'"
                @click="requestArchiveToggle(child)"
              >
                <RotateCcw v-if="child.isArchived" class="w-3.5 h-3.5" />
                <Archive v-else class="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                class="w-7 h-7 rounded-[8px] flex items-center justify-center hover:bg-rose-500/15 text-[var(--zest-fg-muted)] hover:text-rose-500 cursor-pointer"
                aria-label="删除二级分类"
                @click="requestDeleteCategory(child)"
              >
                <Trash2 class="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 新建/编辑分类弹窗 -->
    <UiDialog
      v-model:open="modalOpen"
      :title="editingCat ? `编辑分类 · ${editingCat.name}` : catForm.parentId ? '新建二级分类' : '新建一级分类'"
      max-width-class="max-w-lg"
    >
      <form class="space-y-4" @submit.prevent="saveCategory">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div class="space-y-1">
            <label class="text-xs text-[var(--zest-fg-muted)]">分类名称</label>
            <UiInput v-model="catForm.name" placeholder="例如：早安咖啡" />
          </div>
          <div class="space-y-1">
            <label class="text-xs text-[var(--zest-fg-muted)]">所属层级</label>
            <UiSelect v-model="catForm.parentId" size="md" :options="parentSelectOptions" />
          </div>
        </div>

        <div class="space-y-1.5">
          <label class="text-xs text-[var(--zest-fg-muted)]">分类颜色</label>
          <div class="flex flex-wrap items-center gap-2">
            <button
              v-for="c in COLOR_PRESETS"
              :key="c"
              type="button"
              class="w-7 h-7 rounded-full border-2 cursor-pointer transition-transform"
              :class="catForm.color === c ? 'border-[var(--zest-fg)] scale-110' : 'border-transparent'"
              :style="{ backgroundColor: c }"
              @click="catForm.color = c"
            />
          </div>
        </div>

        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <label class="text-xs text-[var(--zest-fg-muted)]">选择图标</label>
            <div class="relative w-44">
              <Search class="w-3.5 h-3.5 text-[var(--zest-fg-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                v-model="iconSearch"
                type="text"
                placeholder="搜索图标名称..."
                class="w-full h-8 pl-8 pr-2.5 zest-control bg-[var(--zest-surface-2)] text-xs outline-none"
              />
            </div>
          </div>

          <div class="grid grid-cols-6 sm:grid-cols-8 gap-1.5 max-h-48 overflow-y-auto p-1 rounded-[var(--zest-radius-control)] bg-[var(--zest-surface-2)]/50">
            <button
              v-for="item in filteredIcons"
              :key="item.key"
              type="button"
              :title="item.label"
              class="p-1.5 rounded-[10px] flex items-center justify-center cursor-pointer transition-all"
              :class="
                catForm.icon === item.key
                  ? 'bg-[var(--zest-primary-soft)] ring-2 ring-[var(--zest-primary)]'
                  : 'hover:bg-[var(--zest-surface)]'
              "
              @click="catForm.icon = item.key"
            >
              <UiCategoryIcon :icon="item.key" :color="catForm.color" :name="item.label" size="sm" />
            </button>
          </div>
        </div>

        <div class="flex justify-end gap-2 pt-2">
          <UiButton variant="secondary" @click="modalOpen = false">取消</UiButton>
          <UiButton type="submit">保存分类</UiButton>
        </div>
      </form>
    </UiDialog>

    <!-- 归档 / 删除确认弹窗 -->
    <UiDialog
      v-model:open="confirmOpen"
      :title="confirmAction === 'delete' ? '确认删除分类' : '确认归档分类'"
      max-width-class="max-w-md"
    >
      <div v-if="confirmTarget" class="space-y-4">
        <p class="text-xs text-[var(--zest-fg-muted)] leading-relaxed">
          <template v-if="confirmAction === 'delete'">
            确定删除分类「<strong class="text-[var(--zest-fg)]">{{ confirmTarget.name }}</strong>」？仅未关联流水的分类允许直接删除；已有流水的分类请改用归档以保护历史账单。
          </template>
          <template v-else>
            归档「<strong class="text-[var(--zest-fg)]">{{ confirmTarget.name }}</strong>」后，该分类不再出现在新增记账面板，但历史流水与统计保持完整，随时可恢复。<template v-if="!confirmTarget.parentId && sortChildCategories(categories, confirmTarget.id).length > 0">其下属活跃二级分类也将一并归档，恢复后可继续使用。</template>
          </template>
        </p>
        <div class="flex justify-end gap-2">
          <UiButton variant="secondary" @click="confirmOpen = false">取消</UiButton>
          <UiButton
            :variant="confirmAction === 'delete' ? 'danger' : 'primary'"
            @click="submitConfirmAction"
          >
            {{ confirmAction === 'delete' ? '确认删除' : '确认归档' }}
          </UiButton>
        </div>
      </div>
    </UiDialog>
  </UiCard>
</template>
