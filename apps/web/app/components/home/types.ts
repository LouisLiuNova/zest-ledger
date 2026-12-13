import type { TemplateItem } from '~/composables/useLedgerData';

export type HomePeriodId = 'today' | 'week' | 'month' | 'year';

export interface HomePeriodCategory {
  categoryId: string;
  name: string;
  icon: string;
  color: string;
  amount: number;
  count: number;
  ratio: number;
}

export interface HomePeriodTx {
  id: string;
  type: 'expense' | 'income' | 'transfer' | 'adjustment' | string;
  adjustmentDirection?: string | null;
  amount: number;
  feeAmount: number;
  accountId: string;
  targetAccountId: string | null;
  categoryId: string | null;
  bizDate: string;
  note: string;
  tagIds: string[];
}

export interface HomePeriodSummary {
  id: HomePeriodId;
  label: string;
  subLabel: string;
  startDate: string;
  endDate: string;
  expense: number;
  income: number;
  net: number;
  count: number;
  topCategories: HomePeriodCategory[];
  recentTransactions: HomePeriodTx[];
}

export interface DashboardSummaryData {
  month: string;
  cashflow: {
    expense: number;
    income: number;
    net: number;
  };
  netWorth: {
    totalAssets: number;
    totalLiabilities: number;
    netWorth: number;
  };
  budget: {
    yearMonth: string;
    hasMonthOverride: boolean;
    totalBudget: number | null;
    totalSpent: number;
    categories: Array<{
      categoryId: string | null;
      categoryName?: string;
      budgetAmount: number;
      spentAmount: number;
    }>;
  };
  topCategories: HomePeriodCategory[];
  pendingRecurringCount: number;
  pendingRecurring: Array<{
    id: string;
    ruleName: string;
    scheduledDate: string;
    ruleAmount: number;
  }>;
  recentTransactions: HomePeriodTx[];
  periods: Record<HomePeriodId, HomePeriodSummary>;
}

export interface HomeLayoutProps {
  summary: DashboardSummaryData;
  selectedPeriod: HomePeriodId;
  detailOpen: boolean;
  templates: TemplateItem[];
  categoryMap: Record<string, { id: string; name: string; icon: string; color: string; parentId?: string | null }>;
  accountMap: Record<string, { id: string; name: string; color?: string }>;
  formatMoney: (fen: number) => string;
  budgetRatio: number;
}

export const HOME_PERIOD_ORDER: HomePeriodId[] = ['today', 'week', 'month', 'year'];

export function getHomeTxTitle(
  tx: HomePeriodTx,
  accountMap: Record<string, { id: string; name: string }>,
  categoryMap: Record<string, { id: string; name: string }>,
): string {
  if (tx.note?.trim()) return tx.note;
  if (tx.type === 'transfer') {
    const src = accountMap[tx.accountId]?.name ?? '账户';
    const dst = tx.targetAccountId ? accountMap[tx.targetAccountId]?.name ?? '目标账户' : '目标账户';
    return `${src} → ${dst}`;
  }
  if (tx.type === 'adjustment' || tx.type === 'balance_adjustment') return '余额校准';
  return (tx.categoryId && categoryMap[tx.categoryId]?.name) || '未分类';
}

export function getHomeTxSubtitle(
  tx: HomePeriodTx,
  accountMap: Record<string, { id: string; name: string }>,
): string {
  const src = accountMap[tx.accountId]?.name ?? '账户';
  if (tx.type === 'transfer') {
    const dst = tx.targetAccountId ? accountMap[tx.targetAccountId]?.name ?? '目标账户' : '目标账户';
    return `${tx.bizDate} · ${src} → ${dst}`;
  }
  return `${tx.bizDate} · ${src}`;
}

export function getHomeTxColorClass(tx: HomePeriodTx): string {
  if (tx.type === 'expense') return 'text-[var(--zest-expense)]';
  if (tx.type === 'income') return 'text-[var(--zest-income)]';
  return 'text-[var(--zest-fg)]';
}

export function getHomeTxSign(tx: HomePeriodTx): string {
  if (tx.type === 'expense') return '-';
  if (tx.type === 'income') return '+';
  return '';
}
