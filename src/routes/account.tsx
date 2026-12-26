import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { onAuthStateChanged, signOut as firebaseSignOut } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { useEffect, useState } from "react";
import { ArrowLeft, LogOut, Mail, ShieldCheck, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { auth, db } from "@/integrations/firebase/client";

export const Route = createFileRoute("/account")({
  head: () => ({
    meta: [
      { title: "Account — VoiceCalc" },
      { name: "description", content: "View the signed-in VoiceCalc account and manage sign-out." },
      { property: "og:title", content: "VoiceCalc account" },
      { property: "og:description", content: "Account details and sign-out for VoiceCalc." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AccountPage,
});

function AccountPage() {
  const navigate = useNavigate();
  const { queryClient } = Route.useRouteContext();
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      const authName = user?.displayName?.trim() || null;
      setDisplayName(authName);
      setEmail(user?.email ?? null);
      setChecking(false);

      if (user && user.emailVerified && !authName) {
        getDoc(doc(db, "users", user.uid))
          .then((snap) => {
            if (!active || !snap.exists()) return;
            const profileName = String(
              (snap.data() as { displayName?: string }).displayName ?? "",
            ).trim();
            if (profileName) setDisplayName(profileName);
          })
          .catch(() => {
            /* ignore fallback profile lookup error */
          });
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const signOut = async () => {
    setBusy(true);
    setError("");
    try {
      await queryClient.cancelQueries();
      queryClient.clear();
      await firebaseSignOut(auth);
      await navigate({ to: "/auth", replace: true });
    } catch {
      setError("You could not be signed out. Please try again.");
      setBusy(false);
    }
  };

  return (
    <main className="min-h-svh bg-background px-4 py-5 text-foreground sm:py-8">
      <div className="mx-auto w-full max-w-xl">
        <header className="flex items-center gap-3 border-b border-border pb-4">
          <Button asChild variant="outline" size="icon" aria-label="Back to calculator">
            <Link to="/">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <h1 className="font-display text-2xl font-bold">Account</h1>
            <p className="text-sm text-muted-foreground">VoiceCalc sign-in and sync</p>
          </div>
        </header>

        <section aria-label="Account details" className="mt-6 space-y-5">
          <div className="flex items-start gap-3 border-b border-border pb-5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
              <UserRound className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1 space-y-3">
              <div>
                <h2 className="text-sm font-semibold">Name</h2>
                <p className="mt-1 break-words text-sm text-muted-foreground" role="status">
                  {checking ? "Checking account…" : (displayName ?? (email ? "Not provided" : "Not signed in"))}
                </p>
              </div>
              <div>
                <h2 className="text-sm font-semibold">Signed-in email</h2>
                <p className="mt-1 break-all text-sm text-muted-foreground" role="status">
                  {checking ? "Checking account…" : (email ?? "Not signed in")}
                </p>
              </div>
            </div>
          </div>

          {email ? (
            <div className="space-y-4">
              <p className="flex items-start gap-2 text-sm text-muted-foreground">
                <Mail className="mt-0.5 h-4 w-4 shrink-0" /> Your history, calculator settings, and
                finance entries sync with this Google account.
              </p>
              <Button
                type="button"
                variant="destructive"
                onClick={() => void signOut()}
                disabled={busy || checking}
              >
                <LogOut className="h-4 w-4" /> {busy ? "Signing out…" : "Sign out"}
              </Button>
            </div>
          ) : !checking ? (
            <div className="space-y-3">
              <p className="flex items-start gap-2 text-sm text-muted-foreground">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" /> Sign in with Google to sync
                your history, settings, and finance entries across devices.
              </p>
              <Button asChild>
                <Link to="/auth">Sign in</Link>
              </Button>
            </div>
          ) : null}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </section>
      </div>
    </main>
  );
}