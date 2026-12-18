"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

const isSupabaseConfigured = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

export function AuthButton() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    const supabase = createClient();

    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user ?? null);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  async function handleSignOut() {
    if (!isSupabaseConfigured) return;
    const supabase = createClient();
    await supabase.auth.signOut();
    setUser(null);
    router.push("/login");
    router.refresh();
  }

  if (loading) {
    return (
      <span className="text-[11px] uppercase tracking-[0.14em] text-white/40">
        Auth...
      </span>
    );
  }

  if (user) {
    const label = user.email ?? user.user_metadata?.full_name ?? "Signed in";
    return (
      <div className="flex items-center gap-3">
        <span
          className="hidden max-w-[160px] truncate text-[11px] text-white/70 sm:inline"
          title={label}
        >
          {label}
        </span>
        <button
          type="button"
          onClick={handleSignOut}
          className="border border-edge px-2.5 py-1 text-[11px] uppercase tracking-[0.14em] text-white/75 transition hover:border-accent hover:text-accent"
        >
          Sign out
        </button>
      </div>
    );
  }

  return (
    <Link
      href="/login"
      className="border border-edge px-2.5 py-1 text-[11px] uppercase tracking-[0.14em] text-white/75 transition hover:border-accent hover:text-accent"
    >
      Sign in
    </Link>
  );
}
