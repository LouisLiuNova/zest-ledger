import type { Context } from 'hono';
import { getTodayBizDate } from '@zest/shared';
import type { AppConfig } from './config.js';
import type { DbContext } from './db/client.js';

export interface SchedulerStatus {
  startedAt: number;
  lastRunAt: number | null;
  lastBizDate: string | null;
  isAlive: boolean;
}

export interface AppBindings {
  Bindings: {
    remoteAddress?: string;
  };
  Variables: {
    adminId: string;
    sessionId: string;
    csrfToken: string;
    timezone: string;
  };
}

export interface AppDeps {
  config: AppConfig;
  dbCtx: DbContext;
  schedulerStatus: SchedulerStatus;
}

export function getClientIp(c: Context<AppBindings>, trustProxy: boolean): string {
  if (trustProxy) {
    const xRealIp = c.req.header('x-real-ip')?.trim();
    if (xRealIp) return xRealIp;
    const xff = c.req.header('x-forwarded-for')?.split(',')[0]?.trim();
    if (xff) return xff;
  }
  const remoteAddress = c.env?.remoteAddress?.trim();
  if (remoteAddress) {
    return remoteAddress;
  }
  return '127.0.0.1';
}

export function getCurrentBizDateForConfig(config: AppConfig): string {
  return getTodayBizDate(config.defaultTimezone);
}
