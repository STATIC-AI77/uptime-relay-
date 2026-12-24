"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PageHeader, Panel } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";

const isSupabaseConfigured = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);

const ERROR_MESSAGES: Record<string, string> = {
  auth_callback_failed: "Google sign-in could not be completed. Please try again.",
  missing_auth_code: "No authentication code was returned by the provider.",
  access_denied: "Google sign-in was cancelled or denied.",
};

function LoginForm() {
  const searchParams = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const callbackErrorCode = searchParams.get("error");
  const callbackErrorMessage = searchParams.get("message");
  const nextParam = searchParams.get("next");
  const safeNext =
    nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")
      ? nextParam
      : "/";

  const derivedCallbackError = callbackErrorCode
    ? callbackErrorMessage ||
      ERROR_MESSAGES[callbackErrorCode] ||
      `Authentication error (${callbackErrorCode})`
    : null;

  const displayError = error ?? derivedCallbackError;

  async function handleGoogleSignIn() {
    if (!isSupabaseConfigured) {
      setError(
        "Supabase environment variables are not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local.",
      );
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const supabase = createClient();
      const callbackUrl = new URL(`${window.location.origin}/auth/callback`);
      if (safeNext !== "/") {
        callbackUrl.searchParams.set("next", safeNext);
      }

      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callbackUrl.toString(),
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
            className="primary-button w-full gap-3 px-5 py-3 text-xs tracking-[0.14em]"
          >
            {loading ? "Redirecting to Google..." : "Continue with Google"}
          </button>

          {displayError ? (
            <p className="soft-card border-danger p-3 text-xs text-danger">
              {displayError}
            </p>
          ) : null}

          {!isSupabaseConfigured ? (
            <p className="text-[11px] leading-relaxed text-ink-soft">
              Configure{" "}
              <code className="rounded bg-forest-pale px-1 py-0.5 font-mono text-[11px] text-forest-deep">
                NEXT_PUBLIC_SUPABASE_URL
              </code>{" "}
              and{" "}
              <code className="rounded bg-forest-pale px-1 py-0.5 font-mono text-[11px] text-forest-deep">
                NEXT_PUBLIC_SUPABASE_ANON_KEY
              </code>{" "}
              in{" "}
              <code className="rounded bg-forest-pale px-1 py-0.5 font-mono text-[11px] text-forest-deep">
                .env.local
              </code>{" "}
              to enable Google OAuth.
            </p>
          ) : null}
        </div>
      </Panel>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-md">
          <div className="panel h-56 animate-pulse bg-paper/70" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
