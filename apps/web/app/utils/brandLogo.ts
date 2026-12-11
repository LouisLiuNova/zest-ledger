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

/** 完整画布 viewBox（含外围安全边距，用于 Favicon 与 any 图标） */
export const BRAND_LOGO_CANVAS_VIEWBOX = '0 0 128 128';
/** 组件内标 viewBox（精确对齐 112×112 底板，保证组件与 Favicon 字形比例 1:1 一致） */
export const BRAND_LOGO_MARK_VIEWBOX = '8 8 112 112';
/** 居中对称圆润 Z 骨架（中心 64,64；视觉包围盒 65×61） */
export const BRAND_Z_PATH = 'M38 40H90L38 88H90';
export const BRAND_Z_STROKE = 13;
/** Precision 专属填充多边形 Z（中心 64,64；62×60，彻底消除 miter 尖刺） */
export const BRAND_Z_POLYGON = '33,34 95,34 95,46 52,82 95,82 95,94 33,94 33,82 76,46 33,46';

/** 默认品牌标准色（Bento · 轻柚珊瑚，用于静态 favicon 与 PWA 图标） */
export const DEFAULT_BRAND_LOGO_COLORS: BrandLogoPaletteColors = {
  style: 'bento',
  primary: '#FF6B4A',
  primaryFg: '#FFFFFF',
  secondary: '#10B981',
  border: 'rgba(31, 27, 24, 0.09)',
  isDark: false,
};

function resolveBentoGradientColors(input: BrandLogoPaletteColors): [string, string] {
  const { primary, secondary, isDark, blendSecondaryRatio } = input;
  const gradStart = blendSecondaryRatio
    ? primary
    : mixHexColors(primary, '#FFFFFF', isDark ? 0.1 : 0.14);
  const gradEnd = blendSecondaryRatio
    ? mixHexColors(primary, secondary, blendSecondaryRatio)
    : mixHexColors(primary, '#000000', isDark ? 0.12 : 0.14);
  return [gradStart, gradEnd];
}

/**
 * 生成与页面 <CommonBrandLogo /> 视觉一致的 SVG 字符串（用于浏览器标签页动态 Favicon 与 any 图标）
 * - bento:     温润果味渐变 + 居中圆润 Z
 * - candy:     高饱和纯色 + 粗深墨描边 + 3D 硬底影 + 居中圆润 Z
 * - glass:     主副双色液态玻璃渐变 + 收敛左上折射高光 + 居中圆润 Z
 * - precision: 严格零渐变纯色 + 锐利小圆角 + 填充多边形 Z（无尖刺）
 */
export function buildBrandFaviconSvg(input: BrandLogoPaletteColors): string {
  const { style, primary, primaryFg, secondary, border, candyShadow, isDark } = input;

  if (style === 'precision') {
    const strokeBorder = mixHexColors(primary, isDark ? '#FFFFFF' : '#000000', 0.14);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${BRAND_LOGO_CANVAS_VIEWBOX}" fill="none">
  <rect x="8" y="8" width="112" height="112" rx="22" fill="${primary}" stroke="${strokeBorder}" stroke-width="3"/>
  <polygon points="${BRAND_Z_POLYGON}" fill="${primaryFg}"/>
</svg>`;
  }

  if (style === 'candy') {
    const shadowColor = candyShadow || border || '#18181B';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${BRAND_LOGO_CANVAS_VIEWBOX}" fill="none">
  <rect x="10" y="16" width="108" height="104" rx="26" fill="${shadowColor}"/>
  <rect x="10" y="8" width="108" height="104" rx="26" fill="${primary}" stroke="${border}" stroke-width="7"/>
  <g transform="translate(64 60) scale(0.92) translate(-64 -64)">
    <path d="${BRAND_Z_PATH}" stroke="${primaryFg}" stroke-width="${BRAND_Z_STROKE}" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`;
  }

  if (style === 'glass') {
    const sheenOpacity = isDark ? 0.18 : 0.26;
    const glassBorder = isDark ? 'rgba(255,255,255,0.32)' : 'rgba(255,255,255,0.56)';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${BRAND_LOGO_CANVAS_VIEWBOX}" fill="none">
  <defs>
    <linearGradient id="zestGlass" x1="8" y1="8" x2="120" y2="120" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${primary}"/>
      <stop offset="100%" stop-color="${secondary}"/>
    </linearGradient>
    <radialGradient id="zestSheen" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(20 18) rotate(45) scale(44)">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="${sheenOpacity}"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect x="8" y="8" width="112" height="112" rx="30" fill="url(#zestGlass)"/>
  <rect x="8" y="8" width="112" height="112" rx="30" fill="url(#zestSheen)" stroke="${glassBorder}" stroke-width="4"/>
  <path d="${BRAND_Z_PATH}" stroke="${primaryFg}" stroke-width="${BRAND_Z_STROKE}" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
  }

  // 默认 bento：温润果味渐变（蒸汽波等配色可混入少量副色增强氛围）
  const [gradStart, gradEnd] = resolveBentoGradientColors(input);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${BRAND_LOGO_CANVAS_VIEWBOX}" fill="none">
  <defs>
    <linearGradient id="zestBento" x1="8" y1="8" x2="120" y2="120" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${gradStart}"/>
      <stop offset="100%" stop-color="${gradEnd}"/>
    </linearGradient>
  </defs>
  <rect x="8" y="8" width="112" height="112" rx="30" fill="url(#zestBento)"/>
  <path d="${BRAND_Z_PATH}" stroke="${primaryFg}" stroke-width="${BRAND_Z_STROKE}" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
}

/**
 * 生成满版无圆角 SVG（用于 PWA maskable 图标与 iOS apple-touch-icon）
 */
export function buildBrandFullBleedIconSvg(
  input: BrandLogoPaletteColors = DEFAULT_BRAND_LOGO_COLORS,
  options: { glyphScale?: number } = {},
): string {
  const { primaryFg } = input;
  const [gradStart, gradEnd] = resolveBentoGradientColors(input);
  const scale = options.glyphScale ?? 1;
  const glyph = `<path d="${BRAND_Z_PATH}" stroke="${primaryFg}" stroke-width="${BRAND_Z_STROKE}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const wrappedGlyph =
    scale === 1
      ? glyph
      : `<g transform="translate(64 64) scale(${scale}) translate(-64 -64)">\n    ${glyph}\n  </g>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${BRAND_LOGO_CANVAS_VIEWBOX}" fill="none">
  <defs>
    <linearGradient id="zestFullBleed" x1="0" y1="0" x2="128" y2="128" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${gradStart}"/>
      <stop offset="100%" stop-color="${gradEnd}"/>
    </linearGradient>
  </defs>
  <rect x="0" y="0" width="128" height="128" fill="url(#zestFullBleed)"/>
  ${wrappedGlyph}
</svg>`;
}

export function buildBrandFaviconDataUrl(input: BrandLogoPaletteColors): string {
  const svg = buildBrandFaviconSvg(input).replace(/\s+/g, ' ').trim();
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
