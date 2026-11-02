import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff, Moon, Sun, Delete, History, ShieldCheck, RotateCcw, Cloud, CloudOff } from "lucide-react";
import { useCloudSync } from "@/hooks/use-cloud-sync";
import { uploadHistory, clearCloudHistory } from "@/lib/sync/cloud-sync";
import { Button } from "@/components/ui/button";
import { loadHistory, saveHistory, makeRecord, type HistoryRecord } from "@/lib/calc/history";
import { HistoryList } from "@/components/calc/HistoryList";
import { CheatSheet } from "@/components/calc/CheatSheet";
import { WordProblem } from "@/components/calc/WordProblem";
import { AdvancedTools, type ToolTab } from "@/components/calc/AdvancedTools";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { evaluate, formatNumber, CalcError, type AngleMode } from "@/lib/calc/evaluator";
import { parseSpeech, extractWake } from "@/lib/calc/speech";
import { useSpeechRecognition } from "@/hooks/use-speech-recognition";
import { CURRENCIES } from "@/lib/calc/currency";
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

const SESSION_KEY = "voicecalc.session.v1";
const CUR_KEY = "voicecalc.currency.v1";
const SCI_SHORTCUTS: Record<string, string> = {
  s: "sin(", c: "cos(", t: "tan(", S: "asin(", C: "acos(", T: "atan(", l: "log(", L: "log(", n: "ln(", N: "ln(",
  r: "sqrt(", R: "sqrt(", a: "abs(", A: "abs(", q: "^2", Q: "^2", i: "^(-1)", I: "^(-1)", p: "pi", P: "pi", e: "e", E: "e",
};
const sciKeys: [string, string, string][] = [
  ["sin", "sin(", "Sine"], ["cos", "cos(", "Cosine"], ["tan", "tan(", "Tangent"], ["log", "log(", "Log base 10"], ["ln", "ln(", "Natural log"],
  ["sin⁻¹", "asin(", "Inverse sine"], ["cos⁻¹", "acos(", "Inverse cosine"], ["tan⁻¹", "atan(", "Inverse tangent"], ["x²", "^2", "Square"], ["xʸ", "^", "Power"],
  ["π", "pi", "Pi"], ["e", "e", "Euler's number"], ["n!", "!", "Factorial"], ["|x|", "abs(", "Absolute value"], ["1/x", "^(-1)", "Reciprocal"],
];
const pretty = (e: string) =>
  e.replace(/sqrt\(/g, "√(").replace(/\bpi\b/g, "π").replace(/\*/g, " × ").replace(/\//g, " ÷ ").replace(/(?<=[\d)%])-/g, " − ").replace(/\+/g, " + ").replace(/\^/g, " ^ ");

function VoiceCalc() {
  const [expr, setExpr] = useState("");
  const [result, setResult] = useState("0");
  const [status, setStatus] = useState<{ text: string; tone: "info" | "error" | "warn" } | null>(null);
  const [justEval, setJustEval] = useState(false);
  const [currency, setCurrency] = useState("none");
  const [dark, setDark] = useState(false);
  const [sci, setSci] = useState(false);
  const [angle, setAngle] = useState<AngleMode>("deg");
  const angleRef = useRef(angle); angleRef.current = angle;
  const [restored, setRestored] = useState(false);
  const exprRef = useRef(expr); exprRef.current = expr;
  const resultRef = useRef(result); resultRef.current = result;
  const justEvalRef = useRef(justEval); justEvalRef.current = justEval;
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [persisted, setPersisted] = useState(true);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [lang, setLang] = useState("en-US");
  const wakeAt = useRef(0);
  const [announce, setAnnounce] = useState("");
  const [tool, setTool] = useState<ToolTab | null>(null);
  const [awaitingQ, setAwaitingQ] = useState(false);

  useEffect(() => {
    setHistory(loadHistory());
    try {
      const c = localStorage.getItem(CUR_KEY); if (c) setCurrency(c);
      const raw = localStorage.getItem(SESSION_KEY);
      if (raw) {
        const ss = JSON.parse(raw) as { expr?: string; result?: string; justEval?: boolean };
        if (typeof ss.expr === "string" && ss.expr) {
          setExpr(ss.expr); setResult(typeof ss.result === "string" ? ss.result : "0"); setJustEval(!!ss.justEval);
          setStatus({ text: "Continuing where you left off", tone: "info" });
        }
      }
    } catch { /* ignore corrupt session */ }
    setRestored(true);
  }, []);
  useEffect(() => {
    if (!restored) return;
    try { localStorage.setItem(SESSION_KEY, JSON.stringify({ expr, result, justEval })); } catch { /* storage full */ }
  }, [expr, result, justEval, restored]);
  const historyRef = useRef(history); historyRef.current = history;
  const userRef = useRef<string | null>(null);
  const sync = useCloudSync({
    getLocal: () => historyRef.current,
    setHistory: (h) => { setHistory(h); setPersisted(saveHistory(h)); },
    settings: { dark, lang, angle, sci, currency },
    applySettings: (s) => {
      if (typeof s.dark === "boolean") setDark(s.dark);
      if (typeof s.lang === "string") setLang(s.lang);
      if (s.angle === "deg" || s.angle === "rad") setAngle(s.angle);
      if (typeof s.sci === "boolean") setSci(s.sci);
      if (typeof s.currency === "string" && (s.currency === "none" || CURRENCIES.some(([c]) => c === s.currency))) setCurrency(s.currency);
    },
  });
  userRef.current = sync.userId;
  const addHistory = useCallback((rec: HistoryRecord) => {
    setHistory((h) => { const next = [rec, ...h]; setPersisted(saveHistory(next)); return next; });
    if (userRef.current) uploadHistory(userRef.current, [rec]).catch(() => {});
  }, []);
  const clearHistory = useCallback(() => {
    setHistory([]); setPersisted(saveHistory([]));
    if (userRef.current) clearCloudHistory(userRef.current).catch(() => {});
  }, []);
  const pickCurrency = useCallback((c: string) => { setCurrency(c); try { localStorage.setItem(CUR_KEY, c); } catch { /* ignore */ } }, []);

  useEffect(() => { document.documentElement.classList.toggle("dark", dark); }, [dark]);

  const runEval = useCallback((e?: string, meta?: { method: "voice" | "manual"; transcript?: string }) => {
    let src = e ?? exprRef.current;
    if (!src) return;
    const missing = (src.match(/\(/g) || []).length - (src.match(/\)/g) || []).length;
    if (missing > 0) src += ")".repeat(missing);
    try {
      const v = formatNumber(evaluate(src, angleRef.current));
      setResult(v); setExpr(src); setJustEval(true);
      setStatus(null);
      setAnnounce(`Result: ${v}`);
      addHistory(makeRecord({ transcript: meta?.transcript ?? null, normalizedExpression: src, result: v, inputMethod: meta?.method ?? "manual" }));
    } catch (err) {
      const msg = err instanceof CalcError ? err.message : "Invalid expression";
      setStatus({ text: msg, tone: "error" });
      setAnnounce(`Error: ${msg}`);
    }
  }, [addHistory]);

  const recall = useCallback((rec: HistoryRecord) => {
    setExpr(rec.normalizedExpression); setResult(rec.result); setJustEval(false);
    setStatus({ text: "Recalled from history", tone: "info" });
    setHistoryOpen(false);
  }, []);

  const input = useCallback((tok: string) => {
    setStatus(null);
    const isOperator = /^[+\-*/^%!]/.test(tok);
    let base = exprRef.current;
    if (justEvalRef.current) {
      base = isOperator ? resultRef.current : "";
      setJustEval(false);
    }
    setExpr(base + tok);
  }, []);

  const clear = useCallback(() => { setExpr(""); setResult("0"); setStatus(null); setJustEval(false); }, []);
  const clearEntry = useCallback(() => { setExpr(""); setStatus(null); setJustEval(false); }, []);
  const startOver = useCallback(() => {
    clear(); setAnnounce("Started over");
    try { localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
  }, [clear]);
  const backspace = useCallback(() => {
    setJustEval(false);
    setExpr((e) => { const m = e.match(/[a-z]+\($|pi$/); return m ? e.slice(0, -m[0].length) : e.slice(0, -1); });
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

  const handleSpeech = useCallback((heard: string) => {
    let text = heard;
    if (wakeRef.current) {
      const rest = extractWake(heard);
      const awaiting = Date.now() - wakeAt.current < 8000;
      if (rest === null && !awaiting) return; // not addressed to Calcy
      if (rest === "") { wakeAt.current = Date.now(); setAwaitingQ(true); setTimeout(() => setAwaitingQ(false), 8000); say("Yes?"); setStatus({ text: "Calcy is listening…", tone: "info" }); return; }
      wakeAt.current = 0; setAwaitingQ(false);
      if (rest !== null) text = rest;
    }
    const r = parseSpeech(text);
    if (r.kind === "command") {
      if (r.command === "clear") startOver();
      else if (r.command === "backspace") backspace();
      else if (r.command === "evaluate") runEval(undefined, { method: "voice", transcript: text });
      else if (r.command === "stop") speechRef.current?.stop();
      return;
    }
    if (r.kind === "error") { setStatus({ text: `${r.message}. Heard: “${r.raw}”`, tone: "warn" }); return; }
    const isContinuation = /^[+*/^%]/.test(r.expression);
    const next = isContinuation ? (justEvalRef.current ? resultRef.current : exprRef.current) + r.expression : r.expression;
    setJustEval(false);
    setExpr(next);
    setStatus(null);
    if (r.evaluate || autoCalcRef.current || wakeRef.current) {
      runEval(next, { method: "voice", transcript: heard });
      if (wakeRef.current) {
        try { say(`${text} is ${formatNumber(evaluate(next, angleRef.current))}`); }
        catch (err) { say(err instanceof CalcError ? err.message : "Sorry, I couldn't calculate that"); }
      }
    }
  }, [startOver, backspace, runEval]);

  const autoCalcRef = useRef(autoCalc); autoCalcRef.current = autoCalc;
  useEffect(() => {
    if (!wake) return;
    speechRef.current?.start();
    setStatus({ text: "Say “Hey Calcy, what is two plus four?”", tone: "info" });
    const id = setInterval(() => { const s = speechRef.current; if (s && s.state === "idle") s.start(); }, 3000);
    return () => clearInterval(id);
  }, [wake]);
  const speech = useSpeechRecognition(handleSpeech, lang);
  const speechRef = useRef(speech); speechRef.current = speech;

  const toggleMic = useCallback(() => {
    const s = speechRef.current;
    if (s.state === "unsupported" || s.state === "denied") return;
    if (s.state === "listening" || s.state === "processing") s.stop(); else s.start();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tgt = e.target as HTMLElement;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(tgt.tagName) || tgt.isContentEditable || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key;
      const sciTok = SCI_SHORTCUTS[k];
      if (/^[0-9.]$/.test(k) || "+-*/^%()!".includes(k)) { e.preventDefault(); input(k); }
      else if (k === "Enter" || k === "=") { e.preventDefault(); runEval(); }
      else if (k === "Backspace") { e.preventDefault(); backspace(); }
      else if (k === "Escape") { e.preventDefault(); clear(); }
      else if (k === "m" || k === "M") { e.preventDefault(); toggleMic(); }
      else if (sciTok) { e.preventDefault(); input(sciTok); }
      else if (k === "d" || k === "D") { e.preventDefault(); setAngle((a) => { const n = a === "deg" ? "rad" : "deg"; setAnnounce(`Angle mode ${n}`); return n; }); }
      else if (k === "x" || k === "X") { e.preventDefault(); setSci((v) => !v); }
      else if (k === "g" || k === "G") { e.preventDefault(); setTool("integral"); }
      else if (k === "v" || k === "V") { e.preventDefault(); setTool("derivative"); }
      else if (k === "k" || k === "K") { e.preventDefault(); setTool("matrix"); }
      else if (k === "u" || k === "U") { e.preventDefault(); setTool("units"); }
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
    expr ? { label: "C", aria: "Clear entry", onClick: clearEntry, variant: "fn" } : { label: "AC", aria: "All clear", onClick: clear, variant: "fn" },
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
    { label: <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="scientific-switch-icon" aria-hidden="true"><rect x="7" y="15" width="12" height="12" rx="3" /><path d="M15 15V9a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-5" /><path d="m3 11 5-7H4m4 0v4M29 22l-5 7h4m-4 0v-4" /></svg>, aria: sci ? "Hide scientific keys" : "Show scientific keys", onClick: () => setSci((v) => !v), variant: sci ? "op" : "fn" },
    { label: "0", aria: "0", onClick: () => input("0") },
    { label: ".", aria: "Decimal point", onClick: () => input(".") },
    { label: "=", aria: "Equals", onClick: () => runEval(), variant: "eq" },
  ];

  return (
    <main className="voicecalc-page min-h-screen bg-background px-4 py-8 text-foreground">
      <div className="sr-only" aria-live="assertive" aria-atomic="true">{announce}</div>
      <div className="mx-auto grid w-full max-w-md gap-6 lg:max-w-5xl lg:grid-cols-[minmax(0,28rem)_1fr]">
       <div className="min-w-0 w-full">
        <div className={cn("calculator-core", sci && "calculator-core-scientific")}>
         <header className="calculator-header mb-6 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 sm:flex sm:justify-between">
           <div className="min-w-0">
            <h1 className="font-display text-3xl font-bold tracking-tight">VoiceCalc</h1>
            <p className="text-sm text-muted-foreground">Calculate by speaking or typing</p>
          </div>
           <div className="flex shrink-0 items-center gap-2">
             <span title={ms === "unsupported" ? "Voice unavailable" : ms === "denied" ? "Mic blocked" : "Voice ready"} className={cn("voice-capability inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs",
              speech.supported && ms !== "denied" ? "border-border text-muted-foreground" : "border-destructive/50 text-destructive")}>
              <span className={cn("h-2 w-2 rounded-full", speech.supported && ms !== "denied" ? "bg-success" : "bg-destructive")} />
              {ms === "unsupported" ? "Voice unavailable" : ms === "denied" ? "Mic blocked" : "Voice ready"}
            </span>
            <button onClick={() => setHistoryOpen(true)} aria-label="Open history"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-border hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden">
              <History className="h-4 w-4" />
            </button>
            {sync.userId ? (
              <button onClick={() => sync.signOut()} title={`Signed in${sync.name ? ` as ${sync.name}` : ""} · ${sync.state === "synced" ? "Synced" : sync.state === "syncing" ? "Syncing…" : "Sync problem"} · click to sign out`}
                aria-label="Sign out"
                className="flex h-10 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {sync.state === "error" ? <CloudOff className="h-4 w-4 text-destructive" /> : <Cloud className={cn("h-4 w-4", sync.state === "synced" ? "text-success" : "text-muted-foreground")} />}
                <span className="hidden max-w-24 truncate sm:inline">{sync.name ?? "Account"}</span>
              </button>
            ) : (
              <Link to="/auth" aria-label="Sign in to sync"
                className="flex h-10 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Cloud className="h-4 w-4" /><span className="hidden sm:inline">Sync</span>
              </Link>
            )}
            <button onClick={() => setDark((d) => !d)} aria-label="Toggle theme"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-border hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

         <section aria-label="Display" className="calculator-display mb-4 rounded-2xl border border-border bg-display p-5 font-mono text-display-foreground">
          <div className="min-h-6 break-all text-right text-sm text-muted-foreground" aria-label="Expression">{pretty(expr) || "\u00a0"}</div>
          <div className={cn("mt-2 break-all text-right font-semibold leading-tight", resultSize)} aria-live="polite">{result}</div>
          <div role="status" className={cn("mt-2 min-h-5 text-right text-xs",
            status?.tone === "error" ? "text-destructive" : status?.tone === "warn" ? "text-warning" : "text-muted-foreground")}>
            {status?.text ?? "\u00a0"}
          </div>
        </section>

         <section aria-label="Voice input" className="calculator-voice mb-4 rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center gap-4">
            <div className="relative">
              {ms === "listening" && <span className="absolute inset-0 animate-ping rounded-full motion-reduce:animate-none bg-listening/40" />}
              <button onClick={toggleMic} disabled={ms === "unsupported" || ms === "denied"} aria-label={micLabel}
                className={cn("relative flex h-16 w-16 items-center justify-center rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-95",
                  ms === "listening" ? "bg-listening text-listening-foreground ring-4 ring-listening/30"
                  : ms === "processing" ? "animate-pulse motion-reduce:animate-none bg-warning text-background"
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
              <label className="mt-1 flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                <input type="checkbox" checked={wake} onChange={(e) => { setWake(e.target.checked); if (!e.target.checked) speechRef.current?.stop(); }} className="accent-primary" />
                “Hey Calcy” always listening
              </label>
              {wake && (
                <div role="status" className={cn("mt-1.5 inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium",
                  ms === "denied" || ms === "unsupported" || speech.error ? "border-destructive/50 text-destructive"
                  : awaitingQ ? "border-warning/50 text-warning" : ms === "listening" || ms === "processing" ? "border-success/50 text-success" : "border-border text-muted-foreground")}>
                  <span className={cn("h-2 w-2 rounded-full",
                    ms === "denied" || ms === "unsupported" || speech.error ? "bg-destructive"
                    : awaitingQ ? "animate-pulse bg-warning motion-reduce:animate-none" : ms === "listening" || ms === "processing" ? "bg-success" : "bg-muted-foreground")} />
                  {ms === "unsupported" ? "Voice isn't supported in this browser"
                    : ms === "denied" ? "Needs microphone permission — allow it in your browser"
                    : speech.error ? `Mic problem: ${speech.error}`
                    : awaitingQ ? "Waiting for your question…"
                    : ms === "listening" || ms === "processing" ? "Ready — say “Hey Calcy”" : "Starting the microphone…"}
                </div>
              )}
              <label className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                Language
                <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Speech recognition language"
                  className="rounded-md border border-border bg-background px-1.5 py-0.5 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <option value="en-US">English (US)</option>
                  <option value="en-GB">English (UK)</option>
                  <option value="en-IN">English (India)</option>
                  <option value="en-AU">English (Australia)</option>
                  <option value="en-CA">English (Canada)</option>
                </select>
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

         <div className="calculator-toolbar mb-2 flex items-center justify-between">
          <button onClick={startOver} className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <RotateCcw className="h-4 w-4" /> Start over
          </button>
          {sci && (
            <div role="group" aria-label="Angle unit" className="inline-flex rounded-lg border border-border p-0.5 text-xs">
              {(["deg", "rad"] as const).map((m) => (
                <button key={m} onClick={() => setAngle(m)} aria-pressed={angle === m}
                  className={cn("rounded-md px-2.5 py-1 uppercase focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", angle === m ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>{m}</button>
              ))}
            </div>
          )}
        </div>
        {sci && (
           <section aria-label="Scientific keys" className="calculator-scientific mb-2 grid grid-cols-5 gap-2">
            {sciKeys.map(([label, tok, aria]) => (
              <button key={label} onClick={() => input(tok)} aria-label={aria}
                className="h-12 rounded-xl border border-border bg-secondary text-base font-medium text-secondary-foreground transition-all hover:brightness-110 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {label}
              </button>
            ))}
          </section>
        )}
         <section aria-label="Keypad" className="calculator-keypad grid grid-cols-4 gap-2">
          {keys.map((k, i) => (
             <Button variant="ghost" key={i} onClick={k.onClick} aria-label={k.aria} aria-pressed={i === 20 ? sci : undefined} title={k.aria}
              className={cn("h-16 rounded-xl border text-xl font-medium transition-all hover:brightness-110 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                k.span && "col-span-2",
                k.variant === "op" ? "border-primary/30 bg-primary/15 text-primary"
                : k.variant === "eq" ? "border-transparent bg-primary text-primary-foreground"
                : k.variant === "fn" ? "border-border bg-secondary text-secondary-foreground"
                : "border-border bg-card text-card-foreground hover:bg-accent")}>
               {k.label}
             </Button>
          ))}
        </section>
        </div>
         <p className="mt-4 text-center text-xs text-muted-foreground">Keyboard: 0–9 + − * / ( ) ^ % ! · Enter · Backspace · Esc · M mic</p>
        <p className="mt-1 text-center text-xs text-muted-foreground">Scientific: S sin · C cos · T tan · Shift+S/C/T inverse · L log · N ln · R √ · A |x| · Q x² · I 1/x · P π · E e · D deg/rad · X sci keys</p>
        <p className="mt-1 text-center text-xs text-muted-foreground">Advanced: G integral · V derivative · K matrix · U units</p>
        <div className="mt-6">
          {tool ? <AdvancedTools tab={tool} onTab={setTool} onResult={(label, v) => { const val = formatNumber(v); setExpr(String(val)); setResult(val); setJustEval(true); setAnnounce(`Result: ${val}`); addHistory(makeRecord({ transcript: label, normalizedExpression: label, result: val, inputMethod: "manual" })); }} />
            : <button onClick={() => setTool("integral")} className="w-full rounded-2xl border border-dashed border-border p-3 text-sm text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Open advanced tools: integral, derivative, matrix, units</button>}
        </div>
        <div className="mt-6"><WordProblem lang={lang} angle={angle} pretty={pretty} onUse={(ex, text) => { setAngle("deg"); angleRef.current = "deg"; runEval(ex, { method: "manual", transcript: text }); }} /></div>
        <div className="mt-6"><CheatSheet onTry={handleSpeech} /></div>
        <footer className="mt-6 flex gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden />
          <p>Privacy: your history stays in this browser's local storage only. VoiceCalc doesn't record audio or send it to our servers — speech recognition uses your browser's built-in speech service.</p>
        </footer>
      </div>
      <aside aria-label="Calculation history" className="hidden lg:block">
        <div className="sticky top-8 h-[calc(100vh-4rem)] rounded-2xl border border-border bg-card p-4">
          <HistoryList items={history} pretty={pretty} onRecall={recall} onClear={clearHistory} persisted={persisted} />
        </div>
      </aside>
      </div>
      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent side="right" className="flex w-[85vw] max-w-sm flex-col">
          <SheetTitle className="sr-only">Calculation history</SheetTitle>
          <SheetDescription className="sr-only">Tap an entry to restore it</SheetDescription>
          <div className="mt-6 min-h-0 flex-1"><HistoryList items={history} pretty={pretty} onRecall={recall} onClear={clearHistory} persisted={persisted} /></div>
        </SheetContent>
      </Sheet>
    </main>
  );
}

function say(text: string) {
  try {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    const spoken = text.replace(/\*/g, " times ").replace(/\//g, " divided by ").replace(/\^/g, " to the power of ").replace(/-/g, " minus ");
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(spoken));
  } catch { /* ignore */ }
}
