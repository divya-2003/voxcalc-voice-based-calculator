import { useRef, useState } from "react";
import { Camera, FileImage, Loader2, Mic, Sparkles, Square, Upload, X, Zap } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { solveWordProblem } from "@/lib/ai/word-problem.functions";
import { evaluate, formatNumber, CalcError, type AngleMode } from "@/lib/calc/evaluator";
import { parseSpeech } from "@/lib/calc/speech";
import { parseShopping } from "@/lib/calc/shopping";
import { formatMoney, CURRENCIES } from "@/lib/calc/currency";
import { useSpeechRecognition } from "@/hooks/use-speech-recognition";

export function WordProblem({ angle, pretty, onUse, lang, currency, onCurrencyChange }: {
  angle: AngleMode;
  pretty: (e: string) => string;
  onUse: (expression: string, text: string) => void;
  lang: string;
  currency: string;
  onCurrencyChange: (currency: string) => void;
}) {
  const solve = useServerFn(solveWordProblem);
  const cameraPicker = useRef<HTMLInputElement>(null);
  const uploadPicker = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imageName, setImageName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [res, setRes] = useState<{ expression: string; steps: string[]; summary: string; value: string; instant: boolean; num: number } | null>(null);

  const onPhoto = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setRes(null);
    if (!(file.type === "image/jpeg" || file.type === "image/png" || file.type === "image/webp")) {
      setError("Choose a JPG, PNG, or WebP photo.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Choose a photo smaller than 5 MB.");
      return;
    }
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("The selected photo could not be opened."));
        reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("The selected photo could not be opened."));
        reader.readAsDataURL(file);
      });
      setImageDataUrl(dataUrl);
      setImageName(file.name || "Math problem photo");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The selected photo could not be opened.");
    } finally {
      if (cameraPicker.current) cameraPicker.current.value = "";
      if (uploadPicker.current) uploadPicker.current.value = "";
    }
  };

  const submit = async (q = text) => {
    if ((!q.trim() && !imageDataUrl) || busy) return;
    setBusy(true); setError(null); setRes(null);
    try {
      // 1) Instant: same speech-to-math engine as the mic — free, no AI.
      const local = imageDataUrl ? null : parseSpeech(q);
      const shop = imageDataUrl ? null : parseShopping(q);
      const localExpr = local?.kind === "expression" ? local.expression : shop;
      if (localExpr) {
        try {
          const n = evaluate(localExpr, angle);
          setRes({ expression: localExpr, steps: [], summary: "Answered instantly by the calculator.", value: formatNumber(n), num: n, instant: true });
          return;
        } catch { /* fall through to AI */ }
      }
      // 2) Real word problem: AI turns it into an expression.
      const data = {
        text: q.trim() || "Solve the math problem shown in this photo.",
        ...(currency === "none" ? {} : { currency }),
        ...(imageDataUrl ? { imageDataUrl } : {}),
      };
      const r = await solve({ data });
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
      <p className="mb-3 text-xs text-muted-foreground">Type, speak, take a photo, or upload a math question. Simple math is answered instantly; the calculator checks the result.</p>
      <textarea value={listening && mic.interim ? mic.interim : text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={2000}
        aria-label="Word problem"
        onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit(); } }}
        placeholder="e.g. I bought 3 notebooks at ₹45 each and got 10% off. How much did I pay?"
        className="w-full resize-y rounded-lg border border-border bg-background p-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button type="button" onClick={() => void submit()} disabled={busy || (!text.trim() && !imageDataUrl)}>
          {busy ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <Sparkles />} {busy ? "Solving…" : "Solve"}
        </Button>
        {mic.supported && (
          <Button type="button" variant="outline" onClick={() => (listening ? mic.stop() : mic.start())} disabled={mic.state === "denied" || busy}
            aria-label={listening ? "Stop speaking word problem" : "Speak a word problem"}
            className={listening ? "border-transparent bg-listening text-listening-foreground hover:bg-listening/90" : ""}>
            {listening ? <Square /> : <Mic />} {listening ? "Listening…" : "Speak"}
          </Button>
        )}
        <input ref={cameraPicker} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" aria-label="Take a photo of a math question" onChange={(event) => { void onPhoto(event.target.files?.[0]); }} />
        <input ref={uploadPicker} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Upload an existing math question photo" onChange={(event) => { void onPhoto(event.target.files?.[0]); }} />
        <Button type="button" variant="outline" onClick={() => cameraPicker.current?.click()} disabled={busy}>
          <Camera /> Take photo
        </Button>
        <Button type="button" variant="outline" onClick={() => uploadPicker.current?.click()} disabled={busy}>
          <Upload /> Upload photo
        </Button>
        <label className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
          Currency
          <select value={currency} onChange={(e) => onCurrencyChange(e.target.value)} aria-label="Answer currency"
            className="rounded-md border border-border bg-background px-1.5 py-1 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <option value="none">None</option>
            {CURRENCIES.map(([c, n]) => <option key={c} value={c}>{c} — {n}</option>)}
          </select>
        </label>
      </div>
      {imageDataUrl && (
        <div className="mt-3 flex items-start gap-3 border-y border-border py-3">
          <img src={imageDataUrl} alt={`Selected math question: ${imageName}`} className="h-24 w-24 shrink-0 rounded-md border border-border object-cover" />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-sm font-medium"><FileImage className="h-4 w-4 shrink-0" /><span className="truncate">{imageName}</span></p>
            <p className="mt-1 text-xs text-muted-foreground">Sent only when you solve; the photo is not saved in your history.</p>
          </div>
          <Button type="button" variant="ghost" size="icon" aria-label="Remove selected photo" onClick={() => { setImageDataUrl(null); setImageName(""); }}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}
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
