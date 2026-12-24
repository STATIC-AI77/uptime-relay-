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
import type { ClusterZone, OrgUpdateRequest, Unit } from "../../contract/types";
import { apiClient } from "@/lib/api";
import { invalidateInventoryCache, prefetchMarketplace } from "@/lib/inventory-cache";
import { createClient } from "@/lib/supabase/client";

const isSupabaseConfigured = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);

const ORG_CACHE_PREFIX = "uptime-relay:org:";

interface OrgContextValue {
  user: User | null;
  org: Unit | null;
  unitId: string;
  loading: boolean;
  error: string | null;
  isDemoOrg: boolean;
  isSupabaseConfigured: boolean;
  ensureCurrentOrg: (orgName?: string, zone?: ClusterZone) => Promise<Unit | null>;
  refreshOrg: () => Promise<Unit | null>;
  updateCurrentOrg: (patch: OrgUpdateRequest) => Promise<Unit>;
  clearOrg: () => void;
}

const OrgContext = createContext<OrgContextValue>({
  user: null,
  org: null,
  unitId: "",
  loading: false,
  error: null,
  isDemoOrg: false,
  isSupabaseConfigured,
  ensureCurrentOrg: async () => null,
  refreshOrg: async () => null,
  updateCurrentOrg: async () => {
    throw new Error("OrgProvider not mounted");
  },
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
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(null);
  const [lastUserId, setLastUserId] = useState<string | null>(null);

  const ensureForIdentity = useCallback(
    async (
      userId: string,
      email: string,
      orgName?: string,
      zone?: ClusterZone,
    ): Promise<Unit | null> => {
      setLoading(true);
      setError(null);
      try {
        const result = await apiClient.ensureOrg({
          userId,
          email,
          orgName,
          zone,
        });
        setOrg(result.org);
        writeCachedOrg(userId, result.org);
        prefetchMarketplace(result.org.id);
        return result.org;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to load organization";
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
      setLoading(false);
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
      } else {
        setLoading(false);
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
        setLoading(false);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [ensureForIdentity]);

  const ensureCurrentOrg = useCallback(
    async (orgName?: string, zone?: ClusterZone) => {
      if (!user) {
        return null;
      }
      return ensureForIdentity(user.id, user.email ?? "", orgName, zone);
    },
    [user, ensureForIdentity],
  );

  const refreshOrg = useCallback(async () => {
    if (!user) return null;
    setLoading(true);
    setError(null);
    try {
      const result = await apiClient.getMyOrg();
      setOrg(result.org);
      writeCachedOrg(user.id, result.org);
      return result.org;
    } catch {
      // Fall back to /api/orgs/ensure if /api/orgs/me is not deployed yet.
      return ensureForIdentity(user.id, user.email ?? "");
    } finally {
      setLoading(false);
    }
  }, [user, ensureForIdentity]);

  const updateCurrentOrg = useCallback(
    async (patch: OrgUpdateRequest) => {
      if (!org) {
        throw new Error("No active organization loaded.");
      }
      const result = await apiClient.updateOrg(org.id, patch);
      setOrg(result.org);
      if (user) {
        writeCachedOrg(user.id, result.org);
      }
      return result.org;
    },
    [org, user],
  );

  const clearOrg = useCallback(() => {
    if (lastUserId) removeCachedOrg(lastUserId);
    if (user?.id) removeCachedOrg(user.id);
    invalidateInventoryCache();
    setOrg(null);
    setUser(null);
    setError(null);
  }, [lastUserId, user]);

  const value = useMemo<OrgContextValue>(
    () => ({
      user,
      org,
      unitId: org?.id ?? "",
      loading,
      error,
      isDemoOrg: apiClient.isMock,
      isSupabaseConfigured,
      ensureCurrentOrg,
      refreshOrg,
      updateCurrentOrg,
      clearOrg,
    }),
    [user, org, loading, error, ensureCurrentOrg, refreshOrg, updateCurrentOrg, clearOrg],
  );

  return <OrgContext.Provider value={value}>{children}</OrgContext.Provider>;
}
