import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
type AuthMode = "in" | "up" | "forgot";

function AuthPage() {
  const nav = useNavigate();
  const [mode, setMode] = useState<AuthMode>("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null); setNeedsConfirmation(false);
    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
        if (error) throw error;
        setMsg({ text: "If an account exists for this address, a password reset link is on its way." });
      } else if (mode === "up") {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin, data: { display_name: name.trim() || undefined } } });
        if (error) throw error;
        if (data.session) nav({ to: "/" });
        else setMsg({ text: "Check your email and confirm your address before signing in." });
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        nav({ to: "/" });
      }
    } catch (err) {
      const errorCode = typeof err === "object" && err !== null && "code" in err ? err.code : "";
      const errorMessage = err instanceof Error ? err.message : "Something went wrong";
      const confirmationNeeded = errorCode === "email_not_confirmed" || /email not confirmed/i.test(errorMessage);
      setNeedsConfirmation(confirmationNeeded);
      setMsg({ text: confirmationNeeded ? "Confirm your email address before signing in." : errorMessage, error: true });
    } finally { setBusy(false); }
  };

  const resendConfirmation = async () => {
    setBusy(true); setMsg(null);
    const { error } = await supabase.auth.resend({ type: "signup", email });
    setMsg(error ? { text: error.message, error: true } : { text: "A confirmation email has been sent if this address still needs confirmation." });
    setBusy(false);
  };

  const google = async () => {
    setMsg(null);
    const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
    if (r.error) { setMsg({ text: r.error.message ?? "Google sign-in failed", error: true }); return; }
    if (r.redirected) return;
    nav({ to: "/" });
  };

  const heading = mode === "up" ? "Create account" : mode === "forgot" ? "Reset password" : "Sign in";
  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-4 text-foreground">
      <div className="w-full max-w-sm rounded-lg border border-border bg-card p-6">
        <h1 className="font-display text-2xl font-bold">{heading}</h1>
        <p className="mb-5 text-sm text-muted-foreground">Keep your history and settings on every device.</p>
        {mode !== "forgot" && <Button type="button" variant="outline" onClick={google} className="mb-4 w-full">Continue with Google</Button>}
        {mode !== "forgot" && <div className="mb-4 text-center text-xs text-muted-foreground">or with email</div>}
        <form onSubmit={submit} className="space-y-3">
          {mode === "up" && <label className="block text-xs text-muted-foreground">Display name<Input className={field} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="name" /></label>}
          <label className="block text-xs text-muted-foreground">Email<Input type="email" required className={field} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
          {mode !== "forgot" && <label className="block text-xs text-muted-foreground">Password<Input type="password" required minLength={6} className={field} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "up" ? "new-password" : "current-password"} /></label>}
          <Button type="submit" disabled={busy} className="w-full">{busy ? "Please wait…" : mode === "forgot" ? "Send reset link" : mode === "in" ? "Sign in" : "Create account"}</Button>
        </form>
        {msg && <p role="status" className={`mt-3 text-sm ${msg.error ? "text-destructive" : "text-muted-foreground"}`}>{msg.text}</p>}
        {needsConfirmation && <Button type="button" variant="link" disabled={busy} onClick={() => void resendConfirmation()} className="mt-1 h-auto px-0">Resend confirmation email</Button>}
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          {mode === "in" && <Button type="button" variant="link" onClick={() => { setMode("forgot"); setMsg(null); }} className="h-auto px-0">Forgot password?</Button>}
          {mode !== "forgot" && <Button type="button" variant="link" onClick={() => { setMode(mode === "in" ? "up" : "in"); setMsg(null); }} className="h-auto px-0">
            {mode === "in" ? "New here? Create an account" : "Already have an account? Sign in"}
          </Button>}
          {mode === "forgot" && <Button type="button" variant="link" onClick={() => { setMode("in"); setMsg(null); }} className="h-auto px-0">Back to sign in</Button>}
        </div>
        <div className="mt-4"><Link to="/" className="text-xs text-muted-foreground hover:underline">← Back to calculator (works without signing in)</Link></div>
      </div>
    </main>
  );
}