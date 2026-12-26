import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Mic, MicOff, Moon, Sun, Delete, ShieldCheck, RotateCcw, Menu, UserRound } from "lucide-react";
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
import { FinanceManager } from "@/components/calc/FinanceManager";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { section?: MenuSection } => {
    const raw = search["section"];
    if (
      raw === "history" ||
      raw === "word" ||
      raw === "finance" ||
      raw === "commands" ||
      raw === "tools" ||
      raw === "help"
    ) {
      return { section: raw };
    }
    return {};
  },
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
type MenuSection = "history" | "word" | "finance" | "commands" | "tools" | "help";
const MENU_SECTIONS: [MenuSection, string][] = [["history", "History"], ["word", "Word problem"], ["finance", "Finance"], ["commands", "Voice commands"], ["tools", "Tools"], ["help", "Help"]];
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
  const navigate = useNavigate({ from: Route.fullPath });
  const { section: routeSection } = Route.useSearch();
  const pageSection = routeSection ?? null;
  const setPageSection = useCallback((section: MenuSection | null) => {
    void navigate({ search: section ? { section } : {} });
  }, [navigate]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuSection, setMenuSection] = useState<MenuSection>(pageSection ?? "history");
  const [armed, setArmed] = useState(false);
  const armedRef = useRef(armed); armedRef.current = armed;
  const menuOpenRef = useRef(menuOpen); menuOpenRef.current = menuOpen;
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
  const openSection = useCallback((section: MenuSection) => {
    setMenuSection(section);
    setPageSection(section);
    setMenuOpen(false);
  }, [setPageSection]);

  useEffect(() => {
    if (pageSection) setMenuSection(pageSection);
  }, [pageSection]);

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
    setMenuOpen(false); setPageSection(null);
  }, [setPageSection]);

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

  const handleSpeech = useCallback((heard: string, direct = false) => {
    let text = heard;
    if (!direct) {
      if (!armedRef.current) return; // Calcy isn't activated — the mic should not be listening
      const rest = extractWake(heard);
      const awaiting = Date.now() - wakeAt.current < 8000;
      if (rest === null && !awaiting) return; // not addressed to Calcy
      if (rest === "") { wakeAt.current = Date.now(); setAwaitingQ(true); setTimeout(() => setAwaitingQ(false), 8000); say("Yes?"); setStatus({ text: "Calcy is listening…", tone: "info" }); return; }
      wakeAt.current = 0; setAwaitingQ(false);
      if (rest !== null) text = rest; // follow-up inside the waiting window
    }
    const r = parseSpeech(text);
    if (r.kind === "command") {
      if (r.command === "clear") startOver();
      else if (r.command === "backspace") backspace();
      else if (r.command === "evaluate") runEval(undefined, { method: "voice", transcript: text });
      else if (r.command === "stop") { speechRef.current?.stop(); setArmed(false); }
      return;
    }
    if (r.kind === "error") { setStatus({ text: `${r.message}. Heard: “${r.raw}”`, tone: "warn" }); return; }
    const isContinuation = /^[+*/^%]/.test(r.expression);
    const next = isContinuation ? (justEvalRef.current ? resultRef.current : exprRef.current) + r.expression : r.expression;
    setJustEval(false);
    setExpr(next);
    setStatus(null);
    runEval(next, { method: "voice", transcript: direct ? text : heard });
    try { say(`${text} is ${formatNumber(evaluate(next, angleRef.current))}`); }
    catch (err) { say(err instanceof CalcError ? err.message : "Sorry, I couldn't calculate that"); }
  }, [startOver, backspace, runEval]);

  // The browser requires a user gesture before it can activate the microphone.
  const speech = useSpeechRecognition(handleSpeech, lang);
  const speechRef = useRef(speech); speechRef.current = speech;
  useEffect(() => {
    if (speech.state === "denied") setArmed(false);
  }, [speech.state]);

  const toggleMic = useCallback(() => {
    const s = speechRef.current;
    if (s.state === "unsupported") return;
    if (s.state === "listening" || s.state === "processing") {
      s.stop();
      setArmed(false);
      return;
    }
    void s.start().then((ok) => {
      if (ok) {
        setArmed(true);
        setStatus({ text: "Say “Hey Calcy, what is two plus four?”", tone: "info" });
      } else {
        setArmed(false);
      }
    });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tgt = e.target as HTMLElement;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(tgt.tagName) || tgt.isContentEditable || e.metaKey || e.ctrlKey || e.altKey) return;
      if (menuOpenRef.current || pageSection || document.querySelector("[role='dialog']")) return; // calculator shortcuts stay on the calculator page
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
      else if (k === "g" || k === "G") { e.preventDefault(); setTool("integral"); setMenuSection("tools"); setPageSection("tools"); }
      else if (k === "v" || k === "V") { e.preventDefault(); setTool("derivative"); setMenuSection("tools"); setPageSection("tools"); }
      else if (k === "k" || k === "K") { e.preventDefault(); setTool("matrix"); setMenuSection("tools"); setPageSection("tools"); }
      else if (k === "u" || k === "U") { e.preventDefault(); setTool("units"); setMenuSection("tools"); setPageSection("tools"); }
    };
    // Capture phase: runs before the menu's own Escape handling re-renders the app.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [input, runEval, backspace, clear, toggleMic, pageSection, setPageSection]);

  const len = result.length;
  const resultSize = len > 16 ? "text-3xl" : len > 11 ? "text-4xl" : len > 8 ? "text-5xl" : "text-6xl";
  const ms = speech.state;
  const micLabel = { idle: "Mic off — tap to wake Calcy", listening: "Listening...", processing: "Processing speech...", unsupported: "Voice not supported", denied: "Microphone blocked — tap to allow access" }[ms];
  const activeSectionTitle = MENU_SECTIONS.find(([id]) => id === pageSection)?.[1] ?? "";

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
    <main className={cn("min-h-svh bg-background text-foreground", pageSection === null && "voicecalc-page px-4 py-8")}>
      <div className="sr-only" aria-live="assertive" aria-atomic="true">{announce}</div>
      {pageSection === null ? (
      <div className="mx-auto w-full max-w-md">
       <div className="min-w-0 w-full">
        <div className={cn("calculator-core", sci && "calculator-core-scientific")}>
         <header className="calculator-header mb-6 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 sm:flex sm:justify-between">
           <div className="flex min-w-0 items-start gap-2">
            <Button type="button" variant="outline" size="icon" onClick={() => { setMenuSection("history"); setMenuOpen(true); }} aria-label="Open menu"
              className="h-10 w-10 shrink-0 rounded-lg">
              <Menu className="h-5 w-5" />
            </Button>
            <div className="min-w-0">
            <h1 className="font-display text-3xl font-bold tracking-tight">VoiceCalc</h1>
            <p className="text-sm text-muted-foreground">Calculate by speaking or typing</p>
          </div>
          </div>
           <div className="flex shrink-0 items-center gap-2">
            <Button type="button" variant="outline" size="icon" onClick={() => setDark((d) => !d)} aria-label="Toggle theme" className="h-10 w-10 rounded-lg">
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            <Button asChild variant="outline" size="sm" className="h-10 gap-1.5 rounded-lg px-2.5 text-xs">
              <Link to="/account" aria-label="Account page" title={sync.userId ? "Account and sign-out options" : "Account and sign-in options"}>
                <UserRound className="h-4 w-4" /><span className="hidden sm:inline">{sync.userId ? "Account" : "Sign in"}</span>
              </Link>
            </Button>
             <span title={ms === "unsupported" ? "Voice unavailable" : ms === "denied" ? "Mic blocked" : "Voice ready"} className={cn("voice-capability inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs",
              speech.supported && ms !== "denied" ? "border-border text-muted-foreground" : "border-destructive/50 text-destructive")}>
              <span className={cn("h-2 w-2 rounded-full", speech.supported && ms !== "denied" ? "bg-success" : "bg-destructive")} />
              {ms === "unsupported" ? "Voice unavailable" : ms === "denied" ? "Mic blocked" : "Voice ready"}
            </span>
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

         <section aria-label="Voice input" className="calculator-voice mb-2 rounded-xl border border-border bg-card px-3 py-2">
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 sm:flex sm:flex-wrap">
            <div className="relative shrink-0">
              {ms === "listening" && <span className="absolute inset-0 animate-ping rounded-full motion-reduce:animate-none bg-listening/40" />}
              <button onClick={toggleMic} disabled={ms === "unsupported"} aria-label={micLabel}
                className={cn("relative flex h-10 w-10 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-95",
                  ms === "listening" ? "bg-listening text-listening-foreground ring-2 ring-listening/30"
                    : ms === "processing" ? "animate-pulse motion-reduce:animate-none bg-warning text-background"
                    : ms === "idle" ? "bg-primary text-primary-foreground hover:opacity-90"
                    : ms === "denied" ? "border border-destructive/50 bg-destructive/15 text-destructive hover:bg-destructive/25"
                    : "cursor-not-allowed bg-muted text-muted-foreground")}>
                {ms === "unsupported" || ms === "denied" ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
            </div>
            <div className="min-w-0 sm:min-w-40 sm:flex-1">
              <div className="text-xs font-medium">{micLabel}</div>
              <div role="status" className={cn("text-xs",
                ms === "denied" || ms === "unsupported" || speech.error ? "text-destructive"
                  : awaitingQ ? "text-warning" : ms === "listening" || ms === "processing" ? "text-success" : "text-muted-foreground")}>
                {ms === "unsupported" ? "Voice isn't supported here — the keypad works fully."
                  : speech.error ? speech.error
                  : ms === "denied" ? "Needs microphone permission — allow Microphone in your browser or preview settings, then tap the mic."
                  : !armed ? "Mic is off — tap the mic or press M, then say “Hey Calcy”."
                  : awaitingQ ? "Waiting for your question…"
                  : ms === "listening" || ms === "processing" ? "Ready — say “Hey Calcy”" : "Starting the microphone…"}
              </div>
            </div>
            <label className="col-span-2 flex min-w-0 items-center justify-between gap-2 text-xs text-muted-foreground sm:col-auto sm:ml-auto sm:justify-start">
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
          <div aria-label="Live transcript" className="mt-1.5 flex min-h-7 min-w-0 w-full items-center overflow-hidden rounded-lg border border-border bg-background/50 px-2.5 py-1 text-xs">
            {speech.interim ? <span className="block min-w-0 truncate italic text-muted-foreground">{speech.interim}</span>
              : speech.finalText ? <span className="block min-w-0 truncate">“{speech.finalText}”</span>
              : <span className="block min-w-0 truncate text-muted-foreground">{ms === "unsupported" ? "Speech recognition unavailable — try Chrome or Edge." : "Try “Hey Calcy, what is two plus four?”"}</span>}
          </div>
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
      </div>
      </div>
      ) : (
        <div className="flex min-h-svh w-full flex-col bg-background">
          <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-border bg-background/95 px-4 py-3 backdrop-blur-sm sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <Button type="button" variant="outline" size="icon" onClick={() => setPageSection(null)} aria-label="Back to calculator" className="shrink-0">
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <div className="min-w-0">
                <h1 className="truncate font-display text-xl font-bold">{activeSectionTitle}</h1>
                <p className="text-xs text-muted-foreground">VoiceCalc</p>
              </div>
            </div>
            <Button type="button" variant="outline" onClick={() => setMenuOpen(true)} className="shrink-0">
              <Menu className="h-4 w-4" /> Sections
            </Button>
          </header>
          <div className="mx-auto w-full max-w-4xl flex-1 px-4 py-5 sm:px-8 sm:py-7">
            {pageSection === "history" && <HistoryList items={history} pretty={pretty} onRecall={recall} onClear={clearHistory} persisted={persisted} />}
            {pageSection === "word" && (
              <WordProblem lang={lang} angle={angle} pretty={pretty} currency={currency} onCurrencyChange={pickCurrency}
                onUse={(ex, text) => { setPageSection(null); setAngle("deg"); angleRef.current = "deg"; runEval(ex, { method: "manual", transcript: text }); }} />
            )}
            {pageSection === "finance" && <FinanceManager userId={sync.userId} />}
            {pageSection === "commands" && <CheatSheet onTry={(phrase) => { setPageSection(null); handleSpeech(phrase, true); }} />}
            {pageSection === "tools" && (
              <AdvancedTools tab={tool ?? "integral"} onTab={setTool} onResult={(label, v) => {
                const val = formatNumber(v);
                setPageSection(null); setExpr(String(val)); setResult(val); setJustEval(true); setAnnounce(`Result: ${val}`);
                addHistory(makeRecord({ transcript: label, normalizedExpression: label, result: val, inputMethod: "manual" }));
              }} />
            )}
            {pageSection === "help" && (
              <div className="space-y-3 text-sm text-muted-foreground">
                <p>Keyboard: 0–9 + − * / ( ) ^ % ! · Enter · Backspace · Esc · M mic</p>
                <p>Scientific: S sin · C cos · T tan · Shift+S/C/T inverse · L log · N ln · R √ · A |x| · Q x² · I 1/x · P π · E e · D deg/rad · X sci keys</p>
                <p>Advanced: G integral · V derivative · K matrix · U units</p>
                <div className="flex gap-2 border-t border-border pt-3">
                  <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden />
                  <p>Privacy: your history stays in this browser's local storage unless you sign in to sync it. VoiceCalc doesn't record audio or send it to our servers — speech recognition uses your browser's built-in speech service.</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="flex w-[90vw] max-w-sm flex-col">
          <SheetTitle className="sr-only">VoiceCalc menu</SheetTitle>
          <SheetDescription className="sr-only">History, word problems, voice commands, advanced tools and help</SheetDescription>
          <nav aria-label="Menu sections" className="flex flex-col gap-1 pt-6">
            {MENU_SECTIONS.map(([id, label]) => (
              <Button key={id} type="button" variant={menuSection === id ? "secondary" : "ghost"} aria-current={pageSection === id ? "page" : undefined}
                onClick={() => openSection(id)} className="w-full justify-start">
                {label}
              </Button>
            ))}
          </nav>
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
