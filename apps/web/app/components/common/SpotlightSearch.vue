<script setup lang="ts">
import { Search } from 'lucide-vue-next';

const api = useApiClient();
const router = useRouter();
const { displayAmount } = usePrivacyMask();
const { accounts, categories, loadCatalog } = useLedgerData();

const open = ref(false);
const query = ref('');
const loading = ref(false);
const results = ref<
  Array<{
    id: string;
    type: 'expense' | 'income' | 'transfer' | 'balance_adjustment';
    amount: number;
    accountId: string;
    categoryId: string | null;
    bizDate: string;
    note: string;
  }>
>([]);

const isCompact = ref(false);

function updateViewport() {
  if (!import.meta.client) return;
  isCompact.value = window.innerWidth < 768;
}

const dialogTitle = computed(() => (isCompact.value ? '全局检索' : '全局检索 (⌘K)'));

const quickPages = [
  { to: '/', label: '总览工作台' },
  { to: '/transactions', label: '流水明细' },
  { to: '/analytics', label: '统计与洞察' },
  { to: '/accounts', label: '资产与账户' },
  { to: '/budgets', label: '预算与周期记账' },
  { to: '/settings', label: '主题与设置' },
];

function getCategoryName(id: string | null) {
  if (!id) return '转账 / 调整';
  return categories.value.find((c) => c.id === id)?.name || '未分类';
}

function getAccountName(id: string) {
  return accounts.value.find((a) => a.id === id)?.name || '未知账户';
}

let timer: ReturnType<typeof setTimeout> | null = null;
watch(query, (val) => {
  if (timer) clearTimeout(timer);
  const trimmed = val.trim();
  if (!trimmed) {
    results.value = [];
    return;
  }
  timer = setTimeout(async () => {
    loading.value = true;
    try {
      const res = await api.get<{ items: typeof results.value }>('/api/v1/transactions/search', {
        q: trimmed,
        limit: 12,
      });
      results.value = res.items;
    } finally {
      loading.value = false;
    }
  }, 180);
});

async function openSpotlight() {
  if (accounts.value.length === 0) {
    await loadCatalog().catch(() => {});
  }
  open.value = true;
}

function goPage(to: string) {
  open.value = false;
  void router.push(to);
}

function goTx(txId: string) {
  open.value = false;
  void router.push({ path: '/transactions', query: { q: query.value.trim(), highlight: txId } });
}

function onKeyDown(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if (open.value) open.value = false;
    else void openSpotlight();
  }
}

onMounted(() => {
  updateViewport();
  window.addEventListener('resize', updateViewport, { passive: true });
  const onOpen = () => void openSpotlight();
  window.addEventListener('zest:open-spotlight', onOpen);
  window.addEventListener('keydown', onKeyDown);
  onUnmounted(() => {
    window.removeEventListener('resize', updateViewport);
    window.removeEventListener('zest:open-spotlight', onOpen);
    window.removeEventListener('keydown', onKeyDown);
  });
});
</script>

<template>
  <UiDialog v-model:open="open" :title="dialogTitle" description="快速搜索交易备注、金额、标签或直达页面">
    <div class="space-y-4">
      <div class="relative">
        <Search class="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--zest-fg-muted)]" />
        <input
          v-model="query"
          type="text"
          autofocus
          placeholder="输入关键词或金额，例如：拿铁 或 35..."
          data-testid="spotlight-input"
          class="w-full h-11 pl-10 pr-4 zest-control bg-[var(--zest-surface)] text-sm outline-none focus:ring-2 focus:ring-[var(--zest-primary)]"
        />
      </div>

      <div v-if="query.trim()" class="space-y-1.5 max-h-64 overflow-y-auto">
        <div v-if="loading" class="text-xs text-[var(--zest-fg-muted)] py-4 text-center">搜索中...</div>
        <div v-else-if="results.length === 0" class="text-xs text-[var(--zest-fg-muted)] py-4 text-center">
          未找到匹配流水
        </div>
        <button
          v-for="tx in results"
          :key="tx.id"
          type="button"
          class="w-full text-left px-3 py-2.5 zest-control bg-[var(--zest-surface)] hover:bg-[var(--zest-surface-2)] flex items-center justify-between gap-2 cursor-pointer"
          @click="goTx(tx.id)"
        >
          <div class="min-w-0">
            <div class="text-sm font-semibold truncate">
              {{ getCategoryName(tx.categoryId) }}
              <span v-if="tx.note" class="text-xs font-normal text-[var(--zest-fg-muted)]">· {{ tx.note }}</span>
            </div>
            <div class="text-[11px] text-[var(--zest-fg-muted)]">
              {{ tx.bizDate }} · {{ getAccountName(tx.accountId) }}
            </div>
          </div>
          <span class="text-sm font-bold tabular-nums shrink-0">
            {{ displayAmount(tx.type === 'expense' ? -tx.amount : tx.amount, { signed: tx.type !== 'transfer' }) }}
          </span>
        </button>
      </div>

      <div class="space-y-1.5">
        <div class="text-[11px] font-semibold text-[var(--zest-fg-muted)]">快速跳转</div>
        <div class="grid grid-cols-2 gap-2">
          <button
            v-for="p in quickPages"
            :key="p.to"
            type="button"
            class="px-3 py-2 text-left text-xs font-medium zest-control bg-[var(--zest-surface-2)] hover:opacity-85 cursor-pointer"
            @click="goPage(p.to)"
          >
            {{ p.label }}
          </button>
        </div>
      </div>
    </div>
  </UiDialog>
</template>
