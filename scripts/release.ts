import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export const WORKSPACE_PACKAGE_PATHS = [
  'package.json',
  'packages/shared/package.json',
  'apps/api/package.json',
  'apps/web/package.json',
] as const;

export const SELF_HOSTING_DOC_PATH = 'docs/self-hosting.md';
export const CHANGELOG_PATH = 'CHANGELOG.md';

const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const SELF_HOSTING_TAG_RE = /（如 `:\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?`）/;

export function normalizeVersionInput(raw: string): string {
  return raw.trim().replace(/^v/i, '');
}

export function isValidSemver(raw: string): boolean {
  return SEMVER_RE.test(normalizeVersionInput(raw));
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function extractChangelogSection(changelogContent: string, rawVersion: string): string | null {
  const version = normalizeVersionInput(rawVersion);
  const headingRe = new RegExp(`^## \\[${escapeRegExp(version)}\\](?:\\s+-\\s+.*)?$`, 'm');
  const match = headingRe.exec(changelogContent);
  if (!match || match.index === undefined) {
    return null;
  }

  const afterHeadingStart = match.index + match[0].length;
  const rest = changelogContent.slice(afterHeadingStart);
  const nextHeadingMatch = /^## \[/m.exec(rest);
  const rawBody = nextHeadingMatch ? rest.slice(0, nextHeadingMatch.index) : rest;
  return rawBody.trim();
}

export function prepareChangelogForRelease(
  changelogContent: string,
  rawVersion: string,
  releaseDate: string,
): { content: string; changed: boolean } {
  const version = normalizeVersionInput(rawVersion);
  if (extractChangelogSection(changelogContent, version) !== null) {
    return { content: changelogContent, changed: false };
  }

  const unreleasedRe = /^## \[Unreleased\]\s*$/m;
  const match = unreleasedRe.exec(changelogContent);
  if (!match || match.index === undefined) {
    const inserted = `## [Unreleased]\n\n## [${version}] - ${releaseDate}\n\n### Changed\n- 待补充本次发布变更。\n\n`;
    return { content: `${inserted}${changelogContent.trimStart()}`, changed: true };
  }

  const headingEnd = match.index + match[0].length;
  const afterUnreleased = changelogContent.slice(headingEnd);
  const nextHeading = /^## \[/m.exec(afterUnreleased);
  const unreleasedBody = (nextHeading ? afterUnreleased.slice(0, nextHeading.index) : afterUnreleased).trim();
  const remainder = nextHeading ? afterUnreleased.slice(nextHeading.index) : '';

  const sectionBody =
    unreleasedBody.length > 0 ? unreleasedBody : '### Changed\n- 待补充本次发布变更。';

  const prefix = changelogContent.slice(0, match.index);
  const nextContent =
    `${prefix}## [Unreleased]\n\n## [${version}] - ${releaseDate}\n\n${sectionBody}\n\n${remainder}`.replace(
      /\n{3,}/g,
      '\n\n',
    );

  return { content: `${nextContent.trimEnd()}\n`, changed: true };
}

export interface ReleaseCheckResult {
  ok: boolean;
  version: string | null;
  errors: string[];
}

export function checkReleaseConsistency(rootDir: string): ReleaseCheckResult {
  const errors: string[] = [];
  const versions = new Map<string, string>();

  for (const relPath of WORKSPACE_PACKAGE_PATHS) {
    const absPath = path.join(rootDir, relPath);
    if (!fs.existsSync(absPath)) {
      errors.push(`缺少包清单文件: ${relPath}`);
      continue;
    }
    const pkg = JSON.parse(fs.readFileSync(absPath, 'utf8')) as { version?: string };
    const ver = String(pkg.version ?? '').trim();
    if (!isValidSemver(ver)) {
      errors.push(`${relPath} 的 version 非合法 SemVer: "${ver}"`);
      continue;
    }
    versions.set(relPath, ver);
  }

  const rootVersion = versions.get('package.json') ?? null;
  if (rootVersion) {
    for (const [relPath, ver] of versions.entries()) {
      if (ver !== rootVersion) {
        errors.push(`版本号不一致: ${relPath} 为 ${ver}，根目录 package.json 为 ${rootVersion}`);
      }
    }

    const changelogAbs = path.join(rootDir, CHANGELOG_PATH);
    if (!fs.existsSync(changelogAbs)) {
      errors.push(`缺少 ${CHANGELOG_PATH}`);
    } else {
      const changelog = fs.readFileSync(changelogAbs, 'utf8');
      const section = extractChangelogSection(changelog, rootVersion);
      if (section === null) {
        errors.push(`${CHANGELOG_PATH} 缺少当前版本章节: ## [${rootVersion}]`);
      } else if (section.length === 0) {
        errors.push(`${CHANGELOG_PATH} 中 ## [${rootVersion}] 章节内容为空`);
      }
    }

    const selfHostingAbs = path.join(rootDir, SELF_HOSTING_DOC_PATH);
    if (fs.existsSync(selfHostingAbs)) {
      const doc = fs.readFileSync(selfHostingAbs, 'utf8');
      const tagMatch = SELF_HOSTING_TAG_RE.exec(doc);
      if (tagMatch && tagMatch[0] !== `（如 \`:${rootVersion}\`）`) {
        errors.push(
          `${SELF_HOSTING_DOC_PATH} 示例镜像版本标签未同步: 检测到 ${tagMatch[0]}，预期 （如 \`:${rootVersion}\`）`,
        );
      }
    }
  }

  return {
    ok: errors.length === 0,
    version: rootVersion,
    errors,
  };
}

export interface SyncReleaseOptions {
  dryRun?: boolean;
  updateLockfile?: boolean;
  releaseDate?: string;
}

export interface SyncReleaseResult {
  version: string;
  updatedFiles: string[];
  lockfileUpdated: boolean;
}

export function syncReleaseVersion(
  rootDir: string,
  rawTargetVersion: string,
  options: SyncReleaseOptions = {},
): SyncReleaseResult {
  const version = normalizeVersionInput(rawTargetVersion);
  if (!isValidSemver(version)) {
    throw new Error(`非法 SemVer 版本号: "${rawTargetVersion}"`);
  }

  const dryRun = options.dryRun ?? false;
  const releaseDate = options.releaseDate ?? new Date().toISOString().slice(0, 10);
  const updatedFiles: string[] = [];

  for (const relPath of WORKSPACE_PACKAGE_PATHS) {
    const absPath = path.join(rootDir, relPath);
    const original = fs.readFileSync(absPath, 'utf8');
    const pkg = JSON.parse(original) as Record<string, unknown>;
    if (pkg.version !== version) {
      pkg.version = version;
      const next = `${JSON.stringify(pkg, null, 2)}\n`;
      if (!dryRun) {
        fs.writeFileSync(absPath, next, 'utf8');
      }
      updatedFiles.push(relPath);
    }
  }

  const selfHostingAbs = path.join(rootDir, SELF_HOSTING_DOC_PATH);
  if (fs.existsSync(selfHostingAbs)) {
    const original = fs.readFileSync(selfHostingAbs, 'utf8');
    const next = original.replace(SELF_HOSTING_TAG_RE, `（如 \`:${version}\`）`);
    if (next !== original) {
      if (!dryRun) {
        fs.writeFileSync(selfHostingAbs, next, 'utf8');
      }
      updatedFiles.push(SELF_HOSTING_DOC_PATH);
    }
  }

  const changelogAbs = path.join(rootDir, CHANGELOG_PATH);
  if (fs.existsSync(changelogAbs)) {
    const original = fs.readFileSync(changelogAbs, 'utf8');
    const prepared = prepareChangelogForRelease(original, version, releaseDate);
    if (prepared.changed) {
      if (!dryRun) {
        fs.writeFileSync(changelogAbs, prepared.content, 'utf8');
      }
      updatedFiles.push(CHANGELOG_PATH);
    }
  }

  let lockfileUpdated = false;
  if (!dryRun && (options.updateLockfile ?? true)) {
    execFileSync('bun', ['install', '--lockfile-only'], {
      cwd: rootDir,
      stdio: 'inherit',
    });
    lockfileUpdated = true;
    updatedFiles.push('bun.lock');
  }

  return {
    version,
    updatedFiles,
    lockfileUpdated,
  };
}

function printUsage(): void {
  console.error(
    [
      '用法:',
      '  bun run scripts/release.ts --check',
      '  bun run scripts/release.ts --extract-changelog <version>',
      '  bun run scripts/release.ts <version> [--dry-run] [--no-lockfile] [--date YYYY-MM-DD]',
    ].join('\n'),
  );
}

function getFlagValue(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx !== -1 && args[idx + 1]) {
    return args[idx + 1];
  }
  const prefix = `${flag}=`;
  const hit = args.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : undefined;
}

if (import.meta.main) {
  const rootDir = path.resolve(import.meta.dir, '..');
  const args = process.argv.slice(2);

  if (args.includes('--help') || args.includes('-h') || args.length === 0) {
    printUsage();
    process.exit(args.length === 0 ? 1 : 0);
  }

  if (args.includes('--check')) {
    const result = checkReleaseConsistency(rootDir);
    if (!result.ok) {
      console.error('[release] 版本一致性检查失败:');
      for (const err of result.errors) {
        console.error(`  - ${err}`);
      }
      process.exit(1);
    }
    console.log(`[release] 版本一致性检查通过: v${result.version}`);
    process.exit(0);
  }

  const extractVersion = getFlagValue(args, '--extract-changelog');
  if (extractVersion !== undefined) {
    const changelogAbs = path.join(rootDir, CHANGELOG_PATH);
    if (!fs.existsSync(changelogAbs)) {
      console.error(`[release] 未找到 ${CHANGELOG_PATH}`);
      process.exit(1);
    }
    const content = fs.readFileSync(changelogAbs, 'utf8');
    const section = extractChangelogSection(content, extractVersion);
    if (!section) {
      console.error(`[release] 在 ${CHANGELOG_PATH} 中未找到版本 [${normalizeVersionInput(extractVersion)}] 的有效内容`);
      process.exit(1);
    }
    process.stdout.write(`${section}\n`);
    process.exit(0);
  }

  const targetVersion = args.find((a) => !a.startsWith('-'));
  if (!targetVersion) {
    printUsage();
    process.exit(1);
  }

  const dryRun = args.includes('--dry-run');
  const updateLockfile = !args.includes('--no-lockfile');
  const releaseDate = getFlagValue(args, '--date');

  const res = syncReleaseVersion(rootDir, targetVersion, {
    dryRun,
    updateLockfile,
    releaseDate,
  });

  console.log(
    `[release] ${dryRun ? '(dry-run) ' : ''}已同步目标版本至 v${res.version}，涉及文件: ${
      res.updatedFiles.length > 0 ? res.updatedFiles.join(', ') : '(无变更)'
    }`,
  );
  console.log('[release] 后续推荐执行:');
  console.log('  1. 核对并完善 CHANGELOG.md 中新版本条目');
  console.log('  2. bun run release:check && bun run typecheck && bun run test');
  console.log(`  3. git commit -m "chore(release): 升级版本至 v${res.version} 并同步锁文件、CHANGELOG 与文档"`);
  console.log(`  4. git tag -a v${res.version} -m "v${res.version}"`);
}
