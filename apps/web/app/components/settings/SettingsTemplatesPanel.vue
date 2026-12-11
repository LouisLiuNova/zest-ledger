<script setup lang="ts">
import { evaluateExpressionToFen, fenToInputString } from '@zest/shared';
import type { TemplateItem } from '~/composables/useLedgerData';
import { Pencil, Plus, Trash2, Zap } from 'lucide-vue-next';

const api = useApiClient();
const { displayAmount } = usePrivacyMask();
const { pushToast } = useToast();
const { accounts, categories, templates, loadTemplates } = useLedgerData();

const tplModalOpen = ref(false);
const editingTplId = ref<string | null>(null);
const tplForm = reactive({
  name: '',
  type: 'expense' as 'expense' | 'income' | 'transfer',
  amountYuan: '',
  accountId: '',
  targetAccountId: '',
  categoryId: '',
  note: '',
});

const categoryOptions = computed(() =>
  categories.value
    .filter((x) => x.type === tplForm.type && !x.isArchived)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((c) => ({ value: c.id, label: c.name })),
);

const TYPE_LABELS: Record<string, string> = {
  expense: '支出',
  income: '收入',
  transfer: '转账',
};

function openCreateTemplate() {
  editingTplId.value = null;
  tplForm.name = '';
  tplForm.type = 'expense';
  tplForm.amountYuan = '';
  tplForm.accountId = accounts.value[0]?.id ?? '';
  tplForm.targetAccountId = accounts.value[1]?.id ?? '';
  tplForm.categoryId = categoryOptions.value[0]?.value ?? '';
  tplForm.note = '';
  tplModalOpen.value = true;
}

function openEditTemplate(tpl: TemplateItem) {
  editingTplId.value = tpl.id;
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
  const name = tplForm.name.trim();
  if (!name) {
    pushToast({ message: '请输入模板名称', variant: 'error' });
    return;
  }
  try {
    const payload = {
      name,
      type: tplForm.type,
      amount: tplForm.amountYuan.trim() ? evaluateExpressionToFen(tplForm.amountYuan) : null,
      accountId: tplForm.accountId || null,
      targetAccountId: tplForm.type === 'transfer' ? tplForm.targetAccountId || null : null,
      categoryId: tplForm.type === 'transfer' ? null : tplForm.categoryId || null,
      note: tplForm.note.trim(),
    };

    if (editingTplId.value) {
      await api.patch(`/api/v1/templates/${editingTplId.value}`, payload);
      pushToast({ message: '交易模板已更新', variant: 'success' });
    } else {
      await api.post('/api/v1/templates', payload);
      pushToast({ message: '交易模板已保存', variant: 'success' });
    }
    tplModalOpen.value = false;
    await loadTemplates();
  } catch (err: unknown) {
    pushToast({ message: err instanceof Error ? err.message : '保存模板失败', variant: 'error' });
  }
}

async function deleteTemplate(id: string) {
  try {
    await api.del(`/api/v1/templates/${id}`);
    await loadTemplates();
    pushToast({ message: '模板已删除', variant: 'success' });
  } catch (err: unknown) {
    pushToast({ message: err instanceof Error ? err.message : '删除失败', variant: 'error' });
  }
}
</script>

<template>
  <UiCard glass class="space-y-4">
    <div class="flex items-center justify-between">
      <div class="flex items-center gap-2">
        <Zap class="w-4 h-4 text-[var(--zest-primary)]" />
        <h2 class="text-base font-bold">极速交易模板</h2>
      </div>
      <UiButton size="sm" @click="openCreateTemplate">
        <Plus class="w-4 h-4" />
        <span>新增模板</span>
      </UiButton>
    </div>

    <div v-if="templates.length === 0" class="text-xs text-[var(--zest-fg-muted)] py-10 text-center">
      暂无交易模板，添加后会在首页与「记一笔」面板顶部展示一键模板胶囊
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
          <UiButton variant="ghost" size="sm" aria-label="删除模板" @click="deleteTemplate(tpl.id)">
            <Trash2 class="w-4 h-4 text-rose-500" />
          </UiButton>
        </div>
      </div>
    </div>

    <!-- 新增/编辑模板弹窗 -->
    <UiDialog
      v-model:open="tplModalOpen"
      :title="editingTplId ? '编辑交易模板' : '新增极速记账模板'"
      max-width-class="max-w-md"
    >
      <form class="space-y-3" @submit.prevent="saveTemplate">
        <UiInput v-model="tplForm.name" placeholder="模板名称（如：早安咖啡）" />
        <div class="grid grid-cols-2 gap-2.5">
          <UiSelect
            v-model="tplForm.type"
            size="md"
            :options="[
              { value: 'expense', label: '支出' },
              { value: 'income', label: '收入' },
              { value: 'transfer', label: '转账' },
            ]"
          />
          <UiAmountInput
            v-model="tplForm.amountYuan"
            placeholder="预设金额（元，可空）"
            title="模板预设金额"
            allow-empty
          />
        </div>
        <div class="grid grid-cols-2 gap-2.5">
          <UiSelect
            v-model="tplForm.accountId"
            size="md"
            :options="accounts.map((a) => ({ value: a.id, label: a.name }))"
          />
          <UiSelect
            v-if="tplForm.type !== 'transfer'"
            v-model="tplForm.categoryId"
            size="md"
            :options="categoryOptions"
          />
          <UiSelect
            v-else
            v-model="tplForm.targetAccountId"
            size="md"
            :options="accounts.map((a) => ({ value: a.id, label: a.name }))"
          />
        </div>
        <UiInput v-model="tplForm.note" placeholder="预设备注" />
        <div class="flex justify-end gap-2">
          <UiButton variant="secondary" @click="tplModalOpen = false">取消</UiButton>
          <UiButton type="submit">保存模板</UiButton>
        </div>
      </form>
    </UiDialog>
  </UiCard>
</template>
