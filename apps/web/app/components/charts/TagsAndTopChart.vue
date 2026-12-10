<script setup lang="ts">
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
      amount: number;
      bizDate: string;
      note: string;
      accountName: string;
      categoryName: string;
      categoryColor: string;
    }>;
  } | null;
}>();

const { displayAmount } = usePrivacyMask();

const maxTagAmount = computed(() =>
  Math.max(1, ...(props.data?.tagStats.map((t) => t.totalAmount) ?? [1])),
);
</script>

<template>
  <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
    <!-- 左：多标签聚合排行 -->
    <div class="space-y-3">
      <div class="text-xs font-bold text-[var(--zest-fg-muted)]">标签消费聚合</div>
      <div v-if="!data || data.tagStats.length === 0" class="text-xs text-[var(--zest-fg-muted)] py-6 text-center">
        该时段暂无带标签支出
      </div>
      <div v-else class="space-y-2.5">
        <div v-for="t in data.tagStats" :key="t.tagId" class="space-y-1">
          <div class="flex items-center justify-between text-xs">
            <span class="font-semibold"># {{ t.name }} <span class="text-[var(--zest-fg-muted)]">({{ t.count }}笔 · 均{{ displayAmount(t.avgAmount) }})</span></span>
            <span class="font-bold tabular-nums">{{ displayAmount(t.totalAmount) }}</span>
          </div>
          <div class="h-2 rounded-full bg-[var(--zest-surface-2)] overflow-hidden">
            <div
              class="h-full rounded-full"
              :style="{
                width: `${Math.max(5, Math.round((t.totalAmount / maxTagAmount) * 100))}%`,
                backgroundColor: t.color,
              }"
            />
          </div>
        </div>
      </div>
    </div>

    <!-- 右：单笔大额消费 Top N -->
    <div class="space-y-3">
      <div class="text-xs font-bold text-[var(--zest-fg-muted)]">单笔大额支出 Top 10</div>
      <div v-if="!data || data.topTransactions.length === 0" class="text-xs text-[var(--zest-fg-muted)] py-6 text-center">
        该时段暂无支出记录
      </div>
      <div v-else class="space-y-2">
        <div
          v-for="(tx, idx) in data.topTransactions"
          :key="tx.id"
          class="p-2.5 zest-control bg-[var(--zest-surface)] flex items-center justify-between gap-2 text-xs"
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
              <div class="text-[11px] text-[var(--zest-fg-muted)]">
                {{ tx.bizDate }} · {{ tx.accountName }}
              </div>
            </div>
          </div>
          <span class="font-extrabold tabular-nums text-[var(--zest-expense)] shrink-0">
            {{ displayAmount(tx.amount) }}
          </span>
        </div>
      </div>
    </div>
  </div>
</template>
