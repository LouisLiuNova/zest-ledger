import { afterEach, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  checkReleaseConsistency,
  extractChangelogSection,
  isValidSemver,
  prepareChangelogForRelease,
  syncReleaseVersion,
} from '../scripts/release.ts';

const tmpDirs: string[] = [];

function createMockWorkspace(version = '0.4.0'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zest-release-test-'));
  tmpDirs.push(dir);

  const files: Record<string, string> = {
    'package.json': JSON.stringify({ name: 'zest-ledger', version, private: true }, null, 2) + '\n',
    'packages/shared/package.json':
      JSON.stringify({ name: '@zest/shared', version, private: true }, null, 2) + '\n',
    'apps/api/package.json':
      JSON.stringify({ name: '@zest/api', version, private: true }, null, 2) + '\n',
    'apps/web/package.json':
      JSON.stringify({ name: '@zest/web', version, private: true }, null, 2) + '\n',
    'docs/self-hosting.md':
      `拉取镜像标签（如 \`:${version}\`）后启动。\n`,
    'CHANGELOG.md': [
      '# 更新日志',
      '',
      '## [Unreleased]',
      '',
      '### Fixed',
      '- 修复测试问题。',
      '',
      `## [${version}] - 2026-12-22`,
      '',
      '### Added',
      '- 历史特性。',
      '',
    ].join('\n'),
  };

  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content, 'utf8');
  }
  return dir;
}

afterEach(() => {
  while (tmpDirs.length > 0) {
    const dir = tmpDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('release script helpers', () => {
  test('validates semver strings strictly', () => {
    expect(isValidSemver('0.4.1')).toBe(true);
    expect(isValidSemver('v1.0.0-rc.1')).toBe(true);
    expect(isValidSemver('0.4')).toBe(false);
    expect(isValidSemver('invalid')).toBe(false);
  });

  test('extracts exact changelog section body by version', () => {
    const md = [
      '# Changelog',
      '',
      '## [Unreleased]',
      '',
      '## [0.4.1] - 2026-12-22',
      '',
      '### Fixed',
      '- 隔离 Docker 稳定与开发标签。',
      '',
      '## [0.4.0] - 2026-12-22',
      '',
      '### Added',
      '- 默认两级分类体系。',
    ].join('\n');

    expect(extractChangelogSection(md, 'v0.4.1')).toBe('### Fixed\n- 隔离 Docker 稳定与开发标签。');
    expect(extractChangelogSection(md, '0.4.0')).toBe('### Added\n- 默认两级分类体系。');
    expect(extractChangelogSection(md, '0.9.9')).toBeNull();
  });

  test('promotes Unreleased items into target release section without losing history', () => {
    const md = '# Changelog\n\n## [Unreleased]\n\n### Added\n- 新功能。\n\n## [0.4.0] - 2026-12-22\n\n### Added\n- 旧功能。\n';
    const result = prepareChangelogForRelease(md, '0.4.1', '2026-12-23');
    expect(result.changed).toBe(true);
    expect(extractChangelogSection(result.content, '0.4.1')).toBe('### Added\n- 新功能。');
    expect(extractChangelogSection(result.content, '0.4.0')).toBe('### Added\n- 旧功能。');

    // 重复执行保持幂等
    const second = prepareChangelogForRelease(result.content, '0.4.1', '2026-12-23');
    expect(second.changed).toBe(false);
  });

  test('detects workspace version and changelog consistency issues', () => {
    const dir = createMockWorkspace('0.4.0');
    expect(checkReleaseConsistency(dir)).toEqual({
      ok: true,
      version: '0.4.0',
      errors: [],
    });

    // 破坏其中一个子包版本
    fs.writeFileSync(
      path.join(dir, 'apps/api/package.json'),
      JSON.stringify({ name: '@zest/api', version: '0.3.9', private: true }, null, 2) + '\n',
      'utf8',
    );
    const mismatch = checkReleaseConsistency(dir);
    expect(mismatch.ok).toBe(false);
    expect(mismatch.errors.some((e) => e.includes('apps/api/package.json'))).toBe(true);
  });

  test('syncs version across workspace packages, docs and changelog cleanly', () => {
    const dir = createMockWorkspace('0.4.0');

    const dry = syncReleaseVersion(dir, '0.4.1', {
      dryRun: true,
      updateLockfile: false,
      releaseDate: '2026-12-22',
    });
    expect(dry.updatedFiles.length).toBeGreaterThan(0);
    // dry-run 不写入磁盘
    expect(checkReleaseConsistency(dir).version).toBe('0.4.0');

    const applied = syncReleaseVersion(dir, 'v0.4.1', {
      dryRun: false,
      updateLockfile: false,
      releaseDate: '2026-12-22',
    });
    expect(applied.version).toBe('0.4.1');
    expect(applied.updatedFiles).toContain('package.json');
    expect(applied.updatedFiles).toContain('apps/api/package.json');
    expect(applied.updatedFiles).toContain('docs/self-hosting.md');
    expect(applied.updatedFiles).toContain('CHANGELOG.md');

    const check = checkReleaseConsistency(dir);
    expect(check).toEqual({
      ok: true,
      version: '0.4.1',
      errors: [],
    });
  });
});
