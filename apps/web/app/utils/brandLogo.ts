import type { ThemeStyle } from '@zest/shared';

export interface BrandLogoPaletteColors {
  style: ThemeStyle;
  primary: string;
  primaryFg: string;
  secondary: string;
  border: string;
  candyShadow?: string;
  isDark?: boolean;
  /** Bento 蒸汽波等需要混入少量副色的双色微渐变 */
  blendSecondaryRatio?: number;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function parseHexColor(hex: string): [number, number, number] | null {
  const cleaned = hex.trim().replace(/^#/, '');
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0]! + cleaned[0]!, 16);
    const g = parseInt(cleaned[1]! + cleaned[1]!, 16);
    const b = parseInt(cleaned[2]! + cleaned[2]!, 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return [r, g, b];
  }
  if (cleaned.length === 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return [r, g, b];
  }
  return null;
}

function toHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b]
    .map((v) => clampByte(v).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
}

/** 线性 sRGB 混色，用于动态生成 Favicon SVG 的柔和渐变色标 */
export function mixHexColors(baseHex: string, targetHex: string, ratio: number): string {
  const a = parseHexColor(baseHex);
  const b = parseHexColor(targetHex);
  if (!a || !b) return baseHex;
  const t = Math.max(0, Math.min(1, ratio));
  return toHex([
    a[0] * (1 - t) + b[0] * t,
    a[1] * (1 - t) + b[1] * t,
    a[2] * (1 - t) + b[2] * t,
  ]);
}

/**
 * 生成与页面 <CommonBrandLogo /> 视觉一致的 SVG 字符串（用于浏览器标签页动态 Favicon）
 * - bento:     温润果味渐变 + 柔光圆环 + 圆润 Z + 副色圆点
 * - candy:     高饱和纯色 + 粗深墨描边 + 3D 硬底影 + 撞色徽章圆点
 * - glass:     主副双色液态玻璃渐变 + 顶部柔和折射高光 + 露珠亮光点
 * - precision: 严格零渐变纯色 + 锐利小圆角 + 直角几何 Z + 副色像素方块点
 */
export function buildBrandFaviconSvg(input: BrandLogoPaletteColors): string {
  const { style, primary, primaryFg, secondary, border, candyShadow, isDark, blendSecondaryRatio } =
    input;

  if (style === 'precision') {
    const strokeBorder = mixHexColors(primary, isDark ? '#FFFFFF' : '#000000', 0.14);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">
  <rect x="10" y="10" width="108" height="108" rx="20" fill="${primary}" stroke="${strokeBorder}" stroke-width="4"/>
  <path d="M38 40H90L40 88H90" stroke="${primaryFg}" stroke-width="11" stroke-linecap="square" stroke-linejoin="miter"/>
  <rect x="82" y="34" width="12" height="12" rx="2" fill="${secondary}"/>
</svg>`;
  }

  if (style === 'candy') {
    const shadowColor = candyShadow || border || '#18181B';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">
  <rect x="12" y="18" width="104" height="102" rx="26" fill="${shadowColor}"/>
  <rect x="12" y="10" width="104" height="102" rx="26" fill="${primary}" stroke="${border}" stroke-width="7"/>
  <path d="M40 42H88L44 82H88" stroke="${primaryFg}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="88" cy="40" r="9" fill="${secondary}" stroke="${primaryFg}" stroke-width="3.5"/>
</svg>`;
  }

  if (style === 'glass') {
    const glassStart = mixHexColors(primary, '#FFFFFF', isDark ? 0.08 : 0.12);
    const glassEnd = mixHexColors(secondary, '#FFFFFF', isDark ? 0.06 : 0.1);
    const glassBorder = isDark ? 'rgba(255,255,255,0.34)' : 'rgba(255,255,255,0.62)';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">
  <defs>
    <linearGradient id="zestGlass" x1="12" y1="8" x2="116" y2="120" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${glassStart}"/>
      <stop offset="100%" stop-color="${glassEnd}"/>
    </linearGradient>
    <radialGradient id="zestSheen" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(36 28) rotate(45) scale(72)">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.38"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect x="8" y="8" width="112" height="112" rx="30" fill="url(#zestGlass)"/>
  <rect x="8" y="8" width="112" height="112" rx="30" fill="url(#zestSheen)" stroke="${glassBorder}" stroke-width="4"/>
  <circle cx="64" cy="64" r="34" fill="#FFFFFF" fill-opacity="0.16"/>
  <path d="M40 42H88L46 86H88" stroke="${primaryFg}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="88" cy="42" r="6" fill="#FFFFFF" fill-opacity="0.9"/>
</svg>`;
  }

  // 默认 bento：温润果味渐变（蒸汽波等配色可混入少量副色增强氛围）
  const gradStart = blendSecondaryRatio
    ? primary
    : mixHexColors(primary, '#FFFFFF', isDark ? 0.12 : 0.16);
  const gradEnd = blendSecondaryRatio
    ? mixHexColors(primary, secondary, blendSecondaryRatio)
    : mixHexColors(primary, '#000000', isDark ? 0.14 : 0.16);
  const dotColor = isDark
    ? mixHexColors(secondary, primaryFg, 0.25)
    : mixHexColors(secondary, '#FFFFFF', 0.42);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">
  <defs>
    <linearGradient id="zestBento" x1="12" y1="8" x2="116" y2="120" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${gradStart}"/>
      <stop offset="100%" stop-color="${gradEnd}"/>
    </linearGradient>
  </defs>
  <rect x="8" y="8" width="112" height="112" rx="30" fill="url(#zestBento)"/>
  <circle cx="64" cy="64" r="34" fill="${primaryFg}" fill-opacity="0.16"/>
  <path d="M40 42H88L46 86H88" stroke="${primaryFg}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="88" cy="42" r="6" fill="${dotColor}"/>
</svg>`;
}

export function buildBrandFaviconDataUrl(input: BrandLogoPaletteColors): string {
  const svg = buildBrandFaviconSvg(input).replace(/\s+/g, ' ').trim();
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
