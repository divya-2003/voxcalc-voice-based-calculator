import { CalcError } from "./evaluator";

export type Matrix = number[][];

export function parseMatrix(text: string): Matrix {
  const rows = text.trim().split(/\n|;/).map((r) => r.trim()).filter(Boolean)
    .map((r) => r.split(/[\s,]+/).filter(Boolean).map((v) => {
      const n = Number(v);
      if (!Number.isFinite(n)) throw new CalcError(`"${v}" is not a number`);
      return n;
    }));
  if (!rows.length) throw new CalcError("Matrix is empty");
  if (rows.some((r) => r.length !== rows[0]!.length)) throw new CalcError("Every row needs the same number of values");
  return rows;
}

const square = (m: Matrix) => { if (m.length !== m[0]!.length) throw new CalcError("Matrix must be square"); };

export function add(a: Matrix, b: Matrix, sign = 1): Matrix {
  if (a.length !== b.length || a[0]!.length !== b[0]!.length) throw new CalcError("Matrices must be the same size");
  return a.map((r, i) => r.map((v, j) => v + sign * b[i]![j]!));
}

export function multiply(a: Matrix, b: Matrix): Matrix {
  if (a[0]!.length !== b.length) throw new CalcError("Columns of A must equal rows of B");
  return a.map((r) => b[0]!.map((_, j) => r.reduce((s, v, k) => s + v * b[k]![j]!, 0)));
}

export const transpose = (m: Matrix): Matrix => m[0]!.map((_, j) => m.map((r) => r[j]!));

export function determinant(m: Matrix): number {
  square(m);
  const a = m.map((r) => [...r]);
  const n = a.length;
  let det = 1;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r]![c]!) > Math.abs(a[p]![c]!)) p = r;
    if (Math.abs(a[p]![c]!) < 1e-12) return 0;
    if (p !== c) { [a[p], a[c]] = [a[c]!, a[p]!]; det = -det; }
    det *= a[c]![c]!;
    for (let r = c + 1; r < n; r++) {
      const f = a[r]![c]! / a[c]![c]!;
      for (let k = c; k < n; k++) a[r]![k]! -= f * a[c]![k]!;
    }
  }
  return det;
}

export function inverse(m: Matrix): Matrix {
  square(m);
  const n = m.length;
  const a = m.map((r, i) => [...r, ...r.map((_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r]![c]!) > Math.abs(a[p]![c]!)) p = r;
    if (Math.abs(a[p]![c]!) < 1e-12) throw new CalcError("Matrix has no inverse (determinant is 0)");
    [a[p], a[c]] = [a[c]!, a[p]!];
    const piv = a[c]![c]!;
    a[c] = a[c]!.map((v) => v / piv);
    for (let r = 0; r < n; r++) if (r !== c) { const f = a[r]![c]!; a[r] = a[r]!.map((v, k) => v - f * a[c]![k]!); }
  }
  return a.map((r) => r.slice(n));
}
