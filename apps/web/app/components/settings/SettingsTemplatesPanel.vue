<script setup lang="ts">
import {
  buildCategoryTreeOptions,
  fenToInputString,
  validateAmountExpression,
} from '@zest/shared';
import type { TemplateItem } from '~/composables/useLedgerData';
import { Pencil, Plus, Trash2, Zap } from 'lucide-vue-next';

const api = useApiClient();
const { displayAmount } = usePrivacyMask();
const { pushToast } = useToast();
const { accounts, categories, templates, loadTemplates } = useLedgerData();

const tplModalOpen = ref(false);
const editingTplId = ref<string | null>(null);
const tplFormError = ref('');
const tplAmountError = ref('');
const deleteTemplateTarget = ref<TemplateItem | null>(null);
const deletingTemplate = ref(false);
const tplForm = reactive({
  name: '',
  type: 'expense' as 'expense' | 'income' | 'transfer',
  amountYuan: '',
  accountId: '',
  targetAccountId: '',
  categoryId: '',
  note: '',
});

const activeAccountsList = computed(() => accounts.value.filter((a) => !a.isArchived));

const transferTargetAccounts = computed(() =>
  activeAccountsList.value.filter((a) => a.id !== tplForm.accountId),
);

const categoryOptions = computed(() => {
  if (tplForm.type === 'transfer') return [];
  return buildCategoryTreeOptions(categories.value, {
    type: tplForm.type,
    preserveIds: editingTplId.value && tplForm.categoryId ? [tplForm.categoryId] : [],
  });
});

watch(
  () => [tplForm.type, tplForm.accountId] as const,
  ([nextType, nextAccountId]) => {
    if (nextType === 'transfer' && (!tplForm.targetAccountId || tplForm.targetAccountId === nextAccountId)) {
      tplForm.targetAccountId =
        activeAccountsList.value.find((a) => a.id !== nextAccountId)?.id ?? '';
    }
    if (nextType !== 'transfer') {
      const valid = categoryOptions.value.some((opt) => opt.value === tplForm.categoryId);
      if (!valid) {
        tplForm.categoryId = categoryOptions.value[0]?.value ?? '';
      }
    }
    if (tplFormError.value) tplFormError.value = '';
  },
);

watch(
  () => tplForm.name,
  () => {
    if (tplFormError.value && tplForm.name.trim()) tplFormError.value = '';
  },
);

watch(
  () => tplForm.amountYuan,
  () => {
    if (tplAmountError.value) tplAmountError.value = '';
    if (tplFormError.value) tplFormError.value = '';
  },
);

const TYPE_LABELS: Record<string, string> = {
  expense: '支出',
  income: '收入',
  transfer: '转账',
};

function openCreateTemplate() {
  editingTplId.value = null;
  tplFormError.value = '';
  tplAmountError.value = '';
  tplForm.name = '';
  tplForm.type = 'expense';
  tplForm.amountYuan = '';
  const firstAcc = activeAccountsList.value[0]?.id ?? accounts.value[0]?.id ?? '';
  const secondAcc =
    activeAccountsList.value.find((a) => a.id !== firstAcc)?.id ?? accounts.value[1]?.id ?? '';
  tplForm.accountId = firstAcc;
  tplForm.targetAccountId = secondAcc;
  tplForm.categoryId = categoryOptions.value[0]?.value ?? '';
  tplForm.note = '';
  tplModalOpen.value = true;
}

function openEditTemplate(tpl: TemplateItem) {
  editingTplId.value = tpl.id;
  tplFormError.value = '';
  tplAmountError.value = '';
  tplForm.name = tpl.name;
  tplForm.type = tpl.type;
  tplForm.amountYuan = tpl.amount ? fenToInputString(tpl.amount) : '';
  tplForm.accountId = tpl.accountId || '';
  tplForm.targetAccountId = tpl.targetAccountId || '';
  tplForm.categoryId = tpl.categoryId || '';
  tplForm.note = tpl.note || '';
  tplModalOpen.value = true;
}

async function saveTemplate() {
  tplFormError.value = '';
  tplAmountError.value = '';
  const name = tplForm.name.trim();
  if (!name) {
    tplFormError.value = '请输入模板名称';
    return;
  }
  const amountRes = validateAmountExpression(tplForm.amountYuan, { allowEmpty: true });
  if (!amountRes.ok) {
    tplAmountError.value = amountRes.error;
    tplFormError.value = amountRes.error;
    return;
  }
  try {
    const payload = {
      name,
      type: tplForm.type,
      amount: amountRes.fen,
      accountId: tplForm.accountId || null,
      targetAccountId: tplForm.type === 'transfer' ? tplForm.targetAccountId || null : null,
      categoryId: tplForm.type === 'transfer' ? null : tplForm.categoryId || null,
      note: tplForm.note.trim(),
    };

    if (editingTplId.value) {
      await api.patch(`/api/v1/templates/${editingTplId.value}`, payload);
      pushToast({ message: '记账模板已更新', variant: 'success' });
    } else {
      await api.post('/api/v1/templates', payload);
      pushToast({ message: '记账模板已保存', variant: 'success' });
    }
    tplModalOpen.value = false;
    await loadTemplates();
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '保存模板失败';
    tplFormError.value = msg;
    pushToast({ message: msg, variant: 'error' });
  }
}

function requestDeleteTemplate(tpl: TemplateItem) {
  deleteTemplateTarget.value = tpl;
}

async function confirmDeleteTemplate() {
  if (!deleteTemplateTarget.value || deletingTemplate.value) return;
  deletingTemplate.value = true;
  try {
    await api.del(`/api/v1/templates/${deleteTemplateTarget.value.id}`);
    deleteTemplateTarget.value = null;
    await loadTemplates();
    pushToast({ message: '记账模板已删除', variant: 'success' });
  } catch (err: unknown) {
    pushToast({ message: err instanceof Error ? err.message : '删除失败', variant: 'error' });
  } finally {
    deletingTemplate.value = false;
  }
}
</script>

<template>
  <UiCard glass class="space-y-4">
    <div class="flex items-center justify-between">
      <div class="flex items-center gap-2 text-xs font-medium text-[var(--zest-fg-muted)]">
        <Zap class="w-4 h-4 text-[var(--zest-primary)]" />
        <span class="tabular-nums">共 {{ templates.length }} 个模板</span>
      </div>
      <UiButton size="sm" @click="openCreateTemplate">
        <Plus class="w-4 h-4" />
        <span>新建模板</span>
      </UiButton>
    </div>

    <div v-if="templates.length === 0" class="text-xs text-[var(--zest-fg-muted)] py-10 text-center">
      暂无记账模板，创建后将在首页和记一笔顶部显示快捷入口
    </div>

    <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-3">
      <div
        v-for="tpl in templates"
        :key="tpl.id"
        class="p-3.5 zest-control bg-[var(--zest-surface)] flex items-center justify-between gap-2"
      >
        <div class="min-w-0">
          <div class="font-bold text-sm truncate">{{ tpl.name }}</div>
          <div class="text-xs text-[var(--zest-fg-muted)] tabular-nums truncate">
            {{ TYPE_LABELS[tpl.type] || tpl.type }} · {{ tpl.amount ? displayAmount(tpl.amount) : '金额手填' }}
            <span v-if="tpl.note"> · {{ tpl.note }}</span>
          </div>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <UiButton variant="ghost" size="sm" aria-label="编辑模板" @click="openEditTemplate(tpl)">
            <Pencil class="w-4 h-4" />
          </UiButton>
          <UiButton variant="ghost" size="sm" aria-label="删除模板" @click="requestDeleteTemplate(tpl)">
            <Trash2 class="w-4 h-4 text-rose-500" />
          </UiButton>
        </div>
      </div>
    </div>

    <!-- 新建/编辑模板弹窗 -->
    <UiDialog
      v-model:open="tplModalOpen"
      :title="editingTplId ? '编辑记账模板' : '新建记账模板'"
      max-width-class="max-w-md"
    >
      <form class="space-y-3" @submit.prevent="saveTemplate">
        <div class="space-y-1">
          <label class="text-xs text-[var(--zest-fg-muted)]">模板名称</label>
          <UiInput v-model="tplForm.name" placeholder="例如：早安咖啡" />
        </div>
        <div class="grid grid-cols-2 gap-2.5">
          <div class="space-y-1">
            <label class="text-xs text-[var(--zest-fg-muted)]">交易类型</label>
            <UiSelect
              v-model="tplForm.type"
              size="md"
              aria-label="交易类型"
              :options="[
                { value: 'expense', label: '支出' },
                { value: 'income', label: '收入' },
                { value: 'transfer', label: '转账' },
              ]"
            />
          </div>
          <div class="space-y-1">
            <label class="text-xs text-[var(--zest-fg-muted)]">预设金额（元，可空）</label>
            <UiAmountInput
              v-model="tplForm.amountYuan"
              placeholder="留空则手填"
              title="模板预设金额"
              allow-empty
              :error="tplAmountError"
              test-id="template-amount-input"
            />
          </div>
        </div>
        <div class="grid grid-cols-2 gap-2.5">
          <div class="space-y-1">
            <label class="text-xs text-[var(--zest-fg-muted)]">
              {{ tplForm.type === 'transfer' ? '转出账户' : '账户' }}
            </label>
            <UiSelect
              v-model="tplForm.accountId"
              size="md"
              :aria-label="tplForm.type === 'transfer' ? '转出账户' : '账户'"
              :options="activeAccountsList.map((a) => ({ value: a.id, label: a.name }))"
            />
          </div>
          <div v-if="tplForm.type !== 'transfer'" class="space-y-1">
            <label class="text-xs text-[var(--zest-fg-muted)]">分类</label>
            <UiSelect
              v-model="tplForm.categoryId"
              size="md"
              aria-label="分类"
              :options="categoryOptions"
            />
          </div>
          <div v-else class="space-y-1">
            <label class="text-xs text-[var(--zest-fg-muted)]">转入账户</label>
            <UiSelect
              v-model="tplForm.targetAccountId"
              size="md"
              aria-label="转入账户"
              :options="transferTargetAccounts.map((a) => ({ value: a.id, label: a.name }))"
            />
          </div>
        </div>
        <div class="space-y-1">
          <label class="text-xs text-[var(--zest-fg-muted)]">预设备注（可选）</label>
          <UiInput v-model="tplForm.note" placeholder="补充说明" />
        </div>
        <p v-if="tplFormError" data-testid="template-form-error" class="text-xs text-rose-600 dark:text-rose-400">
          {{ tplFormError }}
        </p>
        <div class="flex justify-end gap-2">
          <UiButton variant="secondary" @click="tplModalOpen = false">取消</UiButton>
          <UiButton type="submit">保存模板</UiButton>
        </div>
      </form>
    </UiDialog>

    <!-- 删除模板确认弹窗 -->
    <UiDialog
      :open="Boolean(deleteTemplateTarget)"
      title="确认删除记账模板"
      max-width-class="max-w-sm"
      @update:open="(val) => { if (!val) deleteTemplateTarget = null; }"
    >
      <div v-if="deleteTemplateTarget" class="space-y-4">
        <p class="text-xs leading-relaxed text-[var(--zest-fg-muted)]">
          确定删除记账模板「<strong class="text-[var(--zest-fg)]">{{ deleteTemplateTarget.name }}</strong>」？删除后不可恢复。
        </p>
        <div class="flex justify-end gap-2">
          <UiButton variant="secondary" size="sm" :disabled="deletingTemplate" @click="deleteTemplateTarget = null">
            取消
          </UiButton>
          <UiButton
            variant="danger"
            size="sm"
            :disabled="deletingTemplate"
            data-testid="template-confirm-delete"
            @click="confirmDeleteTemplate"
          >
            {{ deletingTemplate ? '删除中...' : '确认删除' }}
          </UiButton>
        </div>
      </div>
    </UiDialog>
  </UiCard>
</template>
