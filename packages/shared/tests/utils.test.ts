import { describe, expect, test } from 'bun:test';
import {
  THEME_PALETTES_BY_STYLE,
  THEME_STYLES,
  isPaletteValidForStyle,
  normalizePaletteForStyle,
} from '../src/constants/index.js';
import {
  advanceRecurringDate,
  appendCalculatorToken,
  buildCategoryTreeOptions,
  compareCategories,
  evaluateExpressionToFen,
  evaluateExpressionToYuanString,
  formatFenToYuan,
  formatSignedFen,
  getMonthBounds,
  getWeekBounds,
  getYearBounds,
  hasPendingOperator,
  listMonthsBack,
  normalizeExpression,
  parseYuanToFen,
  sanitizeAmountInput,
  sortChildCategories,
  sortTopCategories,
  toBizDate,
  validateAmountExpression,
} from '../src/utils/index.js';

describe('money utilities', () => {
  test('parses yuan strings strictly to integer fen without float drift', () => {
    expect(parseYuanToFen('45.50')).toBe(4550);
    expect(parseYuanToFen('45.5')).toBe(4550);
    expect(parseYuanToFen('0.01')).toBe(1);
    expect(parseYuanToFen('-500')).toBe(-50000);
    expect(parseYuanToFen('1,234.56')).toBe(123456);
    expect(() => parseYuanToFen('12.345')).toThrow();
    expect(() => parseYuanToFen('')).toThrow();
    expect(() => parseYuanToFen('abc')).toThrow();
  });

  test('formats fen to yuan accurately', () => {
    expect(formatFenToYuan(4550)).toBe('45.50');
    expect(formatFenToYuan(123456, { withSymbol: true })).toBe('¥1,234.56');
    expect(formatFenToYuan(-50000, { withSymbol: true })).toBe('-¥500.00');
    expect(formatSignedFen(1000)).toBe('+¥10.00');
    expect(formatSignedFen(-1000)).toBe('-¥10.00');
  });
});

describe('calculator utilities', () => {
  test('evaluates arithmetic expressions safely with fixed-point precision', () => {
    expect(evaluateExpressionToFen('18.5+6')).toBe(2450);
    expect(evaluateExpressionToFen('0.1+0.2')).toBe(30);
    expect(evaluateExpressionToFen('10+20*3')).toBe(7000);
    expect(evaluateExpressionToFen('(10+20)*3')).toBe(9000);
    expect(evaluateExpressionToFen('100÷3')).toBe(3333);
    expect(evaluateExpressionToFen('200×1.5')).toBe(30000);
    expect(evaluateExpressionToYuanString('18.5+6')).toBe('24.5');
  });

  test('detects pending operators and rejects invalid expressions', () => {
    expect(hasPendingOperator('18.5+6')).toBe(true);
    expect(hasPendingOperator('24.5')).toBe(false);
    expect(hasPendingOperator('-24.5')).toBe(false);
    expect(() => evaluateExpressionToFen('10/0')).toThrow();
    expect(() => evaluateExpressionToFen('5-10')).toThrow();
    expect(evaluateExpressionToFen('5-10', { allowNegative: true })).toBe(-500);
    expect(() => evaluateExpressionToFen('0')).toThrow();
    expect(evaluateExpressionToFen('0', { allowZero: true })).toBe(0);
    expect(() => evaluateExpressionToFen('process.exit(1)')).toThrow();
  });

  test('normalizes currency symbols, commas and fullwidth characters', () => {
    expect(normalizeExpression('¥1,234.56')).toBe('1234.56');
    expect(normalizeExpression('￥１，２３４．５０＋１０')).toBe('1234.50+10');
    expect(evaluateExpressionToFen('¥1,234.56')).toBe(123456);
    expect(evaluateExpressionToFen('（１０＋２０）×３')).toBe(9000);
  });

  test('enforces strict two decimals for plain numbers while keeping arithmetic precision', () => {
    expect(() => evaluateExpressionToFen('12.345')).toThrow('金额最多支持两位小数');
    expect(() => evaluateExpressionToFen('-0.005', { allowNegative: true })).toThrow(
      '金额最多支持两位小数',
    );
    expect(evaluateExpressionToFen('12.345', { strictPlainDecimals: false })).toBe(1235);
    expect(evaluateExpressionToFen('100÷3')).toBe(3333);
    expect(evaluateExpressionToFen('200×0.875')).toBe(17500);
  });

  test('appends calculator tokens with decimal, leading-zero, operator and length constraints', () => {
    // 空串与前导负号
    expect(appendCalculatorToken('', '-', { allowNegative: false })).toBe('');
    expect(appendCalculatorToken('', '-', { allowNegative: true })).toBe('-');
    expect(appendCalculatorToken('-', '×', { allowNegative: true })).toBe('-');
    expect(appendCalculatorToken('-', '+', { allowNegative: true })).toBe('');

    // 小数点补 0 与防重
    expect(appendCalculatorToken('', '.')).toBe('0.');
    expect(appendCalculatorToken('-', '.', { allowNegative: true })).toBe('-0.');
    expect(appendCalculatorToken('12+', '.')).toBe('12+0.');
    expect(appendCalculatorToken('12.3', '.')).toBe('12.3');

    // 前导零折叠
    expect(appendCalculatorToken('0', '0')).toBe('0');
    expect(appendCalculatorToken('0', '5')).toBe('5');
    expect(appendCalculatorToken('12+0', '7')).toBe('12+7');

    // 普通操作数最多 2 位小数，乘除系数最多 4 位小数
    expect(appendCalculatorToken('12.34', '5')).toBe('12.34');
    expect(appendCalculatorToken('100×0.875', '5')).toBe('100×0.8755');
    expect(appendCalculatorToken('100×0.8755', '9')).toBe('100×0.8755');
    expect(appendCalculatorToken('100*0.12', '3')).toBe('100*0.123');
    expect(appendCalculatorToken('100/1.2345', '6')).toBe('100/1.2345');

    // 整数位最多 10 位
    expect(appendCalculatorToken('1234567890', '1')).toBe('1234567890');

    // 运算符映射与替换
    expect(appendCalculatorToken('12', '*')).toBe('12×');
    expect(appendCalculatorToken('12', '/')).toBe('12÷');
    expect(appendCalculatorToken('12+', '-')).toBe('12-');
  });

  test('sanitizes desktop amount input and validates expressions uniformly', () => {
    expect(sanitizeAmountInput('¥1,234.56abc')).toBe('1234.56');
    expect(sanitizeAmountInput('-100-20', { allowNegative: false })).toBe('100-20');
    expect(sanitizeAmountInput('-100-20', { allowNegative: true })).toBe('-100-20');
    expect(sanitizeAmountInput('１２．３４')).toBe('12.34');

    expect(validateAmountExpression('', { allowEmpty: true })).toEqual({
      ok: true,
      fen: null,
      formatted: '',
    });
    expect(validateAmountExpression('')).toEqual({
      ok: false,
      error: '请输入有效金额',
    });
    expect(validateAmountExpression('18.5+6')).toEqual({
      ok: true,
      fen: 2450,
      formatted: '24.5',
    });
    expect(validateAmountExpression('0')).toEqual({
      ok: false,
      error: '金额必须大于 0',
    });
    expect(validateAmountExpression('12.345')).toEqual({
      ok: false,
      error: '金额最多支持两位小数',
    });
  });
});

describe('date & recurring utilities', () => {
  test('converts UTC timestamp to Asia/Shanghai biz_date', () => {
    // 2026-05-01T16:30:00Z == 2026-05-02 00:30:00 Asia/Shanghai
    const ts = Date.UTC(2026, 4, 1, 16, 30, 0);
    expect(toBizDate(ts, 'Asia/Shanghai')).toBe('2026-05-02');
    expect(toBizDate(ts, 'UTC')).toBe('2026-05-01');
  });

  test('handles month bounds and month list correctly', () => {
    expect(getMonthBounds('2024-02')).toEqual({
      year: 2024,
      month: 2,
      daysInMonth: 29,
      startDate: '2024-02-01',
      endDate: '2024-02-29',
    });
    expect(listMonthsBack('2026-02', 4)).toEqual([
      '2025-11',
      '2025-12',
      '2026-01',
      '2026-02',
    ]);
    expect(getWeekBounds('2026-12-11')).toEqual({
      startDate: '2026-12-07',
      endDate: '2026-12-13',
    });
    expect(getWeekBounds('2026-12-13')).toEqual({
      startDate: '2026-12-07',
      endDate: '2026-12-13',
    });
    expect(getYearBounds(2026)).toEqual({
      year: 2026,
      startDate: '2026-01-01',
      endDate: '2026-12-31',
    });
  });

  test('clamps monthly and yearly recurring dates at month end', () => {
    expect(
      advanceRecurringDate('2026-01-31', {
        frequency: 'monthly',
        dayOfMonth: 31,
      }),
    ).toBe('2026-02-28');
    expect(
      advanceRecurringDate('2026-02-28', {
        frequency: 'monthly',
        dayOfMonth: 31,
      }),
    ).toBe('2026-03-31');
    expect(
      advanceRecurringDate('2024-02-29', {
        frequency: 'yearly',
        monthOfYear: 2,
        dayOfMonth: 29,
      }),
    ).toBe('2025-02-28');
  });
});

describe('theme palette helpers', () => {
  test('defines 6 distinct palettes for each of the 4 theme styles', () => {
    expect(THEME_STYLES).toHaveLength(4);
    for (const style of THEME_STYLES) {
      const list = THEME_PALETTES_BY_STYLE[style];
      expect(list).toHaveLength(6);
      expect(new Set(list).size).toBe(6);
      expect(list[0]).toBe('default');
      for (const palette of list) {
        expect(isPaletteValidForStyle(style, palette)).toBe(true);
      }
    }
  });

  test('rejects mismatched style-palette pairs and normalizes to default', () => {
    expect(isPaletteValidForStyle('bento', 'matcha')).toBe(true);
    expect(isPaletteValidForStyle('bento', 'vapor_95')).toBe(false);
    expect(isPaletteValidForStyle('precision', 'copper')).toBe(true);
    expect(isPaletteValidForStyle('precision', 'glacier')).toBe(false);
    expect(normalizePaletteForStyle('glass', 'vapor_miami')).toBe('vapor_miami');
    expect(normalizePaletteForStyle('glass', 'matcha')).toBe('default');
    expect(normalizePaletteForStyle('candy', null)).toBe('default');
  });
});

describe('category deterministic ordering utilities', () => {
  const sampleCategories = [
    { id: 'cat_inc_1', parentId: null, type: 'income', name: '工资薪酬', sortOrder: 10, createdAt: 100, isArchived: false },
    { id: 'cat_exp_2', parentId: null, type: 'expense', name: '交通出行', sortOrder: 20, createdAt: 100, isArchived: false },
    { id: 'cat_exp_1', parentId: null, type: 'expense', name: '餐饮美食', sortOrder: 10, createdAt: 100, isArchived: false },
    { id: 'cat_exp_2_c1', parentId: 'cat_exp_2', type: 'expense', name: '地铁公交', sortOrder: 10, createdAt: 100, isArchived: false },
    { id: 'cat_exp_1_c2', parentId: 'cat_exp_1', type: 'expense', name: '咖啡奶茶', sortOrder: 10, createdAt: 100, isArchived: false },
    { id: 'cat_exp_1_c1', parentId: 'cat_exp_1', type: 'expense', name: '三餐外卖', sortOrder: 10, createdAt: 100, isArchived: false },
    { id: 'cat_exp_arch', parentId: null, type: 'expense', name: '已停用大类', sortOrder: 5, createdAt: 50, isArchived: true },
    { id: 'cat_inc_1_c1', parentId: 'cat_inc_1', type: 'income', name: '月度工资', sortOrder: 10, createdAt: 100, isArchived: false },
  ];

  test('breaks ties deterministically via sortOrder -> createdAt -> codepoint id', () => {
    const children = sortChildCategories(sampleCategories, 'cat_exp_1');
    expect(children.map((c) => c.id)).toEqual(['cat_exp_1_c1', 'cat_exp_1_c2']);
    expect(
      compareCategories(
        { id: 'b', parentId: null, type: 'expense', name: 'B', sortOrder: 10, createdAt: 100 },
        { id: 'a', parentId: null, type: 'expense', name: 'A', sortOrder: 10, createdAt: 100 },
      ),
    ).toBeGreaterThan(0);
    // 与 SQLite 默认 BINARY ASC 字节序一致：'B' (66) < 'a' (97)，'_' (95) < 'a' (97)
    expect(
      compareCategories(
        { id: 'cat_B', parentId: null, type: 'expense', name: 'B', sortOrder: 10, createdAt: 100 },
        { id: 'cat_a', parentId: null, type: 'expense', name: 'a', sortOrder: 10, createdAt: 100 },
      ),
    ).toBeLessThan(0);
    expect(
      compareCategories(
        { id: 'cat_1_a', parentId: null, type: 'expense', name: '1_a', sortOrder: 10, createdAt: 100 },
        { id: 'cat_1a', parentId: null, type: 'expense', name: '1a', sortOrder: 10, createdAt: 100 },
      ),
    ).toBeLessThan(0);
  });

  test('groups children directly under their parent without sortOrder collision and partitions expense before income', () => {
    const expenseTree = buildCategoryTreeOptions(sampleCategories, { type: 'expense' });
    expect(expenseTree.map((o) => o.value)).toEqual([
      'cat_exp_1',
      'cat_exp_1_c1',
      'cat_exp_1_c2',
      'cat_exp_2',
      'cat_exp_2_c1',
    ]);
    expect(expenseTree[1]?.label).toBe('└ 三餐外卖');
    expect(expenseTree[1]?.triggerLabel).toBe('餐饮美食 · 三餐外卖');

    const allTree = buildCategoryTreeOptions(sampleCategories, {
      type: 'all',
      includeArchived: true,
      includeSectionHeaders: true,
    });
    expect(allTree.map((o) => o.value)).toEqual([
      'cat_exp_arch',
      'cat_exp_1',
      'cat_exp_1_c1',
      'cat_exp_1_c2',
      'cat_exp_2',
      'cat_exp_2_c1',
      'cat_inc_1',
      'cat_inc_1_c1',
    ]);
    expect(allTree[0]?.sectionHeader).toBe('支出分类');
    expect(allTree[6]?.sectionHeader).toBe('收入分类');
  });

  test('preserves archived category when explicitly requested', () => {
    const tops = sortTopCategories(sampleCategories, {
      type: 'expense',
      preserveIds: ['cat_exp_arch'],
    });
    expect(tops.map((c) => c.id)).toEqual(['cat_exp_arch', 'cat_exp_1', 'cat_exp_2']);
  });
});
