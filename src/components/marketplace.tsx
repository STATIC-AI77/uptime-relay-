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
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border border-edge bg-black/20 p-4">
        <div>
          <p className="label text-accent">Logged in organization</p>
          <p className="mt-1 text-sm text-white">{org?.name ?? "Resolving org…"}</p>
          <p className="mt-1 text-[10px] text-white/35">
            Auto-created via POST /api/orgs/ensure · {org?.id ?? "—"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="border border-accent bg-accent px-4 py-2 text-[11px] font-bold uppercase tracking-[0.12em] text-black"
        >
          List a machine part
        </button>
      </div>
      {lastIndexed > 0 ? (
        <p className="border border-success bg-success/5 px-4 py-2 text-[11px] text-success">
          Indexed {lastIndexed} part{lastIndexed === 1 ? "" : "s"} for AI semantic search
        </p>
      ) : null}
      {order ? (
        <div className="border border-success bg-success/5 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="label text-success">Borrow-and-Replace swap created</p>
              <p className="mt-1 text-sm text-white">
                {order.id} · {order.sku}
              </p>
              <p className="mt-1 text-[11px] text-white/45">
                MRP {inr(order.partMrpInr)} + 15% bounty {inr(order.bountyInr)} = escrow{" "}
                {inr(order.escrowInr)}
              </p>
            </div>
            <Link
              href="/crisis"
              className="border border-accent px-3 py-2 text-[10px] uppercase tracking-[0.12em] text-accent"
            >
              Track in crisis console →
            </Link>
          </div>
        </div>
      ) : null}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="label">Browse parts listed by other organizations</h3>
          <span className="text-[10px] uppercase tracking-[0.12em] text-white/35">
            {items.length} listings
          </span>
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => (
            <article key={item.id} className="border border-edge bg-black/20">
              <div className="grid h-36 grid-cols-2 gap-1 bg-white/5">
                {item.imageUrls.length > 0 ? (
                  item.imageUrls.slice(0, 4).map((url, index) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={`${item.id}-${index}`}
                      src={url}
                      alt={`${item.partName} ${index + 1}`}
                      className="h-full w-full object-cover"
                    />
                  ))
                ) : (
                  <div className="col-span-2 flex items-center justify-center text-[10px] uppercase tracking-[0.12em] text-white/20">
                    No photo attached
                  </div>
                )}
              </div>
              <div className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] uppercase tracking-[0.12em] text-accent">
                    {item.category}
                  </span>
                  <span className="text-[10px] text-white/35">×{item.quantity}</span>
                </div>
                <h4 className="mt-2 text-sm font-bold text-white">{item.partName}</h4>
                <p className="mt-1 text-[11px] text-white/45">
                  {item.brand} · {item.sku}
                </p>
                <p className="mt-1 text-[10px] text-white/35">{item.sellerName}</p>
                {item.validUntil ? (
                  <p className="mt-1 text-[10px] text-white/30">
                    Valid until {new Date(item.validUntil).toLocaleDateString()}
                  </p>
                ) : null}
                <div className="mt-4 flex items-center justify-between gap-2">
                  <span className="text-lg font-bold text-white">{inr(item.unitPriceInr)}</span>
                  <button
                    type="button"
                    onClick={() => void book(item)}
                    disabled={ordering === item.id}
                    className="border border-accent px-3 py-2 text-[10px] font-bold uppercase tracking-[0.12em] text-accent disabled:opacity-40"
                  >
                    {ordering === item.id ? "Booking…" : "Book / Order"}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
      {modalOpen ? (
        <div className="fixed inset-0 z-500 flex items-start justify-center overflow-y-auto bg-black/80 p-4">
          <div className="my-4 w-full max-w-2xl border border-accent bg-panel p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-[0.1em] text-accent">
                List a machine part
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-white/50 hover:text-white"
              >
                ✕
              </button>
            </div>
            <p className="mt-2 text-[11px] text-white/45">
              Up to 5 images per entry, stored as base64 for POST /api/inventory.
            </p>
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
              className="mt-4 w-full border border-dashed border-edge bg-black/20 py-5 text-[11px] uppercase tracking-[0.12em] text-white/55 hover:border-accent"
            >
              {images.length > 0 ? `${images.length} image${images.length === 1 ? "" : "s"} attached · add more` : "Attach part photos"}
            </button>
            {images.length > 0 ? (
              <div className="mt-3 grid grid-cols-5 gap-2">
                {images.map((image, index) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={`${image.name}-${index}`}
                    src={image.base64}
                    alt={image.name}
                    className="h-16 w-full border border-edge object-cover"
                  />
                ))}
              </div>
            ) : null}
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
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
                    className="mt-1 w-full border border-edge bg-black/40 px-3 py-2 text-xs text-white outline-none focus:border-accent"
                  />
                </label>
              ))}
              <label className="block">
                <span className="label">Category</span>
                <select
                  value={form.category}
                  onChange={(event) => field("category", event.target.value as MarketplaceCategory)}
                  className="mt-1 w-full border border-edge bg-black/40 px-3 py-2 text-xs text-white outline-none focus:border-accent"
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
                  className="mt-1 w-full border border-edge bg-black/40 px-3 py-2 text-xs text-white outline-none focus:border-accent"
                />
              </label>
              <label className="block">
                <span className="label">Valid until</span>
                <input
                  type="date"
                  value={form.validUntil}
                  onChange={(event) => field("validUntil", event.target.value)}
                  className="mt-1 w-full border border-edge bg-black/40 px-3 py-2 text-xs text-white outline-none focus:border-accent"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="label">Details</span>
                <textarea
                  value={form.details}
                  onChange={(event) => field("details", event.target.value)}
                  rows={3}
                  className="mt-1 w-full border border-edge bg-black/40 px-3 py-2 text-xs text-white outline-none focus:border-accent"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={() => void submitListing()}
              disabled={submitting}
              className="mt-5 w-full bg-accent py-3 text-xs font-bold uppercase tracking-[0.12em] text-black disabled:opacity-40"
            >
              {submitting ? "Publishing…" : "Publish to MIDC marketplace"}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
