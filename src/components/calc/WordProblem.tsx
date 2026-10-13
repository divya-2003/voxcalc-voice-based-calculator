import { useState } from "react";
import { Sparkles, Loader2 } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { solveWordProblem } from "@/lib/ai/word-problem.functions";
import { evaluate, formatNumber, CalcError, type AngleMode } from "@/lib/calc/evaluator";

export function WordProblem({ angle, pretty, onUse }: {
  angle: AngleMode;
  pretty: (e: string) => string;
  onUse: (expression: string, text: string) => void;
}) {
  const solve = useServerFn(solveWordProblem);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [res, setRes] = useState<{ expression: string; steps: string[]; summary: string; value: string } | null>(null);

  const submit = async () => {
    if (!text.trim() || busy) return;
    setBusy(true); setError(null); setRes(null);
    try {
      const r = await solve({ data: { text } });
      if (!r.ok) { setError(r.error); return; }
      // Verify with our own safe parser (degrees, matching the AI instructions)
      try {
        const value = formatNumber(evaluate(r.expression, "deg"));
        setRes({ ...r, value });
      } catch (e) {
        setError(`The AI suggested “${r.expression}”, but it isn't a valid calculation${e instanceof CalcError ? `: ${e.message}` : ""}.`);
      }
    } catch {
      setError("Couldn't reach the solver. Please try again.");
    } finally { setBusy(false); }
  };

  return (
    <section aria-label="Word problem solver" className="rounded-2xl border border-border bg-card p-4">
      <h2 className="mb-1 flex items-center gap-2 font-display text-lg font-semibold"><Sparkles className="h-4 w-4 text-primary" /> Solve a word problem</h2>
      <p className="mb-3 text-xs text-muted-foreground">Describe a calculation in plain language. AI-powered — the answer is double-checked by the calculator.</p>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={2000}
        onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit(); } }}
        placeholder="e.g. I bought 3 notebooks at ₹45 each and got 10% off. How much did I pay?"
        className="w-full resize-y rounded-lg border border-border bg-background p-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
      <button onClick={submit} disabled={busy || !text.trim()}
        className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} {busy ? "Solving…" : "Solve"}
      </button>
      <div aria-live="polite">
        {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
        {res && (
          <div className="mt-3 rounded-lg border border-border bg-background/50 p-3 text-sm">
            <div className="font-mono text-xs text-muted-foreground">{pretty(res.expression)}</div>
            <div className="font-mono text-2xl font-semibold">= {res.value}</div>
            {res.summary && <p className="mt-1 text-muted-foreground">{res.summary}</p>}
            <ol className="mt-2 list-decimal space-y-1 pl-5">{res.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
            <button onClick={() => onUse(res.expression, text)}
              className="mt-3 rounded-md border border-border px-2.5 py-1 text-xs hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              Use in calculator{angle === "rad" ? " (switches to DEG)" : ""}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
