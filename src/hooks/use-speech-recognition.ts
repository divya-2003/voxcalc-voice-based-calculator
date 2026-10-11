import { useCallback, useEffect, useRef, useState } from "react";

export type MicState = "idle" | "listening" | "processing" | "unsupported" | "denied";

/* eslint-disable @typescript-eslint/no-explicit-any */
export function useSpeechRecognition(onFinal: (text: string) => void, lang = "en-US") {
  const [state, setState] = useState<MicState>("idle");
  const [interim, setInterim] = useState("");
  const [finalText, setFinalText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<any>(null);
  const lastFinal = useRef<{ text: string; at: number }>({ text: "", at: 0 });
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;
  const wantListening = useRef(false);

  useEffect(() => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { setState("unsupported"); return; }
    const rec = new SR();
    rec.lang = "en-US";
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e: any) => {
      let interimStr = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        const t = r[0].transcript.trim();
        if (r.isFinal) {
          const now = Date.now();
          if (t && !(t === lastFinal.current.text && now - lastFinal.current.at < 1500)) {
            lastFinal.current = { text: t, at: now };
            setInterim("");
            setFinalText(t);
            setState("processing");
            onFinalRef.current(t);
            setTimeout(() => setState((s) => (s === "processing" ? (wantListening.current ? "listening" : "idle") : s)), 400);
          }
        } else interimStr += t + " ";
      }
      if (interimStr) setInterim(interimStr.trim());
    };
    rec.onerror = (e: any) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        wantListening.current = false;
        setState("denied");
        setError("Microphone access was denied. Allow it in your browser settings — the keypad still works.");
      } else if (e.error === "no-speech") {
        setError("No speech heard. Try again.");
      } else if (e.error !== "aborted") {
        setError(`Speech error: ${e.error}`);
      }
    };
    rec.onend = () => {
      if (wantListening.current) { try { rec.start(); return; } catch { /* ignore */ } }
      setState((s) => (s === "denied" || s === "unsupported" ? s : "idle"));
      setInterim("");
    };
    recRef.current = rec;
    return () => { wantListening.current = false; try { rec.abort(); } catch { /* ignore */ } };
  }, []);

  useEffect(() => {
    const rec = recRef.current;
    if (!rec) return;
    rec.lang = lang;
    if (wantListening.current) { try { rec.stop(); } catch { /* restarts via onend with new lang */ } }
  }, [lang]);

  const start = useCallback(() => {
    const rec = recRef.current;
    if (!rec) return;
    setError(null); setInterim(""); setFinalText("");
    wantListening.current = true;
    try { rec.start(); setState("listening"); } catch { setState("listening"); }
  }, []);

  const stop = useCallback(() => {
    wantListening.current = false;
    try { recRef.current?.stop(); } catch { /* ignore */ }
    setState((s) => (s === "denied" || s === "unsupported" ? s : "idle"));
  }, []);

  return { state, interim, finalText, error, start, stop, supported: state !== "unsupported" };
}
