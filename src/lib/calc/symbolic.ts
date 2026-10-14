// Small symbolic engine for expressions in x: parse, evaluate, differentiate,
// integrate (common forms) and numeric fallbacks. No eval/new Function.
import { CalcError } from "./evaluator";

export type Node =
  | { k: "num"; v: number }
  | { k: "x" }
  | { k: "op"; op: "+" | "-" | "*" | "/" | "^"; a: Node; b: Node }
  | { k: "neg"; a: Node }
  | { k: "fn"; f: string; a: Node };

const FNS = ["sqrt", "sin", "cos", "tan", "ln", "log", "exp", "abs"];

export function parseX(src: string): Node {
  const s = src.replace(/\s+/g, "").replace(/×/g, "*").replace(/÷/g, "/").replace(/π/g, "pi").replace(/−/g, "-").toLowerCase();
  if (!s) throw new CalcError("Enter a function of x");
  let i = 0;
  const peek = () => s[i] ?? "";
  const startsPrimary = () => /[0-9.x(a-z]/.test(peek());
  function expr(): Node {
    let n = term();
    while (peek() === "+" || peek() === "-") { const op = s[i++] as "+" | "-"; n = { k: "op", op, a: n, b: term() }; }
    return n;
  }
  function term(): Node {
    let n = unary();
    for (;;) {
      if (peek() === "*" || peek() === "/") { const op = s[i++] as "*" | "/"; n = { k: "op", op, a: n, b: unary() }; }
      else if (startsPrimary()) n = { k: "op", op: "*", a: n, b: power() }; // implicit 3x
      else return n;
    }
  }
  function unary(): Node {
    if (peek() === "-") { i++; return { k: "neg", a: unary() }; }
    if (peek() === "+") { i++; return unary(); }
    return power();
  }
  function power(): Node {
    const b = primary();
    if (peek() === "^") { i++; return { k: "op", op: "^", a: b, b: unary() }; }
    return b;
  }
  function primary(): Node {
    const c = peek();
    if (/[0-9.]/.test(c)) {
      const m = s.slice(i).match(/^\d*\.?\d+(e[+-]?\d+)?/);
      if (!m) throw new CalcError("Invalid number");
      i += m[0].length; return { k: "num", v: parseFloat(m[0]) };
    }
    if (c === "(") { i++; const n = expr(); if (peek() !== ")") throw new CalcError("Unmatched parenthesis"); i++; return n; }
    if (/[a-z]/.test(c)) {
      const w = s.slice(i).match(/^[a-z]+/)![0];
      const f = FNS.find((fn) => w.startsWith(fn));
      if (f) {
        i += f.length;
        if (peek() !== "(") throw new CalcError(`${f} needs parentheses`);
        i++; const a = expr(); if (peek() !== ")") throw new CalcError("Unmatched parenthesis"); i++;
        return { k: "fn", f, a };
      }
      if (w.startsWith("pi")) { i += 2; return { k: "num", v: Math.PI }; }
      if (c === "x") { i++; return { k: "x" }; }
      if (c === "e") { i++; return { k: "num", v: Math.E }; }
      throw new CalcError(`Unknown name "${w}"`);
    }
    throw new CalcError(c ? `Unexpected "${c}"` : "Incomplete expression");
  }
  const n = expr();
  if (i < s.length) throw new CalcError(`Unexpected "${s[i]}"`);
  return n;
}

export function evalX(n: Node, x: number): number {
  switch (n.k) {
    case "num": return n.v;
    case "x": return x;
    case "neg": return -evalX(n.a, x);
    case "op": {
      const a = evalX(n.a, x), b = evalX(n.b, x);
      return n.op === "+" ? a + b : n.op === "-" ? a - b : n.op === "*" ? a * b : n.op === "/" ? a / b : Math.pow(a, b);
    }
    case "fn": {
      const a = evalX(n.a, x);
      switch (n.f) {
        case "sqrt": return Math.sqrt(a); case "sin": return Math.sin(a); case "cos": return Math.cos(a);
        case "tan": return Math.tan(a); case "ln": return Math.log(a); case "log": return Math.log10(a);
        case "exp": return Math.exp(a); default: return Math.abs(a);
      }
    }
  }
}

const num = (v: number): Node => ({ k: "num", v });
const isNum = (n: Node, v?: number) => n.k === "num" && (v === undefined || Math.abs(n.v - v) < 1e-12);
const hasX = (n: Node): boolean => n.k === "x" || (n.k === "num" ? false : n.k === "op" ? hasX(n.a) || hasX(n.b) : hasX(n.a));

function op(o: "+" | "-" | "*" | "/" | "^", a: Node, b: Node): Node {
  if (a.k === "num" && b.k === "num") {
    const v = evalX({ k: "op", op: o, a, b }, 0);
    if (Number.isFinite(v) && Math.abs(v - Math.round(v * 1e9) / 1e9) < 1e-12) return num(v);
  }
  if (o === "+") { if (isNum(a, 0)) return b; if (isNum(b, 0)) return a; }
  if (o === "-") { if (isNum(b, 0)) return a; if (isNum(a, 0)) return neg(b); }
  if (o === "*") {
    if (isNum(a, 0) || isNum(b, 0)) return num(0);
    if (isNum(a, 1)) return b; if (isNum(b, 1)) return a;
    if (b.k === "num" && a.k !== "num") return op("*", b, a);
    if (a.k === "num" && b.k === "op" && b.op === "*" && b.a.k === "num") return op("*", num(a.v * b.a.v), b.b);
  }
  if (o === "/") { if (isNum(a, 0)) return num(0); if (isNum(b, 1)) return a; }
  if (o === "^") { if (isNum(b, 0)) return num(1); if (isNum(b, 1)) return a; }
  return { k: "op", op: o, a, b };
}
const neg = (a: Node): Node => (a.k === "num" ? num(-a.v) : a.k === "neg" ? a.a : { k: "neg", a });
const fn = (f: string, a: Node): Node => ({ k: "fn", f, a });

export function diff(n: Node): Node {
  switch (n.k) {
    case "num": return num(0);
    case "x": return num(1);
    case "neg": return neg(diff(n.a));
    case "op": {
      const { a, b } = n;
      if (n.op === "+" || n.op === "-") return op(n.op, diff(a), diff(b));
      if (n.op === "*") return op("+", op("*", diff(a), b), op("*", a, diff(b)));
      if (n.op === "/") return op("/", op("-", op("*", diff(a), b), op("*", a, diff(b))), op("^", b, num(2)));
      if (!hasX(b)) return op("*", op("*", b, op("^", a, op("-", b, num(1)))), diff(a));
      if (!hasX(a)) return op("*", op("*", n, fn("ln", a)), diff(b));
      return op("*", n, diff(op("*", b, fn("ln", a))));
    }
    case "fn": {
      const u = n.a, du = diff(u);
      const outer: Node = (() => {
        switch (n.f) {
          case "sin": return fn("cos", u);
          case "cos": return neg(fn("sin", u));
          case "tan": return op("/", num(1), op("^", fn("cos", u), num(2)));
          case "ln": return op("/", num(1), u);
          case "log": return op("/", num(1), op("*", u, fn("ln", num(10))));
          case "exp": return fn("exp", u);
          case "sqrt": return op("/", num(1), op("*", num(2), fn("sqrt", u)));
          default: return op("/", u, fn("abs", u));
        }
      })();
      return op("*", outer, du);
    }
  }
}

/** Antiderivative for common forms (linear combos of c·xⁿ, sin/cos/exp of ax+b, 1/x). Null if unsupported. */
export function integrate(n: Node): Node | null {
  if (!hasX(n)) return op("*", n, { k: "x" });
  if (n.k === "x") return op("/", op("^", { k: "x" }, num(2)), num(2));
  if (n.k === "neg") { const r = integrate(n.a); return r && neg(r); }
  if (n.k === "op") {
    if (n.op === "+" || n.op === "-") { const a = integrate(n.a), b = integrate(n.b); return a && b ? op(n.op, a, b) : null; }
    if (n.op === "*") {
      if (!hasX(n.a)) { const r = integrate(n.b); return r && op("*", n.a, r); }
      if (!hasX(n.b)) { const r = integrate(n.a); return r && op("*", n.b, r); }
      return null;
    }
    if (n.op === "/") {
      if (!hasX(n.b)) { const r = integrate(n.a); return r && op("/", r, n.b); }
      if (!hasX(n.a) && n.b.k === "x") return op("*", n.a, fn("ln", fn("abs", { k: "x" })));
      return null;
    }
    if (n.op === "^" && n.a.k === "x" && n.b.k === "num") {
      if (isNum(n.b, -1)) return fn("ln", fn("abs", { k: "x" }));
      return op("/", op("^", { k: "x" }, num(n.b.v + 1)), num(n.b.v + 1));
    }
    if (n.op === "^" && !hasX(n.a) && linear(n.b)) {
      return op("/", n, op("*", fn("ln", n.a), num(linear(n.b)!)));
    }
    return null;
  }
  if (n.k === "fn") {
    const a = linear(n.a);
    if (a === null) return null;
    const u = n.a;
    const r = n.f === "sin" ? neg(fn("cos", u)) : n.f === "cos" ? fn("sin", u) : n.f === "exp" ? fn("exp", u) : null;
    return r && (a === 1 ? r : op("/", r, num(a)));
  }
  return null;
}
/** If n is a·x+b, returns a; else null. */
function linear(n: Node): number | null {
  const d = diff(n);
  if (!hasX(n) || hasX(d)) return null;
  const v = evalX(d, 0);
  return v === 0 ? null : v;
}

const PREC = { "+": 1, "-": 1, "*": 2, "/": 2, "^": 3 } as const;
export function toStr(n: Node, parent = 0): string {
  switch (n.k) {
    case "num": {
      if (Math.abs(n.v - Math.PI) < 1e-12) return "π";
      if (Math.abs(n.v - Math.E) < 1e-12) return "e";
      const s = String(Math.round(n.v * 1e10) / 1e10);
      return n.v < 0 && parent > 0 ? `(${s})` : s;
    }
    case "x": return "x";
    case "neg": { const s = `-${toStr(n.a, 3)}`; return parent > 1 ? `(${s})` : s; }
    case "fn": return `${n.f}(${toStr(n.a)})`;
    case "op": {
      const p = PREC[n.op];
      let s: string;
      if (n.op === "*" && n.a.k === "num" && (n.b.k === "x" || n.b.k === "fn" || (n.b.k === "op" && n.b.op === "^"))) s = `${toStr(n.a, p)}${toStr(n.b, p)}`;
      else s = `${toStr(n.a, n.op === "^" ? p + 1 : p)} ${n.op === "*" ? "·" : n.op} ${toStr(n.b, n.op === "-" || n.op === "/" || n.op === "^" ? p + 1 : p)}`.replace(/ \^ /g, "^");
      return p < parent ? `(${s})` : s;
    }
  }
}

/** Simpson's rule definite integral. */
export function numericIntegral(n: Node, a: number, b: number, steps = 2000): number {
  if (!Number.isFinite(a) || !Number.isFinite(b)) throw new CalcError("Limits must be numbers");
  const h = (b - a) / steps;
  let s = evalX(n, a) + evalX(n, b);
  for (let k = 1; k < steps; k++) s += evalX(n, a + k * h) * (k % 2 ? 4 : 2);
  const r = (s * h) / 3;
  if (!Number.isFinite(r)) throw new CalcError("Integral doesn't converge on this range");
  return r;
}

export function numericDerivative(n: Node, x: number): number {
  const h = 1e-5 * Math.max(1, Math.abs(x));
  const r = (evalX(n, x + h) - evalX(n, x - h)) / (2 * h);
  if (!Number.isFinite(r)) throw new CalcError("Derivative undefined at this point");
  return r;
}
