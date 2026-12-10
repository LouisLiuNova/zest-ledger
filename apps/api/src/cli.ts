import { loadConfig } from './config.js';
import { createDb } from './db/client.js';
import { runMigrations } from './db/migrate.js';
import {
  initAdminAccount,
  resetAdminPasswordCli,
  revokeAllSessions,
} from './services/auth.service.js';
import { createHotBackup } from './services/backup.service.js';
import { verifyLedgerBalanceConservation } from './services/verify.service.js';

function getFlagValue(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx !== -1 && args[idx + 1]) {
    return args[idx + 1];
  }
  const eq = args.find((a) => a.startsWith(`${flag}=`));
  return eq ? eq.slice(flag.length + 1) : undefined;
}

async function main() {
  const [, , cmd, ...rest] = process.argv;
  const config = loadConfig();
  const dbCtx = createDb(config.dbPath);
  runMigrations(dbCtx);

  try {
    switch (cmd) {
      case 'init-admin': {
        const password = getFlagValue(rest, '--password');
        const noStarter = rest.includes('--no-starter-accounts');
        const result = await initAdminAccount(dbCtx, {
          password,
          includeStarterAccounts: !noStarter,
          timezone: config.defaultTimezone,
        });
        if (!result.created) {
          console.log('[cli] admin 账号已存在，未重复初始化（如需改密请使用 reset-password）。');
        } else {
          console.log('====================================================');
          console.log(' Zest 轻柚管理员初始化成功');
          console.log(` 用户名 : ${result.username}`);
          console.log(` 密  码 : ${result.password}`);
          console.log(' 请妥善保管密码，登录后可在「设置」中修改。');
          console.log('====================================================');
        }
        break;
      }

      case 'reset-password': {
        const password = getFlagValue(rest, '--password');
        const res = await resetAdminPasswordCli(dbCtx, password);
        console.log('====================================================');
        console.log(' 管理员密码已重置，并已强制吊销全部在线会话');
        console.log(` 新密码 : ${res.password}`);
        console.log(` 已吊销会话数 : ${res.revokedSessions}`);
        console.log('====================================================');
        break;
      }

      case 'revoke-sessions': {
        const count = revokeAllSessions(dbCtx);
        console.log(`[cli] 已吊销全部在线会话（共 ${count} 个）。`);
        break;
      }

      case 'backup': {
        const target = rest[0] || `./data/backup-zest-${Date.now()}.sqlite3`;
        const res = createHotBackup(dbCtx, target);
        console.log(`[cli] 在线热备份完成: ${res.targetPath} (${res.sizeBytes} bytes)`);
        break;
      }

      case 'verify-ledger': {
        const res = verifyLedgerBalanceConservation(dbCtx);
        if (!res.ok) {
          console.error('[cli] 余额守恒核对失败！发现不一致账户：');
          console.error(JSON.stringify(res.mismatches, null, 2));
          process.exitCode = 1;
        } else {
          console.log(
            `[cli] 余额守恒核对通过：共核验 ${res.checkedAccounts} 个账户、${res.checkedTransactions} 笔流水，差异为 0。`,
          );
        }
        break;
      }

      default: {
        console.error(
          '用法: bun run cli <init-admin|reset-password|revoke-sessions|backup|verify-ledger>',
        );
        process.exitCode = 1;
      }
    }
  } finally {
    dbCtx.close();
  }
}

main().catch((err) => {
  console.error('[cli] 执行失败:', err instanceof Error ? err.message : err);
  process.exit(1);
});
