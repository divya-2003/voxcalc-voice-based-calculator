import { useState } from "react";
import { CalcError, formatNumber } from "@/lib/calc/evaluator";
import { parseX, evalX, diff, integrate, toStr, numericIntegral, numericDerivative } from "@/lib/calc/symbolic";
import { parseMatrix, add, multiply, determinant, inverse, transpose, type Matrix } from "@/lib/calc/matrix";
import { UNITS, convert, type UnitCategory } from "@/lib/calc/units";
import { cn } from "@/lib/utils";

export type ToolTab = "integral" | "derivative" | "matrix" | "units";
const TABS: [ToolTab, string, string][] = [["integral", "∫ Integral", "G"], ["derivative", "d/dx Derivative", "V"], ["matrix", "Matrix", "K"], ["units", "Units", "U"]];

const field = "w-full rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const btn = "rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const msg = (e: unknown) => (e instanceof CalcError ? e.message : "Couldn't calculate that");

export function AdvancedTools({ tab, onTab, onResult }: { tab: ToolTab; onTab: (t: ToolTab) => void; onResult: (label: string, value: number) => void }) {
  return (
    <section aria-label="Advanced tools" className="rounded-2xl border border-border bg-card p-4">
      <div role="tablist" className="mb-3 flex flex-wrap gap-1">
        {TABS.map(([id, label, key]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => onTab(id)} title={`Shortcut: ${key}`}
            className={cn("rounded-md px-2.5 py-1 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              tab === id ? "bg-primary text-primary-foreground" : "border border-border text-muted-foreground hover:bg-accent")}>
            {label} <span className="opacity-60">({key})</span>
          </button>
        ))}
      </div>
      {tab === "integral" && <Integral onResult={onResult} />}
      {tab === "derivative" && <Derivative onResult={onResult} />}
      {tab === "matrix" && <MatrixTool onResult={onResult} />}
      {tab === "units" && <UnitTool onResult={onResult} />}
    </section>
  );
}

function Out({ error, formula, value }: { error?: string | null | undefined; formula?: string | null | undefined; value?: string | null | undefined }) {
  return (
    <div aria-live="polite" className="mt-2 text-sm">
      {error && <p className="text-destructive">{error}</p>}
      {formula && <p className="font-mono">{formula}</p>}
      {value && <p className="font-mono text-lg font-semibold">{value}</p>}
    </div>
  );
}

function Integral({ onResult }: { onResult: (l: string, v: number) => void }) {
  const [f, setF] = useState("x^2"); const [a, setA] = useState("0"); const [b, setB] = useState("3");
  const [o, setO] = useState<{ error?: string; formula?: string | null; value?: string | undefined }>({});
  const run = () => {
    try {
      const n = parseX(f);
      const F = integrate(n);
      const formula = F ? `∫ ${toStr(n)} dx = ${toStr(F)} + C` : "No simple formula — showing the number only";
      let value: string | undefined;
      if (a.trim() && b.trim()) {
        const lo = Number(a), hi = Number(b);
        const v = F ? evalX(F, hi) - evalX(F, lo) : numericIntegral(n, lo, hi);
        const val = Number.isFinite(v) ? v : numericIntegral(n, lo, hi);
        value = `From ${a} to ${b} = ${formatNumber(val)}`;
        onResult(`int(${f}, ${a}, ${b})`, val);
      }
      setO({ formula, value });
    } catch (e) { setO({ error: msg(e) }); }
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); run(); }} className="space-y-2">
      <label className="block text-xs text-muted-foreground">Function of x<input aria-label="Function to integrate" className={field} value={f} onChange={(e) => setF(e.target.value)} /></label>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-muted-foreground">From (optional)<input aria-label="Lower limit" className={field} value={a} onChange={(e) => setA(e.target.value)} /></label>
        <label className="text-xs text-muted-foreground">To (optional)<input aria-label="Upper limit" className={field} value={b} onChange={(e) => setB(e.target.value)} /></label>
      </div>
      <button className={btn}>Integrate</button>
      <Out {...o} />
    </form>
  );
}

function Derivative({ onResult }: { onResult: (l: string, v: number) => void }) {
  const [f, setF] = useState("x^3 + sin(x)"); const [at, setAt] = useState("2");
  const [o, setO] = useState<{ error?: string; formula?: string; value?: string | undefined }>({});
  const run = () => {
    try {
      const n = parseX(f);
      const d = diff(n);
      let value: string | undefined;
      if (at.trim()) {
        const x = Number(at);
        let v = evalX(d, x);
        if (!Number.isFinite(v)) v = numericDerivative(n, x);
        value = `At x = ${at}: ${formatNumber(v)}`;
        onResult(`deriv(${f}, ${at})`, v);
      }
      setO({ formula: `d/dx ${toStr(n)} = ${toStr(d)}`, value });
    } catch (e) { setO({ error: msg(e) }); }
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); run(); }} className="space-y-2">
      <label className="block text-xs text-muted-foreground">Function of x (angles in radians)<input aria-label="Function to differentiate" className={field} value={f} onChange={(e) => setF(e.target.value)} /></label>
      <label className="block text-xs text-muted-foreground">At x = (optional)<input aria-label="Point" className={field} value={at} onChange={(e) => setAt(e.target.value)} /></label>
      <button className={btn}>Differentiate</button>
      <Out {...o} />
    </form>
  );
}

const showM = (m: Matrix) => m.map((r) => r.map((v) => formatNumber(v)).join("  ")).join("\n");
function MatrixTool({ onResult }: { onResult: (l: string, v: number) => void }) {
  const [A, setA] = useState("1 2\n3 4"); const [B, setB] = useState("5 6\n7 8");
  const [out, setOut] = useState<{ error?: string; text?: string }>({});
  const run = (k: string) => {
    try {
      const a = parseMatrix(A);
      if (k === "det") { const d = determinant(a); setOut({ text: `det(A) = ${formatNumber(d)}` }); onResult("det(A)", d); return; }
      if (k === "inv") return setOut({ text: showM(inverse(a)) });
      if (k === "T") return setOut({ text: showM(transpose(a)) });
      const b = parseMatrix(B);
      setOut({ text: showM(k === "+" ? add(a, b) : k === "-" ? add(a, b, -1) : multiply(a, b)) });
    } catch (e) { setOut({ error: msg(e) }); }
  };
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">One row per line, values separated by spaces.</p>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-muted-foreground">Matrix A<textarea aria-label="Matrix A" rows={3} className={field} value={A} onChange={(e) => setA(e.target.value)} /></label>
        <label className="text-xs text-muted-foreground">Matrix B<textarea aria-label="Matrix B" rows={3} className={field} value={B} onChange={(e) => setB(e.target.value)} /></label>
      </div>
      <div className="flex flex-wrap gap-1">
        {[["+", "A + B"], ["-", "A − B"], ["*", "A × B"], ["det", "det A"], ["inv", "A⁻¹"], ["T", "Aᵀ"]].map(([k, l]) => (
          <button key={k} onClick={() => run(k!)} className="rounded-md border border-border px-2.5 py-1 text-xs hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{l}</button>
        ))}
      </div>
      {out.error ? <p className="text-sm text-destructive">{out.error}</p> : out.text && <pre aria-live="polite" className="rounded-lg bg-background/50 p-2 font-mono text-sm">{out.text}</pre>}
    </div>
  );
}

function UnitTool({ onResult }: { onResult: (l: string, v: number) => void }) {
  const [cat, setCat] = useState<UnitCategory>("length");
  const names = Object.keys(UNITS[cat]);
  const [from, setFrom] = useState("km"); const [to, setTo] = useState("mi"); const [val, setVal] = useState("10");
  const f = names.includes(from) ? from : names[0]!; const t = names.includes(to) ? to : names[1]!;
  const n = Number(val);
  const res = val.trim() && Number.isFinite(n) ? convert(cat, n, f, t) : null;
  const sel = "rounded-md border border-border bg-background px-2 py-1.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  return (
    <div className="space-y-2">
      <select aria-label="Unit type" className={sel} value={cat} onChange={(e) => setCat(e.target.value as UnitCategory)}>
        {Object.keys(UNITS).map((c) => <option key={c} value={c}>{c[0]!.toUpperCase() + c.slice(1)}</option>)}
      </select>
      <div className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-2">
        <input aria-label="Value" className={field} value={val} onChange={(e) => setVal(e.target.value)} inputMode="decimal" />
        <select aria-label="From unit" className={sel} value={f} onChange={(e) => setFrom(e.target.value)}>{names.map((u) => <option key={u}>{u}</option>)}</select>
        <span className="text-muted-foreground">→</span>
        <select aria-label="To unit" className={sel} value={t} onChange={(e) => setTo(e.target.value)}>{names.map((u) => <option key={u}>{u}</option>)}</select>
      </div>
      <div aria-live="polite" className="font-mono text-lg font-semibold">{res === null ? "\u00a0" : `${val} ${f} = ${formatNumber(res)} ${t}`}</div>
      {res !== null && <button onClick={() => onResult(`${val} ${f} → ${t}`, res)} className="rounded-md border border-border px-2.5 py-1 text-xs hover:bg-accent">Use in calculator</button>}
    </div>
  );
}
