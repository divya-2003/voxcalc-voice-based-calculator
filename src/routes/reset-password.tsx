import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Choose a new password — VoiceCalc" },
      { name: "description", content: "Set a new password for your VoiceCalc account." },
      { property: "og:title", content: "Choose a new VoiceCalc password" },
      { property: "og:description", content: "Reset your VoiceCalc account password securely." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const [ready, setReady] = useState(false);
  const [checking, setChecking] = useState(true);
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const query = new URLSearchParams(window.location.search);
    const isRecovery = hash.get("type") === "recovery" || query.get("type") === "recovery";
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") setReady(true);
      if (event === "SIGNED_OUT") setReady(false);
      if (event === "INITIAL_SESSION" && isRecovery && session) setReady(true);
    });
    void supabase.auth.getSession().then(({ data: sessionData }) => {
      if (isRecovery && sessionData.session) setReady(true);
      setChecking(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setError(false); setMessage("");
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) { setError(true); setMessage(updateError.message); }
    else { setPassword(""); setMessage("Your password has been updated. You can continue to VoiceCalc."); }
    setBusy(false);
  };

  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-4 text-foreground">
      <div className="w-full max-w-sm rounded-lg border border-border bg-card p-6">
        <h1 className="font-display text-2xl font-bold">Choose a new password</h1>
        <p className="mb-5 mt-2 text-sm text-muted-foreground">Use a password you have not used before.</p>
        {checking ? <p role="status" className="text-sm text-muted-foreground">Checking your reset link…</p> : ready ? (
          <form onSubmit={submit} className="space-y-3">
            <label className="block text-xs text-muted-foreground">New password<Input type="password" required minLength={6} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1" /></label>
            <Button type="submit" disabled={busy} className="w-full">{busy ? "Updating…" : "Update password"}</Button>
          </form>
        ) : <p className="text-sm text-muted-foreground">This reset link is missing or has expired. Request a new one from the sign-in page.</p>}
        {message && <p role="status" className={`mt-3 text-sm ${error ? "text-destructive" : "text-muted-foreground"}`}>{message}</p>}
        <Link to="/auth" className="mt-4 inline-block text-sm text-primary hover:underline">Back to sign in</Link>
      </div>
    </main>
  );
}