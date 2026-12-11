import { DEFAULT_TIMEZONE, type RecurringFrequency } from '../constants/index.js';

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getFormatter(timezone: string): Intl.DateTimeFormat {
  let fmt = formatterCache.get(timezone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    formatterCache.set(timezone, fmt);
  }
  return fmt;
}

/**
 * 将 UTC 毫秒时间戳转换为配置时区下的业务日 YYYY-MM-DD（默认 Asia/Shanghai）
 */
export function toBizDate(timestampMs: number, timezone: string = DEFAULT_TIMEZONE): string {
  const parts = getFormatter(timezone).formatToParts(new Date(timestampMs));
  const map: Record<string, string> = {};
  for (const p of parts) {
    map[p.type] = p.value;
  }
  return `${map.year}-${map.month}-${map.day}`;
}

export function getTodayBizDate(timezone: string = DEFAULT_TIMEZONE, nowMs: number = Date.now()): string {
  return toBizDate(nowMs, timezone);
}

export function getCurrentYearMonth(timezone: string = DEFAULT_TIMEZONE, nowMs: number = Date.now()): string {
  return toBizDate(nowMs, timezone).slice(0, 7);
}

/**
 * 解析 YYYY-MM-DD 为公历年月日
 */
export function parseBizDate(bizDate: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(bizDate);
  if (!match) {
    throw new Error(`无效业务日期: ${bizDate}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() + 1 !== month ||
    probe.getUTCDate() !== day
  ) {
    throw new Error(`不存在的日期: ${bizDate}`);
  }
  return { year, month, day };
}

export function formatBizDateParts(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function getMonthBounds(yearMonth: string): {
  year: number;
  month: number;
  daysInMonth: number;
  startDate: string;
  endDate: string;
} {
  const match = /^(\d{4})-(\d{2})$/.exec(yearMonth);
  if (!match) {
    throw new Error(`无效月份格式: ${yearMonth}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    throw new Error(`无效月份: ${yearMonth}`);
  }
  const daysInMonth = getDaysInMonth(year, month);
  return {
    year,
    month,
    daysInMonth,
    startDate: formatBizDateParts(year, month, 1),
    endDate: formatBizDateParts(year, month, daysInMonth),
  };
}

export function addDaysToBizDate(bizDate: string, days: number): string {
  const { year, month, day } = parseBizDate(bizDate);
  const dt = new Date(Date.UTC(year, month - 1, day + days));
  return formatBizDateParts(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * 列出从 endMonth 往前（含 endMonth）共 count 个月的 YYYY-MM 数组（按时间升序）
 */
export function listMonthsBack(endMonth: string, count: number): string[] {
  const { year, month } = getMonthBounds(endMonth);
  const result: string[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const dt = new Date(Date.UTC(year, month - 1 - i, 1));
    const y = dt.getUTCFullYear();
    const m = dt.getUTCMonth() + 1;
    result.push(`${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}`);
  }
  return result;
}

export function addMonthsToYearMonth(yearMonth: string, delta: number): string {
  const { year, month } = getMonthBounds(yearMonth);
  const dt = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${String(dt.getUTCFullYear()).padStart(4, '0')}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

/**
 * 周期规则日期递推（含月末 28/29/30/31 钳位）
 */
export function advanceRecurringDate(
  currentDate: string,
  options: {
    frequency: RecurringFrequency;
    interval?: number;
    dayOfMonth?: number | null;
    monthOfYear?: number | null;
  },
): string {
  const interval = Math.max(1, options.interval ?? 1);
  const { year, month, day } = parseBizDate(currentDate);

  switch (options.frequency) {
    case 'daily':
      return addDaysToBizDate(currentDate, interval);
    case 'weekly':
      return addDaysToBizDate(currentDate, 7 * interval);
    case 'monthly': {
      const targetDay = options.dayOfMonth ?? day;
      const totalMonths = year * 12 + (month - 1) + interval;
      const nextYear = Math.floor(totalMonths / 12);
      const nextMonth = (totalMonths % 12) + 1;
      const maxDay = getDaysInMonth(nextYear, nextMonth);
      return formatBizDateParts(nextYear, nextMonth, Math.min(targetDay, maxDay));
    }
    case 'yearly': {
      const nextYear = year + interval;
      const nextMonth = options.monthOfYear ?? month;
      const targetDay = options.dayOfMonth ?? day;
      const maxDay = getDaysInMonth(nextYear, nextMonth);
      return formatBizDateParts(nextYear, nextMonth, Math.min(targetDay, maxDay));
    }
  }
}

/**
 * 将 YYYY-MM-DD（默认取配置时区下当前时分秒或中午 12:00:00）转化为 UTC 毫秒时间戳
 */
export function bizDateToUtcMs(
  bizDate: string,
  options: { hour?: number; minute?: number; second?: number; offsetMinutes?: number } = {},
): number {
  const { year, month, day } = parseBizDate(bizDate);
  const { hour = 12, minute = 0, second = 0, offsetMinutes = 480 } = options;
  return Date.UTC(year, month - 1, day, hour, minute, second) - offsetMinutes * 60_000;
}

export function getWeekdayFromBizDate(bizDate: string): number {
  const { year, month, day } = parseBizDate(bizDate);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 0=周日 .. 6=周六
}

/**
 * 获取 bizDate 所在自然周的周一到周日范围
 */
export function getWeekBounds(bizDate: string): { startDate: string; endDate: string } {
  const weekday = getWeekdayFromBizDate(bizDate); // 0=周日, 1=周一 .. 6=周六
  const offsetToMonday = weekday === 0 ? -6 : 1 - weekday;
  const startDate = addDaysToBizDate(bizDate, offsetToMonday);
  const endDate = addDaysToBizDate(startDate, 6);
  return { startDate, endDate };
}

/**
 * 获取自然年的起止日期
 */
export function getYearBounds(year: number): { year: number; startDate: string; endDate: string } {
  return {
    year,
    startDate: `${String(year).padStart(4, '0')}-01-01`,
    endDate: `${String(year).padStart(4, '0')}-12-31`,
  };
}
