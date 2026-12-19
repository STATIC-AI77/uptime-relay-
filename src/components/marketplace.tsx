"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type {
  MarketplaceCategory,
  MarketplaceImageInput,
  MarketplaceItem,
  MarketplaceSwap,
} from "../../contract/types";
import { useOrg } from "@/components/org-provider";
import { useToast } from "@/components/toast-provider";
import { apiClient } from "@/lib/api";
import { patchWorkflowState } from "@/lib/workflow-state";

const CATEGORIES: MarketplaceCategory[] = [
  "BEARING",
  "V_BELT",
  "PROXIMITY_SENSOR",
  "SOLENOID_VALVE",
  "VFD_DRIVE",
  "HYDRAULIC_VALVE",
  "OTHER",
];

const EMPTY_FORM = {
  sku: "",
  partName: "",
  brand: "",
  category: "BEARING" as MarketplaceCategory,
  quantity: "1",
  unitPriceInr: "0",
  validFrom: "",
  validUntil: "",
  details: "",
};

interface ImageInput extends MarketplaceImageInput {
  name: string;
}

function readImages(files: FileList | null): Promise<ImageInput[]> {
  if (!files) return Promise.resolve([]);
  return Promise.all(
    Array.from(files)
      .slice(0, 5)
      .map(
        (file) =>
          new Promise<ImageInput>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () =>
              resolve({
                base64: String(reader.result),
                mimeType: file.type || "image/jpeg",
                name: file.name,
              });
            reader.onerror = () => reject(new Error(`Unable to read ${file.name}`));
            reader.readAsDataURL(file);
          }),
      ),
  );
}

function inr(value: number): string {
  return `₹${value.toLocaleString("en-IN")}`;
}

function formatQty(item: MarketplaceItem): string {
  if (typeof item.quantity === "number") return `×${item.quantity}`;
  if (
    typeof item.estimatedQtyMin === "number" &&
    typeof item.estimatedQtyMax === "number"
  ) {
    return item.estimatedQtyMin === item.estimatedQtyMax
      ? `~${item.estimatedQtyMin}`
      : `~${item.estimatedQtyMin}–${item.estimatedQtyMax}`;
  }
  return "—";
}

function formatCategory(cat: string): string {
  return cat.replace(/_/g, " ");
}

export function Marketplace() {
  const { notify } = useToast();
  const { org, unitId, isDemoOrg, ensureCurrentOrg, loading: orgLoading } = useOrg();
  const imageRef = useRef<HTMLInputElement | null>(null);
  const [items, setItems] = useState<MarketplaceItem[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [images, setImages] = useState<ImageInput[]>([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [ordering, setOrdering] = useState("");
  const [lastIndexed, setLastIndexed] = useState(0);
  const [order, setOrder] = useState<MarketplaceSwap | null>(null);
  const ensuredOnceRef = useRef(false);

  const loadInventory = useCallback(
    async (activeCategory: string, excludeUnit?: string) => {
      setLoading(true);
      setLoadError(null);
      try {
        const result = await apiClient.listInventory({
          category: activeCategory === "ALL" ? undefined : activeCategory,
          excludeUnitId: excludeUnit,
        });
        setItems(result.items);
      } catch (error) {
        const msg =
          error instanceof Error ? error.message : "Unable to load marketplace inventory.";
        setLoadError(msg);
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  // Ensure an org exists once on mount (uses authenticated Supabase user if signed in).
  useEffect(() => {
    if (org || ensuredOnceRef.current || orgLoading) return;
    ensuredOnceRef.current = true;
    void ensureCurrentOrg();
  }, [org, orgLoading, ensureCurrentOrg]);

  useEffect(() => {
    let active = true;
    apiClient
      .listInventory({
        category: categoryFilter === "ALL" ? undefined : categoryFilter,
        excludeUnitId: org?.id,
      })
      .then((result) => {
        if (!active) return;
        setItems(result.items);
        setLoadError(null);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : "Unable to load marketplace inventory.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [categoryFilter, org?.id]);

  function field<K extends keyof typeof EMPTY_FORM>(
    key: K,
    value: (typeof EMPTY_FORM)[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submitListing() {
    let activeOrg = org;
    if (!activeOrg) {
      activeOrg = await ensureCurrentOrg();
    }
    if (!activeOrg) {
      notify("Organization could not be resolved. Please retry.", "error");
      return;
    }
    if (!form.sku.trim() || !form.partName.trim()) {
      notify("SKU and part name are required.", "error");
      return;
    }
    const price = Number(form.unitPriceInr);
    if (!Number.isFinite(price) || price < 0) {
      notify("Enter a valid price in INR.", "error");
      return;
    }
    setSubmitting(true);
    try {
      const result = await apiClient.createInventory({
        unitId: activeOrg.id,
        sku: form.sku.trim(),
        partName: form.partName.trim(),
        brand: form.brand.trim() || "UNMARKED",
        category: form.category,
        quantity: Number(form.quantity) || 1,
        unitPriceInr: price,
        images: images.map(({ base64, mimeType }) => ({ base64, mimeType })),
        validFrom: form.validFrom || undefined,
        validUntil: form.validUntil || undefined,
        details: form.details || undefined,
      });
      setLastIndexed(result.vectorizedCount);
      setForm(EMPTY_FORM);
      setImages([]);
      setModalOpen(false);
      notify(`${result.item.sku} listed for MIDC factories`);
      await loadInventory(categoryFilter, activeOrg.id);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to list part.", "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function book(item: MarketplaceItem) {
    let buyerOrg = org;
    if (!buyerOrg) {
      buyerOrg = await ensureCurrentOrg();
    }
    const buyerUnitId = buyerOrg?.id ?? unitId;
    setOrdering(item.id);
    try {
      const result = await apiClient.orderPart({
        buyerUnitId,
        sellerUnitId: item.unitId,
        sku: item.sku,
        partMrpInr: item.unitPriceInr,
        tier: 1,
      });
      setOrder(result.swap);
      patchWorkflowState({
        swapId: result.swap.id,
        swapStatus: result.swap.status,
        sku: result.swap.sku,
        partName: item.partName,
        lenderUnitId: item.unitId,
        partMrpInr: result.swap.partMrpInr,
        bountyInr: result.swap.bountyInr,
      });
      const at = new Date().toISOString();
      apiClient.publish({
        v: 1,
        id: `booking-${result.swap.id}`,
        type: "inventory.updated",
        at,
        source: apiClient.isMock ? "mock" : "server",
        payload: {
          unitId: item.unitId,
          items: [
            {
              sku: item.sku,
              name: item.partName,
              quantity: 1,
              unit: "piece",
              updatedAt: at,
            },
          ],
          updatedAt: at,
        },
      });
      notify(`${item.sku} booked · escrow ${inr(result.swap.escrowInr)}`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Booking failed.", "error");
    } finally {
      setOrdering("");
    }
  }

  return (
    <div className="space-y-6">
      <div className="soft-card flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
        <div className="min-w-0">
          <p className="label text-forest">
            {isDemoOrg ? "Demo organization" : "Authenticated organization"}
          </p>
          <p className="mt-2 break-words text-base font-semibold tracking-[-0.01em] text-ink">
            {org?.name ?? (orgLoading ? "Resolving org…" : "Factory A — Hingna MIDC")}
          </p>
          <p className="mt-1.5 break-all text-[10px] uppercase tracking-[0.1em] text-muted">
            POST /api/orgs/ensure · {org?.id ?? unitId}
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <button
            type="button"
            onClick={() => void loadInventory(categoryFilter, org?.id)}
            disabled={loading}
            className="secondary-button flex-1 px-3.5 py-2.5 text-[10px] sm:flex-none"
          >
            {loading ? "Refreshing…" : "Refresh"}
          </button>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="primary-button flex-1 px-4 py-2.5 text-[11px] sm:flex-none"
          >
            List a machine part
          </button>
        </div>
      </div>

      {lastIndexed > 0 ? (
        <p className="rounded-2xl border border-success/25 bg-success-soft px-4 py-3 text-[11px] font-medium text-success">
          Indexed {lastIndexed} part{lastIndexed === 1 ? "" : "s"} for AI semantic search
        </p>
      ) : null}

      {order ? (
        <div className="soft-card border-success/30 bg-success-soft/60 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="label text-success">Borrow-and-Replace swap created</p>
              <p className="mt-2 text-base font-semibold text-ink">
                {order.id} · {order.sku}
              </p>
              <p className="mt-1.5 text-[12px] leading-6 text-ink-soft">
                MRP {inr(order.partMrpInr)} + 15% bounty {inr(order.bountyInr)} = escrow{" "}
                <span className="font-semibold text-ink">{inr(order.escrowInr)}</span>
              </p>
            </div>
            <Link href="/crisis" className="secondary-button px-3 py-2 text-[10px]">
              Track in crisis console →
            </Link>
          </div>
        </div>
      ) : null}

      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="label">Browse parts listed by MIDC organizations</h3>
          <span className="chip">
            {apiClient.isMock ? "Mock" : "Live API"} · {items.length} listings
          </span>
        </div>

        <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
          {["ALL", ...CATEGORIES].map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => setCategoryFilter(category)}
              className={`chip transition ${categoryFilter === category ? "chip-active" : "hover:border-forest-soft"}`}
            >
              {formatCategory(category)}
            </button>
          ))}
        </div>

        {loadError ? (
          <div className="soft-card border-danger mt-4 flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="text-xs text-danger">{loadError}</p>
            <button
              type="button"
              onClick={() => void loadInventory(categoryFilter, org?.id)}
              className="secondary-button border-danger/40 px-3 py-1.5 text-[10px] text-danger"
            >
              Retry
            </button>
          </div>
        ) : null}

        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {loading ? (
            Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={`skeleton-${idx}`}
                className="soft-card h-80 animate-pulse bg-paper/70"
              />
            ))
          ) : items.length === 0 ? (
            <div className="empty-state text-xs md:col-span-2 xl:col-span-3">
              No parts found for this filter. Click &ldquo;List a machine part&rdquo; to publish stock.
            </div>
          ) : (
            items.map((item) => (
              <article key={item.id} className="soft-card soft-card-hover overflow-hidden">
                <div
                  className={`grid h-40 gap-px border-b border-edge bg-edge/60 ${
                    item.imageUrls.length === 1 ? "grid-cols-1" : "grid-cols-2"
                  }`}
                >
                  {item.imageUrls.length > 0 ? (
                    item.imageUrls.slice(0, 4).map((url, index) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={`${item.id}-${index}`}
                        src={url}
                        alt={`${item.partName} ${index + 1}`}
                        className="h-full w-full bg-paper object-cover"
                      />
                    ))
                  ) : (
                    <div className="col-span-2 flex flex-col items-center justify-center gap-1 bg-paper/80 px-4 text-center">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                        No photo attached
                      </span>
                      {item.sourceType ? (
                        <span className="chip purple-badge text-[9px]">
                          {formatCategory(item.sourceType)}
                        </span>
                      ) : null}
                    </div>
                  )}
                </div>
                <div className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="chip purple-badge">{formatCategory(item.category)}</span>
                    <span className="rounded-full border border-edge bg-paper-bright px-2.5 py-1 text-[10px] font-semibold text-muted">
                      {formatQty(item)}
                    </span>
                  </div>
                  <h4 className="mt-3 break-words text-base font-bold tracking-[-0.02em] text-ink">
                    {item.partName}
                  </h4>
                  <p className="mt-1.5 break-all text-[11px] text-ink-soft">
                    {item.brand} ·{" "}
                    <span className="font-mono text-[10px] text-muted">{item.sku}</span>
                  </p>
                  <p className="mt-1 truncate text-[10px] uppercase tracking-[0.08em] text-muted">
                    {item.sellerName ?? item.unitId}
                  </p>
                  {typeof item.confidenceScore === "number" ? (
                    <p className="mt-2 inline-flex rounded-full bg-forest-pale px-2.5 py-0.5 text-[10px] font-semibold text-forest-deep">
                      {Math.round(item.confidenceScore * 100)}% confidence
                    </p>
                  ) : null}
                  {item.validUntil ? (
                    <p className="ml-1 mt-2 inline-flex rounded-full bg-paper px-2.5 py-0.5 text-[10px] text-muted">
                      Valid until {new Date(item.validUntil).toLocaleDateString()}
                    </p>
                  ) : null}
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-edge pt-4">
                    <div className="min-w-0">
                      <p className="label">Unit price</p>
                      <span className="mt-1 block text-xl font-bold tracking-[-0.02em] text-ink">
                        {inr(item.unitPriceInr)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void book(item)}
                      disabled={ordering === item.id}
                      className="primary-button shrink-0 px-4 py-2.5 text-[10px] disabled:opacity-45"
                    >
                      {ordering === item.id ? "Booking…" : "Book / Order"}
                    </button>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
      </div>

      {modalOpen ? (
        <div
          className="modal-backdrop fixed inset-0 z-[1100] items-start overflow-y-auto p-4"
          role="dialog"
          aria-modal="true"
          aria-label="List a machine part"
        >
          <div className="modal-card my-4 max-w-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-edge pb-4">
              <div>
                <p className="label text-purple">Marketplace listing</p>
                <h3 className="mt-2 text-xl font-bold tracking-[-0.03em] text-ink">
                  List a machine part
                </h3>
                <p className="mt-2 text-[12px] leading-6 text-muted">
                  Up to 5 images per entry, stored as base64 for POST /api/inventory.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="secondary-button h-10 w-10 px-0 text-base"
                aria-label="Close"
              >
                ✕
              </button>
            </div>
            <input
              ref={imageRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={async (event) => {
                if ((event.target.files?.length ?? 0) > 5) {
                  notify("Maximum 5 images per part.", "error");
                }
                try {
                  setImages(await readImages(event.target.files));
                } catch (error) {
                  notify(
                    error instanceof Error ? error.message : "Image upload failed.",
                    "error",
                  );
                }
              }}
            />
            <button
              type="button"
              onClick={() => imageRef.current?.click()}
              className="upload-zone mt-5 min-h-[120px] w-full cursor-pointer px-5 py-5 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft"
            >
              <span className="mb-2 text-xl text-forest-main">＋</span>
              {images.length > 0
                ? `${images.length} image${images.length === 1 ? "" : "s"} attached · replace`
                : "Attach part photos (max 5)"}
            </button>
            {images.length > 0 ? (
              <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5">
                {images.map((image, index) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={`${image.name}-${index}`}
                    src={image.base64}
                    alt={image.name}
                    className="aspect-square w-full rounded-xl border border-edge object-cover shadow-sm sm:aspect-auto sm:h-16"
                  />
                ))}
              </div>
            ) : null}
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {[
                ["sku", "SKU"],
                ["partName", "Part name"],
                ["brand", "Brand"],
                ["quantity", "Quantity"],
                ["unitPriceInr", "Price (INR)"],
              ].map(([key, label]) => (
                <label key={key} className="block">
                  <span className="label">{label}</span>
                  <input
                    value={form[key as keyof typeof EMPTY_FORM] as string}
                    onChange={(event) =>
                      field(key as keyof typeof EMPTY_FORM, event.target.value as never)
                    }
                    className="control mt-2 w-full px-3 py-2.5 text-xs"
                  />
                </label>
              ))}
              <label className="block">
                <span className="label">Category</span>
                <select
                  value={form.category}
                  onChange={(event) =>
                    field("category", event.target.value as MarketplaceCategory)
                  }
                  className="control mt-2 w-full px-3 py-2.5 text-xs"
                >
                  {CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {formatCategory(category)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="label">Valid from</span>
                <input
                  type="date"
                  value={form.validFrom}
                  onChange={(event) => field("validFrom", event.target.value)}
                  className="control mt-2 w-full px-3 py-2.5 text-xs"
                />
              </label>
              <label className="block">
                <span className="label">Valid until</span>
                <input
                  type="date"
                  value={form.validUntil}
                  onChange={(event) => field("validUntil", event.target.value)}
                  className="control mt-2 w-full px-3 py-2.5 text-xs"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="label">Details</span>
                <textarea
                  value={form.details}
                  onChange={(event) => field("details", event.target.value)}
                  rows={3}
                  className="control mt-2 w-full px-3 py-3 text-xs"
                />
              </label>
            </div>
            <div className="mt-6 flex flex-col gap-2.5 border-t border-edge pt-5 sm:flex-row sm:gap-3">
              <button
                type="button"
                onClick={() => void submitListing()}
                disabled={submitting}
                className="primary-button w-full px-4 py-3 text-[11px] disabled:opacity-45 sm:flex-1"
              >
                {submitting ? "Publishing…" : "Publish to MIDC marketplace"}
              </button>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="secondary-button w-full px-4 py-3 text-[11px] sm:w-auto"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
