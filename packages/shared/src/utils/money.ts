const MAX_SAFE_FEN = 900_000_000_000; // 90 亿元（安全整数范围内）

/**
 * 严格将人民币“元”字符串或安全数值转换为整数“分”（零浮点误差）
 */
export function parseYuanToFen(input: string | number): number {
  const raw = typeof input === 'number' ? String(input) : input;
  const trimmed = raw.trim().replace(/,/g, '');
  if (!trimmed) {
    throw new Error('金额不能为空');
  }

  const match = /^([+-])?(\d+)(?:\.(\d+))?$/.exec(trimmed);
  if (!match) {
    throw new Error('金额格式不正确');
  }

  const sign = match[1] === '-' ? -1 : 1;
  const intPart = match[2] ?? '0';
  const fracPart = match[3] ?? '';

  if (fracPart.length > 2) {
    throw new Error('金额最多支持两位小数');
  }

  const paddedFrac = fracPart.padEnd(2, '0');
  const fen = sign * (Number(intPart) * 100 + Number(paddedFrac));

  if (!Number.isSafeInteger(fen) || Math.abs(fen) > MAX_SAFE_FEN) {
    throw new Error('金额超出安全范围');
  }

  return fen;
}

/**
 * 将整数“分”格式化为带两位小数的元字符串（例如 4550 -> "45.50"）
 */
export function formatFenToYuan(
  fen: number,
  options: { withSymbol?: boolean; withGrouping?: boolean; trimZeroDecimals?: boolean } = {},
): string {
  const { withSymbol = false, withGrouping = true, trimZeroDecimals = false } = options;
  const safeFen = Math.trunc(fen);
  const isNegative = safeFen < 0;
  const absFen = Math.abs(safeFen);
  const yuanInt = Math.floor(absFen / 100);
  const cents = String(absFen % 100).padStart(2, '0');

  const intStr = withGrouping ? yuanInt.toLocaleString('en-US') : String(yuanInt);
  const numberStr =
    trimZeroDecimals && cents === '00' ? intStr : `${intStr}.${cents}`;

  const prefix = isNegative ? '-' : '';
  return withSymbol ? `${prefix}¥${numberStr}` : `${prefix}${numberStr}`;
}

/**
 * 格式化带正负号的金额，用于流水与净变动展示
 */
export function formatSignedFen(
  fen: number,
  options: { withSymbol?: boolean; forcePlus?: boolean } = {},
): string {
  const { withSymbol = true, forcePlus = true } = options;
  if (fen === 0) {
    return formatFenToYuan(0, { withSymbol });
  }
  const absFormatted = formatFenToYuan(Math.abs(fen), { withSymbol });
  if (fen < 0) {
    return `-${absFormatted}`;
  }
  return forcePlus ? `+${absFormatted}` : absFormatted;
}

/**
 * 判断输入数字字符串或算式是否合法用于货币显示
 */
export function fenToInputString(fen: number): string {
  const absFen = Math.abs(Math.trunc(fen));
  const sign = fen < 0 ? '-' : '';
  const intPart = Math.floor(absFen / 100);
  const fracPart = absFen % 100;
  if (fracPart === 0) {
    return `${sign}${intPart}`;
  }
  const fracStr = String(fracPart).padStart(2, '0').replace(/0+$/, '');
  return `${sign}${intPart}.${fracStr}`;
}
