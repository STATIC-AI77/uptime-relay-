"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type {
  EscrowBreakdown,
  MarketplaceCategory,
  MarketplaceImageInput,
  MarketplaceItem,
  MarketplaceSwap,
  VerifyPaymentResponse,
} from "../../contract/types";
import { EscrowCheckoutDrawer } from "@/components/escrow-checkout-drawer";
import { useOrg } from "@/components/org-provider";
import { PaymentStatusBadge } from "@/components/payment-status-badge";
import { useToast } from "@/components/toast-provider";
import { apiClient } from "@/lib/api";
import { computeEscrowBreakdown } from "@/lib/escrow";
import {
  fetchInventoryCached,
  getCachedInventory,
  invalidateInventoryCache,
  setCachedInventory,
} from "@/lib/inventory-cache";
import { useEscrowCheckout } from "@/lib/use-escrow-checkout";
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

const MAX_IMAGE_DIM = 1024;
const IMAGE_QUALITY = 0.75;

function readRawDataUrl(file: File): Promise<ImageInput> {
  return new Promise<ImageInput>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve({
        base64: String(reader.result),
        mimeType: file.type || "image/jpeg",
        name: file.name,
      });
    reader.onerror = () => reject(new Error(`Unable to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

async function compressImage(file: File): Promise<ImageInput> {
  if (typeof document === "undefined" || !file.type.startsWith("image/")) {
    return readRawDataUrl(file);
  }
  try {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Image decode failed"));
        el.src = objectUrl;
      });

      const scale = Math.min(1, MAX_IMAGE_DIM / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return readRawDataUrl(file);

      ctx.drawImage(img, 0, 0, width, height);
      const mimeType = "image/jpeg";
      const base64 = canvas.toDataURL(mimeType, IMAGE_QUALITY);
      return { base64, mimeType, name: file.name };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return readRawDataUrl(file);
  }
}

function readImages(files: FileList | null): Promise<ImageInput[]> {
  if (!files) return Promise.resolve([]);
  return Promise.all(Array.from(files).slice(0, 5).map(compressImage));
}

function inr(value?: number | null): string {
  const safe = typeof value === "number" && Number.isFinite(value) ? value : 0;
  return `₹${safe.toLocaleString("en-IN")}`;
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

function formatDisplayDate(value?: string): string {
  if (!value) return "—";
  const parsed = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString();
}

export function Marketplace() {
  const { notify } = useToast();
  const { org, unitId, isDemoOrg, ensureCurrentOrg, loading: orgLoading } = useOrg();
  const imageRef = useRef<HTMLInputElement | null>(null);
  const [items, setItems] = useState<MarketplaceItem[]>(() => {
    const cached = getCachedInventory("browse", "ALL", org?.id);
    return cached?.items ?? [];
  });
  const [view, setView] = useState<"browse" | "mine">("browse");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [loading, setLoading] = useState(() => !getCachedInventory("browse", "ALL", org?.id));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [images, setImages] = useState<ImageInput[]>([]);
  const [existingImageUrls, setExistingImageUrls] = useState<string[]>([]);
  const [removedImageUrls, setRemovedImageUrls] = useState<string[]>([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingItem, setEditingItem] = useState<MarketplaceItem | null>(null);
  const [selectedItem, setSelectedItem] = useState<MarketplaceItem | null>(null);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [ordering, setOrdering] = useState("");
  const [deletingId, setDeletingId] = useState("");
  const [lastIndexed, setLastIndexed] = useState(0);
  const [order, setOrder] = useState<MarketplaceSwap | null>(null);
  const [paidSwapByItem, setPaidSwapByItem] = useState<Record<string, string>>({});
  const [orderedItemId, setOrderedItemId] = useState<string>("");
  const [escrowDrawerOpen, setEscrowDrawerOpen] = useState(false);
  const ensuredOnceRef = useRef(false);

  const handleOrderVerified = useCallback(
    (res: VerifyPaymentResponse) => {
      setOrder(res.swap);
      if (orderedItemId) {
        setPaidSwapByItem((prev) => ({ ...prev, [orderedItemId]: res.swap.id }));
      }
    },
    [orderedItemId],
  );

  const escrow = useEscrowCheckout({
    notify,
    onSwapVerified: handleOrderVerified,
  });

  const orderBreakdown = useMemo<EscrowBreakdown>(() => {
    if (escrow.serverBreakdown) return escrow.serverBreakdown;
    if (order?.escrowBreakdown) return order.escrowBreakdown;
    return computeEscrowBreakdown(order?.partMrpInr ?? 0, "BORROW_REPLACE", order?.bountyInr);
  }, [escrow.serverBreakdown, order?.bountyInr, order?.escrowBreakdown, order?.partMrpInr]);

  const loadInventory = useCallback(
    async (
      activeCategory: string,
      activeView: "browse" | "mine",
      activeUnitId?: string,
      silent = false,
    ) => {
      if (activeView === "mine" && !activeUnitId) {
        setItems([]);
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      setLoadError(null);
      try {
        const nextItems = await fetchInventoryCached(
          activeView,
          activeCategory,
          activeUnitId,
          true,
        );
        setItems(nextItems);
      } catch (error) {
        const msg =
          error instanceof Error ? error.message : "Unable to load marketplace inventory.";
        setLoadError(msg);
      } finally {
        if (!silent) setLoading(false);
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
    if (view === "mine" && !org?.id) {
      setItems([]);
      setLoading(false);
      return;
    }
    let active = true;
    const cached = getCachedInventory(view, categoryFilter, org?.id);
    if (cached) {
      setItems(cached.items);
      setLoading(false);
      if (cached.isFresh) return () => { active = false; };
    } else {
      setLoading(true);
    }

    fetchInventoryCached(view, categoryFilter, org?.id)
      .then((nextItems) => {
        if (!active) return;
        setItems(nextItems);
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
  }, [categoryFilter, view, org?.id]);

  function field<K extends keyof typeof EMPTY_FORM>(
    key: K,
    value: (typeof EMPTY_FORM)[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function openDetailModal(item: MarketplaceItem) {
    setSelectedItem(item);
    setSelectedImageIdx(0);
  }

  function closeDetailModal() {
    setSelectedItem(null);
    setSelectedImageIdx(0);
  }

  useEffect(() => {
    if (!selectedItem) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeDetailModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedItem]);

  function openCreateModal() {
    setEditingItem(null);
    setForm(EMPTY_FORM);
    setImages([]);
    setExistingImageUrls([]);
    setRemovedImageUrls([]);
    setModalOpen(true);
  }

  function openEditModal(item: MarketplaceItem) {
    setEditingItem(item);
    setForm({
      sku: item.sku ?? "",
      partName: item.partName ?? "",
      brand: item.brand ?? "",
      category: (CATEGORIES.includes(item.category as MarketplaceCategory)
        ? item.category
        : "OTHER") as MarketplaceCategory,
      quantity: String(item.quantity ?? 1),
      unitPriceInr: String(item.unitPriceInr ?? 0),
      validFrom: item.validFrom ? item.validFrom.slice(0, 10) : "",
      validUntil: item.validUntil ? item.validUntil.slice(0, 10) : "",
      details: item.details ?? "",
    });
    setImages([]);
    setExistingImageUrls(item.imageUrls ?? []);
    setRemovedImageUrls([]);
    setModalOpen(true);
  }

  function closeModal() {
    if (submitting) return;
    setModalOpen(false);
    setEditingItem(null);
    setForm(EMPTY_FORM);
    setImages([]);
    setExistingImageUrls([]);
    setRemovedImageUrls([]);
  }

  function removeExistingImage(url: string) {
    setExistingImageUrls((current) => current.filter((u) => u !== url));
    setRemovedImageUrls((current) => (current.includes(url) ? current : [...current, url]));
  }

  function removeNewImage(index: number) {
    setImages((current) => current.filter((_, idx) => idx !== index));
  }

  const totalImagesCount = existingImageUrls.length + images.length;
  const maxImagesReached = totalImagesCount >= 5;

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
      if (editingItem) {
        const result = await apiClient.updateInventory(editingItem.id, {
          sku: form.sku.trim(),
          partName: form.partName.trim(),
          brand: form.brand.trim() || "UNMARKED",
          category: form.category,
          quantity: Number(form.quantity) || 1,
          unitPriceInr: price,
          existingImageUrls,
          ...(removedImageUrls.length > 0 ? { removedImageUrls } : {}),
          ...(images.length > 0
            ? { images: images.map(({ base64, mimeType }) => ({ base64, mimeType })) }
            : {}),
          validFrom: form.validFrom || undefined,
          validUntil: form.validUntil || undefined,
          details: form.details || undefined,
        });
        const mergedFallbackImages = [
          ...existingImageUrls,
          ...images.map((img) => img.base64),
        ];
        const updatedItem: MarketplaceItem = {
          ...editingItem,
          ...result.item,
          validFrom: result.item.validFrom ?? (form.validFrom || undefined),
          validUntil: result.item.validUntil ?? (form.validUntil || undefined),
          sellerName: result.item.sellerName ?? editingItem.sellerName ?? activeOrg.name,
          imageUrls:
            Array.isArray(result.item.imageUrls) &&
            (result.item.imageUrls.length > 0 || mergedFallbackImages.length === 0)
              ? result.item.imageUrls
              : mergedFallbackImages,
        };
        setItems((current) => {
          const next = current.map((entry) =>
            entry.id === updatedItem.id ? updatedItem : entry,
          );
          setCachedInventory(view, categoryFilter, activeOrg.id, next);
          return next;
        });
        setForm(EMPTY_FORM);
        setImages([]);
        setExistingImageUrls([]);
        setRemovedImageUrls([]);
        setEditingItem(null);
        setModalOpen(false);
        notify(`${updatedItem.sku} updated`);
        invalidateInventoryCache();
        void loadInventory(categoryFilter, view, activeOrg.id, true);
        return;
      }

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
      const createdItem: MarketplaceItem = {
        ...result.item,
        validFrom: result.item.validFrom ?? (form.validFrom || undefined),
        validUntil: result.item.validUntil ?? (form.validUntil || undefined),
        sellerName: result.item.sellerName ?? activeOrg.name,
        imageUrls:
          result.item.imageUrls.length > 0 ? result.item.imageUrls : result.imageUrls,
      };
      setLastIndexed(result.vectorizedCount);
      setForm(EMPTY_FORM);
      setImages([]);
      setModalOpen(false);
      setView("mine");
      setCategoryFilter("ALL");
      setItems((current) => {
        const next = [
          createdItem,
          ...current.filter((entry) => entry.id !== createdItem.id),
        ];
        setCachedInventory("mine", "ALL", activeOrg.id, next);
        return next;
      });
      notify(`${createdItem.sku} listed for MIDC factories`);
      invalidateInventoryCache();
      void loadInventory("ALL", "mine", activeOrg.id, true);
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : editingItem
            ? "Unable to update listing."
            : "Unable to list part.",
        "error",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function removeListing(itemId: string) {
    setDeletingId(itemId);
    try {
      await apiClient.deleteInventory(itemId);
      setItems((current) => {
        const next = current.filter((item) => item.id !== itemId);
        if (org?.id) setCachedInventory(view, categoryFilter, org.id, next);
        return next;
      });
      invalidateInventoryCache();
      setSelectedItem((current) => (current?.id === itemId ? null : current));
      notify("Listing removed");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to remove listing.", "error");
    } finally {
      setDeletingId("");
    }
  }

  async function book(item: MarketplaceItem) {
    let buyerOrg = org;
    if (!buyerOrg) {
      buyerOrg = await ensureCurrentOrg();
    }
    const buyerUnitId = buyerOrg?.id ?? unitId;
    if (buyerUnitId && buyerUnitId === item.unitId) {
      notify("You cannot book your own listed item.", "error");
      return;
    }
    setOrdering(item.id);
    try {
      const result = await apiClient.orderPart({
        buyerUnitId,
        sellerUnitId: item.unitId,
        sku: item.sku,
        partMrpInr: item.unitPriceInr,
        tier: 1,
      });
      const fallbackBreakdown = computeEscrowBreakdown(
        result.swap.partMrpInr ?? item.unitPriceInr ?? 0,
        "BORROW_REPLACE",
        result.swap.bountyInr,
      );
      const normalizedSwap: MarketplaceSwap = {
        ...result.swap,
        partMrpInr: result.swap.partMrpInr ?? fallbackBreakdown.partMrpInr,
        bountyInr: result.swap.bountyInr ?? fallbackBreakdown.bountyInr,
        escrowInr: result.swap.escrowInr ?? fallbackBreakdown.totalInr,
        escrowBreakdown: result.swap.escrowBreakdown ?? fallbackBreakdown,
      };
      setOrder(normalizedSwap);
      setOrderedItemId(item.id);
      escrow.resetFromSwap(normalizedSwap);
      setEscrowDrawerOpen(true);
      closeDetailModal();
      patchWorkflowState({
        swapId: normalizedSwap.id,
        swapStatus: normalizedSwap.status,
        sku: normalizedSwap.sku,
        partName: item.partName,
        lenderUnitId: item.unitId,
        partMrpInr: normalizedSwap.partMrpInr,
        bountyInr: normalizedSwap.bountyInr,
      });
      const at = new Date().toISOString();
      apiClient.publish({
        v: 1,
        id: `booking-${normalizedSwap.id}`,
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
      notify(`${item.sku} booked · escrow ${inr(normalizedSwap.escrowInr)}`);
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
            {org?.name ?? (orgLoading ? "Resolving org…" : "Organization not loaded")}
          </p>
          <p className="mt-1.5 break-all text-[10px] uppercase tracking-[0.1em] text-muted">
            {org?.id ?? (unitId || "Sign in or configure backend")}
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <Link href="/org" className="ghost-button px-3 py-2.5 text-[10px]">
            Manage org →
          </Link>
          <button
            type="button"
            onClick={() => void loadInventory(categoryFilter, view, org?.id)}
            disabled={loading}
            className="secondary-button flex-1 px-3.5 py-2.5 text-[10px] sm:flex-none"
          >
            {loading ? "Refreshing…" : "Refresh"}
          </button>
          <button
            type="button"
            onClick={openCreateModal}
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
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <p className="label text-success">Borrow-and-Replace swap created</p>
                <PaymentStatusBadge
                  status={escrow.paymentStatus}
                  paymentId={escrow.razorpayPaymentId}
                />
              </div>
              <p className="text-base font-semibold text-ink">
                {order.id} · {order.sku}
              </p>
              <p className="text-[12px] leading-6 text-ink-soft">
                MRP {inr(orderBreakdown.partMrpInr)} + 15% bounty {inr(orderBreakdown.bountyInr)} + 2% fee{" "}
                {inr(orderBreakdown.platformFeeInr)} = escrow{" "}
                <span className="font-semibold text-ink">{inr(orderBreakdown.totalInr)}</span>
              </p>
              {escrow.escrowLocked && escrow.rgpToken ? (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Link
                    href={`/rgp/${encodeURIComponent(escrow.rgpToken)}`}
                    className="secondary-button px-3 py-2 text-[10px]"
                  >
                    Open Gate Pass {escrow.rgpToken} →
                  </Link>
                  <Link
                    href={`/rgp/verify/${encodeURIComponent(escrow.rgpToken)}`}
                    className="primary-button px-3 py-2 text-[10px]"
                  >
                    Scan at Gate →
                  </Link>
                </div>
              ) : null}
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {escrow.escrowLocked ? (
                <Link
                  href={`/billings?swapId=${encodeURIComponent(order.id)}`}
                  className="primary-button px-3.5 py-2 text-[10px]"
                >
                  View Invoice in Billings →
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => setEscrowDrawerOpen(true)}
                  className="primary-button px-3.5 py-2 text-[10px]"
                >
                  Lock {inr(orderBreakdown.totalInr)} Escrow
                </button>
              )}
              <Link href="/crisis" className="secondary-button px-3 py-2 text-[10px]">
                Track in crisis console →
              </Link>
            </div>
          </div>
        </div>
      ) : null}

      <EscrowCheckoutDrawer
        open={escrowDrawerOpen && Boolean(order)}
        swapId={order?.id}
        title={order ? `Escrow Checkout · ${order.sku}` : "Escrow Checkout"}
        subtitle="Authorize funds in escrow via Razorpay Test Mode. Money stays held until MIDC gate security scans the QR Returnable Gate Pass."
        breakdown={orderBreakdown}
        paymentStatus={escrow.paymentStatus}
        razorpayPaymentId={escrow.razorpayPaymentId}
        rgpToken={escrow.rgpToken}
        rgpQrUrl={escrow.rgpQrUrl}
        paying={escrow.paying}
        error={escrow.error}
        fallbackRecommended={escrow.fallbackRecommended}
        onLockRazorpay={() =>
          void escrow.lockEscrowViaRazorpay(async () => order?.id ?? null)
        }
        onSimulate={() => void escrow.simulateEscrow(async () => order?.id ?? null)}
        onClose={() => setEscrowDrawerOpen(false)}
      />

      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setView("browse")}
              className={`chip transition ${view === "browse" ? "chip-active" : "hover:border-forest-soft"}`}
            >
              Browse network
            </button>
            <button
              type="button"
              onClick={() => setView("mine")}
              className={`chip transition ${view === "mine" ? "chip-active" : "hover:border-forest-soft"}`}
            >
              My listings
            </button>
          </div>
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
              onClick={() => void loadInventory(categoryFilter, view, org?.id)}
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
              <article
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => openDetailModal(item)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    openDetailModal(item);
                  }
                }}
                className="soft-card soft-card-hover cursor-pointer overflow-hidden text-left focus:outline-2 focus:outline-offset-2 focus:outline-forest-main"
              >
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
                        loading="eager"
                        decoding="async"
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
                  {item.validFrom || item.validUntil ? (
                    <p className="ml-1 mt-2 inline-flex rounded-full bg-paper px-2.5 py-0.5 text-[10px] text-muted">
                      {item.validFrom && item.validUntil
                        ? `${formatDisplayDate(item.validFrom)} – ${formatDisplayDate(item.validUntil)}`
                        : item.validUntil
                          ? `Valid until ${formatDisplayDate(item.validUntil)}`
                          : `Valid from ${formatDisplayDate(item.validFrom)}`}
                    </p>
                  ) : null}
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-edge pt-4">
                    <div className="min-w-0">
                      <p className="label">Unit price</p>
                      <span className="mt-1 block text-xl font-bold tracking-[-0.02em] text-ink">
                        {inr(item.unitPriceInr)}
                      </span>
                    </div>
                    {view === "mine" || (org?.id && item.unitId === org.id) ? (
                      <div
                        className="flex shrink-0 items-center gap-2"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          disabled={deletingId === item.id}
                          className="secondary-button px-3.5 py-2.5 text-[10px] disabled:opacity-45"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void removeListing(item.id)}
                          disabled={deletingId === item.id}
                          className="secondary-button border-danger/40 px-3.5 py-2.5 text-[10px] text-danger disabled:opacity-45"
                        >
                          {deletingId === item.id ? "Removing…" : "Remove"}
                        </button>
                      </div>
                    ) : paidSwapByItem[item.id] ? (
                      <Link
                        href={`/billings?swapId=${encodeURIComponent(paidSwapByItem[item.id])}`}
                        onClick={(event) => event.stopPropagation()}
                        className="secondary-button shrink-0 border-success/40 px-4 py-2.5 text-[10px] text-success"
                      >
                        View Invoice →
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          void book(item);
                        }}
                        disabled={ordering === item.id}
                        className="primary-button shrink-0 px-4 py-2.5 text-[10px] disabled:opacity-45"
                      >
                        {ordering === item.id ? "Booking…" : "Book / Order"}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
      </div>

      {selectedItem ? (
        <div
          className="modal-backdrop fixed inset-0 z-[1090] items-start overflow-y-auto p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={selectedItem.partName}
          onClick={closeDetailModal}
        >
          <div
            className="modal-card my-4 w-full max-w-5xl p-5 sm:p-7"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-edge pb-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="chip purple-badge">
                    {formatCategory(selectedItem.category)}
                  </span>
                  <span className="rounded-full border border-edge bg-paper-bright px-2.5 py-1 text-[10px] font-semibold text-muted">
                    {formatQty(selectedItem)}
                  </span>
                  {typeof selectedItem.confidenceScore === "number" ? (
                    <span className="rounded-full bg-forest-pale px-2.5 py-1 text-[10px] font-semibold text-forest-deep">
                      {Math.round(selectedItem.confidenceScore * 100)}% confidence
                    </span>
                  ) : null}
                </div>
                <h3 className="mt-3 break-words text-2xl font-bold tracking-[-0.03em] text-ink sm:text-3xl">
                  {selectedItem.partName}
                </h3>
                <p className="mt-1.5 text-xs text-ink-soft">
                  {selectedItem.brand} ·{" "}
                  <span className="font-mono text-[11px] text-muted">
                    {selectedItem.sku}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={closeDetailModal}
                className="secondary-button h-10 w-10 shrink-0 px-0 text-base"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-[1.15fr_1fr]">
              <div className="space-y-3">
                <div className="overflow-hidden rounded-2xl border border-edge bg-paper">
                  {selectedItem.imageUrls.length > 0 ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={
                        selectedItem.imageUrls[selectedImageIdx] ??
                        selectedItem.imageUrls[0]
                      }
                      alt={`${selectedItem.partName} preview`}
                      className="aspect-[4/3] w-full object-contain bg-paper sm:h-[360px] sm:aspect-auto"
                    />
                  ) : (
                    <div className="flex h-64 flex-col items-center justify-center gap-2 text-center sm:h-[360px]">
                      <span className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
                        No photos attached
                      </span>
                      {selectedItem.sourceType ? (
                        <span className="chip purple-badge text-[10px]">
                          {formatCategory(selectedItem.sourceType)}
                        </span>
                      ) : null}
                    </div>
                  )}
                </div>

                {selectedItem.imageUrls.length > 1 ? (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                    {selectedItem.imageUrls.slice(0, 5).map((url, index) => (
                      <button
                        key={`detail-thumb-${index}`}
                        type="button"
                        onClick={() => setSelectedImageIdx(index)}
                        className={`overflow-hidden rounded-xl border transition ${
                          selectedImageIdx === index
                            ? "border-forest-main ring-2 ring-forest-soft/40"
                            : "border-edge hover:border-forest-soft"
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={url}
                          alt={`Thumbnail ${index + 1}`}
                          className="aspect-square w-full object-cover sm:h-16 sm:aspect-auto"
                        />
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <div className="soft-card bg-paper/70 p-4">
                    <p className="label">Unit price</p>
                    <p className="mt-1.5 text-3xl font-bold tracking-[-0.03em] text-ink">
                      {inr(selectedItem.unitPriceInr)}
                    </p>
                    {!(view === "mine" || (org?.id && selectedItem.unitId === org.id)) ? (
                      <p className="mt-1 text-[11px] text-muted">
                        Est. Borrow-and-Replace escrow (MRP + 15% bounty + 2% fee):{" "}
                        <span className="font-semibold text-ink-soft">
                          {inr(
                            computeEscrowBreakdown(selectedItem.unitPriceInr, "BORROW_REPLACE")
                              .totalInr,
                          )}
                        </span>
                      </p>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-[11px]">
                    <div className="metric-card">
                      <p className="label">Listed by</p>
                      <p className="mt-1.5 break-words font-semibold text-ink">
                        {selectedItem.sellerName ?? selectedItem.unitId}
                      </p>
                    </div>
                    <div className="metric-card">
                      <p className="label">Quantity</p>
                      <p className="mt-1.5 font-semibold text-ink">
                        {formatQty(selectedItem)}
                      </p>
                    </div>
                    <div className="metric-card">
                      <p className="label">Valid from</p>
                      <p className="mt-1.5 font-semibold text-ink">
                        {formatDisplayDate(selectedItem.validFrom)}
                      </p>
                    </div>
                    <div className="metric-card">
                      <p className="label">Valid until</p>
                      <p className="mt-1.5 font-semibold text-ink">
                        {formatDisplayDate(selectedItem.validUntil)}
                      </p>
                    </div>
                  </div>

                  <div className="soft-card p-4">
                    <p className="label">Details & notes</p>
                    <p className="mt-2 whitespace-pre-wrap text-xs leading-6 text-ink-soft">
                      {selectedItem.details?.trim() || "No additional notes provided."}
                    </p>
                  </div>

                  <p className="text-[10px] uppercase tracking-[0.08em] text-muted">
                    Listing ID:{" "}
                    <span className="font-mono normal-case">{selectedItem.id}</span> ·
                    Posted {new Date(selectedItem.createdAt).toLocaleDateString()}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2.5 border-t border-edge pt-4">
                  {view === "mine" || (org?.id && selectedItem.unitId === org.id) ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const target = selectedItem;
                          closeDetailModal();
                          openEditModal(target);
                        }}
                        className="primary-button flex-1 px-4 py-3 text-[11px]"
                      >
                        Edit listing
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === selectedItem.id}
                        onClick={() => void removeListing(selectedItem.id)}
                        className="secondary-button border-danger/40 px-4 py-3 text-[11px] text-danger disabled:opacity-45"
                      >
                        {deletingId === selectedItem.id ? "Removing…" : "Remove"}
                      </button>
                    </>
                  ) : paidSwapByItem[selectedItem.id] ? (
                    <Link
                      href={`/billings?swapId=${encodeURIComponent(paidSwapByItem[selectedItem.id])}`}
                      className="primary-button flex-1 px-4 py-3 text-[11px]"
                    >
                      View Invoice in Billings →
                    </Link>
                  ) : (
                    <button
                      type="button"
                      disabled={ordering === selectedItem.id}
                      onClick={() => void book(selectedItem)}
                      className="primary-button flex-1 px-4 py-3 text-[11px] disabled:opacity-45"
                    >
                      {ordering === selectedItem.id
                        ? "Booking…"
                        : "Book / Order Part"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={closeDetailModal}
                    className="secondary-button px-4 py-3 text-[11px]"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {modalOpen ? (
        <div
          className="modal-backdrop fixed inset-0 z-[1100] items-start overflow-y-auto p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingItem ? "Edit machine part listing" : "List a machine part"}
        >
          <div className="modal-card my-4 max-w-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-edge pb-4">
              <div>
                <p className="label text-purple">Marketplace listing</p>
                <h3 className="mt-2 text-xl font-bold tracking-[-0.03em] text-ink">
                  {editingItem ? `Edit ${editingItem.sku}` : "List a machine part"}
                </h3>
                <p className="mt-2 text-[12px] leading-6 text-muted">
                  {editingItem
                    ? "Update listing details. Leave photos empty to keep existing images."
                    : "Up to 5 images per entry (auto-compressed before upload)."}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                disabled={submitting}
                className="secondary-button h-10 w-10 px-0 text-base disabled:opacity-45"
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
              disabled={maxImagesReached || submitting}
              className="hidden"
              onChange={async (event) => {
                const files = event.target.files;
                if (!files || files.length === 0) return;
                const remaining = Math.max(0, 5 - totalImagesCount);
                if (remaining === 0) {
                  notify("Maximum 5 images per part.", "error");
                  event.target.value = "";
                  return;
                }
                if (files.length > remaining) {
                  notify(`Only ${remaining} more image${remaining === 1 ? "" : "s"} can be added (max 5).`, "error");
                }
                try {
                  const compressed = await readImages(files);
                  setImages((current) => [...current, ...compressed].slice(0, 5 - existingImageUrls.length));
                } catch (error) {
                  notify(
                    error instanceof Error ? error.message : "Image upload failed.",
                    "error",
                  );
                } finally {
                  event.target.value = "";
                }
              }}
            />
            <button
              type="button"
              onClick={() => imageRef.current?.click()}
              disabled={maxImagesReached || submitting}
              className="upload-zone mt-5 min-h-[120px] w-full cursor-pointer px-5 py-5 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span className="mb-2 text-xl text-forest-main">＋</span>
              {maxImagesReached
                ? "Maximum 5 images added"
                : totalImagesCount > 0
                  ? `Add more photos (${totalImagesCount}/5)`
                  : "Attach part photos (max 5)"}
            </button>
            {totalImagesCount > 0 ? (
              <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5">
                {existingImageUrls.map((url, index) => (
                  <div key={`existing-${url}-${index}`} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={url}
                      alt={`Saved photo ${index + 1}`}
                      className="aspect-square w-full rounded-xl border border-edge object-cover shadow-sm sm:aspect-auto sm:h-16"
                    />
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => removeExistingImage(url)}
                      aria-label={`Remove saved photo ${index + 1}`}
                      className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-ink/80 text-[10px] font-bold text-paper-bright shadow hover:bg-danger disabled:opacity-45"
                    >
                      ✕
                    </button>
                  </div>
                ))}
                {images.map((image, index) => (
                  <div key={`new-${image.name}-${index}`} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={image.base64}
                      alt={image.name}
                      className="aspect-square w-full rounded-xl border border-forest-soft/50 object-cover shadow-sm sm:aspect-auto sm:h-16"
                    />
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => removeNewImage(index)}
                      aria-label={`Remove ${image.name}`}
                      className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-ink/80 text-[10px] font-bold text-paper-bright shadow hover:bg-danger disabled:opacity-45"
                    >
                      ✕
                    </button>
                  </div>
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
                {submitting
                  ? editingItem
                    ? "Saving…"
                    : "Publishing…"
                  : editingItem
                    ? "Save changes"
                    : "Publish to MIDC marketplace"}
              </button>
              <button
                type="button"
                onClick={closeModal}
                disabled={submitting}
                className="secondary-button w-full px-4 py-3 text-[11px] disabled:opacity-45 sm:w-auto"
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
