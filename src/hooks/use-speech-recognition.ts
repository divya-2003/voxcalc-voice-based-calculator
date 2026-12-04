import { useCallback, useEffect, useRef, useState } from "react";

export type MicState = "idle" | "listening" | "processing" | "unsupported" | "denied";

type RecognitionResult = { isFinal: boolean; 0: { transcript: string } };
type RecognitionEvent = { resultIndex: number; results: ArrayLike<RecognitionResult> };
type RecognitionError = { error: string };
type RecognitionInstance = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: RecognitionError) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type RecognitionConstructor = new () => RecognitionInstance;

export function useSpeechRecognition(onFinal: (text: string) => void, lang = "en-US") {
  const [state, setState] = useState<MicState>("idle");
  const [interim, setInterim] = useState("");
  const [finalText, setFinalText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<RecognitionInstance | null>(null);
  const started = useRef(false);
  const restartTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastFinal = useRef<{ text: string; at: number }>({ text: "", at: 0 });
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;
  const langRef = useRef(lang);
  langRef.current = lang;
  const wantListening = useRef(false);

  useEffect(() => {
    const speechWindow = window as Window & { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
    const SR = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!SR) { setState("unsupported"); return; }
    const rec = new SR();
    rec.lang = langRef.current;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onstart = () => { started.current = true; setState("listening"); };
    rec.onresult = (e) => {
      let interimStr = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (!r) continue;
        const alternative = r[0];
        if (!alternative) continue;
        const t = alternative.transcript.trim();
        if (r.isFinal) {
          const now = Date.now();
          if (t && !(t === lastFinal.current.text && now - lastFinal.current.at < 1500)) {
            lastFinal.current = { text: t, at: now };
            setInterim("");
            setFinalText(t);
            setState("processing");
            onFinalRef.current(t);
            setTimeout(() => setState((s) => (s === "processing" ? (wantListening.current ? "listening" : "idle") : s)), 500);
          }
        } else interimStr += t + " ";
      }
      setInterim(interimStr.trim());
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        wantListening.current = false;
        setState("denied");
        setError("Microphone access was denied. Allow it in your browser settings — the keypad still works.");
      } else if (e.error === "no-speech") {
        setError("No speech heard yet. Say “Hey Calcy” when the microphone is ready.");
      } else if (e.error !== "aborted") {
        setError(`Speech error: ${e.error}`);
      }
    };
    rec.onend = () => {
      started.current = false;
      if (restartTimer.current) clearTimeout(restartTimer.current);
      if (wantListening.current) {
        restartTimer.current = setTimeout(() => {
          if (!wantListening.current || started.current) return;
          try { rec.start(); } catch { setState("idle"); }
        }, 300);
        return;
      }
      setState((s) => (s === "denied" || s === "unsupported" ? s : "idle"));
      setInterim("");
    };
    recRef.current = rec;
    return () => {
      wantListening.current = false;
      if (restartTimer.current) clearTimeout(restartTimer.current);
      try { rec.abort(); } catch { /* ignore */ }
    };
  }, []);

  useEffect(() => {
    const rec = recRef.current;
    if (!rec) return;
    langRef.current = lang;
    rec.lang = lang;
    if (wantListening.current && started.current) { try { rec.stop(); } catch { /* restarts via onend with new lang */ } }
  }, [lang]);

  const start = useCallback(() => {
    const rec = recRef.current;
    if (!rec) return;
    setError(null); setInterim(""); setFinalText("");
    wantListening.current = true;
    if (started.current) return;
    try { rec.start(); setState("listening"); } catch { setState("idle"); }
  }, []);

  const stop = useCallback(() => {
    wantListening.current = false;
    if (restartTimer.current) clearTimeout(restartTimer.current);
    try { recRef.current?.stop(); } catch { /* ignore */ }
    setState((s) => (s === "denied" || s === "unsupported" ? s : "idle"));
  }, []);

  return { state, interim, finalText, error, start, stop, supported: state !== "unsupported" };
}
