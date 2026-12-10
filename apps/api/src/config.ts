import { DEFAULT_TIMEZONE } from '@zest/shared';
import path from 'node:path';

export interface AppConfig {
  port: number;
  host: string;
  dbPath: string;
  staticDir: string;
  publicOrigins: Set<string>;
  trustProxy: boolean;
  cookieSecure: boolean;
  cookieName: string;
  defaultTimezone: string;
  isProduction: boolean;
  logLevel: string;
  sessionTtlMs: number;
  sessionSlideIntervalMs: number;
}

function parseOrigins(raw: string | undefined, fallbackPort: number): Set<string> {
  const origins = new Set<string>();
  const source = raw?.trim();
  if (source) {
    for (const part of source.split(',')) {
      const cleaned = part.trim().replace(/\/+$/, '');
      if (cleaned) origins.add(cleaned);
    }
  }
  if (origins.size === 0) {
    origins.add(`http://localhost:${fallbackPort}`);
    origins.add(`http://127.0.0.1:${fallbackPort}`);
  }
  return origins;
}

export function loadConfig(overrides: Partial<Record<string, string | undefined>> = {}): AppConfig {
  const env = { ...process.env, ...overrides };
  const isProduction = env.NODE_ENV === 'production';
  const port = Number(env.ZEST_PORT || 3000);
  const host = env.ZEST_HOST || '0.0.0.0';
  const dbPath = env.ZEST_DB_PATH || path.resolve(process.cwd(), 'data', 'zest.sqlite3');
  const staticDir =
    env.ZEST_STATIC_DIR || path.resolve(process.cwd(), 'apps', 'web', '.output', 'public');
  const publicOrigins = parseOrigins(env.ZEST_PUBLIC_ORIGIN, port);
  const trustProxy = env.ZEST_TRUST_PROXY === 'true';

  let cookieSecure = false;
  if (env.ZEST_COOKIE_SECURE !== undefined) {
    cookieSecure = env.ZEST_COOKIE_SECURE === 'true';
  } else {
    cookieSecure = Array.from(publicOrigins).some((o) => o.startsWith('https://'));
  }

  const cookieName = cookieSecure ? '__Host-zest_session' : 'zest_session';

  return {
    port,
    host,
    dbPath,
    staticDir,
    publicOrigins,
    trustProxy,
    cookieSecure,
    cookieName,
    defaultTimezone: env.ZEST_TIMEZONE || DEFAULT_TIMEZONE,
    isProduction,
    logLevel: env.ZEST_LOG_LEVEL || 'info',
    sessionTtlMs: 30 * 24 * 60 * 60 * 1000,
    sessionSlideIntervalMs: 24 * 60 * 60 * 1000,
  };
}
