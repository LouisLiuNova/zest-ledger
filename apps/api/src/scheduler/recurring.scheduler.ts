import { getTodayBizDate } from '@zest/shared';
import type { AppConfig } from '../config.js';
import type { DbContext } from '../db/client.js';
import { processDueRecurringRules } from '../services/recurring.service.js';
import type { SchedulerStatus } from '../types.js';

export function startRecurringScheduler(
  dbCtx: DbContext,
  config: AppConfig,
  status: SchedulerStatus,
): { stop: () => void; runOnce: () => void } {
  const runOnce = () => {
    try {
      const todayBizDate = getTodayBizDate(config.defaultTimezone);
      processDueRecurringRules(dbCtx, {
        todayBizDate,
        timezone: config.defaultTimezone,
      });
      status.lastRunAt = Date.now();
      status.lastBizDate = todayBizDate;
      status.isAlive = true;
    } catch (err) {
      console.error('[scheduler] recurring run failed:', err);
    }
  };

  // 启动即刻补查历史遗漏的待执行周期规则
  runOnce();

  // 每 60 秒轻检一次北京时间业务日跨午夜边界
  const timer = setInterval(() => {
    const today = getTodayBizDate(config.defaultTimezone);
    if (status.lastBizDate !== today) {
      runOnce();
    } else {
      status.lastRunAt = Date.now();
    }
  }, 60_000);

  return {
    runOnce,
    stop: () => {
      clearInterval(timer);
      status.isAlive = false;
    },
  };
}
