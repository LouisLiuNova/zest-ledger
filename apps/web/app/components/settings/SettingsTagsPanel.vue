<script setup lang="ts">
import type { TagItem } from '~/composables/useLedgerData';
import {
  Archive,
  ChevronDown,
  ChevronRight,
  Pencil,
  Plus,
  RotateCcw,
  Tag,
  Trash2,
} from 'lucide-vue-next';

const api = useApiClient();
const { pushToast } = useToast();
const { tags, loadTags } = useLedgerData();

const COLOR_PRESETS = [
  '#6366F1', '#FF6B4A', '#10B981', '#3B82F6', '#8B5CF6',
  '#EC4899', '#F59E0B', '#06B6D4', '#F43F5E', '#64748B',
];

const showTrash = ref(false);

const activeTags = computed(() => tags.value.filter((t) => t.deletedAt === null));
const deletedTags = computed(() => tags.value.filter((t) => t.deletedAt !== null));

onMounted(async () => {
  await loadTags(true, true);
});

// 新建/编辑弹窗
const modalOpen = ref(false);
const editingTag = ref<TagItem | null>(null);
const tagForm = reactive({
  name: '',
  color: '#6366F1',
});

function openCreateModal() {
  editingTag.value = null;
  tagForm.name = '';
  tagForm.color = COLOR_PRESETS[0]!;
  modalOpen.value = true;
}

function openEditModal(tag: TagItem) {
  editingTag.value = tag;
  tagForm.name = tag.name;
  tagForm.color = tag.color || '#6366F1';
  modalOpen.value = true;
}

async function saveTag() {
  const name = tagForm.name.trim();
  if (!name) {
    pushToast({ message: '请输入标签名称', variant: 'error' });
    return;
  }
  try {
    if (editingTag.value) {
      await api.patch(`/api/v1/tags/${editingTag.value.id}`, {
        name,
        color: tagForm.color,
      });
      pushToast({ message: '标签已更新', variant: 'success' });
    } else {
      await api.post('/api/v1/tags', { name, color: tagForm.color });
      pushToast({ message: '标签已创建', variant: 'success' });
    }
    modalOpen.value = false;
    await loadTags(true, true);
  } catch (err: unknown) {
    pushToast({ message: err instanceof Error ? err.message : '保存标签失败', variant: 'error' });
  }
}

async function toggleArchiveTag(tag: TagItem) {
  try {
    await api.patch(`/api/v1/tags/${tag.id}`, { isArchived: !tag.isArchived });
    await loadTags(true, true);
    pushToast({
      message: tag.isArchived ? `已恢复标签「${tag.name}」` : `已归档标签「${tag.name}」`,
      variant: 'success',
    });
  } catch (err: unknown) {
    pushToast({ message: err instanceof Error ? err.message : '操作失败', variant: 'error' });
  }
}

// 删除确认弹窗（软删除解绑 / 彻底物理清空）
const deleteModalOpen = ref(false);
const deletingTag = ref<TagItem | null>(null);
const deleteMode = ref<'soft' | 'permanent'>('soft');

function requestSoftDelete(tag: TagItem) {
  deletingTag.value = tag;
  deleteMode.value = 'soft';
  deleteModalOpen.value = true;
}

function requestPermanentDelete(tag: TagItem) {
  deletingTag.value = tag;
  deleteMode.value = 'permanent';
  deleteModalOpen.value = true;
}

async function confirmDelete() {
  const target = deletingTag.value;
  if (!target) return;
  try {
    if (deleteMode.value === 'soft') {
      const res = await api.del<{ ok: boolean; detachedCount: number }>(`/api/v1/tags/${target.id}`);
      pushToast({
        message:
          res.detachedCount > 0
            ? `已移除标签并解绑 ${res.detachedCount} 笔流水（可在回收站恢复）`
            : '标签已移入回收站',
        variant: 'success',
      });
    } else {
      await api.del(`/api/v1/tags/${target.id}/permanent`);
      pushToast({ message: `已彻底清除标签「${target.name}」`, variant: 'success' });
    }
    deleteModalOpen.value = false;
    await loadTags(true, true);
  } catch (err: unknown) {
    pushToast({ message: err instanceof Error ? err.message : '删除失败', variant: 'error' });
  }
}

async function restoreTag(tag: TagItem) {
  try {
    const res = await api.post<{ restoredCount: number }>(`/api/v1/tags/${tag.id}/restore`, {
      restoreLinks: true,
    });
    await loadTags(true, true);
    pushToast({
      message:
        res.restoredCount > 0
          ? `已恢复「${tag.name}」及其 ${res.restoredCount} 笔流水关联`
          : `已恢复标签「${tag.name}」`,
      variant: 'success',
    });
  } catch (err: unknown) {
    pushToast({ message: err instanceof Error ? err.message : '恢复失败', variant: 'error' });
  }
}
</script>

<template>
  <div class="space-y-4">
    <UiCard glass class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <Tag class="w-4 h-4 text-[var(--zest-primary)]" />
          <h2 class="text-base font-bold">账单标签管理</h2>
          <span class="text-xs text-[var(--zest-fg-muted)] tabular-nums">({{ activeTags.length }})</span>
        </div>
        <UiButton size="sm" data-testid="tag-create-btn" @click="openCreateModal">
          <Plus class="w-4 h-4" />
          <span>新建标签</span>
        </UiButton>
      </div>

      <div v-if="activeTags.length === 0" class="py-10 text-center text-xs text-[var(--zest-fg-muted)]">
        暂无标签，点击右上角「新建标签」创建
      </div>

      <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        <div
          v-for="tag in activeTags"
          :key="tag.id"
          :data-testid="`tag-card-${tag.id}`"
          class="p-3 zest-control bg-[var(--zest-surface)] flex items-center justify-between gap-2"
          :class="tag.isArchived ? 'opacity-60' : ''"
        >
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-3.5 h-3.5 rounded-full shrink-0" :style="{ backgroundColor: tag.color }" />
            <div class="min-w-0">
              <div class="text-sm font-semibold truncate" :class="tag.isArchived ? 'line-through' : ''">
                # {{ tag.name }}
              </div>
              <div class="text-[11px] text-[var(--zest-fg-muted)] tabular-nums">
                已关联 {{ tag.usageCount }} 笔流水
                <span v-if="tag.isArchived"> · 已归档</span>
              </div>
            </div>
          </div>

          <div class="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              class="w-7 h-7 rounded-[8px] flex items-center justify-center hover:bg-[var(--zest-surface-2)] text-[var(--zest-fg-muted)] cursor-pointer"
              aria-label="编辑标签"
              @click="openEditModal(tag)"
            >
              <Pencil class="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              class="w-7 h-7 rounded-[8px] flex items-center justify-center hover:bg-[var(--zest-surface-2)] text-[var(--zest-fg-muted)] cursor-pointer"
              :aria-label="tag.isArchived ? '恢复标签' : '归档标签'"
              @click="toggleArchiveTag(tag)"
            >
              <RotateCcw v-if="tag.isArchived" class="w-3.5 h-3.5" />
              <Archive v-else class="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              class="w-7 h-7 rounded-[8px] flex items-center justify-center hover:bg-rose-500/15 text-[var(--zest-fg-muted)] hover:text-rose-500 cursor-pointer"
              aria-label="删除标签"
              @click="requestSoftDelete(tag)"
            >
              <Trash2 class="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </UiCard>

    <!-- 软删除回收站 -->
    <UiCard v-if="deletedTags.length > 0" glass class="space-y-3">
      <button
        type="button"
        class="w-full flex items-center justify-between text-xs font-semibold text-[var(--zest-fg-muted)] cursor-pointer"
        data-testid="tag-trash-toggle"
        @click="showTrash = !showTrash"
      >
        <span>标签回收站（{{ deletedTags.length }} 个已删除标签，可恢复原流水关联）</span>
        <ChevronDown v-if="showTrash" class="w-4 h-4" />
        <ChevronRight v-else class="w-4 h-4" />
      </button>

      <div v-if="showTrash" class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-[var(--zest-border)]">
        <div
          v-for="tag in deletedTags"
          :key="tag.id"
          class="p-3 zest-control bg-[var(--zest-surface-2)]/50 flex items-center justify-between gap-2"
        >
          <div class="flex items-center gap-2 min-w-0">
            <span class="w-3 h-3 rounded-full shrink-0 opacity-60" :style="{ backgroundColor: tag.color }" />
            <div class="min-w-0">
              <div class="text-xs font-semibold truncate"># {{ tag.name }}</div>
              <div class="text-[11px] text-[var(--zest-fg-muted)] tabular-nums">
                可恢复 {{ tag.usageCount }} 笔流水关联
              </div>
            </div>
          </div>

          <div class="flex items-center gap-1 shrink-0">
            <UiButton size="sm" variant="secondary" @click="restoreTag(tag)">
              <RotateCcw class="w-3.5 h-3.5" />
              <span>恢复</span>
            </UiButton>
            <UiButton size="sm" variant="ghost" @click="requestPermanentDelete(tag)">
              <Trash2 class="w-3.5 h-3.5 text-rose-500" />
            </UiButton>
          </div>
        </div>
      </div>
    </UiCard>

    <!-- 新建/编辑标签弹窗 -->
    <UiDialog
      v-model:open="modalOpen"
      :title="editingTag ? '编辑标签' : '新建标签'"
      max-width-class="max-w-md"
    >
      <form class="space-y-4" @submit.prevent="saveTag">
        <div class="space-y-1">
          <label class="text-xs text-[var(--zest-fg-muted)]">标签名称</label>
          <UiInput v-model="tagForm.name" placeholder="例如：国庆旅行、咖啡续命..." />
        </div>

        <div class="space-y-1.5">
          <label class="text-xs text-[var(--zest-fg-muted)]">标签颜色</label>
          <div class="flex flex-wrap items-center gap-2">
            <button
              v-for="c in COLOR_PRESETS"
              :key="c"
              type="button"
              class="w-7 h-7 rounded-full border-2 cursor-pointer transition-transform"
              :class="tagForm.color === c ? 'border-[var(--zest-fg)] scale-110' : 'border-transparent'"
              :style="{ backgroundColor: c }"
              @click="tagForm.color = c"
            />
          </div>
        </div>

        <div class="flex justify-end gap-2">
          <UiButton variant="secondary" @click="modalOpen = false">取消</UiButton>
          <UiButton type="submit">保存</UiButton>
        </div>
      </form>
    </UiDialog>

    <!-- 软删除 / 彻底清空确认弹窗 -->
    <UiDialog
      v-model:open="deleteModalOpen"
      :title="deleteMode === 'permanent' ? '彻底清空标签' : '确认删除标签'"
      max-width-class="max-w-md"
    >
      <div v-if="deletingTag" class="space-y-4">
        <p class="text-xs text-[var(--zest-fg-muted)] leading-relaxed">
          <template v-if="deleteMode === 'soft'">
            确定删除标签「<strong class="text-[var(--zest-fg)]"># {{ deletingTag.name }}</strong>」？
            <span v-if="deletingTag.usageCount > 0">
              它将从 <strong class="text-[var(--zest-fg)]">{{ deletingTag.usageCount }} 笔流水</strong> 中解除绑定并隐藏，之后可在下方「标签回收站」随时恢复原有流水关联。
            </span>
            <span v-else>
              删除后将移入回收站，可随时恢复或彻底清空。
            </span>
          </template>
          <template v-else>
            彻底清空后，「<strong class="text-[var(--zest-fg)]"># {{ deletingTag.name }}</strong>」及其全部历史绑定关系将被永久物理移除，无法再恢复。
          </template>
        </p>

        <div class="flex justify-end gap-2">
          <UiButton variant="secondary" @click="deleteModalOpen = false">取消</UiButton>
          <UiButton variant="danger" data-testid="tag-confirm-delete" @click="confirmDelete">
            {{ deleteMode === 'permanent' ? '彻底清空' : '确认删除' }}
          </UiButton>
        </div>
      </div>
    </UiDialog>
  </div>
</template>
