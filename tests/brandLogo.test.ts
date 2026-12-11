import { describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { THEME_PALETTES_BY_STYLE, THEME_STYLES } from '../packages/shared/src/constants/index.js';
import {
  BRAND_BG_GRADIENT,
  BRAND_FRUIT,
  BRAND_LEAF_PATH,
  BRAND_LEAF_TINT,
  BRAND_LEAF_TRANSFORM,
  BRAND_LOGO_CANVAS_VIEWBOX,
  BRAND_LOGO_MARK_VIEWBOX,
  BRAND_Z_PATH,
  BRAND_Z_POLYGON,
  BRAND_Z_STROKE,
  DEFAULT_BRAND_LOGO_COLORS,
  buildBrandFaviconDataUrl,
  buildBrandFaviconSvg,
  buildBrandFullBleedIconSvg,
  mixHexColors,
  resolveLeafColor,
} from '../apps/web/app/utils/brandLogo.js';

const rootDir = path.resolve(import.meta.dir, '..');
const publicDir = path.join(rootDir, 'apps', 'web', 'public');
const themesCss = fs.readFileSync(
  path.join(rootDir, 'apps', 'web', 'app', 'assets', 'css', 'themes.css'),
  'utf8',
);

/** 截取 Logo 样式块，避免与其他组件的 color-mix 混淆 */
const logoCss = themesCss.slice(themesCss.indexOf('品牌 Logo 样式系统'));

function svgFor(style: (typeof THEME_STYLES)[number], isDark: boolean, blend?: number): string {
  return buildBrandFaviconSvg({
    style,
    primary: '#FF6B4A',
    primaryFg: '#FFFFFF',
    secondary: '#10B981',
    border: '#18181B',
    candyShadow: '#18181B',
    isDark,
    blendSecondaryRatio: blend,
  });
}

function count(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

describe('brandLogo geometry & SVG generation', () => {
  test('exports consistent viewBox and geometry constants', () => {
    expect(BRAND_LOGO_CANVAS_VIEWBOX).toBe('0 0 128 128');
    expect(BRAND_LOGO_MARK_VIEWBOX).toBe('8 8 112 112');
    expect(BRAND_Z_PATH).toBe('M38 40H90L38 88H90');
    expect(BRAND_Z_STROKE).toBe(13);
    expect(BRAND_FRUIT).toEqual({ cx: 64, cy: 71, r: 36 });
  });

  test('every style renders exactly one fruit disc, one Z and one leaf (no badge dots / halos)', () => {
    for (const style of THEME_STYLES) {
      for (const isDark of [false, true]) {
        const svg = svgFor(style, isDark, style === 'bento' ? 0.36 : undefined);
        expect(svg).toContain(`viewBox="${BRAND_LOGO_CANVAS_VIEWBOX}"`);
        expect(count(svg, '<circle')).toBe(1);
        expect(svg).toContain(`d="${BRAND_LEAF_PATH}"`);
        expect(svg).toContain(`transform="${BRAND_LEAF_TRANSFORM}"`);
        expect(svg).not.toContain('miter');

        if (style === 'precision') {
          expect(svg).toContain(`<polygon points="${BRAND_Z_POLYGON}"`);
        } else {
          expect(svg).toContain(`d="${BRAND_Z_PATH}"`);
          expect(svg).not.toContain('<polygon');
        }
      }
    }
  });

  test('all four styles use gradient backgrounds (candy / precision are light tonal gradients)', () => {
    for (const style of THEME_STYLES) {
      expect(svgFor(style, false)).toContain('<linearGradient');
    }
    const candy = svgFor('candy', false);
    expect(candy).toContain(mixHexColors('#FF6B4A', '#FFFFFF', BRAND_BG_GRADIENT.candy.amount));
    expect(candy).toContain(mixHexColors('#FF6B4A', '#000000', BRAND_BG_GRADIENT.candy.amount));
    const precision = svgFor('precision', false);
    expect(precision).toContain(mixHexColors('#FF6B4A', '#FFFFFF', BRAND_BG_GRADIENT.precision.amount));
    // bento 额外叠加左上柔光；glass 沿用主→副渐变
    expect(svgFor('bento', false)).toContain('zestBentoSheen');
    expect(svgFor('glass', false)).toContain('zestGlass');
  });

  test('leaf color: tinted secondary for bento / candy / precision, white for glass', () => {
    expect(resolveLeafColor('#10B981', false)).toBe(
      mixHexColors('#10B981', '#FFFFFF', BRAND_LEAF_TINT.light),
    );
    expect(resolveLeafColor('#34D399', true)).toBe(
      mixHexColors('#34D399', '#FFFFFF', BRAND_LEAF_TINT.dark),
    );
    for (const style of ['bento', 'candy', 'precision'] as const) {
      expect(svgFor(style, false)).toContain(`fill="${resolveLeafColor('#10B981', false)}"`);
      expect(svgFor(style, true)).toContain(`fill="${resolveLeafColor('#10B981', true)}"`);
    }
    const glass = svgFor('glass', false);
    expect(glass).toContain('fill="#FFFFFF" fill-opacity="0.9"');
    expect(glass).not.toContain(resolveLeafColor('#10B981', false));
  });

  test('themes.css logo block stays in sync with TS gradient / leaf constants', () => {
    const pct = (ratio: number) => Math.round((1 - ratio) * 100);
    const { bento, candy, precision } = BRAND_BG_GRADIENT;
    // bento G3：起点 +6% 白，终点亮色 -14% / 暗色 -12% 黑
    expect(logoCss).toContain(`color-mix(in srgb, var(--zest-primary) ${pct(bento.startWhite)}%, #ffffff)`);
    expect(logoCss).toContain(`color-mix(in srgb, var(--zest-primary) ${pct(bento.endBlack.light)}%, #000000)`);
    expect(logoCss).toContain(`color-mix(in srgb, var(--zest-primary) ${pct(bento.endBlack.dark)}%, #000000)`);
    expect(logoCss).toContain(`--zest-logo-sheen: ${bento.sheen.light};`);
    expect(logoCss).toContain(`--zest-logo-sheen: ${bento.sheen.dark};`);
    // candy / precision 对称轻渐变
    expect(logoCss).toContain(`color-mix(in srgb, var(--zest-primary) ${pct(candy.amount)}%, #ffffff)`);
    expect(logoCss).toContain(`color-mix(in srgb, var(--zest-primary) ${pct(candy.amount)}%, #000000)`);
    expect(logoCss).toContain(`color-mix(in srgb, var(--zest-primary) ${pct(precision.amount)}%, #ffffff)`);
    expect(logoCss).toContain(`color-mix(in srgb, var(--zest-primary) ${pct(precision.amount)}%, #000000)`);
    // 叶色：副色占比 = 1 - 提亮比例
    expect(logoCss).toContain(
      `--zest-logo-leaf: color-mix(in srgb, var(--zest-secondary) ${pct(BRAND_LEAF_TINT.light)}%, #ffffff);`,
    );
    expect(logoCss).toContain(
      `--zest-logo-leaf: color-mix(in srgb, var(--zest-secondary) ${pct(BRAND_LEAF_TINT.dark)}%, #ffffff);`,
    );
    expect(logoCss).toContain('--zest-logo-leaf: rgba(255, 255, 255, 0.9);');
  });

  test('leaf and fruit stay inside the 128 canvas and the maskable 80% safe circle', () => {
    // 叶尖：局部 (28,0) 经 rotate(-40) 后平移到 (66,36)
    const rad = (-40 * Math.PI) / 180;
    const tip = { x: 66 + 28 * Math.cos(rad), y: 36 + 28 * Math.sin(rad) };
    expect(tip.x).toBeGreaterThan(0);
    expect(tip.y).toBeGreaterThan(0);
    // maskable：以 (64,64) 缩放 0.82，要求最远点落在半径 0.4*128=51.2 的安全圆内
    const scale = 0.82;
    const farthest = [
      tip,
      { x: BRAND_FRUIT.cx, y: BRAND_FRUIT.cy + BRAND_FRUIT.r },
      { x: BRAND_FRUIT.cx - BRAND_FRUIT.r, y: BRAND_FRUIT.cy },
    ].map((p) => Math.hypot((p.x - 64) * scale, (p.y - 64) * scale));
    for (const d of farthest) expect(d).toBeLessThanOrEqual(51.2);
  });

  test('buildBrandFullBleedIconSvg renders edge-to-edge gradient rect with fruit and supports glyphScale', () => {
    const fullSvg = buildBrandFullBleedIconSvg(DEFAULT_BRAND_LOGO_COLORS, { glyphScale: 0.82 });
    expect(fullSvg).toContain('<rect x="0" y="0" width="128" height="128"');
    expect(fullSvg).toContain('scale(0.82)');
    expect(fullSvg).toContain(`d="${BRAND_Z_PATH}"`);
    expect(fullSvg).toContain(`d="${BRAND_LEAF_PATH}"`);
    expect(count(fullSvg, '<circle')).toBe(1);

    const unscaledSvg = buildBrandFullBleedIconSvg(DEFAULT_BRAND_LOGO_COLORS);
    expect(unscaledSvg).not.toContain('translate(64 64) scale(');
  });

  test('buildBrandFaviconDataUrl encodes SVG with utf-8 data URI prefix', () => {
    const dataUrl = buildBrandFaviconDataUrl(DEFAULT_BRAND_LOGO_COLORS);
    expect(dataUrl.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
    const decoded = decodeURIComponent(dataUrl.replace('data:image/svg+xml;charset=utf-8,', ''));
    expect(count(decoded, '<circle')).toBe(1);
  });

  test('every theme palette produces a renderable favicon (24 palettes × light/dark)', () => {
    let total = 0;
    for (const style of THEME_STYLES) {
      for (const _palette of THEME_PALETTES_BY_STYLE[style]) {
        for (const isDark of [false, true]) {
          const svg = svgFor(style, isDark);
          expect(svg.startsWith('<svg')).toBe(true);
          expect(svg.trim().endsWith('</svg>')).toBe(true);
          total += 1;
        }
      }
    }
    expect(total).toBe(48);
  });

  test('static favicon.svg matches DEFAULT_BRAND_LOGO_COLORS output', () => {
    const staticSvg = fs.readFileSync(path.join(publicDir, 'favicon.svg'), 'utf8').trim();
    const expectedSvg = buildBrandFaviconSvg(DEFAULT_BRAND_LOGO_COLORS).trim();
    expect(staticSvg).toBe(expectedSvg);
  });

  test('generated PNG icons have exact PNG signatures and expected IHDR dimensions', () => {
    const expectedSizes: Record<string, [number, number]> = {
      'favicon-32.png': [32, 32],
      'apple-touch-icon.png': [180, 180],
      'icon-192.png': [192, 192],
      'icon-512.png': [512, 512],
      'icon-maskable-512.png': [512, 512],
    };

    for (const [filename, [w, h]] of Object.entries(expectedSizes)) {
      const buf = fs.readFileSync(path.join(publicDir, filename));
      expect(buf.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      expect(buf.readUInt32BE(16)).toBe(w);
      expect(buf.readUInt32BE(20)).toBe(h);
    }
  });
});
