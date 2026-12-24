"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOrg } from "@/components/org-provider";
import { createClient } from "@/lib/supabase/client";

export function AuthButton() {
  const router = useRouter();
  const { user, org, isSupabaseConfigured, clearOrg } = useOrg();

  async function handleSignOut() {
    if (!isSupabaseConfigured) return;
    const supabase = createClient();
    await supabase.auth.signOut();
    clearOrg();
    router.push("/login");
    router.refresh();
  }

  if (user) {
    const label = user.email ?? user.user_metadata?.full_name ?? "Signed in";
    return (
      <div className="flex items-center gap-2">
        <Link
          href="/org"
          className="hidden max-w-[160px] truncate text-[11px] font-medium text-ink-soft hover:text-forest-main hover:underline sm:inline"
          title={org ? `${label} · ${org.name} (${org.id})` : label}
        >
          {org ? org.name : label}
        </Link>
        <button
          type="button"
          onClick={handleSignOut}
          className="secondary-button whitespace-nowrap px-2.5 py-1.5 text-[10px] sm:px-3"
        >
          Sign out
        </button>
      </div>
    );
  }

  return (
    <Link href="/login" className="secondary-button whitespace-nowrap px-2.5 py-1.5 text-[10px] sm:px-3">
      Sign in
    </Link>
  );
}
