<script setup lang="ts">
import { addMonthsToYearMonth, getCurrentYearMonth } from '@zest/shared';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-vue-next';
import {
  PopoverContent,
  PopoverPortal,
  PopoverRoot,
  PopoverTrigger,
} from 'reka-ui';

const model = defineModel<string>({ required: true });

withDefaults(
  defineProps<{
    ariaLabel?: string;
  }>(),
  {
    ariaLabel: '选择月份',
  },
);

const open = ref(false);

const parsedYear = computed(() => {
  const y = Number(model.value.slice(0, 4));
  return Number.isFinite(y) && y > 1970 ? y : Number(getCurrentYearMonth().slice(0, 4));
});

const parsedMonth = computed(() => {
  const m = Number(model.value.slice(5, 7));
  return Number.isFinite(m) && m >= 1 && m <= 12 ? m : 1;
});

const viewYear = ref(parsedYear.value);

watch(open, (val) => {
  if (val) viewYear.value = parsedYear.value;
});

const currentYm = computed(() => getCurrentYearMonth());
const prevYm = computed(() => addMonthsToYearMonth(currentYm.value, -1));

function selectMonth(monthNum: number) {
  model.value = `${viewYear.value}-${String(monthNum).padStart(2, '0')}`;
  open.value = false;
}

function pickYearMonth(ym: string) {
  model.value = ym;
  open.value = false;
}

function stepMonth(delta: -1 | 1) {
  model.value = addMonthsToYearMonth(model.value || currentYm.value, delta);
}
</script>

<template>
  <div class="inline-flex items-center gap-1" data-testid="month-picker">
    <button
      type="button"
      class="w-8 h-9 zest-control bg-[var(--zest-surface)] hover:border-[var(--zest-primary)]/60 flex items-center justify-center text-[var(--zest-fg-muted)] cursor-pointer shrink-0"
      aria-label="上个月"
      @click="stepMonth(-1)"
    >
      <ChevronLeft class="w-4 h-4" />
    </button>

    <PopoverRoot v-model:open="open">
      <PopoverTrigger
        :aria-label="ariaLabel"
        class="inline-flex items-center justify-between gap-2 h-9 px-3 zest-control bg-[var(--zest-surface)] text-xs font-medium text-[var(--zest-fg)] hover:border-[var(--zest-primary)]/60 focus:outline-none focus:ring-2 focus:ring-[var(--zest-primary)] cursor-pointer transition-colors whitespace-nowrap tabular-nums"
      >
        <CalendarDays class="w-3.5 h-3.5 text-[var(--zest-primary)] shrink-0" />
        <span>{{ parsedYear }}年{{ parsedMonth }}月</span>
      </PopoverTrigger>

      <PopoverPortal>
        <PopoverContent
          side="bottom"
          align="start"
          :side-offset="6"
          class="z-[100] w-64 zest-card zest-glass-surface !p-3 shadow-xl space-y-3 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"
        >
          <div class="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              class="h-7 rounded-[10px] text-xs font-medium cursor-pointer"
              :class="
                model === currentYm
                  ? 'bg-[var(--zest-primary)] text-[var(--zest-primary-fg)] font-semibold'
                  : 'bg-[var(--zest-surface-2)] text-[var(--zest-fg)] hover:bg-[var(--zest-primary-soft)]'
              "
              @click="pickYearMonth(currentYm)"
            >
              本月
            </button>
            <button
              type="button"
              class="h-7 rounded-[10px] text-xs font-medium cursor-pointer"
              :class="
                model === prevYm
                  ? 'bg-[var(--zest-primary)] text-[var(--zest-primary-fg)] font-semibold'
                  : 'bg-[var(--zest-surface-2)] text-[var(--zest-fg)] hover:bg-[var(--zest-primary-soft)]'
              "
              @click="pickYearMonth(prevYm)"
            >
              上月
            </button>
          </div>

          <div class="flex items-center justify-between px-1">
            <button
              type="button"
              class="w-7 h-7 rounded-[8px] flex items-center justify-center hover:bg-[var(--zest-surface-2)] text-[var(--zest-fg-muted)] cursor-pointer"
              aria-label="上一年"
              @click="viewYear -= 1"
            >
              <ChevronLeft class="w-4 h-4" />
            </button>
            <span class="text-xs font-bold tabular-nums">{{ viewYear }} 年</span>
            <button
              type="button"
              class="w-7 h-7 rounded-[8px] flex items-center justify-center hover:bg-[var(--zest-surface-2)] text-[var(--zest-fg-muted)] cursor-pointer"
              aria-label="下一年"
              @click="viewYear += 1"
            >
              <ChevronRight class="w-4 h-4" />
            </button>
          </div>

          <div class="grid grid-cols-4 gap-1.5">
            <button
              v-for="m in 12"
              :key="m"
              type="button"
              class="h-8 rounded-[10px] text-xs tabular-nums cursor-pointer transition-colors"
              :class="
                viewYear === parsedYear && m === parsedMonth
                  ? 'bg-[var(--zest-primary)] text-[var(--zest-primary-fg)] font-bold'
                  : 'bg-[var(--zest-surface-2)]/70 hover:bg-[var(--zest-primary-soft)] text-[var(--zest-fg)]'
              "
              @click="selectMonth(m)"
            >
              {{ m }}月
            </button>
          </div>
        </PopoverContent>
      </PopoverPortal>
    </PopoverRoot>

    <button
      type="button"
      class="w-8 h-9 zest-control bg-[var(--zest-surface)] hover:border-[var(--zest-primary)]/60 flex items-center justify-center text-[var(--zest-fg-muted)] cursor-pointer shrink-0"
      aria-label="下个月"
      @click="stepMonth(1)"
    >
      <ChevronRight class="w-4 h-4" />
    </button>
  </div>
</template>
