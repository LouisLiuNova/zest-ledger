import {
  DEFAULT_TIMEZONE,
  addMonthsToYearMonth,
  getCurrentYearMonth,
  getMonthBounds,
  getTodayBizDate,
  listMonthsBack,
  type AdjustmentDirection,
  type TransactionType,
} from '@zest/shared';
import { and, asc, desc, eq, gte, inArray, isNull, lte, or, type SQL } from 'drizzle-orm';
import type { DbContext } from '../db/client.js';
import {
  accountGroups,
  accounts,
  budgets,
  categories,
  tags,
  transactionTags,
  transactions,
} from '../db/schema.js';
import { computeBalanceDeltas } from './ledger.service.js';

interface RangeFilter {
  startDate?: string;
  endDate?: string;
  accountId?: string;
  timezone?: string;
}

function buildTxFilter(filter: RangeFilter, extra: SQL[] = []): SQL | undefined {
  const conds: SQL[] = [...extra];
  if (filter.startDate) conds.push(gte(transactions.bizDate, filter.startDate));
  if (filter.endDate) conds.push(lte(transactions.bizDate, filter.endDate));
  if (filter.accountId) {
    conds.push(
      or(
        eq(transactions.accountId, filter.accountId),
        eq(transactions.targetAccountId, filter.accountId),
      )!,
    );
  }
  return conds.length > 0 ? and(...conds) : undefined;
}

/**
 * 01. 分类占比与二级下钻排行
 */
export function getCategoryBreakdown(
  dbCtx: DbContext,
  options: {
    startDate: string;
    endDate: string;
    type: 'expense' | 'income';
    accountId?: string;
  },
) {
  const allCats = dbCtx.db
    .select()
    .from(categories)
    .where(eq(categories.type, options.type))
    .orderBy(asc(categories.sortOrder), asc(categories.createdAt), asc(categories.id))
    .all();

  const catMap = new Map(allCats.map((c) => [c.id, c]));

  const rows = dbCtx.db
    .select({
      categoryId: transactions.categoryId,
      amount: transactions.amount,
    })
    .from(transactions)
    .where(
      buildTxFilter(
        {
          startDate: options.startDate,
          endDate: options.endDate,
          accountId: options.accountId,
        },
        [eq(transactions.type, options.type)],
      ),
    )
    .all();

  let total = 0;
  const parentAgg = new Map<
    string,
    {
      categoryId: string;
      name: string;
      icon: string;
      color: string;
      amount: number;
      count: number;
      children: Map<
        string,
        { categoryId: string; name: string; icon: string; color: string; amount: number; count: number }
      >;
    }
  >();

  for (const row of rows) {
    total += row.amount;
    const cat = row.categoryId ? catMap.get(row.categoryId) : undefined;
    const parent = cat?.parentId ? catMap.get(cat.parentId) : cat;
    const parentId = parent?.id ?? 'uncategorized';
    const parentName = parent?.name ?? '未分类';
    const parentIcon = parent?.icon ?? 'tag';
    const parentColor = parent?.color ?? '#64748B';

    let pBucket = parentAgg.get(parentId);
    if (!pBucket) {
      pBucket = {
        categoryId: parentId,
        name: parentName,
        icon: parentIcon,
        color: parentColor,
        amount: 0,
        count: 0,
        children: new Map(),
      };
      parentAgg.set(parentId, pBucket);
    }
    pBucket.amount += row.amount;
    pBucket.count += 1;

    if (cat && cat.parentId) {
      let cBucket = pBucket.children.get(cat.id);
      if (!cBucket) {
        cBucket = {
          categoryId: cat.id,
          name: cat.name,
          icon: cat.icon,
          color: cat.color,
          amount: 0,
          count: 0,
        };
        pBucket.children.set(cat.id, cBucket);
      }
      cBucket.amount += row.amount;
      cBucket.count += 1;
    } else if (parent) {
      let directBucket = pBucket.children.get(parent.id);
      if (!directBucket) {
        directBucket = {
          categoryId: parent.id,
          name: `${parent.name}（直接记账）`,
          icon: parent.icon,
          color: parent.color,
          amount: 0,
          count: 0,
        };
        pBucket.children.set(parent.id, directBucket);
      }
      directBucket.amount += row.amount;
      directBucket.count += 1;
    }
  }

  const items = Array.from(parentAgg.values())
    .sort((a, b) => b.amount - a.amount)
    .map((p) => ({
      categoryId: p.categoryId,
      name: p.name,
      icon: p.icon,
      color: p.color,
      amount: p.amount,
      count: p.count,
      ratio: total > 0 ? Number((p.amount / total).toFixed(4)) : 0,
      children: Array.from(p.children.values())
        .sort((a, b) => b.amount - a.amount)
        .map((c) => ({
          ...c,
          ratio: p.amount > 0 ? Number((c.amount / p.amount).toFixed(4)) : 0,
        })),
    }));

  return {
    type: options.type,
    startDate: options.startDate,
    endDate: options.endDate,
    total,
    items,
  };
}

function isoWeekKey(bizDate: string): string {
  const [y, m, d] = bizDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d!));
  const day = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() - day + 1); // 周一日期作为周桶标识
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate(),
  ).padStart(2, '0')}`;
}

/**
 * 02. 收支与结余趋势（支持 day / week / month）
 */
export function getCashflowTrend(
  dbCtx: DbContext,
  options: {
    startDate: string;
    endDate: string;
    granularity: 'day' | 'week' | 'month';
    accountId?: string;
  },
) {
  const rows = dbCtx.db
    .select({
      type: transactions.type,
      amount: transactions.amount,
      bizDate: transactions.bizDate,
    })
    .from(transactions)
    .where(
      buildTxFilter(
        {
          startDate: options.startDate,
          endDate: options.endDate,
          accountId: options.accountId,
        },
        [inArray(transactions.type, ['expense', 'income'])],
      ),
    )
    .orderBy(asc(transactions.bizDate))
    .all();

  const buckets = new Map<string, { period: string; income: number; expense: number; net: number }>();

  // 预先补齐连续的月或日空桶，避免图表中缺失日期跳跃
  if (options.granularity === 'month') {
    let cursor = options.startDate.slice(0, 7);
    const endYm = options.endDate.slice(0, 7);
    let guard = 0;
    while (cursor <= endYm && guard < 60) {
      guard += 1;
      buckets.set(cursor, { period: cursor, income: 0, expense: 0, net: 0 });
      cursor = addMonthsToYearMonth(cursor, 1);
    }
  } else if (options.granularity === 'day') {
    const startMs = Date.parse(`${options.startDate}T00:00:00Z`);
    const endMs = Date.parse(`${options.endDate}T00:00:00Z`);
    for (let ms = startMs, guard = 0; ms <= endMs && guard < 400; ms += 86_400_000, guard += 1) {
      const key = new Date(ms).toISOString().slice(0, 10);
      buckets.set(key, { period: key, income: 0, expense: 0, net: 0 });
    }
  }

  for (const r of rows) {
    const key =
      options.granularity === 'month'
        ? r.bizDate.slice(0, 7)
        : options.granularity === 'week'
          ? isoWeekKey(r.bizDate)
          : r.bizDate;

    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { period: key, income: 0, expense: 0, net: 0 };
      buckets.set(key, bucket);
    }
    if (r.type === 'income') bucket.income += r.amount;
    if (r.type === 'expense') bucket.expense += r.amount;
    bucket.net = bucket.income - bucket.expense;
  }

  const series = Array.from(buckets.values()).sort((a, b) => a.period.localeCompare(b.period));
  return {
    granularity: options.granularity,
    startDate: options.startDate,
    endDate: options.endDate,
    series,
  };
}

/**
 * 03. 月历账单视图
 */
export function getCalendarMonth(
  dbCtx: DbContext,
  options: { month: string; accountId?: string },
) {
  const bounds = getMonthBounds(options.month);
  const rows = dbCtx.db
    .select()
    .from(transactions)
    .where(
      buildTxFilter({
        startDate: bounds.startDate,
        endDate: bounds.endDate,
        accountId: options.accountId,
      }),
    )
    .orderBy(desc(transactions.occurredAt))
    .all();

  const daysMap = new Map<
    string,
    { bizDate: string; expense: number; income: number; count: number }
  >();
  for (let d = 1; d <= bounds.daysInMonth; d += 1) {
    const bizDate = `${options.month}-${String(d).padStart(2, '0')}`;
    daysMap.set(bizDate, { bizDate, expense: 0, income: 0, count: 0 });
  }

  let totalExpense = 0;
  let totalIncome = 0;
  for (const r of rows) {
    const bucket = daysMap.get(r.bizDate);
    if (!bucket) continue;
    bucket.count += 1;
    if (r.type === 'expense') {
      bucket.expense += r.amount;
      totalExpense += r.amount;
    } else if (r.type === 'income') {
      bucket.income += r.amount;
      totalIncome += r.amount;
    }
  }

  return {
    month: options.month,
    daysInMonth: bounds.daysInMonth,
    totalExpense,
    totalIncome,
    net: totalIncome - totalExpense,
    days: Array.from(daysMap.values()),
  };
}

/**
 * 04. 净资产与资产负债趋势（以当前账户余额为锚点按月倒推）
 */
export function getNetWorthTrend(
  dbCtx: DbContext,
  options: { months: number; timezone?: string },
) {
  const tz = options.timezone || DEFAULT_TIMEZONE;
  const currentMonth = getCurrentYearMonth(tz);
  const monthsList = listMonthsBack(currentMonth, options.months);
  const earliestMonth = monthsList[0]!;
  const earliestBounds = getMonthBounds(earliestMonth);

  const netWorthAccounts = dbCtx.db
    .select()
    .from(accounts)
    .where(eq(accounts.includeInNetWorth, true))
    .all();

  const currentBalances = new Map<string, number>();
  for (const acc of netWorthAccounts) {
    currentBalances.set(acc.id, acc.currentBalance);
  }

  // 查询从最早月份月初至今的全部交易（用于按月归集净变动并从现在向历史倒减）
  const allRecentTxs = dbCtx.db
    .select({
      type: transactions.type,
      adjustmentDirection: transactions.adjustmentDirection,
      amount: transactions.amount,
      feeAmount: transactions.feeAmount,
      accountId: transactions.accountId,
      targetAccountId: transactions.targetAccountId,
      bizDate: transactions.bizDate,
    })
    .from(transactions)
    .where(gte(transactions.bizDate, earliestBounds.startDate))
    .all();

  // month -> (accountId -> netDeltaInThatMonth)
  const monthlyAccountDeltas = new Map<string, Map<string, number>>();
  for (const txRow of allRecentTxs) {
    const ym = txRow.bizDate.slice(0, 7);
    let accDeltaMap = monthlyAccountDeltas.get(ym);
    if (!accDeltaMap) {
      accDeltaMap = new Map<string, number>();
      monthlyAccountDeltas.set(ym, accDeltaMap);
    }
    const deltas = computeBalanceDeltas(
      {
        type: txRow.type as TransactionType,
        adjustmentDirection: (txRow.adjustmentDirection as AdjustmentDirection | null) ?? null,
        amount: txRow.amount,
        feeAmount: txRow.feeAmount,
        accountId: txRow.accountId,
        targetAccountId: txRow.targetAccountId,
      },
      1,
    );
    for (const d of deltas) {
      if (!currentBalances.has(d.accountId)) continue;
      accDeltaMap.set(d.accountId, (accDeltaMap.get(d.accountId) ?? 0) + d.delta);
    }
  }

  // 如果存在超过当前月（未来日期）的交易，先减去未来月份净增量得到“当前月末”锚点
  const runningBalances = new Map(currentBalances);
  for (const [ym, accDeltaMap] of monthlyAccountDeltas.entries()) {
    if (ym > currentMonth) {
      for (const [accId, delta] of accDeltaMap.entries()) {
        runningBalances.set(accId, (runningBalances.get(accId) ?? 0) - delta);
      }
    }
  }

  // 从 currentMonth 倒序遍历回 earliestMonth
  const reversedPoints: Array<{
    month: string;
    totalAssets: number;
    totalLiabilities: number;
    netWorth: number;
  }> = [];

  for (let i = monthsList.length - 1; i >= 0; i -= 1) {
    const ym = monthsList[i]!;
    let totalAssets = 0;
    let totalLiabilities = 0;
    for (const bal of runningBalances.values()) {
      if (bal >= 0) totalAssets += bal;
      else totalLiabilities += -bal;
    }
    reversedPoints.push({
      month: ym,
      totalAssets,
      totalLiabilities,
      netWorth: totalAssets - totalLiabilities,
    });

    // 倒推至上一个月月末：减去 ym 本月的所有净资金增量
    const accDeltaMap = monthlyAccountDeltas.get(ym);
    if (accDeltaMap) {
      for (const [accId, delta] of accDeltaMap.entries()) {
        runningBalances.set(accId, (runningBalances.get(accId) ?? 0) - delta);
      }
    }
  }

  return {
    months: monthsList.length,
    series: reversedPoints.reverse(),
  };
}

/**
 * 05. 年度消费热力图（全年每日消费金额 + 记账笔数 + 零消费天数统计）
 */
export function getAnnualHeatmap(
  dbCtx: DbContext,
  options: { year: number; accountId?: string },
) {
  const startDate = `${options.year}-01-01`;
  const endDate = `${options.year}-12-31`;

  const rows = dbCtx.db
    .select({
      type: transactions.type,
      amount: transactions.amount,
      bizDate: transactions.bizDate,
    })
    .from(transactions)
    .where(
      buildTxFilter(
        { startDate, endDate, accountId: options.accountId },
        [eq(transactions.type, 'expense')],
      ),
    )
    .all();

  const dayMap = new Map<string, { amount: number; count: number }>();
  for (const r of rows) {
    const cur = dayMap.get(r.bizDate) ?? { amount: 0, count: 0 };
    cur.amount += r.amount;
    cur.count += 1;
    dayMap.set(r.bizDate, cur);
  }

  const days: Array<{ date: string; amount: number; count: number }> = [];
  const startMs = Date.UTC(options.year, 0, 1);
  const endMs = Date.UTC(options.year, 11, 31);
  let zeroExpenseDays = 0;
  let activeDays = 0;
  let maxDayAmount = 0;
  let totalAmount = 0;

  for (let ms = startMs; ms <= endMs; ms += 86_400_000) {
    const date = new Date(ms).toISOString().slice(0, 10);
    const stat = dayMap.get(date) ?? { amount: 0, count: 0 };
    days.push({ date, amount: stat.amount, count: stat.count });
    if (stat.amount === 0) zeroExpenseDays += 1;
    else activeDays += 1;
    if (stat.amount > maxDayAmount) maxDayAmount = stat.amount;
    totalAmount += stat.amount;
  }

  return {
    year: options.year,
    totalAmount,
    activeDays,
    zeroExpenseDays,
    maxDayAmount,
    days,
  };
}

/**
 * 06. 现金流向桑基图（收入来源 -> 总资金池 -> 一级消费分类 & 本期结余）
 */
export function getCashflowSankey(
  dbCtx: DbContext,
  options: { startDate: string; endDate: string; accountId?: string },
) {
  const allCats = dbCtx.db.select().from(categories).all();
  const catMap = new Map(allCats.map((c) => [c.id, c]));

  const rows = dbCtx.db
    .select({
      type: transactions.type,
      amount: transactions.amount,
      categoryId: transactions.categoryId,
    })
    .from(transactions)
    .where(
      buildTxFilter(
        { startDate: options.startDate, endDate: options.endDate, accountId: options.accountId },
        [inArray(transactions.type, ['expense', 'income'])],
      ),
    )
    .all();

  const incomeByCat = new Map<string, { name: string; color: string; amount: number }>();
  const expenseByCat = new Map<string, { name: string; color: string; amount: number }>();
  let totalIncome = 0;
  let totalExpense = 0;

  for (const r of rows) {
    const cat = r.categoryId ? catMap.get(r.categoryId) : undefined;
    const top = cat?.parentId ? catMap.get(cat.parentId) : cat;
    const topName = top?.name ?? (r.type === 'income' ? '其他收入' : '其他支出');
    const topColor = top?.color ?? '#64748B';

    if (r.type === 'income') {
      totalIncome += r.amount;
      const cur = incomeByCat.get(topName) ?? { name: topName, color: topColor, amount: 0 };
      cur.amount += r.amount;
      incomeByCat.set(topName, cur);
    } else if (r.type === 'expense') {
      totalExpense += r.amount;
      const cur = expenseByCat.get(topName) ?? { name: topName, color: topColor, amount: 0 };
      cur.amount += r.amount;
      expenseByCat.set(topName, cur);
    }
  }

  const nodes: Array<{ name: string; itemStyle?: { color: string } }> = [];
  const links: Array<{ source: string; target: string; value: number }> = [];
  const seenNames = new Set<string>();
  const pushNode = (name: string, color?: string) => {
    if (seenNames.has(name)) return;
    seenNames.add(name);
    nodes.push(color ? { name, itemStyle: { color } } : { name });
  };

  if (totalIncome === 0 && totalExpense === 0) {
    return {
      startDate: options.startDate,
      endDate: options.endDate,
      totalIncome: 0,
      totalExpense: 0,
      savings: 0,
      nodes: [],
      links: [],
    };
  }

  const poolName = '总资金池';
  pushNode(poolName, '#FF6B4A');

  for (const inc of Array.from(incomeByCat.values()).sort((a, b) => b.amount - a.amount)) {
    const nodeName = `收入·${inc.name}`;
    pushNode(nodeName, inc.color);
    links.push({ source: nodeName, target: poolName, value: inc.amount });
  }

  if (totalExpense > totalIncome) {
    const deficit = totalExpense - totalIncome;
    pushNode('动用历史结余', '#94A3B8');
    links.push({ source: '动用历史结余', target: poolName, value: deficit });
  }

  for (const exp of Array.from(expenseByCat.values()).sort((a, b) => b.amount - a.amount)) {
    const nodeName = `支出·${exp.name}`;
    pushNode(nodeName, exp.color);
    links.push({ source: poolName, target: nodeName, value: exp.amount });
  }

  const savings = totalIncome - totalExpense;
  if (savings > 0) {
    pushNode('本期净结余', '#10B981');
    links.push({ source: poolName, target: '本期净结余', value: savings });
  }

  return {
    startDate: options.startDate,
    endDate: options.endDate,
    totalIncome,
    totalExpense,
    savings,
    nodes,
    links,
  };
}

/**
 * 07. 月度消费节奏与预算燃尽曲线
 */
export function getBudgetPace(
  dbCtx: DbContext,
  options: { month: string; timezone?: string },
) {
  const tz = options.timezone || DEFAULT_TIMEZONE;
  const bounds = getMonthBounds(options.month);
  const todayBizDate = getTodayBizDate(tz);
  const currentMonth = todayBizDate.slice(0, 7);

  const budgetRows = dbCtx.db.select().from(budgets).all();
  const monthTotalBudget =
    budgetRows.find((b) => b.yearMonth === options.month && b.categoryId === null)?.amount ??
    budgetRows.find((b) => b.yearMonth === 'default' && b.categoryId === null)?.amount ??
    null;

  const monthExpenses = dbCtx.db
    .select({
      bizDate: transactions.bizDate,
      amount: transactions.amount,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.type, 'expense'),
        gte(transactions.bizDate, bounds.startDate),
        lte(transactions.bizDate, bounds.endDate),
      ),
    )
    .all();

  const dailyMap = new Map<number, number>();
  for (const row of monthExpenses) {
    const day = Number(row.bizDate.slice(8, 10));
    dailyMap.set(day, (dailyMap.get(day) ?? 0) + row.amount);
  }

  const elapsedDays =
    options.month < currentMonth
      ? bounds.daysInMonth
      : options.month > currentMonth
        ? 0
        : Math.min(bounds.daysInMonth, Number(todayBizDate.slice(8, 10)));

  let cumulative = 0;
  const points: Array<{
    day: number;
    date: string;
    dailyExpense: number;
    actualCumulative: number | null;
    idealCumulative: number | null;
    projectedCumulative: number | null;
  }> = [];

  for (let d = 1; d <= bounds.daysInMonth; d += 1) {
    const daily = dailyMap.get(d) ?? 0;
    if (d <= elapsedDays) {
      cumulative += daily;
    }
    const ideal =
      monthTotalBudget !== null
        ? Math.round((monthTotalBudget * d) / bounds.daysInMonth)
        : null;

    points.push({
      day: d,
      date: `${options.month}-${String(d).padStart(2, '0')}`,
      dailyExpense: daily,
      actualCumulative: d <= elapsedDays ? cumulative : null,
      idealCumulative: ideal,
      projectedCumulative: null,
    });
  }

  const totalSpent = Array.from(dailyMap.values()).reduce((a, b) => a + b, 0);
  const dailyAvg = elapsedDays > 0 ? Math.round(cumulative / elapsedDays) : 0;
  const projectedTotal =
    elapsedDays > 0 ? Math.round((cumulative / elapsedDays) * bounds.daysInMonth) : totalSpent;

  if (elapsedDays > 0 && elapsedDays < bounds.daysInMonth) {
    for (let d = elapsedDays; d <= bounds.daysInMonth; d += 1) {
      const idx = d - 1;
      points[idx]!.projectedCumulative = Math.round(
        cumulative + ((projectedTotal - cumulative) * (d - elapsedDays)) / (bounds.daysInMonth - elapsedDays),
      );
    }
  }

  const idealAtElapsed =
    monthTotalBudget !== null && elapsedDays > 0
      ? Math.round((monthTotalBudget * elapsedDays) / bounds.daysInMonth)
      : null;

  const paceStatus: 'no_budget' | 'under_budget' | 'over_pace' | 'over_budget' =
    monthTotalBudget === null
      ? 'no_budget'
      : totalSpent > monthTotalBudget
        ? 'over_budget'
        : idealAtElapsed !== null && cumulative > idealAtElapsed
          ? 'over_pace'
          : 'under_budget';

  return {
    month: options.month,
    daysInMonth: bounds.daysInMonth,
    elapsedDays,
    totalBudget: monthTotalBudget,
    totalSpent,
    dailyAverage: dailyAvg,
    projectedTotal,
    paceStatus,
    points,
  };
}

/**
 * 08. 两级账户资产结构树图（Treemap）
 */
export function getAssetAllocation(dbCtx: DbContext) {
  const groups = dbCtx.db
    .select()
    .from(accountGroups)
    .orderBy(asc(accountGroups.sortOrder))
    .all();
  const accs = dbCtx.db
    .select()
    .from(accounts)
    .where(eq(accounts.isArchived, false))
    .orderBy(asc(accounts.sortOrder))
    .all();

  const tree = groups
    .map((grp) => {
      const children = accs
        .filter((a) => a.groupId === grp.id && a.currentBalance > 0)
        .map((a) => ({
          id: a.id,
          name: a.name,
          value: a.currentBalance,
          accountType: a.accountType,
          color: a.color,
        }));
      const value = children.reduce((s, c) => s + c.value, 0);
      return {
        id: grp.id,
        name: grp.name,
        kind: grp.kind,
        value,
        children,
      };
    })
    .filter((g) => g.value > 0);

  const totalPositiveAssets = tree.reduce((s, g) => s + g.value, 0);

  return {
    totalPositiveAssets,
    tree,
  };
}

/**
 * 11. 多标签聚合与单笔大额排行
 */
export function getTagsAndTopTransactions(
  dbCtx: DbContext,
  options: {
    startDate: string;
    endDate: string;
    accountId?: string;
    topN: number;
  },
) {
  const expenseRows = dbCtx.db
    .select()
    .from(transactions)
    .where(
      buildTxFilter(
        { startDate: options.startDate, endDate: options.endDate, accountId: options.accountId },
        [eq(transactions.type, 'expense')],
      ),
    )
    .orderBy(desc(transactions.amount), desc(transactions.occurredAt))
    .all();

  const allCats = dbCtx.db.select().from(categories).all();
  const catMap = new Map(allCats.map((c) => [c.id, c]));
  const allAccs = dbCtx.db.select().from(accounts).all();
  const accMap = new Map(allAccs.map((a) => [a.id, a]));

  const topRows = expenseRows.slice(0, options.topN);
  const topIds = topRows.map((r) => r.id);
  const topTagMap = new Map<string, string[]>();
  if (topIds.length > 0) {
    const topTagLinks = dbCtx.db
      .select()
      .from(transactionTags)
      .where(and(inArray(transactionTags.transactionId, topIds), isNull(transactionTags.detachedAt)))
      .all();
    for (const l of topTagLinks) {
      const arr = topTagMap.get(l.transactionId) ?? [];
      arr.push(l.tagId);
      topTagMap.set(l.transactionId, arr);
    }
  }

  const topTransactions = topRows.map((r) => {
    const cat = r.categoryId ? catMap.get(r.categoryId) : undefined;
    return {
      id: r.id,
      type: r.type,
      amount: r.amount,
      feeAmount: r.feeAmount,
      accountId: r.accountId,
      targetAccountId: r.targetAccountId,
      categoryId: r.categoryId,
      bizDate: r.bizDate,
      note: r.note,
      tagIds: topTagMap.get(r.id) ?? [],
      accountName: accMap.get(r.accountId)?.name ?? '未知账户',
      categoryName: cat?.name ?? '未分类',
      categoryColor: cat?.color ?? '#64748B',
    };
  });

  // 标签聚合
  const txIds = expenseRows.map((r) => r.id);
  const tagAggList: Array<{
    tagId: string;
    name: string;
    color: string;
    totalAmount: number;
    count: number;
    avgAmount: number;
  }> = [];

  if (txIds.length > 0) {
    const links = dbCtx.db
      .select()
      .from(transactionTags)
      .where(and(inArray(transactionTags.transactionId, txIds), isNull(transactionTags.detachedAt)))
      .all();

    const allTags = dbCtx.db.select().from(tags).where(isNull(tags.deletedAt)).all();
    const tagInfoMap = new Map(allTags.map((t) => [t.id, t]));
    const txAmountMap = new Map(expenseRows.map((r) => [r.id, r.amount]));

    const agg = new Map<string, { totalAmount: number; count: number }>();
    for (const link of links) {
      const amt = txAmountMap.get(link.transactionId) ?? 0;
      const cur = agg.get(link.tagId) ?? { totalAmount: 0, count: 0 };
      cur.totalAmount += amt;
      cur.count += 1;
      agg.set(link.tagId, cur);
    }

    for (const [tagId, stat] of agg.entries()) {
      const info = tagInfoMap.get(tagId);
      if (!info) continue;
      tagAggList.push({
        tagId,
        name: info.name,
        color: info.color,
        totalAmount: stat.totalAmount,
        count: stat.count,
        avgAmount: Math.round(stat.totalAmount / stat.count),
      });
    }
    tagAggList.sort((a, b) => b.totalAmount - a.totalAmount);
  }

  return {
    startDate: options.startDate,
    endDate: options.endDate,
    tagStats: tagAggList,
    topTransactions,
  };
}
