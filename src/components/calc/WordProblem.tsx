import { useEffect, useRef, useState } from "react";
import { Sparkles, Loader2, Mic, Square, Zap } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { solveWordProblem } from "@/lib/ai/word-problem.functions";
import { evaluate, formatNumber, CalcError, type AngleMode } from "@/lib/calc/evaluator";
import { parseSpeech } from "@/lib/calc/speech";
import { parseShopping } from "@/lib/calc/shopping";
import { formatMoney, CURRENCIES } from "@/lib/calc/currency";
import { useSpeechRecognition } from "@/hooks/use-speech-recognition";

const CUR_KEY = "voicecalc.currency.v1";

export function WordProblem({ angle, pretty, onUse, lang }: {
  angle: AngleMode;
  pretty: (e: string) => string;
  onUse: (expression: string, text: string) => void;
  lang: string;
}) {
  const solve = useServerFn(solveWordProblem);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currency, setCurrency] = useState("none");
  const [res, setRes] = useState<{ expression: string; steps: string[]; summary: string; value: string; instant: boolean; num: number } | null>(null);

  useEffect(() => { try { const c = localStorage.getItem(CUR_KEY); if (c) setCurrency(c); } catch { /* ignore */ } }, []);
  const pickCurrency = (c: string) => { setCurrency(c); try { localStorage.setItem(CUR_KEY, c); } catch { /* ignore */ } };

  const submit = async (q = text) => {
    if (!q.trim() || busy) return;
    setBusy(true); setError(null); setRes(null);
    try {
      // 1) Instant: same speech-to-math engine as the mic — free, no AI.
      const local = parseSpeech(q);
      const shop = parseShopping(q);
      const localExpr = local.kind === "expression" ? local.expression : shop;
      if (localExpr) {
        try {
          const n = evaluate(localExpr, angle);
          setRes({ expression: localExpr, steps: [], summary: "Answered instantly by the calculator.", value: formatNumber(n), num: n, instant: true });
          return;
        } catch { /* fall through to AI */ }
      }
      // 2) Real word problem: AI turns it into an expression.
      const r = await solve({ data: currency === "none" ? { text: q } : { text: q, currency } });
      if (!r.ok) { setError(r.error); return; }
      try {
        const n = evaluate(r.expression, "deg");
        setRes({ ...r, value: formatNumber(n), num: n, instant: false });
      } catch (e) {
        setError(`The AI suggested “${r.expression}”, but it isn't a valid calculation${e instanceof CalcError ? `: ${e.message}` : ""}.`);
      }
    } catch {
      setError("Couldn't reach the solver. Please try again.");
    } finally { setBusy(false); }
  };

  const submitRef = useRef(submit); submitRef.current = submit;
  const mic = useSpeechRecognition((heard) => { setText(heard); mic_ref.current?.stop(); submitRef.current(heard); }, lang);
  const mic_ref = useRef(mic); mic_ref.current = mic;
  const listening = mic.state === "listening" || mic.state === "processing";

  return (
    <section aria-label="Word problem solver" className="rounded-2xl border border-border bg-card p-4">
      <h2 className="mb-1 flex items-center gap-2 font-display text-lg font-semibold"><Sparkles className="h-4 w-4 text-primary" /> Solve a word problem</h2>
      <p className="mb-3 text-xs text-muted-foreground">Type or speak it. Simple math is answered instantly; real word problems use AI, and the calculator double-checks the answer.</p>
      <textarea value={listening && mic.interim ? mic.interim : text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={2000}
        aria-label="Word problem"
        onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit(); } }}
        placeholder="e.g. I bought 3 notebooks at ₹45 each and got 10% off. How much did I pay?"
        className="w-full resize-y rounded-lg border border-border bg-background p-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button onClick={() => submit()} disabled={busy || !text.trim()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} {busy ? "Solving…" : "Solve"}
        </button>
        {mic.supported && (
          <button onClick={() => (listening ? mic.stop() : mic.start())} disabled={mic.state === "denied" || busy}
            aria-label={listening ? "Stop speaking word problem" : "Speak a word problem"}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 ${listening ? "border-transparent bg-listening text-listening-foreground" : "border-border hover:bg-accent"}`}>
            {listening ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />} {listening ? "Listening…" : "Speak"}
          </button>
        )}
        <label className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
          Currency
          <select value={currency} onChange={(e) => pickCurrency(e.target.value)} aria-label="Answer currency"
            className="rounded-md border border-border bg-background px-1.5 py-1 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <option value="none">None</option>
            {CURRENCIES.map(([c, n]) => <option key={c} value={c}>{c} — {n}</option>)}
          </select>
        </label>
      </div>
      {mic.error && <p className="mt-2 text-xs text-destructive">{mic.error}</p>}
      <div aria-live="polite">
        {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
        {res && (
          <div className="mt-3 rounded-lg border border-border bg-background/50 p-3 text-sm">
            <div className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
              {res.instant && <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-1.5 py-0.5 font-sans text-success"><Zap className="h-3 w-3" /> Instant</span>}
              {pretty(res.expression)}
            </div>
            <div className="font-mono text-2xl font-semibold">= {currency !== "none" ? formatMoney(res.num, currency) : res.value}</div>
            {res.summary && <p className="mt-1 text-muted-foreground">{res.summary}</p>}
            {res.steps.length > 0 && <ol className="mt-2 list-decimal space-y-1 pl-5">{res.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>}
            <button onClick={() => onUse(res.expression, text)}
              className="mt-3 rounded-md border border-border px-2.5 py-1 text-xs hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              Use in calculator{!res.instant && angle === "rad" ? " (switches to DEG)" : ""}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
