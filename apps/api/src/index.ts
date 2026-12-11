import { loadConfig } from './config.js';
import { createDb } from './db/client.js';
import { runMigrations } from './db/migrate.js';
import { seedDefaultCatalog } from './db/seed.js';
import { createApp } from './app.js';
import { startRecurringScheduler } from './scheduler/recurring.scheduler.js';
import type { SchedulerStatus } from './types.js';

const config = loadConfig();
const dbCtx = createDb(config.dbPath);
runMigrations(dbCtx);
seedDefaultCatalog(dbCtx, { includeStarterAccounts: false });

const schedulerStatus: SchedulerStatus = {
  startedAt: Date.now(),
  lastRunAt: null,
  lastBizDate: null,
  isAlive: true,
};

const app = createApp({ config, dbCtx, schedulerStatus });
const scheduler = startRecurringScheduler(dbCtx, config, schedulerStatus);

const server = Bun.serve({
  port: config.port,
  hostname: config.host,
  fetch(req, srv) {
    const remoteAddress = srv.requestIP(req)?.address;
    return app.fetch(req, { remoteAddress });
  },
});

console.log(
  `[zest-api] listening on http://${config.host}:${server.port} (db=${config.dbPath})`,
);

function shutdown(signal: string) {
  console.log(`[zest-api] received ${signal}, shutting down...`);
  scheduler.stop();
  server.stop();
  dbCtx.close();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
