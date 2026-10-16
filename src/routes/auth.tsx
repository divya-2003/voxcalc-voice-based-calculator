import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — VoiceCalc" },
      { name: "description", content: "Sign in to VoiceCalc to keep your calculation history and settings in sync across devices." },
      { property: "og:title", content: "Sign in to VoiceCalc" },
      { property: "og:description", content: "Sync your calculator history and settings across devices and browsers." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

const field = "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function AuthPage() {
  const nav = useNavigate();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      if (mode === "up") {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin, data: { display_name: name.trim() || undefined } } });
        if (error) throw error;
        if (data.session) nav({ to: "/" });
        else setMsg({ text: "Check your email to confirm your account, then sign in." });
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        nav({ to: "/" });
      }
    } catch (err) { setMsg({ text: err instanceof Error ? err.message : "Something went wrong", error: true }); }
    finally { setBusy(false); }
  };

  const google = async () => {
    setMsg(null);
    const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
    if (r.error) { setMsg({ text: r.error.message ?? "Google sign-in failed", error: true }); return; }
    if (r.redirected) return;
    nav({ to: "/" });
  };

  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-4 text-foreground">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6">
        <h1 className="font-display text-2xl font-bold">{mode === "in" ? "Sign in" : "Create account"}</h1>
        <p className="mb-5 text-sm text-muted-foreground">Keep your history and settings on every device.</p>
        <button onClick={google} className="mb-4 w-full rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Continue with Google</button>
        <div className="mb-4 text-center text-xs text-muted-foreground">or with email</div>
        <form onSubmit={submit} className="space-y-3">
          {mode === "up" && <label className="block text-xs text-muted-foreground">Display name<input className={field} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} /></label>}
          <label className="block text-xs text-muted-foreground">Email<input type="email" required className={field} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
          <label className="block text-xs text-muted-foreground">Password<input type="password" required minLength={6} className={field} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "up" ? "new-password" : "current-password"} /></label>
          <button disabled={busy} className="w-full rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50">{busy ? "Please wait…" : mode === "in" ? "Sign in" : "Create account"}</button>
        </form>
        {msg && <p className={`mt-3 text-sm ${msg.error ? "text-destructive" : "text-muted-foreground"}`}>{msg.text}</p>}
        <button onClick={() => { setMode(mode === "in" ? "up" : "in"); setMsg(null); }} className="mt-4 text-sm text-primary hover:underline">
          {mode === "in" ? "New here? Create an account" : "Already have an account? Sign in"}
        </button>
        <div className="mt-4"><Link to="/" className="text-xs text-muted-foreground hover:underline">← Back to calculator (works without signing in)</Link></div>
      </div>
    </main>
  );
}
