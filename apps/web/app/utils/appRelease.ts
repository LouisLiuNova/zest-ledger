export type AppReleaseChannel = 'stable' | 'dev';

export interface AppReleaseOptions {
  packageVersion?: string;
  explicitVersion?: string;
  explicitChannel?: string;
  exactTag?: string;
  gitDirty?: boolean;
  commitSha?: string;
}

export interface AppReleaseInfo {
  appVersion: string;
  releaseChannel: AppReleaseChannel;
}

const RELEASE_SEMVER_RE = /^\d+\.\d+\.\d+(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;
const RELEASE_TAG_RE = /^v(\d+\.\d+\.\d+(?:-([0-9A-Za-z.-]+))?)$/;

function stripLeadingV(raw?: string): string {
  return String(raw || '').trim().replace(/^v/i, '');
}

function hasDevPrerelease(prerelease?: string): boolean {
  if (!prerelease) return false;
  return prerelease
    .split(/[.-]+/)
    .some((segment) => /^dev\d*$/i.test(segment));
}

export function normalizeReleaseChannel(raw?: string): AppReleaseChannel | null {
  const value = String(raw || '').trim().toLowerCase();
  if (value === 'stable' || value === 'release') return 'stable';
  if (value === 'dev' || value === 'development') return 'dev';
  return null;
}

/**
 * 判断版本号是否为已发布（Release）版本号：
 * 需符合语义化版本规范，且预发布标识符不含 dev。
 */
export function isReleaseVersion(rawVersion?: string): boolean {
  const normalized = stripLeadingV(rawVersion);
  const match = RELEASE_SEMVER_RE.exec(normalized);
  if (!match) return false;
  return !hasDevPrerelease(match[1]);
}

/**
 * 仅接受与发布流水线一致的语义化 Release Tag（vX.Y.Z 或非 dev 预发布标签）。
 */
export function parseReleaseTag(rawTag?: string): string {
  const trimmed = String(rawTag || '').trim();
  const match = RELEASE_TAG_RE.exec(trimmed);
  if (!match?.[1]) return '';
  if (hasDevPrerelease(match[2])) return '';
  return match[1];
}

export function resolveAppReleaseInfo(options: AppReleaseOptions): AppReleaseInfo {
  const baseVersion = stripLeadingV(options.packageVersion) || '0.0.0';
  const explicitVersion = stripLeadingV(options.explicitVersion);
  const explicitChannel = normalizeReleaseChannel(options.explicitChannel);
  const commitSha = String(options.commitSha || '').trim().slice(0, 7);
  const cleanReleaseTag = options.gitDirty ? '' : parseReleaseTag(options.exactTag);

  if (explicitVersion) {
    const releaseChannel = explicitChannel ?? (isReleaseVersion(explicitVersion) ? 'stable' : 'dev');
    return {
      appVersion: explicitVersion,
      releaseChannel,
    };
  }

  if (explicitChannel === 'stable') {
    return {
      appVersion: cleanReleaseTag || baseVersion,
      releaseChannel: 'stable',
    };
  }

  if (explicitChannel === 'dev') {
    return {
      appVersion: commitSha ? `${baseVersion}-dev+${commitSha}` : `${baseVersion}-dev`,
      releaseChannel: 'dev',
    };
  }

  if (cleanReleaseTag) {
    return {
      appVersion: cleanReleaseTag,
      releaseChannel: 'stable',
    };
  }

  return {
    appVersion: commitSha ? `${baseVersion}-dev+${commitSha}` : `${baseVersion}-dev`,
    releaseChannel: 'dev',
  };
}
