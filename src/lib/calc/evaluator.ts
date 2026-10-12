// Safe recursive-descent evaluator. Never uses eval() / new Function().
// Precedence (high -> low): parentheses, postfix %, ^ (right-assoc), unary +/-, * /, + -.

export class CalcError extends Error {}

type Tok =
  | { t: "num"; v: number }
  | { t: "op"; v: "+" | "-" | "*" | "/" | "^" | "%" }
  | { t: "lp" }
  | { t: "rp" }
  | { t: "fn"; v: string }
  | { t: "fact" };

const FUNCS = ["sqrt", "asin", "acos", "atan", "sin", "cos", "tan", "log", "ln", "abs"];
export type AngleMode = "deg" | "rad";

export function tokenize(input: string): Tok[] {
  const s = input.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/√/g, "sqrt").replace(/π/g, "pi");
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
    if (c === "!") { out.push({ t: "fact" }); i++; continue; }
    if (/[a-z]/i.test(c)) {
      let j = i;
      while (j < s.length && /[a-z]/i.test(s[j]!)) j++;
      const w = s.slice(i, j).toLowerCase();
      if (w === "pi") out.push({ t: "num", v: Math.PI });
      else if (w === "e") out.push({ t: "num", v: Math.E });
      else if (FUNCS.includes(w)) out.push({ t: "fn", v: w });
      else throw new CalcError(`Unknown function "${w}"`);
      i = j; continue;
    }
    throw new CalcError(`Unexpected character "${c}"`);
  }
  return out;
}

export function evaluate(input: string, angle: AngleMode = "deg"): number {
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
    for (;;) {
      if (isOp("%")) { p++; v = v / 100; }
      else if (peek()?.t === "fact") { p++; v = factorial(v); }
      else break;
    }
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
    if (t.t === "fn") {
      p++;
      return applyFn(t.v, postfix(), angle);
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

function factorial(n: number): number {
  if (n < 0 || !Number.isInteger(n)) throw new CalcError("Factorial needs a whole number ≥ 0");
  if (n > 170) throw new CalcError("Result is too large");
  let r = 1;
  for (let k = 2; k <= n; k++) r *= k;
  return r;
}

function applyFn(name: string, v: number, angle: AngleMode): number {
  const toRad = (x: number) => (angle === "deg" ? (x * Math.PI) / 180 : x);
  const fromRad = (x: number) => (angle === "deg" ? (x * 180) / Math.PI : x);
  const clean = (x: number) => (Math.abs(x) < 1e-12 ? 0 : x);
  switch (name) {
    case "sqrt":
      if (v < 0) throw new CalcError("Cannot take square root of a negative number");
      return Math.sqrt(v);
    case "sin": return clean(Math.sin(toRad(v)));
    case "cos": return clean(Math.cos(toRad(v)));
    case "tan": {
      if (angle === "deg" && Math.abs(((v % 180) + 180) % 180 - 90) < 1e-9) throw new CalcError("tan is undefined here");
      return clean(Math.tan(toRad(v)));
    }
    case "asin": case "acos":
      if (v < -1 || v > 1) throw new CalcError(`${name} needs a value between -1 and 1`);
      return fromRad(name === "asin" ? Math.asin(v) : Math.acos(v));
    case "atan": return fromRad(Math.atan(v));
    case "log": case "ln":
      if (v <= 0) throw new CalcError("Logarithm needs a positive number");
      return name === "log" ? Math.log10(v) : Math.log(v);
    case "abs": return Math.abs(v);
  }
  throw new CalcError("Invalid expression");
}
