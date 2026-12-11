import { describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { THEME_STYLES } from '../packages/shared/src/constants/index.js';
import {
  BRAND_LOGO_CANVAS_VIEWBOX,
  BRAND_LOGO_MARK_VIEWBOX,
  BRAND_Z_PATH,
  BRAND_Z_POLYGON,
  BRAND_Z_STROKE,
  DEFAULT_BRAND_LOGO_COLORS,
  buildBrandFaviconDataUrl,
  buildBrandFaviconSvg,
  buildBrandFullBleedIconSvg,
} from '../apps/web/app/utils/brandLogo.js';

const rootDir = path.resolve(import.meta.dir, '..');
const publicDir = path.join(rootDir, 'apps', 'web', 'public');

describe('brandLogo geometry & SVG generation', () => {
  test('exports consistent viewBox and geometry constants', () => {
    expect(BRAND_LOGO_CANVAS_VIEWBOX).toBe('0 0 128 128');
    expect(BRAND_LOGO_MARK_VIEWBOX).toBe('8 8 112 112');
    expect(BRAND_Z_PATH).toBe('M38 40H90L38 88H90');
    expect(BRAND_Z_STROKE).toBe(13);
  });

  test('all 4 theme styles omit circle halos and badge dots across light/dark modes', () => {
    for (const style of THEME_STYLES) {
      for (const isDark of [false, true]) {
        const svg = buildBrandFaviconSvg({
          style,
          primary: '#FF6B4A',
          primaryFg: '#FFFFFF',
          secondary: '#10B981',
          border: '#18181B',
          candyShadow: '#18181B',
          isDark,
          blendSecondaryRatio: style === 'bento' ? 0.36 : undefined,
        });

        expect(svg).toContain(`viewBox="${BRAND_LOGO_CANVAS_VIEWBOX}"`);
        expect(svg).not.toContain('<circle');

        if (style === 'precision') {
          expect(svg).toContain(`<polygon points="${BRAND_Z_POLYGON}"`);
          expect(svg).not.toContain('miter');
          expect(svg).not.toContain('<linearGradient');
        } else {
          expect(svg).toContain(`d="${BRAND_Z_PATH}"`);
          expect(svg).toContain(`stroke-width="${BRAND_Z_STROKE}"`);
          expect(svg).not.toContain('<polygon');
        }
      }
    }
  });

  test('buildBrandFullBleedIconSvg renders edge-to-edge rect and supports glyphScale', () => {
    const fullSvg = buildBrandFullBleedIconSvg(DEFAULT_BRAND_LOGO_COLORS, { glyphScale: 0.92 });
    expect(fullSvg).toContain('<rect x="0" y="0" width="128" height="128"');
    expect(fullSvg).toContain('scale(0.92)');
    expect(fullSvg).toContain(`d="${BRAND_Z_PATH}"`);

    const unscaledSvg = buildBrandFullBleedIconSvg(DEFAULT_BRAND_LOGO_COLORS);
    expect(unscaledSvg).not.toContain('scale(');
  });

  test('buildBrandFaviconDataUrl encodes SVG with utf-8 data URI prefix', () => {
    const dataUrl = buildBrandFaviconDataUrl(DEFAULT_BRAND_LOGO_COLORS);
    expect(dataUrl.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
    const decoded = decodeURIComponent(dataUrl.replace('data:image/svg+xml;charset=utf-8,', ''));
    expect(decoded).not.toContain('<circle');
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
