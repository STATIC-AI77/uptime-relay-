"use client";

import { useState } from "react";
import { PageHeader, Panel } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";

const isSupabaseConfigured = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

export default function LoginPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGoogleSignIn() {
    if (!isSupabaseConfigured) {
      setError(
        "Supabase environment variables are not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY."
      );
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const supabase = createClient();
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
          queryParams: {
            prompt: "select_account",
          },
        },
      });

      if (oauthError) {
        setError(oauthError.message);
        setLoading(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start Google sign-in");
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <PageHeader
        eyebrow="Authentication"
        title="Operator Sign In"
        description="Authenticate with your Google account via Supabase to access UptimeRelay."
      />
      <Panel title="Google OAuth">
        <div className="space-y-4">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="flex w-full items-center justify-center gap-3 border border-accent bg-accent/10 px-4 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-accent transition hover:bg-accent/20 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Redirecting to Google..." : "Continue with Google"}
          </button>

          {error ? (
            <p className="border border-danger/50 bg-danger/10 p-3 text-xs text-danger">
              {error}
            </p>
          ) : null}

          {!isSupabaseConfigured ? (
            <p className="text-[11px] leading-relaxed text-white/50">
              Configure <code className="text-white/80">NEXT_PUBLIC_SUPABASE_URL</code>{" "}
              and <code className="text-white/80">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>{" "}
              in <code className="text-white/80">.env.local</code> to enable Google OAuth.
            </p>
          ) : null}
        </div>
      </Panel>
    </div>
  );
}
