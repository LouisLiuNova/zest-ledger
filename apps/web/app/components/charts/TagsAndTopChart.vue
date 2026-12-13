<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next';

const props = defineProps<{
  data: {
    tagStats: Array<{
      tagId: string;
      name: string;
      color: string;
      totalAmount: number;
      count: number;
      avgAmount: number;
    }>;
    topTransactions: Array<{
      id: string;
      type?: string;
      amount: number;
      feeAmount?: number;
      accountId?: string;
      targetAccountId?: string | null;
      categoryId?: string | null;
      bizDate: string;
      note: string;
      tagIds?: string[];
      accountName: string;
      categoryName: string;
      categoryColor: string;
    }>;
  } | null;
  startDate?: string;
  endDate?: string;
  accountId?: string;
}>();

const { displayAmount } = usePrivacyMask();
const { editTransaction } = useTransactionActions();
const mobileView = ref<'top' | 'tags'>('top');
const mobileViewOptions = [
  { value: 'top', label: '大额支出 Top 10' },
  { value: 'tags', label: '标签消费聚合' },
] as const;

const maxTagAmount = computed(() =>
  Math.max(1, ...(props.data?.tagStats.map((t) => t.totalAmount) ?? [1])),
);

function buildTagLink(tagId: string) {
  const query: Record<string, string> = {
    type: 'expense',
    tagId,
  };
  if (props.startDate) query.startDate = props.startDate;
  if (props.endDate) query.endDate = props.endDate;
  if (props.accountId) query.accountId = props.accountId;
  return { path: '/transactions', query };
}

function handleEditTopTx(tx: NonNullable<typeof props.data>['topTransactions'][number]) {
  if (!tx.accountId) return;
  void editTransaction({
    id: tx.id,
    type: tx.type ?? 'expense',
    amount: tx.amount,
    feeAmount: tx.feeAmount ?? 0,
    accountId: tx.accountId,
    targetAccountId: tx.targetAccountId ?? null,
    categoryId: tx.categoryId ?? null,
    bizDate: tx.bizDate,
    note: tx.note,
    tagIds: tx.tagIds ?? [],
  });
}
</script>

<template>
  <div class="space-y-4">
    <!-- 移动端紧凑内部切换，避免单页纵向拉得过长 -->
    <div class="lg:hidden">
      <UiSegmentedControl
        v-model="mobileView"
        :options="mobileViewOptions"
        size="sm"
        aria-label="消费榜单切换"
      />
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <!-- 大额支出排行（核心消费榜单优先展示，点击直接编辑） -->
      <div class="space-y-3" :class="mobileView === 'top' ? 'block' : 'hidden lg:block'">
        <div class="hidden lg:block text-xs font-bold text-[var(--zest-fg-muted)]">单笔大额支出 Top 10</div>
        <div v-if="!data || data.topTransactions.length === 0" class="text-xs text-[var(--zest-fg-muted)] py-6 text-center">
          该时段暂无支出记录
        </div>
        <div v-else class="space-y-2">
          <button
            v-for="(tx, idx) in data.topTransactions"
            :key="tx.id"
            type="button"
            :data-testid="`top-tx-${idx}`"
            class="w-full text-left p-2.5 zest-control bg-[var(--zest-surface)] hover:bg-[var(--zest-surface-2)] active:bg-[var(--zest-surface-2)] flex items-center justify-between gap-2 text-xs cursor-pointer transition-colors"
            @click="handleEditTopTx(tx)"
          >
            <div class="flex items-center gap-2.5 min-w-0">
              <span
                class="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                :style="{ backgroundColor: tx.categoryColor }"
              >
                {{ idx + 1 }}
              </span>
              <div class="min-w-0">
                <div class="font-semibold truncate">
                  {{ tx.categoryName }}
                  <span v-if="tx.note" class="font-normal text-[var(--zest-fg-muted)]">· {{ tx.note }}</span>
                </div>
                <div class="text-[11px] text-[var(--zest-fg-muted)] truncate">
                  {{ tx.bizDate }} · {{ tx.accountName }}
                </div>
              </div>
            </div>
            <span class="font-extrabold tabular-nums text-[var(--zest-expense)] shrink-0 flex items-center gap-1">
              <span>{{ displayAmount(tx.amount) }}</span>
              <ChevronRight class="w-3.5 h-3.5 text-[var(--zest-fg-muted)]/60" />
            </span>
          </button>
        </div>
      </div>

      <!-- 多标签聚合排行（点击下钻至对应标签流水） -->
      <div class="space-y-3" :class="mobileView === 'tags' ? 'block' : 'hidden lg:block'">
        <div class="hidden lg:block text-xs font-bold text-[var(--zest-fg-muted)]">标签消费聚合</div>
        <div v-if="!data || data.tagStats.length === 0" class="text-xs text-[var(--zest-fg-muted)] py-6 text-center">
          该时段暂无带标签支出
        </div>
        <div v-else class="space-y-2">
          <NuxtLink
            v-for="t in data.tagStats"
            :key="t.tagId"
            :to="buildTagLink(t.tagId)"
            :data-testid="`tag-stat-${t.tagId}`"
            class="block p-2 rounded-[var(--zest-radius-sm)] hover:bg-[var(--zest-surface-2)]/70 transition-colors space-y-1.5"
          >
            <div class="flex items-center justify-between text-xs gap-2">
              <span class="font-semibold truncate">
                # {{ t.name }}
                <span class="text-[var(--zest-fg-muted)] font-normal">
                  ({{ t.count }}笔 · 均{{ displayAmount(t.avgAmount) }})
                </span>
              </span>
              <span class="font-bold tabular-nums shrink-0 flex items-center gap-0.5">
                <span>{{ displayAmount(t.totalAmount) }}</span>
                <ChevronRight class="w-3.5 h-3.5 text-[var(--zest-fg-muted)]/60" />
              </span>
            </div>
            <div class="h-2 rounded-full bg-[var(--zest-surface-2)] overflow-hidden">
              <div
                class="h-full w-full rounded-full origin-left transition-transform duration-300 ease-out"
                :style="{
                  transform: `scaleX(${Math.max(0.05, Math.min(1, t.totalAmount / maxTagAmount))})`,
                  backgroundColor: t.color,
                }"
              />
            </div>
          </NuxtLink>
        </div>
      </div>
    </div>
  </div>
</template>
