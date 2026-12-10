import fs from 'node:fs';
import path from 'node:path';
import type { DbContext } from '../db/client.js';

/**
 * 使用 SQLite VACUUM INTO 生成在线一致性热备份（不阻塞 WAL 读写）
 */
export function createHotBackup(
  dbCtx: DbContext,
  targetPath: string,
): { targetPath: string; sizeBytes: number } {
  const resolved = path.resolve(targetPath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  if (fs.existsSync(resolved)) {
    fs.unlinkSync(resolved);
  }

  // 先做轻量 WAL checkpoint，再执行 VACUUM INTO 导出独立一致副本
  dbCtx.sqlite.exec('PRAGMA wal_checkpoint(PASSIVE);');
  const escaped = resolved.replace(/'/g, "''");
  dbCtx.sqlite.exec(`VACUUM INTO '${escaped}';`);

  const stat = fs.statSync(resolved);
  return {
    targetPath: resolved,
    sizeBytes: stat.size,
  };
}
