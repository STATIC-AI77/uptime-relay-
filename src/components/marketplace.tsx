"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type {
  MarketplaceCategory,
  MarketplaceImageInput,
  MarketplaceItem,
  MarketplaceSwap,
  Unit,
} from "../../contract/types";
import { useToast } from "@/components/toast-provider";
import { apiClient } from "@/lib/api";

const CATEGORIES: MarketplaceCategory[] = [
  "BEARING",
  "VFD",
  "PLC",
  "SEAL",
  "MOTOR",
  "ELECTRICAL",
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
    Array.from(files).slice(0, 5).map(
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

export function Marketplace() {
  const { notify } = useToast();
  const imageRef = useRef<HTMLInputElement | null>(null);
  const [org, setOrg] = useState<Unit | null>(null);
  const [items, setItems] = useState<MarketplaceItem[]>([]);
  const [images, setImages] = useState<ImageInput[]>([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [ordering, setOrdering] = useState("");
  const [lastIndexed, setLastIndexed] = useState(0);
  const [order, setOrder] = useState<MarketplaceSwap | null>(null);

  useEffect(() => {
    let active = true;
    apiClient
      .ensureOrg({
        userId: "user_123",
        email: "anujpanchbhai1@gmail.com",
        orgName: "Factory A — Hingna MIDC",
      })
      .then((result) => {
        if (!active) return;
        setOrg(result.org);
        return apiClient.listInventory({ excludeUnitId: result.org.id });
      })
      .then((result) => {
        if (active && result) setItems(result.items);
      })
      .catch((error: unknown) => {
        notify(error instanceof Error ? error.message : "Unable to load marketplace.", "error");
      });
    return () => {
      active = false;
    };
  }, [notify]);

  function field<K extends keyof typeof EMPTY_FORM>(
    key: K,
    value: (typeof EMPTY_FORM)[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submitListing() {
    if (!org) {
      notify("Organization is still loading.", "error");
      return;
    }
    if (!form.sku.trim() || !form.partName.trim()) {
      notify("SKU and part name are required.", "error");
      return;
    }
    setSubmitting(true);
    try {
      const result = await apiClient.createInventory({
        unitId: org.id,
        sku: form.sku.trim(),
        partName: form.partName.trim(),
        brand: form.brand.trim() || "UNMARKED",
        category: form.category,
        quantity: Number(form.quantity) || 1,
        unitPriceInr: Number(form.unitPriceInr) || 0,
        images,
        validFrom: form.validFrom || undefined,
        validUntil: form.validUntil || undefined,
        details: form.details || undefined,
      });
      setLastIndexed(result.vectorizedCount);
      const list = await apiClient.listInventory({ excludeUnitId: org.id });
      setItems(list.items);
      setForm(EMPTY_FORM);
      setImages([]);
      setModalOpen(false);
      notify(`${form.sku.trim()} listed for MIDC factories`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to list part.", "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function book(item: MarketplaceItem) {
    if (!org) return;
    setOrdering(item.id);
    try {
      const result = await apiClient.orderPart({
        buyerUnitId: org.id,
        sellerUnitId: item.unitId,
        sku: item.sku,
        partMrpInr: item.unitPriceInr,
        tier: 1,
      });
      setOrder(result.swap);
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
      <div className="soft-card flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <p className="label text-forest">Logged in organization</p>
          <p className="mt-2 text-base font-semibold tracking-[-0.01em] text-ink">{org?.name ?? "Resolving org…"}</p>
          <p className="mt-1.5 text-[10px] uppercase tracking-[0.1em] text-muted">
            Auto-created via POST /api/orgs/ensure · {org?.id ?? "—"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="primary-button px-4 py-2.5 text-[11px]"
        >
          List a machine part
        </button>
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
            <Link
              href="/crisis"
              className="secondary-button px-3 py-2 text-[10px]"
            >
              Track in crisis console →
            </Link>
          </div>
        </div>
      ) : null}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="label">Browse parts listed by other organizations</h3>
          <span className="chip">
            {items.length} listings
          </span>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {items.length === 0 ? (
            <div className="empty-state text-xs md:col-span-2 xl:col-span-3">
              No parts listed by other organizations yet. Click &ldquo;List a machine part&rdquo; to publish stock.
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
                    <div className="col-span-2 flex items-center justify-center bg-paper/80 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                      No photo attached
                    </div>
                  )}
                </div>
                <div className="p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="chip purple-badge">
                      {item.category}
                    </span>
                    <span className="rounded-full border border-edge bg-paper-bright px-2.5 py-1 text-[10px] font-semibold text-muted">×{item.quantity}</span>
                  </div>
                  <h4 className="mt-3 text-base font-bold tracking-[-0.02em] text-ink">{item.partName}</h4>
                  <p className="mt-1.5 text-[11px] text-ink-soft">
                    {item.brand} · <span className="font-mono text-[10px] text-muted">{item.sku}</span>
                  </p>
                  <p className="mt-1 text-[10px] uppercase tracking-[0.08em] text-muted">{item.sellerName}</p>
                  {item.validUntil ? (
                    <p className="mt-2 inline-flex rounded-full bg-paper px-2.5 py-1 text-[10px] text-muted">
                      Valid until {new Date(item.validUntil).toLocaleDateString()}
                    </p>
                  ) : null}
                  <div className="mt-5 flex items-center justify-between gap-3 border-t border-edge pt-4">
                    <div>
                      <p className="label">Unit price</p>
                      <span className="mt-1 block text-xl font-bold tracking-[-0.02em] text-ink">{inr(item.unitPriceInr)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void book(item)}
                      disabled={ordering === item.id}
                      className="primary-button px-4 py-2.5 text-[10px] disabled:opacity-45"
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
                  notify(error instanceof Error ? error.message : "Image upload failed.", "error");
                }
              }}
            />
            <button
              type="button"
              onClick={() => imageRef.current?.click()}
              className="upload-zone mt-5 min-h-[120px] w-full cursor-pointer px-5 py-5 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft"
            >
              <span className="mb-2 text-xl text-forest-main">＋</span>
              {images.length > 0 ? `${images.length} image${images.length === 1 ? "" : "s"} attached · add more` : "Attach part photos"}
            </button>
            {images.length > 0 ? (
              <div className="mt-4 grid grid-cols-5 gap-2">
                {images.map((image, index) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={`${image.name}-${index}`}
                    src={image.base64}
                    alt={image.name}
                    className="h-16 w-full rounded-xl border border-edge object-cover shadow-sm"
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
                  onChange={(event) => field("category", event.target.value as MarketplaceCategory)}
                  className="control mt-2 w-full px-3 py-2.5 text-xs"
                >
                  {CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {category}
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
            <div className="mt-6 flex flex-wrap gap-3 border-t border-edge pt-5">
              <button
                type="button"
                onClick={() => void submitListing()}
                disabled={submitting}
                className="primary-button flex-1 px-4 py-3 text-[11px] disabled:opacity-45"
              >
                {submitting ? "Publishing…" : "Publish to MIDC marketplace"}
              </button>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="secondary-button px-4 py-3 text-[11px]"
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
