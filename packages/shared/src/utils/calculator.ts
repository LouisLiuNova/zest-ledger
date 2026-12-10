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

export function normalizeExpression(raw: string): string {
  return raw
    .replace(/\s+/g, '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/－/g, '-')
    .replace(/＋/g, '+');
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
 * 将算式求值并四舍五入转换为整数“分”（默认要求严格正数，allowZero 可放行 0）
 */
export function evaluateExpressionToFen(
  raw: string,
  options: { allowZero?: boolean; allowNegative?: boolean } = {},
): number {
  const { allowZero = false, allowNegative = false } = options;
  const norm = normalizeExpression(raw);
  if (!norm) {
    throw new Error('请输入金额');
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

/**
 * 将算式求值为标准两位小数元字符串（用于计算器显示回填）
 */
export function evaluateExpressionToYuanString(
  raw: string,
  options: { allowZero?: boolean; allowNegative?: boolean } = {},
): string {
  const fen = evaluateExpressionToFen(raw, options);
  const absFen = Math.abs(fen);
  const intPart = Math.floor(absFen / 100);
  const fracPart = absFen % 100;
  const sign = fen < 0 ? '-' : '';
  if (fracPart === 0) return `${sign}${intPart}`;
  const fracStr = String(fracPart).padStart(2, '0').replace(/0+$/, '');
  return `${sign}${intPart}.${fracStr}`;
}
