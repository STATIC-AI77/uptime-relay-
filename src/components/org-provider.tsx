"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { User } from "@supabase/supabase-js";
import type { Unit } from "../../contract/types";
import { apiClient } from "@/lib/api";
import { createClient } from "@/lib/supabase/client";

const isSupabaseConfigured = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);

const ORG_CACHE_PREFIX = "uptime-relay:org:";
const DEFAULT_DEMO_USER_ID = "demo-operator-hingna";
const DEFAULT_DEMO_EMAIL = "demo@uptimerelay.local";
const DEFAULT_DEMO_ORG_NAME = "Factory A — Hingna MIDC";

interface OrgContextValue {
  user: User | null;
  org: Unit | null;
  unitId: string;
  loading: boolean;
  error: string | null;
  isDemoOrg: boolean;
  isSupabaseConfigured: boolean;
  ensureCurrentOrg: (orgName?: string) => Promise<Unit | null>;
  clearOrg: () => void;
}

const OrgContext = createContext<OrgContextValue>({
  user: null,
  org: null,
  unitId: "unit_nagpur_agro_14",
  loading: false,
  error: null,
  isDemoOrg: true,
  isSupabaseConfigured,
  ensureCurrentOrg: async () => null,
  clearOrg: () => {},
});

export function useOrg() {
  return useContext(OrgContext);
}

function readCachedOrg(userId: string): Unit | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`${ORG_CACHE_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Unit;
    return parsed?.id ? parsed : null;
  } catch {
    return null;
  }
}

function writeCachedOrg(userId: string, org: Unit): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${ORG_CACHE_PREFIX}${userId}`, JSON.stringify(org));
  } catch {
    // Ignore storage errors.
  }
}

function removeCachedOrg(userId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(`${ORG_CACHE_PREFIX}${userId}`);
  } catch {
    // Ignore storage errors.
  }
}

export function OrgProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [org, setOrg] = useState<Unit | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUserId, setLastUserId] = useState<string | null>(null);

  const ensureForIdentity = useCallback(
    async (userId: string, email: string, orgName?: string): Promise<Unit | null> => {
      setLoading(true);
      setError(null);
      try {
        const result = await apiClient.ensureOrg({
          userId,
          email,
          orgName,
        });
        setOrg(result.org);
        writeCachedOrg(userId, result.org);
        return result.org;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to ensure organization";
        setError(message);
        const cached = readCachedOrg(userId);
        if (cached) {
          setOrg(cached);
          return cached;
        }
        return null;
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    let active = true;

    if (!isSupabaseConfigured) {
      return () => {
        active = false;
      };
    }

    const supabase = createClient();

    supabase.auth.getUser().then(({ data }) => {
      if (!active) return;
      const nextUser = data.user ?? null;
      setUser(nextUser);
      if (nextUser) {
        setLastUserId(nextUser.id);
        const cached = readCachedOrg(nextUser.id);
        if (cached) setOrg(cached);
        void ensureForIdentity(
          nextUser.id,
          nextUser.email ?? "",
          (nextUser.user_metadata?.full_name as string | undefined)
            ? `${nextUser.user_metadata.full_name} Unit`
            : undefined,
        );
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      if (nextUser) {
        setLastUserId(nextUser.id);
        const cached = readCachedOrg(nextUser.id);
        if (cached) setOrg(cached);
        void ensureForIdentity(
          nextUser.id,
          nextUser.email ?? "",
          (nextUser.user_metadata?.full_name as string | undefined)
            ? `${nextUser.user_metadata.full_name} Unit`
            : undefined,
        );
      } else {
        setOrg(null);
        setError(null);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [ensureForIdentity]);

  const ensureCurrentOrg = useCallback(
    async (orgName?: string) => {
      if (user) {
        return ensureForIdentity(user.id, user.email ?? "", orgName);
      }
      return ensureForIdentity(
        DEFAULT_DEMO_USER_ID,
        DEFAULT_DEMO_EMAIL,
        orgName ?? DEFAULT_DEMO_ORG_NAME,
      );
    },
    [user, ensureForIdentity],
  );

  const clearOrg = useCallback(() => {
    if (lastUserId) removeCachedOrg(lastUserId);
    if (user?.id) removeCachedOrg(user.id);
    setOrg(null);
    setUser(null);
    setError(null);
  }, [lastUserId, user]);

  const value = useMemo<OrgContextValue>(
    () => ({
      user,
      org,
      unitId: org?.id ?? (apiClient.isMock ? "unit-north-01" : "unit_nagpur_agro_14"),
      loading,
      error,
      isDemoOrg: !user,
      isSupabaseConfigured,
      ensureCurrentOrg,
      clearOrg,
    }),
    [user, org, loading, error, ensureCurrentOrg, clearOrg],
  );

  return <OrgContext.Provider value={value}>{children}</OrgContext.Provider>;
}
