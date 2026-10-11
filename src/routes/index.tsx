import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff, Moon, Sun, Delete } from "lucide-react";
import { evaluate, formatNumber, CalcError } from "@/lib/calc/evaluator";
import { parseSpeech } from "@/lib/calc/speech";
import { useSpeechRecognition } from "@/hooks/use-speech-recognition";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "VoiceCalc — Calculate by speaking or typing" },
      { name: "description", content: "A voice-activated smart calculator. Speak math like “twenty five times four” or use the keypad." },
      { property: "og:title", content: "VoiceCalc — Voice-activated calculator" },
      { property: "og:description", content: "Calculate by speaking or typing, with safe precise math." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: VoiceCalc,
});

const pretty = (e: string) =>
  e.replace(/sqrt\(/g, "√(").replace(/\*/g, " × ").replace(/\//g, " ÷ ").replace(/(?<=[\d)%])-/g, " − ").replace(/\+/g, " + ").replace(/\^/g, " ^ ");

function VoiceCalc() {
  const [expr, setExpr] = useState("");
  const [result, setResult] = useState("0");
  const [status, setStatus] = useState<{ text: string; tone: "info" | "error" | "warn" } | null>(null);
  const [justEval, setJustEval] = useState(false);
  const [autoCalc, setAutoCalc] = useState(true);
  const [dark, setDark] = useState(true);
  const exprRef = useRef(expr); exprRef.current = expr;
  const resultRef = useRef(result); resultRef.current = result;
  const justEvalRef = useRef(justEval); justEvalRef.current = justEval;

  useEffect(() => { document.documentElement.classList.toggle("dark", dark); }, [dark]);

  const runEval = useCallback((e?: string) => {
    const src = e ?? exprRef.current;
    if (!src) return;
    try {
      const v = formatNumber(evaluate(src));
      setResult(v); setExpr(src); setJustEval(true);
      setStatus(null);
    } catch (err) {
      setStatus({ text: err instanceof CalcError ? err.message : "Invalid expression", tone: "error" });
    }
  }, []);

  const input = useCallback((tok: string) => {
    setStatus(null);
    const isOperator = /^[+\-*/^%]$/.test(tok);
    let base = exprRef.current;
    if (justEvalRef.current) {
      base = isOperator ? resultRef.current : "";
      setJustEval(false);
    }
    setExpr(base + tok);
  }, []);

  const clear = useCallback(() => { setExpr(""); setResult("0"); setStatus(null); setJustEval(false); }, []);
  const backspace = useCallback(() => {
    setJustEval(false);
    setExpr((e) => (e.endsWith("sqrt(") ? e.slice(0, -5) : e.slice(0, -1)));
  }, []);
  const toggleSign = useCallback(() => {
    let e = justEvalRef.current ? resultRef.current : exprRef.current;
    setJustEval(false);
    const wrapped = e.match(/\(-(\d*\.?\d+)\)$/);
    if (wrapped) e = e.slice(0, -wrapped[0].length) + wrapped[1];
    else {
      const m = e.match(/-?\d*\.?\d+$/);
      if (m && m.index === 0 && m[0].startsWith("-")) e = m[0].slice(1);
      else if (m) { const n = m[0].replace(/^-/, ""); e = e.slice(0, e.length - n.length) + `(-${n})`; }
      else e = e + "(-";
    }
    setExpr(e);
  }, []);

  const handleSpeech = useCallback((text: string) => {
    const r = parseSpeech(text);
    if (r.kind === "command") {
      if (r.command === "clear") clear();
      else if (r.command === "backspace") backspace();
      else if (r.command === "evaluate") runEval();
      else if (r.command === "stop") speechRef.current?.stop();
      return;
    }
    if (r.kind === "error") { setStatus({ text: `${r.message}. Heard: “${r.raw}”`, tone: "warn" }); return; }
    const isContinuation = /^[+*/^%]/.test(r.expression);
    const next = isContinuation ? (justEvalRef.current ? resultRef.current : exprRef.current) + r.expression : r.expression;
    setJustEval(false);
    setExpr(next);
    setStatus(null);
    if (r.evaluate || autoCalcRef.current) runEval(next);
  }, [clear, backspace, runEval]);

  const autoCalcRef = useRef(autoCalc); autoCalcRef.current = autoCalc;
  const speech = useSpeechRecognition(handleSpeech);
  const speechRef = useRef(speech); speechRef.current = speech;

  const toggleMic = useCallback(() => {
    const s = speechRef.current;
    if (s.state === "unsupported" || s.state === "denied") return;
    if (s.state === "listening" || s.state === "processing") s.stop(); else s.start();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tgt = e.target as HTMLElement;
      if (tgt.tagName === "INPUT" || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key;
      if (/^[0-9.]$/.test(k) || "+-*/^%()".includes(k)) { e.preventDefault(); input(k); }
      else if (k === "Enter" || k === "=") { e.preventDefault(); runEval(); }
      else if (k === "Backspace") { e.preventDefault(); backspace(); }
      else if (k === "Escape") { e.preventDefault(); clear(); }
      else if (k === "m" || k === "M") { e.preventDefault(); toggleMic(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [input, runEval, backspace, clear, toggleMic]);

  const len = result.length;
  const resultSize = len > 16 ? "text-3xl" : len > 11 ? "text-4xl" : len > 8 ? "text-5xl" : "text-6xl";
  const ms = speech.state;
  const micLabel = { idle: "Start speaking", listening: "Listening...", processing: "Processing speech...", unsupported: "Voice not supported", denied: "Microphone blocked" }[ms];

  type K = { label: React.ReactNode; aria: string; onClick: () => void; variant?: "op" | "fn" | "eq"; span?: boolean };
  const keys: K[] = [
    { label: "C", aria: "Clear", onClick: clear, variant: "fn" },
    { label: <Delete className="mx-auto h-5 w-5" />, aria: "Backspace", onClick: backspace, variant: "fn" },
    { label: "(", aria: "Open parenthesis", onClick: () => input("("), variant: "fn" },
    { label: ")", aria: "Close parenthesis", onClick: () => input(")"), variant: "fn" },
    { label: "√", aria: "Square root", onClick: () => input("sqrt("), variant: "fn" },
    { label: "%", aria: "Percent", onClick: () => input("%"), variant: "fn" },
    { label: "±", aria: "Toggle sign", onClick: toggleSign, variant: "fn" },
    { label: "÷", aria: "Divide", onClick: () => input("/"), variant: "op" },
    ...["7", "8", "9"].map((d) => ({ label: d, aria: d, onClick: () => input(d) })),
    { label: "×", aria: "Multiply", onClick: () => input("*"), variant: "op" },
    ...["4", "5", "6"].map((d) => ({ label: d, aria: d, onClick: () => input(d) })),
    { label: "−", aria: "Subtract", onClick: () => input("-"), variant: "op" },
    ...["1", "2", "3"].map((d) => ({ label: d, aria: d, onClick: () => input(d) })),
    { label: "+", aria: "Add", onClick: () => input("+"), variant: "op" },
    { label: "0", aria: "0", onClick: () => input("0"), span: true },
    { label: ".", aria: "Decimal point", onClick: () => input(".") },
    { label: "=", aria: "Equals", onClick: () => runEval(), variant: "eq" },
  ];

  return (
    <main className="min-h-screen bg-background px-4 py-8 text-foreground">
      <div className="mx-auto w-full max-w-md">
        <header className="mb-6 flex items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight">VoiceCalc</h1>
            <p className="text-sm text-muted-foreground">Calculate by speaking or typing</p>
          </div>
          <div className="flex items-center gap-2">
            <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs",
              speech.supported && ms !== "denied" ? "border-border text-muted-foreground" : "border-destructive/50 text-destructive")}>
              <span className={cn("h-2 w-2 rounded-full", speech.supported && ms !== "denied" ? "bg-success" : "bg-destructive")} />
              {ms === "unsupported" ? "Voice unavailable" : ms === "denied" ? "Mic blocked" : "Voice ready"}
            </span>
            <button onClick={() => setDark((d) => !d)} aria-label="Toggle theme"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-border hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <section aria-label="Display" className="mb-4 rounded-2xl border border-border bg-display p-5 font-mono text-display-foreground">
          <div className="min-h-6 break-all text-right text-sm text-muted-foreground" aria-label="Expression">{pretty(expr) || "\u00a0"}</div>
          <div className={cn("mt-2 break-all text-right font-semibold leading-tight", resultSize)} aria-live="polite">{result}</div>
          <div role="status" className={cn("mt-2 min-h-5 text-right text-xs",
            status?.tone === "error" ? "text-destructive" : status?.tone === "warn" ? "text-warning" : "text-muted-foreground")}>
            {status?.text ?? "\u00a0"}
          </div>
        </section>

        <section aria-label="Voice input" className="mb-4 rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center gap-4">
            <div className="relative">
              {ms === "listening" && <span className="absolute inset-0 animate-ping rounded-full bg-listening/40" />}
              <button onClick={toggleMic} disabled={ms === "unsupported" || ms === "denied"} aria-label={micLabel}
                className={cn("relative flex h-16 w-16 items-center justify-center rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-95",
                  ms === "listening" ? "bg-listening text-listening-foreground ring-4 ring-listening/30"
                  : ms === "processing" ? "animate-pulse bg-warning text-background"
                  : ms === "idle" ? "bg-primary text-primary-foreground hover:opacity-90"
                  : "cursor-not-allowed bg-muted text-muted-foreground")}>
                {ms === "unsupported" || ms === "denied" ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
              </button>
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium">{micLabel}</div>
              <div className="text-xs text-muted-foreground">Press M or tap the mic</div>
              <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                <input type="checkbox" checked={autoCalc} onChange={(e) => setAutoCalc(e.target.checked)} className="accent-primary" />
                Auto-calculate voice input
              </label>
            </div>
          </div>
          <div aria-label="Live transcript" className="mt-3 min-h-12 rounded-lg border border-border bg-background/50 p-3 text-sm">
            {speech.interim ? <span className="italic text-muted-foreground">{speech.interim}</span>
              : speech.finalText ? <span>“{speech.finalText}”</span>
              : <span className="text-muted-foreground">{ms === "unsupported" ? "Your browser doesn't support speech recognition. Try Chrome or Edge — the keypad works fully." : "Try “twenty five times four equals”"}</span>}
          </div>
          {speech.error && <p className="mt-2 text-xs text-warning">{speech.error}</p>}
        </section>

        <section aria-label="Keypad" className="grid grid-cols-4 gap-2">
          {keys.map((k, i) => (
            <button key={i} onClick={k.onClick} aria-label={k.aria}
              className={cn("h-16 rounded-xl border text-xl font-medium transition-all hover:brightness-110 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                k.span && "col-span-2",
                k.variant === "op" ? "border-primary/30 bg-primary/15 text-primary"
                : k.variant === "eq" ? "border-transparent bg-primary text-primary-foreground"
                : k.variant === "fn" ? "border-border bg-secondary text-secondary-foreground"
                : "border-border bg-card text-card-foreground hover:bg-accent")}>
              {k.label}
            </button>
          ))}
        </section>
        <p className="mt-4 text-center text-xs text-muted-foreground">Keyboard: 0–9 + − * / ( ) ^ % · Enter · Backspace · Esc · M</p>
      </div>
    </main>
  );
}
