import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Account password — VoiceCalc" },
      { name: "description", content: "Password help for your VoiceCalc Google sign-in account." },
      { property: "og:title", content: "VoiceCalc password help" },
      { property: "og:description", content: "Manage your Google sign-in for VoiceCalc." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-4 text-foreground">
      <div className="w-full max-w-sm rounded-lg border border-border bg-card p-6">
        <h1 className="font-display text-2xl font-bold">Password managed by Google</h1>
        <p className="mb-5 mt-2 text-sm text-muted-foreground">
          VoiceCalc uses Google sign-in, so password resets are managed directly in your Google
          account settings.
        </p>
        <Button asChild className="w-full">
          <Link to="/auth">Back to sign in</Link>
        </Button>
      </div>
    </main>
  );
}