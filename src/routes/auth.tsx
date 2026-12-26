import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { signInWithPopup } from "firebase/auth";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { auth, googleProvider } from "@/integrations/firebase/client";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — VoiceCalc" },
      {
        name: "description",
        content:
          "Sign in to VoiceCalc with Google to keep your calculation history and settings in sync across devices.",
      },
      { property: "og:title", content: "Sign in to VoiceCalc" },
      {
        property: "og:description",
        content: "Sync your calculator history and settings across devices and browsers.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const googleSignIn = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await signInWithPopup(auth, googleProvider);
      await nav({ to: "/" });
    } catch (error) {
      const text = error instanceof Error ? error.message : "Google sign-in failed.";
      setMsg(text);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-4 text-foreground">
      <div className="w-full max-w-sm rounded-lg border border-border bg-card p-6">
        <h1 className="font-display text-2xl font-bold">Sign in</h1>
        <p className="mb-5 mt-1 text-sm text-muted-foreground">
          Sign in with Google to keep your history, calculator settings, and finance records synced
          on every device.
        </p>
        <Button
          type="button"
          onClick={() => void googleSignIn()}
          disabled={busy}
          className="w-full"
        >
          {busy ? "Signing in…" : "Continue with Google"}
        </Button>
        {msg && (
          <p role="status" className="mt-3 text-sm text-destructive">
            {msg}
          </p>
        )}
        <div className="mt-4">
          <Link to="/" className="text-xs text-muted-foreground hover:underline">
            ← Back to calculator (works without signing in)
          </Link>
        </div>
      </div>
    </main>
  );
}