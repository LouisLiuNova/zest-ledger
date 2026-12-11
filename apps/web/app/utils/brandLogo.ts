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

/** 整果圆盘（中心略下移，为顶部叶片留出空间） */
export const BRAND_FRUIT = { cx: 64, cy: 71, r: 36 } as const;
/** Z 缩放后刻入果实（描边加粗以保证 16px 可读） */
export const BRAND_FRUIT_Z_TRANSFORM = 'translate(64 71) scale(0.62) translate(-64 -64)';
export const BRAND_FRUIT_Z_STROKE = BRAND_Z_STROKE + 3;
/** 杏仁叶：局部坐标 (0,0)→(28,0)，贴在果实顶部 */
export const BRAND_LEAF_PATH = 'M0 0 C8.4 -11 19.6 -11 28 0 C19.6 11 8.4 11 0 0Z';
export const BRAND_LEAF_TRANSFORM = 'translate(66 36) rotate(-40)';
/** 叶色 = 副色向白色提亮的比例（TS Favicon 与 CSS `--zest-logo-leaf` 共用） */
export const BRAND_LEAF_TINT = { light: 0.45, dark: 0.2 } as const;
/** glass 风格叶片取白色（底板渐变终点即副色，提亮叶会与底融为一体） */
export const BRAND_GLASS_LEAF_OPACITY = 0.9;

/**
 * 背景渐变参数（TS Favicon 与 themes.css 共用，修改时需同步 CSS，单测会校验）
 * - bento: G3 同色系明暗 + 左上柔光
 * - candy / precision: 同色系对称轻渐变（±amount）
 * - glass: 沿用主色 → 副色渐变 + 左上高光（不叠加 G3）
 */
export const BRAND_BG_GRADIENT = {
  bento: { startWhite: 0.06, endBlack: { light: 0.14, dark: 0.12 }, sheen: { light: 0.3, dark: 0.2 } },
  candy: { amount: 0.1 },
  precision: { amount: 0.08 },
} as const;

/** 默认品牌标准色（Bento · 轻柚珊瑚，用于静态 favicon 与 PWA 图标） */
export const DEFAULT_BRAND_LOGO_COLORS: BrandLogoPaletteColors = {
  style: 'bento',
  primary: '#FF6B4A',
  primaryFg: '#FFFFFF',
  secondary: '#10B981',
  border: 'rgba(31, 27, 24, 0.09)',
  isDark: false,
};

/** 叶色：副色向白色提亮（glass 风格不使用此函数，叶片固定为白色） */
export function resolveLeafColor(secondary: string, isDark = false): string {
  return mixHexColors(secondary, '#FFFFFF', isDark ? BRAND_LEAF_TINT.dark : BRAND_LEAF_TINT.light);
}

function resolveBentoGradientColors(input: BrandLogoPaletteColors): [string, string] {
  const { primary, secondary, isDark, blendSecondaryRatio } = input;
  const g = BRAND_BG_GRADIENT.bento;
  if (blendSecondaryRatio) {
    return [primary, mixHexColors(primary, secondary, blendSecondaryRatio)];
  }
  return [
    mixHexColors(primary, '#FFFFFF', g.startWhite),
    mixHexColors(primary, '#000000', isDark ? g.endBlack.dark : g.endBlack.light),
  ];
}

function tonalGradientDef(
  id: string,
  primary: string,
  amount: number,
  box: { x1: number; y1: number; x2: number; y2: number },
): string {
  return `<linearGradient id="${id}" x1="${box.x1}" y1="${box.y1}" x2="${box.x2}" y2="${box.y2}" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${mixHexColors(primary, '#FFFFFF', amount)}"/>
      <stop offset="100%" stop-color="${mixHexColors(primary, '#000000', amount)}"/>
    </linearGradient>`;
}

/** bento G3：同色系渐变 + 左上柔光（两层 rect 叠加） */
function bentoBaseSvg(
  input: BrandLogoPaletteColors,
  box: { x: number; y: number; size: number; rx: number },
  sheen: { tx: number; ty: number; scale: number },
): string {
  const [start, end] = resolveBentoGradientColors(input);
  const sheenOpacity = input.isDark
    ? BRAND_BG_GRADIENT.bento.sheen.dark
    : BRAND_BG_GRADIENT.bento.sheen.light;
  const x2 = box.x + box.size;
  const y2 = box.y + box.size;
  return `<defs>
    <linearGradient id="zestBento" x1="${box.x}" y1="${box.y}" x2="${x2}" y2="${y2}" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${start}"/>
      <stop offset="100%" stop-color="${end}"/>
    </linearGradient>
    <radialGradient id="zestBentoSheen" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(${sheen.tx} ${sheen.ty}) rotate(45) scale(${sheen.scale})">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="${sheenOpacity}"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect x="${box.x}" y="${box.y}" width="${box.size}" height="${box.size}" rx="${box.rx}" fill="url(#zestBento)"/>
  <rect x="${box.x}" y="${box.y}" width="${box.size}" height="${box.size}" rx="${box.rx}" fill="url(#zestBentoSheen)"/>`;
}

/** 果实 + 刻字 Z（品牌色）+ 叶片 */
function fruitSvg(opts: {
  zColor: string;
  discFill: string;
  discOpacity?: number;
  discStroke?: { color: string; width: number };
  leafFill: string;
  leafOpacity?: number;
  leafStroke?: { color: string; width: number };
  polygonZ?: boolean;
}): string {
  const { cx, cy, r } = BRAND_FRUIT;
  const radius = opts.discStroke ? r - opts.discStroke.width / 2 : r;
  const discAttrs = [
    `cx="${cx}"`,
    `cy="${cy}"`,
    `r="${radius}"`,
    `fill="${opts.discFill}"`,
    opts.discOpacity !== undefined ? `fill-opacity="${opts.discOpacity}"` : '',
    opts.discStroke ? `stroke="${opts.discStroke.color}" stroke-width="${opts.discStroke.width}"` : '',
  ]
    .filter(Boolean)
    .join(' ');
  const z = opts.polygonZ
    ? `<polygon points="${BRAND_Z_POLYGON}" fill="${opts.zColor}"/>`
    : `<path d="${BRAND_Z_PATH}" stroke="${opts.zColor}" stroke-width="${BRAND_FRUIT_Z_STROKE}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const leafAttrs = [
    `d="${BRAND_LEAF_PATH}"`,
    `fill="${opts.leafFill}"`,
    opts.leafOpacity !== undefined ? `fill-opacity="${opts.leafOpacity}"` : '',
    opts.leafStroke
      ? `stroke="${opts.leafStroke.color}" stroke-width="${opts.leafStroke.width}" stroke-linejoin="round"`
      : '',
  ]
    .filter(Boolean)
    .join(' ');
  return `<circle ${discAttrs}/>
  <g transform="${BRAND_FRUIT_Z_TRANSFORM}">${z}</g>
  <g transform="${BRAND_LEAF_TRANSFORM}"><path ${leafAttrs}/></g>`;
}

/**
 * 生成与页面 <CommonBrandLogo /> 视觉一致的 SVG 字符串（用于浏览器标签页动态 Favicon 与 any 图标）
 * 整体图形：整果圆盘（fg）+ 刻字 Z（品牌色）+ 副色提亮叶；各风格仅表面处理不同：
 * - bento:     G3 同色系渐变 + 左上柔光
 * - candy:     同色系轻渐变 + 粗深墨描边 + 3D 硬底影，果实与叶带描边
 * - glass:     主 → 副双色渐变 + 收敛左上高光，叶片白色
 * - precision: 同色系轻渐变 + 锐利小圆角，Z 为填充多边形
 */
export function buildBrandFaviconSvg(input: BrandLogoPaletteColors): string {
  const { style, primary, primaryFg, secondary, border, candyShadow, isDark } = input;
  const leafFill = resolveLeafColor(secondary, isDark);

  if (style === 'precision') {
    const strokeBorder = mixHexColors(primary, isDark ? '#FFFFFF' : '#000000', 0.14);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${BRAND_LOGO_CANVAS_VIEWBOX}" fill="none">
  <defs>
    ${tonalGradientDef('zestPrecision', primary, BRAND_BG_GRADIENT.precision.amount, { x1: 8, y1: 8, x2: 120, y2: 120 })}
  </defs>
  <rect x="8" y="8" width="112" height="112" rx="22" fill="url(#zestPrecision)" stroke="${strokeBorder}" stroke-width="3"/>
  ${fruitSvg({ zColor: primary, discFill: primaryFg, leafFill, polygonZ: true })}
</svg>`;
  }

  if (style === 'candy') {
    const shadowColor = candyShadow || border || '#18181B';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${BRAND_LOGO_CANVAS_VIEWBOX}" fill="none">
  <defs>
    ${tonalGradientDef('zestCandy', primary, BRAND_BG_GRADIENT.candy.amount, { x1: 10, y1: 8, x2: 118, y2: 112 })}
  </defs>
  <rect x="10" y="16" width="108" height="104" rx="26" fill="${shadowColor}"/>
  <rect x="10" y="8" width="108" height="104" rx="26" fill="url(#zestCandy)" stroke="${border}" stroke-width="7"/>
  <g transform="translate(0 -4)">
    ${fruitSvg({
      zColor: primary,
      discFill: primaryFg,
      discStroke: { color: border, width: 4 },
      leafFill,
      leafStroke: { color: border, width: 3.5 },
    })}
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
  ${fruitSvg({ zColor: primary, discFill: primaryFg, discOpacity: 0.94, leafFill: '#FFFFFF', leafOpacity: BRAND_GLASS_LEAF_OPACITY })}
</svg>`;
  }

  // 默认 bento：G3 同色系渐变 + 左上柔光（蒸汽波等配色可混入少量副色增强氛围）
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${BRAND_LOGO_CANVAS_VIEWBOX}" fill="none">
  ${bentoBaseSvg(input, { x: 8, y: 8, size: 112, rx: 30 }, { tx: 30, ty: 26, scale: 70 })}
  ${fruitSvg({ zColor: primary, discFill: primaryFg, leafFill })}
</svg>`;
}

/**
 * 生成满版无圆角 SVG（用于 PWA maskable 图标与 iOS apple-touch-icon）
 * 满版 bento G3 底 + 整果；glyphScale 以 (64,64) 为中心缩放整个果实图形
 */
export function buildBrandFullBleedIconSvg(
  input: BrandLogoPaletteColors = DEFAULT_BRAND_LOGO_COLORS,
  options: { glyphScale?: number } = {},
): string {
  const { primary, primaryFg, secondary, isDark } = input;
  const scale = options.glyphScale ?? 1;
  const [gradStart, gradEnd] = resolveBentoGradientColors(input);
  const sheenOpacity = isDark
    ? BRAND_BG_GRADIENT.bento.sheen.dark
    : BRAND_BG_GRADIENT.bento.sheen.light;
  const fruit = fruitSvg({
    zColor: primary,
    discFill: primaryFg,
    leafFill: resolveLeafColor(secondary, isDark),
  });
  const wrappedFruit =
    scale === 1
      ? fruit
      : `<g transform="translate(64 64) scale(${scale}) translate(-64 -64)">\n  ${fruit}\n  </g>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${BRAND_LOGO_CANVAS_VIEWBOX}" fill="none">
  <defs>
    <linearGradient id="zestFullBleed" x1="0" y1="0" x2="128" y2="128" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${gradStart}"/>
      <stop offset="100%" stop-color="${gradEnd}"/>
    </linearGradient>
    <radialGradient id="zestFullBleedSheen" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(24 20) rotate(45) scale(80)">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="${sheenOpacity}"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect x="0" y="0" width="128" height="128" fill="url(#zestFullBleed)"/>
  <rect x="0" y="0" width="128" height="128" fill="url(#zestFullBleedSheen)"/>
  ${wrappedFruit}
</svg>`;
}

export function buildBrandFaviconDataUrl(input: BrandLogoPaletteColors): string {
  const svg = buildBrandFaviconSvg(input).replace(/\s+/g, ' ').trim();
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
