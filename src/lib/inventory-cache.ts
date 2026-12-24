import type { MarketplaceItem } from "../../contract/types";
import { apiClient } from "@/lib/api";

export type InventoryView = "browse" | "mine";

interface CacheEntry {
  items: MarketplaceItem[];
  fetchedAt: number;
}

const CACHE_TTL_MS = 60_000;
const cache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<MarketplaceItem[]>>();
const preloadedUrls = new Set<string>();

function makeKey(view: InventoryView, category: string, unitId?: string): string {
  return `${view}:${category}:${unitId ?? ""}`;
}

export function preloadImages(items: MarketplaceItem[], maxPerItem = 2): void {
  if (typeof window === "undefined") return;
  for (const item of items) {
    for (const url of item.imageUrls.slice(0, maxPerItem)) {
      if (!url || !url.startsWith("http") || preloadedUrls.has(url)) continue;
      preloadedUrls.add(url);
      const img = new window.Image();
      img.decoding = "async";
      img.src = url;
    }
  }
}

export function getCachedInventory(
  view: InventoryView,
  category: string,
  unitId?: string,
): { items: MarketplaceItem[]; isFresh: boolean } | null {
  const entry = cache.get(makeKey(view, category, unitId));
  if (!entry) return null;
  return {
    items: entry.items,
    isFresh: Date.now() - entry.fetchedAt < CACHE_TTL_MS,
  };
}

export function setCachedInventory(
  view: InventoryView,
  category: string,
  unitId: string | undefined,
  items: MarketplaceItem[],
): void {
  cache.set(makeKey(view, category, unitId), {
    items,
    fetchedAt: Date.now(),
  });
  preloadImages(items);
}

export function invalidateInventoryCache(): void {
  cache.clear();
}

export async function fetchInventoryCached(
  view: InventoryView,
  category: string,
  unitId?: string,
  force = false,
): Promise<MarketplaceItem[]> {
  if (view === "mine" && !unitId) {
    return [];
  }

  const key = makeKey(view, category, unitId);
  const existing = cache.get(key);
  if (!force && existing && Date.now() - existing.fetchedAt < CACHE_TTL_MS) {
    return existing.items;
  }

  const pending = inFlight.get(key);
  if (pending) return pending;

  const promise = apiClient
    .listInventory({
      category: category === "ALL" ? undefined : category,
      ...(view === "mine" ? { unitId } : { excludeUnitId: unitId }),
    })
    .then((result) => {
      setCachedInventory(view, category, unitId, result.items);
      return result.items;
    })
    .finally(() => {
      inFlight.delete(key);
    });

  inFlight.set(key, promise);
  return promise;
}

export function prefetchMarketplace(unitId?: string): void {
  if (typeof window === "undefined") return;
  void fetchInventoryCached("browse", "ALL", unitId).catch(() => undefined);
  if (unitId) {
    void fetchInventoryCached("mine", "ALL", unitId).catch(() => undefined);
  }
}
