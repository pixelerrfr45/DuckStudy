type Value = { x: number; n: number };
const num = (n: number) => Number(n.toPrecision(11)).toString();
const value = (n: number, x = 0) => ({ n, x });
const format = ({ n, x }: Value) => !x ? num(n) : `${x === 1 ? '' : x === -1 ? '−' : num(x)}x${n ? (n < 0 ? ' − ' : ' + ') + num(Math.abs(n)) : ''}`;

// A deliberately small expression grammar. Values represent ax + b, so linear
// equations work without executing arbitrary expressions from study notes.
export function mathAnswer(input: string, steps: boolean): string | undefined {
  const expr = input.toLowerCase().replace(/^(?:what(?:’s|'s| is)|calculate|solve(?: for x)?|simplify|evaluate|find)\s*:?\s*/i, '')
    .replace(/\s*[?!.]$/, '').replaceAll('÷', '/').replaceAll('−', '-').replaceAll('×', '*')
    .replace(/(\d)\s*x\s+(?=\d)/g, '$1*').replace(/(\d)%\s*of\s*/g, '$1%*').replace(/sqrt/g, '√').replace(/\s/g, '');
  if (expr.length > 180 || !/[0-9]/.test(expr) || /[^\d.=+\-*/^()x%√]/.test(expr)) return;
  const log: string[] = [];
  const fail = (s = 'Check the operators and parentheses, then try again.') => { throw Error(s); };
  const parse = (s: string) => {
    const t = s.match(/\d+(?:\.\d*)?|\.\d+|./g) || [];
    let i = 0;
    function read(min = 0): Value {
      const a = t[i++];
      let left: Value;
      if (a === '(') {
        left = read();
        if (t[i++] !== ')') fail();
      } else if (a === 'x') left = value(0, 1);
      else if (a === '-' || a === '+') {
        const part = read(3);
        left = a === '-' ? value(-part.n, -part.x) : part;
      } else if (a === '√') {
        const part = read(4);
        if (part.n < 0 || part.x) fail('Use a nonnegative number under the square root.');
        left = value(Math.sqrt(part.n));
        log.push(`√${num(part.n)} = ${format(left)}`);
      } else if (Number.isFinite(Number(a))) left = value(Number(a));
      else return fail();
      while (i < t.length) {
        const implicit = t[i] === 'x' || t[i] === '(';
        const op = implicit ? '*' : t[i];
        const rank = op === '%' ? 4 : op === '^' ? 3 : op === '*' || op === '/' ? 2 : op === '+' || op === '-' ? 1 : -1;
        if (rank < min) break;
        if (!implicit) i++;
        const b = op === '%' ? value(100) : read(rank + (op === '^' ? 0 : 1));
        const old = left;
        if ((op === '^' && (b.x || left.x)) || (op === '*' && b.x && left.x) || (op === '/' && b.x)) fail('I can solve linear equations here. Try an example like 3x + 2 = 14.');
        if (op === '/' && !b.n) fail('Division by zero is undefined. A divisor must be nonzero.');
        if (op === '+') left = value(left.n + b.n, left.x + b.x);
        if (op === '-') left = value(left.n - b.n, left.x - b.x);
        if (op === '*') left = value(left.n * b.n, left.x * b.n + left.n * b.x);
        if (op === '/' || op === '%') left = value(left.n / b.n, left.x / b.n);
        if (op === '^') left = value(left.n ** b.n);
        if (!Number.isFinite(left.n + left.x)) fail('That result is outside the range of this calculator.');
        const group = (part: Value) => part.x && part.n ? `(${format(part)})` : format(part);
        log.push(`${group(old)} ${{ '*': '×', '/': '÷', '%': '÷' }[op] || op} ${group(b)} = ${format(left)}`);
      }
      return left;
    }
    const result = read();
    if (i < t.length) fail();
    return result;
  };
  try {
    const parts = expr.split('=');
    if (parts.length > 2) fail();
    const left = parse(parts[0]);
    let result = format(left);
    if (parts[1]) {
      const right = parse(parts[1]);
      const x = left.x - right.x, n = right.n - left.n;
      log.length = 0;
      log.push(`Simplify both sides: ${format(left)} = ${format(right)}`);
      if (!x) return n === 0 ? 'Both sides are equal.' : 'No solution. The two sides differ by a nonzero constant.';
      log.push(`Collect x terms on the left and numbers on the right: ${format(value(0, x))} = ${num(n)}`);
      if (!Number.isFinite(n / x)) fail();
      result = `x = ${num(n / x)}`;
      if (x !== 1) log.push(`Divide both sides by ${num(x)}: ${result}`);
    }
    return `Answer: ${result}` + (steps && log.length ? '\n\n' + log.map((item, i) => `${i + 1}. ${item}`).join('\n') : '');
  } catch (e) { return (e as Error).message; }
}
