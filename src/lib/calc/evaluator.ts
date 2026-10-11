// Safe recursive-descent evaluator. Never uses eval() / new Function().
// Precedence (high -> low): parentheses, postfix %, ^ (right-assoc), unary +/-, * /, + -.

export class CalcError extends Error {}

type Tok =
  | { t: "num"; v: number }
  | { t: "op"; v: "+" | "-" | "*" | "/" | "^" | "%" }
  | { t: "lp" }
  | { t: "rp" }
  | { t: "sqrt" };

export function tokenize(input: string): Tok[] {
  const s = input.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/√/g, "sqrt");
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i]!;
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j]!)) j++;
      const raw = s.slice(i, j);
      if ((raw.match(/\./g) || []).length > 1 || raw === ".") throw new CalcError("Invalid number");
      out.push({ t: "num", v: parseFloat(raw) });
      i = j; continue;
    }
    if ("+-*/^%".includes(c)) { out.push({ t: "op", v: c as never }); i++; continue; }
    if (c === "(") { out.push({ t: "lp" }); i++; continue; }
    if (c === ")") { out.push({ t: "rp" }); i++; continue; }
    if (s.startsWith("sqrt", i)) { out.push({ t: "sqrt" }); i += 4; continue; }
    throw new CalcError(`Unexpected character "${c}"`);
  }
  return out;
}

export function evaluate(input: string): number {
  const toks = tokenize(input);
  if (toks.length === 0) throw new CalcError("Incomplete expression");
  const open = toks.filter((t) => t.t === "lp").length;
  const close = toks.filter((t) => t.t === "rp").length;
  if (open !== close) throw new CalcError("Unmatched parentheses");
  let p = 0;
  const peek = () => toks[p];
  const isOp = (v: string) => { const t = peek(); return t?.t === "op" && t.v === v; };

  function expr(): number {
    let v = term();
    while (isOp("+") || isOp("-")) {
      const op = (toks[p++] as { v: string }).v;
      const r = term();
      v = op === "+" ? v + r : v - r;
    }
    return v;
  }
  function term(): number {
    let v = unary();
    while (isOp("*") || isOp("/")) {
      const op = (toks[p++] as { v: string }).v;
      const r = unary();
      if (op === "/") {
        if (r === 0) throw new CalcError("Cannot divide by zero");
        v = v / r;
      } else v = v * r;
    }
    return v;
  }
  function unary(): number {
    if (isOp("-")) { p++; return -unary(); }
    if (isOp("+")) { p++; return unary(); }
    return power();
  }
  function power(): number {
    const base = postfix();
    if (isOp("^")) { p++; return Math.pow(base, unary()); }
    return base;
  }
  function postfix(): number {
    let v = primary();
    while (isOp("%")) { p++; v = v / 100; }
    return v;
  }
  function primary(): number {
    const t = peek();
    if (!t) throw new CalcError("Incomplete expression");
    if (t.t === "num") { p++; return t.v; }
    if (t.t === "lp") {
      p++;
      if (peek()?.t === "rp") throw new CalcError("Incomplete expression");
      const v = expr();
      if (peek()?.t !== "rp") throw new CalcError("Unmatched parentheses");
      p++;
      return v;
    }
    if (t.t === "sqrt") {
      p++;
      const v = postfix();
      if (v < 0) throw new CalcError("Cannot take square root of a negative number");
      return Math.sqrt(v);
    }
    throw new CalcError("Incomplete expression");
  }

  const result = expr();
  if (p < toks.length) {
    const t = toks[p]!;
    throw new CalcError(t.t === "rp" ? "Unmatched parentheses" : "Invalid expression");
  }
  if (!Number.isFinite(result)) throw new CalcError("Result is too large");
  return result;
}

export function formatNumber(n: number): string {
  if (Object.is(n, -0) || n === 0) return "0";
  const clean = Number(n.toPrecision(12));
  const abs = Math.abs(clean);
  if (abs >= 1e15 || abs < 1e-9) return clean.toExponential(6).replace(/\.?0+e/, "e");
  return String(clean);
}
