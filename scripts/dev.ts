import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';

const MIN_PORT = 50000;
const MAX_PORT = 60000;

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.once('error', () => resolve(false));
    server.listen(port, '127.0.0.1', () => {
      server.close(() => resolve(true));
    });
  });
}

async function pickRandomFreePort(exclude: Set<number> = new Set()): Promise<number> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const port = MIN_PORT + Math.floor(Math.random() * (MAX_PORT - MIN_PORT + 1));
    if (exclude.has(port)) continue;
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`未能从 ${MIN_PORT}~${MAX_PORT} 找到可用端口`);
}

function resolveNode22Bin(): string {
  const candidates = [
    process.env.ZEST_NODE_BIN,
    '/Users/louisliu/.nvm/versions/node/v22.23.1/bin/node',
    'node',
  ].filter(Boolean) as string[];
  for (const bin of candidates) {
    if (bin === 'node' || fs.existsSync(bin)) {
      return bin;
    }
  }
  return 'node';
}

async function main() {
  const rootDir = path.resolve(import.meta.dir, '..');
  const apiPort = process.env.ZEST_API_PORT
    ? Number(process.env.ZEST_API_PORT)
    : await pickRandomFreePort();
  const webPort = process.env.ZEST_WEB_PORT
    ? Number(process.env.ZEST_WEB_PORT)
    : await pickRandomFreePort(new Set([apiPort]));
  const dbPath = process.env.ZEST_DB_PATH || path.join(rootDir, 'data', 'zest.sqlite3');

  const webOrigin = `http://localhost:${webPort}`;
  const webLoopbackOrigin = `http://127.0.0.1:${webPort}`;
  const apiTarget = `http://127.0.0.1:${apiPort}`;

  console.log('====================================================');
  console.log(' Zest 轻柚 热重载开发服务启动');
  console.log(`  - Web (Nuxt 4 HMR) : ${webOrigin}`);
  console.log(`  - API (Bun --watch): ${apiTarget}`);
  console.log(`  - SQLite DB        : ${dbPath}`);
  console.log('====================================================');

  const apiProc = Bun.spawn(['bun', '--watch', 'src/index.ts'], {
    cwd: path.join(rootDir, 'apps', 'api'),
    env: {
      ...process.env,
      NODE_ENV: 'development',
      ZEST_PORT: String(apiPort),
      ZEST_HOST: '127.0.0.1',
      ZEST_DB_PATH: dbPath,
      ZEST_COOKIE_SECURE: 'false',
      ZEST_PUBLIC_ORIGIN: `${webOrigin},${webLoopbackOrigin},${apiTarget}`,
    },
    stdout: 'inherit',
    stderr: 'inherit',
  });

  // 使用 Node 22 运行 Nuxt dev，避免 Bun 下 Vite/Workbox 边缘兼容性问题
  const nodeBin = resolveNode22Bin();
  const nuxtBin = path.join(rootDir, 'apps', 'web', 'node_modules', '.bin', 'nuxt');
  const webProc = Bun.spawn([nodeBin, nuxtBin, 'dev', '--port', String(webPort), '--host', '127.0.0.1'], {
    cwd: path.join(rootDir, 'apps', 'web'),
    env: {
      ...process.env,
      PATH: `${path.dirname(nodeBin)}:${process.env.PATH || ''}`,
      ZEST_API_TARGET: apiTarget,
      NUXT_TELEMETRY_DISABLED: '1',
    },
    stdout: 'inherit',
    stderr: 'inherit',
  });

  fs.mkdirSync(path.join(rootDir, 'data'), { recursive: true });
  const portInfoPath = path.join(rootDir, 'data', '.dev-ports.json');
  await Bun.write(
    portInfoPath,
    JSON.stringify(
      {
        webPort,
        apiPort,
        webUrl: webOrigin,
        apiUrl: apiTarget,
        startedAt: new Date().toISOString(),
      },
      null,
      2,
    ),
  );

  let exiting = false;
  const shutdown = (signal: string) => {
    if (exiting) return;
    exiting = true;
    console.log(`\n[dev] received ${signal}, stopping processes...`);
    try {
      apiProc.kill();
    } catch {}
    try {
      webProc.kill();
    } catch {}
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  await Promise.race([apiProc.exited, webProc.exited]);
  shutdown('CHILD_EXIT');
}

main().catch((err) => {
  console.error('[dev] fatal:', err);
  process.exit(1);
});
