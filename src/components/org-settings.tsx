"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { ClusterZone, MarketplaceItem } from "../../contract/types";
import { useOrg } from "@/components/org-provider";
import { useToast } from "@/components/toast-provider";
import { Field, Panel, StatusPill } from "@/components/ui";
import { apiClient } from "@/lib/api";

const ZONES: ClusterZone[] = ["HINGNA_MIDC", "BUTIBORI_MIDC", "MIHAN"];
const UNIT_TYPES = ["FACTORY", "DEALER", "FABRICATOR"];

export function OrgSettings() {
  const { notify } = useToast();
  const { user, org, loading, error, refreshOrg, updateCurrentOrg, ensureCurrentOrg } =
    useOrg();

  const [name, setName] = useState("");
  const [zone, setZone] = useState<ClusterZone>("HINGNA_MIDC");
  const [type, setType] = useState("FACTORY");
  const [gstin, setGstin] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [myItems, setMyItems] = useState<MarketplaceItem[]>([]);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [deletingId, setDeletingId] = useState("");

  useEffect(() => {
    if (!org) return;
    setName(org.name ?? "");
    setZone((org.zone as ClusterZone) || "HINGNA_MIDC");
    setType(org.type || "FACTORY");
    setGstin(org.gstin ?? "");
    setPhone(org.phone ?? "");
  }, [org]);

  const loadMyInventory = useCallback(async (unitId: string) => {
    setItemsLoading(true);
    try {
      const res = await apiClient.listInventory({ unitId });
      setMyItems(res.items);
    } catch {
      setMyItems([]);
    } finally {
      setItemsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!org?.id) return;
    void loadMyInventory(org.id);
  }, [org?.id, loadMyInventory]);

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setSaveError("Organization name is required.");
      return;
    }
    const trimmedPhone = phone.trim();
    if (trimmedPhone && !/^\+?[0-9\s-]{10,15}$/.test(trimmedPhone)) {
      setSaveError("Please enter a valid phone number (10–15 digits, optional +91).");
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await updateCurrentOrg({
        name: name.trim(),
        zone,
        type,
        gstin: gstin.trim() || undefined,
        phone: trimmedPhone || undefined,
      });
      notify("Organization profile updated");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to update organization.";
      setSaveError(msg);
      notify(msg, "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteItem(itemId: string) {
    if (!org?.id) return;
    setDeletingId(itemId);
    try {
      await apiClient.deleteInventory(itemId);
      setMyItems((current) => current.filter((item) => item.id !== itemId));
      notify("Listing removed");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Delete failed.", "error");
    } finally {
      setDeletingId("");
    }
  }

  if (loading && !org) {
    return <div className="panel h-56 animate-pulse bg-paper/70" />;
  }

  if (!user && !org) {
    return (
      <Panel title="Authentication required">
        <p className="text-xs text-ink-soft">
          Sign in with Google to view and manage your organization.
        </p>
        <Link href="/login?next=/org" className="primary-button mt-4 inline-flex px-4 py-2.5 text-[11px]">
          Sign in
        </Link>
      </Panel>
    );
  }

  if (!org) {
    return (
      <Panel title="Organization setup">
        <p className="text-xs text-ink-soft">
          {error ?? "Your operator account does not have a linked organization yet."}
        </p>
        <button
          type="button"
          onClick={() => void ensureCurrentOrg()}
          className="primary-button mt-4 px-4 py-2.5 text-[11px]"
        >
          Provision organization
        </button>
      </Panel>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <Panel title="Organization profile">
          <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
            <label className="block">
              <span className="label">Organization name</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Nagpur Agro Industries"
                className="control mt-1.5 w-full px-3 py-2.5 text-xs"
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="label">MIDC Zone</span>
                <select
                  value={zone}
                  onChange={(e) => setZone(e.target.value as ClusterZone)}
                  className="control mt-1.5 w-full px-3 py-2.5 text-xs"
                >
                  {ZONES.map((z) => (
                    <option key={z} value={z}>
                      {z.replace(/_/g, " ")}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="label">Unit type</span>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                  className="control mt-1.5 w-full px-3 py-2.5 text-xs"
                >
                  {UNIT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block">
              <span className="label">GSTIN (optional)</span>
              <input
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
                placeholder="27AAAAA0000A1Z5"
                className="control mt-1.5 w-full px-3 py-2.5 font-mono text-xs"
              />
            </label>

            <label className="block">
              <span className="label">Operator phone number (optional)</span>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="control mt-1.5 w-full px-3 py-2.5 font-mono text-xs"
              />
            </label>

            {saveError ? (
              <p className="soft-card border-danger p-3 text-xs text-danger">
                {saveError}
              </p>
            ) : null}

            <div className="flex flex-wrap gap-2.5 pt-2">
              <button
                type="submit"
                disabled={saving}
                className="primary-button px-5 py-2.5 text-[11px] disabled:opacity-45"
              >
                {saving ? "Saving…" : "Save changes"}
              </button>
              <button
                type="button"
                onClick={() => void refreshOrg()}
                disabled={loading}
                className="secondary-button px-4 py-2.5 text-[11px]"
              >
                Sync from backend
              </button>
            </div>
          </form>
        </Panel>

        <Panel title="Account & identity">
          <Field label="Unit ID" value={<span className="font-mono text-[11px]">{org.id}</span>} />
          <Field label="Status" value={<StatusPill status={org.status} />} />
          <Field label="Operator" value={user?.email ?? "—"} />
          <Field
            label="Phone"
            value={org.phone ? <span className="font-mono text-[11px]">{org.phone}</span> : "—"}
          />
          <Field
            label="Trust score"
            value={typeof org.trustScore === "number" ? `${org.trustScore}/100` : "—"}
          />
          <div className="mt-5 flex flex-wrap gap-2">
            <Link
              href={`/storekeeper/${encodeURIComponent(org.id)}`}
              className="secondary-button px-3.5 py-2 text-[10px]"
            >
              Open storekeeper →
            </Link>
            <Link
              href="/marketplace"
              className="ghost-button px-3.5 py-2 text-[10px]"
            >
              Marketplace →
            </Link>
          </div>
        </Panel>
      </div>

      <Panel title={`My listed parts (${myItems.length})`}>
        {itemsLoading ? (
          <div className="soft-card h-24 animate-pulse bg-paper/70" />
        ) : myItems.length === 0 ? (
          <div className="empty-state text-xs">
            No parts listed under {org.name} yet. Publish stock from{" "}
            <Link href="/marketplace" className="underline">
              /marketplace
            </Link>
            .
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {myItems.map((item) => (
              <div key={item.id} className="soft-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-ink">{item.partName}</p>
                    <p className="mt-1 font-mono text-[10px] text-muted">{item.sku}</p>
                  </div>
                  <span className="chip shrink-0">{item.category.replace(/_/g, " ")}</span>
                </div>
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-edge pt-3">
                  <span className="text-sm font-bold text-ink">
                    ₹{item.unitPriceInr.toLocaleString("en-IN")}
                  </span>
                  <button
                    type="button"
                    disabled={deletingId === item.id}
                    onClick={() => void handleDeleteItem(item.id)}
                    className="secondary-button border-danger/40 px-3 py-1.5 text-[10px] text-danger disabled:opacity-45"
                  >
                    {deletingId === item.id ? "Removing…" : "Remove"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
