import { describe, expect, test } from 'bun:test';
import {
  isReleaseVersion,
  normalizeReleaseChannel,
  parseReleaseTag,
  resolveAppReleaseInfo,
} from '../apps/web/app/utils/appRelease.ts';

describe('appRelease metadata helpers', () => {
  test('normalizes release channel aliases', () => {
    expect(normalizeReleaseChannel('stable')).toBe('stable');
    expect(normalizeReleaseChannel('RELEASE')).toBe('stable');
    expect(normalizeReleaseChannel('dev')).toBe('dev');
    expect(normalizeReleaseChannel('Development')).toBe('dev');
    expect(normalizeReleaseChannel('beta')).toBeNull();
    expect(normalizeReleaseChannel('')).toBeNull();
  });

  test('detects release versions and excludes dev prereleases', () => {
    expect(isReleaseVersion('0.4.0')).toBe(true);
    expect(isReleaseVersion('v0.4.0')).toBe(true);
    expect(isReleaseVersion('0.4.0-rc.1')).toBe(true);
    expect(isReleaseVersion('0.4.0-beta.2+abc1234')).toBe(true);
    expect(isReleaseVersion('0.4.0-dev')).toBe(false);
    expect(isReleaseVersion('0.4.0-dev.1+abc1234')).toBe(false);
    expect(isReleaseVersion('not-a-semver')).toBe(false);
  });

  test('parses semver release tags strictly', () => {
    expect(parseReleaseTag('v0.4.0')).toBe('0.4.0');
    expect(parseReleaseTag('v0.4.0-rc.1')).toBe('0.4.0-rc.1');
    expect(parseReleaseTag('v0.4.0-dev.1')).toBe('');
    expect(parseReleaseTag('0.4.0')).toBe('');
    expect(parseReleaseTag('v0.4')).toBe('');
  });

  test('resolves explicit stable release args injected by Docker publish', () => {
    expect(
      resolveAppReleaseInfo({
        packageVersion: '0.4.0',
        explicitVersion: '0.4.0',
        explicitChannel: 'stable',
        commitSha: '06c5de8abcdef',
      }),
    ).toEqual({
      appVersion: '0.4.0',
      releaseChannel: 'stable',
    });
  });

  test('treats non-dev prerelease tag as stable and dev prerelease tag as dev', () => {
    expect(
      resolveAppReleaseInfo({
        packageVersion: '0.4.0',
        exactTag: 'v0.4.0-rc.1',
        gitDirty: false,
        commitSha: '06c5de8',
      }),
    ).toEqual({
      appVersion: '0.4.0-rc.1',
      releaseChannel: 'stable',
    });

    expect(
      resolveAppReleaseInfo({
        packageVersion: '0.4.0',
        explicitVersion: '0.4.0-dev.1',
        commitSha: '06c5de8',
      }),
    ).toEqual({
      appVersion: '0.4.0-dev.1',
      releaseChannel: 'dev',
    });
  });

  test('resolves main branch dev build metadata with commit sha', () => {
    expect(
      resolveAppReleaseInfo({
        packageVersion: '0.4.0',
        explicitVersion: '',
        explicitChannel: 'dev',
        commitSha: '06c5de8abcdef',
      }),
    ).toEqual({
      appVersion: '0.4.0-dev+06c5de8',
      releaseChannel: 'dev',
    });
  });

  test('uses clean exact release tag and falls back to dev when working tree is dirty', () => {
    expect(
      resolveAppReleaseInfo({
        packageVersion: '0.4.0',
        exactTag: 'v0.4.0',
        gitDirty: false,
        commitSha: '06c5de8',
      }),
    ).toEqual({
      appVersion: '0.4.0',
      releaseChannel: 'stable',
    });

    expect(
      resolveAppReleaseInfo({
        packageVersion: '0.4.0',
        exactTag: 'v0.4.0',
        gitDirty: true,
        commitSha: '06c5de8',
      }),
    ).toEqual({
      appVersion: '0.4.0-dev+06c5de8',
      releaseChannel: 'dev',
    });
  });
});
