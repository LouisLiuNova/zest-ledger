/**
 * 安全无 eval 的定点四则运算解析器。
 * 内部统一使用 BigInt 定点小数（SCALE = 10^6）进行精确四则计算，彻底避免 0.1 + 0.2 精度漂移。
 */

const SCALE = 1_000_000n; // 内部精度 10^-6 元
const MAX_ABS_FEN = 900_000_000_000n;

type Token =
  | { kind: 'num'; value: bigint }
  | { kind: 'op'; value: '+' | '-' | '*' | '/' }
  | { kind: 'paren'; value: '(' | ')' };

function toHalfWidth(raw: string): string {
  return raw
    .replace(/[\uFF10-\uFF19]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/．/g, '.')
    .replace(/＋/g, '+')
    .replace(/－/g, '-')
    .replace(/（/g, '(')
    .replace(/）/g, ')');
}

export function normalizeExpression(raw: string): string {
  return toHalfWidth(raw)
    .replace(/\s+/g, '')
    .replace(/[,，¥￥]/g, '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/');
}

/**
 * 桌面端输入框实时字符清洗：全角转半角、去除货币符号与千分位逗号、仅保留数字与运算符
 */
export function sanitizeAmountInput(
  raw: string,
  options: { allowNegative?: boolean } = {},
): string {
  const { allowNegative = false } = options;
  let cleaned = toHalfWidth(raw)
    .replace(/[,，¥￥]/g, '')
    .replace(/[^0-9.+\-×÷*/()\s]/g, '');
  if (!allowNegative) {
    cleaned = cleaned.replace(/^-+/, '');
  }
  return cleaned;
}

/**
 * 统一内置数字键盘与物理键盘的按键拼接规则：
 * - 禁止同一操作数重复小数点；空串/运算符后按 . 自动补 0.
 * - 自动折叠当前操作数无意义前导零（005 -> 5）
 * - 普通操作数小数位最多 maxDecimals（默认 2），紧跟 ×/÷ 后的系数最多 factorMaxDecimals（默认 4）
 * - 整数位最多 maxIntDigits（默认 10，匹配 90 亿元上限）
 */
export function appendCalculatorToken(
  current: string,
  token: string,
  options: {
    allowNegative?: boolean;
    maxDecimals?: number;
    factorMaxDecimals?: number;
    maxIntDigits?: number;
  } = {},
): string {
  const {
    allowNegative = false,
    maxDecimals = 2,
    factorMaxDecimals = 4,
    maxIntDigits = 10,
  } = options;

  const mappedToken = token === '*' ? '×' : token === '/' ? '÷' : token;

  if (mappedToken === '.') {
    if (!current || current === '-') {
      return `${current}0.`;
    }
    const parts = current.split(/[+\-×÷*/]/);
    const lastPart = parts[parts.length - 1] ?? '';
    if (lastPart.includes('.')) return current;
    if (!lastPart) {
      return `${current}0.`;
    }
    return `${current}.`;
  }

  if (mappedToken === '+' || mappedToken === '-' || mappedToken === '×' || mappedToken === '÷') {
    if (!current) {
      return mappedToken === '-' && allowNegative ? '-' : '';
    }
    if (current === '-') {
      return mappedToken === '+' ? '' : '-';
    }
    if (/[+\-×÷*/]$/.test(current)) {
      return current.slice(0, -1) + mappedToken;
    }
    return current + mappedToken;
  }

  if (/^[0-9]$/.test(mappedToken)) {
    let lastOpIdx = -1;
    for (let i = current.length - 1; i >= 0; i -= 1) {
      const ch = current[i]!;
      if (ch === '+' || ch === '-' || ch === '×' || ch === '÷' || ch === '*' || ch === '/') {
        lastOpIdx = i;
        break;
      }
    }
    const lastPart = current.slice(lastOpIdx + 1);
    const prevOp = lastOpIdx >= 0 ? current[lastOpIdx]! : '';
    const decLimit =
      prevOp === '×' || prevOp === '÷' || prevOp === '*' || prevOp === '/'
        ? factorMaxDecimals
        : maxDecimals;

    if (lastPart.includes('.')) {
      const frac = lastPart.slice(lastPart.indexOf('.') + 1);
      if (frac.length >= decLimit) return current;
      return current + mappedToken;
    }

    if (lastPart === '0') {
      if (mappedToken === '0') return current;
      return current.slice(0, -1) + mappedToken;
    }

    if (lastPart.length >= maxIntDigits) return current;
    return current + mappedToken;
  }

  return current;
}

export function hasPendingOperator(raw: string): boolean {
  const norm = normalizeExpression(raw);
  if (!norm) return false;
  // 去掉开头的正负号，看中间或末尾是否存在运算符
  const withoutLeadingSign = /^[+-]/.test(norm) ? norm.slice(1) : norm;
  return /[+\-*/()]/.test(withoutLeadingSign);
}

function parseFixedDecimal(numStr: string): bigint {
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(numStr)) {
    throw new Error(`非法数字: ${numStr}`);
  }
  const [intRaw = '0', fracRaw = ''] = numStr.split('.');
  if (fracRaw.length > 6) {
    throw new Error('小数位数过多（最多支持 6 位中间精度）');
  }
  const intPart = BigInt(intRaw || '0');
  const fracPart = BigInt(fracRaw.padEnd(6, '0'));
  return intPart * SCALE + fracPart;
}

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i]!;

    if (ch === '(' || ch === ')') {
      tokens.push({ kind: 'paren', value: ch });
      i += 1;
      continue;
    }

    // 处理一元正负号（位于开头、左括号后、或另一运算符后）
    const prev = tokens[tokens.length - 1];
    const isUnary =
      (ch === '+' || ch === '-') &&
      (!prev || prev.kind === 'op' || (prev.kind === 'paren' && prev.value === '('));

    if (isUnary) {
      let j = i + 1;
      let numChars = '';
      while (j < expr.length && /[\d.]/.test(expr[j]!)) {
        numChars += expr[j]!;
        j += 1;
      }
      if (!numChars) {
        // 支持 -(a+b) 转化为 0 - (a+b)
        if (expr[j] === '(') {
          tokens.push({ kind: 'num', value: 0n });
          tokens.push({ kind: 'op', value: ch });
          i += 1;
          continue;
        }
        throw new Error('表达式格式不完整');
      }
      const val = parseFixedDecimal(numChars);
      tokens.push({ kind: 'num', value: ch === '-' ? -val : val });
      i = j;
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push({ kind: 'op', value: ch });
      i += 1;
      continue;
    }

    if (/[\d.]/.test(ch)) {
      let j = i;
      let numChars = '';
      while (j < expr.length && /[\d.]/.test(expr[j]!)) {
        numChars += expr[j]!;
        j += 1;
      }
      tokens.push({ kind: 'num', value: parseFixedDecimal(numChars) });
      i = j;
      continue;
    }

    throw new Error(`包含不支持的字符: ${ch}`);
  }

  return tokens;
}

/**
 * 递归下降求值，返回定点 BigInt（SCALE = 10^6）
 */
function evaluateTokens(tokens: Token[]): bigint {
  let pos = 0;

  function peek(): Token | undefined {
    return tokens[pos];
  }

  function consume(): Token {
    const t = tokens[pos];
    if (!t) throw new Error('表达式意外结束');
    pos += 1;
    return t;
  }

  function parseExpression(): bigint {
    let left = parseTerm();
    while (true) {
      const next = peek();
      if (next && next.kind === 'op' && (next.value === '+' || next.value === '-')) {
        consume();
        const right = parseTerm();
        left = next.value === '+' ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  }

  function parseTerm(): bigint {
    let left = parseFactor();
    while (true) {
      const next = peek();
      if (next && next.kind === 'op' && (next.value === '*' || next.value === '/')) {
        consume();
        const right = parseFactor();
        if (next.value === '*') {
          left = (left * right) / SCALE;
        } else {
          if (right === 0n) {
            throw new Error('除数不能为 0');
          }
          // 四舍五入到 10^-6 精度
          const absNum = left < 0n ? -left : left;
          const absDen = right < 0n ? -right : right;
          const sign = (left < 0n) !== (right < 0n) ? -1n : 1n;
          const scaled = (absNum * SCALE * 2n + absDen) / (2n * absDen);
          left = sign * scaled;
        }
      } else {
        break;
      }
    }
    return left;
  }

  function parseFactor(): bigint {
    const t = peek();
    if (!t) {
      throw new Error('表达式缺少操作数');
    }
    if (t.kind === 'num') {
      consume();
      return t.value;
    }
    if (t.kind === 'paren' && t.value === '(') {
      consume();
      const val = parseExpression();
      const closing = peek();
      if (!closing || closing.kind !== 'paren' || closing.value !== ')') {
        throw new Error('括号不匹配');
      }
      consume();
      return val;
    }
    throw new Error('表达式语法错误');
  }

  const result = parseExpression();
  if (pos !== tokens.length) {
    throw new Error('表达式存在多余符号');
  }
  return result;
}

/**
 * 将算式求值并四舍五入转换为整数“分”（默认要求严格正数，allowZero 可放行 0）。
 * 默认 strictPlainDecimals = true：无四则运算符的纯数字最多支持两位小数；含运算符算式保留 6 位中间精度。
 */
export function evaluateExpressionToFen(
  raw: string,
  options: { allowZero?: boolean; allowNegative?: boolean; strictPlainDecimals?: boolean } = {},
): number {
  const { allowZero = false, allowNegative = false, strictPlainDecimals = true } = options;
  const norm = normalizeExpression(raw);
  if (!norm) {
    throw new Error('请输入金额');
  }
  if (strictPlainDecimals && !hasPendingOperator(norm)) {
    const unsigned = norm.replace(/^[+-]/, '');
    const dotIdx = unsigned.indexOf('.');
    if (dotIdx !== -1 && unsigned.indexOf('.', dotIdx + 1) === -1) {
      const frac = unsigned.slice(dotIdx + 1);
      if (frac.length > 2) {
        throw new Error('金额最多支持两位小数');
      }
    }
  }
  const tokens = tokenize(norm);
  if (tokens.length === 0) {
    throw new Error('请输入金额');
  }

  const fixed = evaluateTokens(tokens); // 10^-6 元
  // 转成分（10^-2 元），即除以 10^4 并四舍五入
  const divisor = 10_000n;
  const absFixed = fixed < 0n ? -fixed : fixed;
  const sign = fixed < 0n ? -1n : 1n;
  const roundedAbsFen = (absFixed + divisor / 2n) / divisor;
  const fenBig = sign * roundedAbsFen;

  if (fenBig < 0n && !allowNegative) {
    throw new Error('金额不能为负数');
  }
  if (fenBig === 0n && !allowZero) {
    throw new Error('金额必须大于 0');
  }
  if (roundedAbsFen > MAX_ABS_FEN) {
    throw new Error('金额超出安全范围');
  }

  return Number(fenBig);
}

function formatFenToTrimmedYuan(fen: number): string {
  const absFen = Math.abs(fen);
  const intPart = Math.floor(absFen / 100);
  const fracPart = absFen % 100;
  const sign = fen < 0 ? '-' : '';
  if (fracPart === 0) return `${sign}${intPart}`;
  const fracStr = String(fracPart).padStart(2, '0').replace(/0+$/, '');
  return `${sign}${intPart}.${fracStr}`;
}

/**
 * 将算式求值为标准两位小数元字符串（用于计算器显示回填）
 */
export function evaluateExpressionToYuanString(
  raw: string,
  options: { allowZero?: boolean; allowNegative?: boolean; strictPlainDecimals?: boolean } = {},
): string {
  const fen = evaluateExpressionToFen(raw, options);
  return formatFenToTrimmedYuan(fen);
}

/**
 * 统一封装金额/算式输入校验与格式化，避免各业务页面重复 try/catch
 */
export function validateAmountExpression(
  raw: string,
  options: {
    allowZero?: boolean;
    allowNegative?: boolean;
    allowEmpty?: boolean;
    strictPlainDecimals?: boolean;
  } = {},
): { ok: true; fen: number | null; formatted: string } | { ok: false; error: string } {
  const {
    allowZero = false,
    allowNegative = false,
    allowEmpty = false,
    strictPlainDecimals = true,
  } = options;
  const trimmed = raw.trim();
  if (!trimmed) {
    if (allowEmpty) {
      return { ok: true, fen: null, formatted: '' };
    }
    return { ok: false, error: '请输入有效金额' };
  }
  try {
    const fen = evaluateExpressionToFen(trimmed, {
      allowZero,
      allowNegative,
      strictPlainDecimals,
    });
    return { ok: true, fen, formatted: formatFenToTrimmedYuan(fen) };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : '请输入有效金额' };
  }
}
