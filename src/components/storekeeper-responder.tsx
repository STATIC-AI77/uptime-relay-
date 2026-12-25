"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { MarketplaceSwap, PartCondition, Unit } from "../../contract/types";
import { useToast } from "@/components/toast-provider";
import { apiClient } from "@/lib/api";
import { patchWorkflowState } from "@/lib/workflow-state";

const DICTIONARY = {
  en: {
    listening: "Listening for MIDC Pings",
    incoming: "Incoming breakdown request",
    haveStock: "Yes, Have Stock",
    notAvailable: "Not Available",
    confirm: "Confirm response",
    photo: "Capture shelf photo",
    quantity: "Quantity available",
    bounty: "Urgency bounty (15%)",
    responded: "Response recorded on backend",
    idle: "Connected to unit:{id} realtime channel. Keep this screen open during the shift.",
  },
  hi: {
    listening: "MIDC पिंग के लिए सुन रहे हैं",
    incoming: "आपातकालीन खरीद अनुरोध",
    haveStock: "हाँ, स्टॉक है",
    notAvailable: "उपलब्ध नहीं",
    confirm: "जवाब पुष्टि करें",
    photo: "शेल्फ़ फ़ोटो लें",
    quantity: "उपलब्ध मात्रा",
    bounty: "तात्कालिक बोनस (15%)",
    responded: "जवाब बैकएंड पर दर्ज हुआ",
    idle: "यूनिट:{id} रियलटाइम चैनल से जुड़ा है। शिफ्ट के दौरान यह स्क्रीन खुली रखें।",
  },
  mr: {
    listening: "MIDC पिंगसाठी ऐकत आहोत",
    incoming: "तातडीची खरेदी विनंती",
    haveStock: "हो, स्टॉक आहे",
    notAvailable: "उपलब्ध नाही",
    confirm: "उत्तर पुष्टी करा",
    photo: "शेल्फचा फोटो घ्या",
    quantity: "उपलब्ध प्रमाण",
    bounty: "तातडीचे बक्षीस (15%)",
    responded: "उत्तर बॅकएंडवर नोंदवले गेले",
    idle: "युनिट:{id} रियलटाइम चॅनेलशी जोडलेले आहे. शिफ्टदरम्यान हा पडदा खुला ठेवा.",
  },
} as const;

type Language = keyof typeof DICTIONARY;

interface AlertState {
  id: string;
  crisisId?: string;
  part: string;
  sku: string;
  bounty: number;
  startedAt: number;
  kind: "ALERT";
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Unable to read image"));
    reader.readAsDataURL(file);
  });
}

export function StorekeeperResponder({ unit }: { unit: Unit }) {
  const { notify } = useToast();
  const searchParams = useSearchParams();
  const [language, setLanguage] = useState<Language>("en");
  const [alert, setAlert] = useState<AlertState | null>(() => {
    const pingId = searchParams.get("pingId");
    if (!pingId) return null;
    const sku = searchParams.get("sku") ?? "SKF-6205-2RS";
    const bounty = Number(searchParams.get("bounty")) || 218;
    return {
      id: pingId,
      crisisId: searchParams.get("crisisId") ?? undefined,
      part: sku,
      sku,
      bounty,
      startedAt: Date.now(),
      kind: "ALERT",
    };
  });
  const [remaining, setRemaining] = useState(60);
  const [available, setAvailable] = useState(true);
  const [partCondition, setPartCondition] = useState<PartCondition>("NEW_WITH_PAPERS");
  const [provenanceNote, setProvenanceNote] = useState("");
  const [quantity, setQuantity] = useState("4");
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [photoMime, setPhotoMime] = useState<string>("image/jpeg");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [responded, setResponded] = useState(false);
  const [createdSwap, setCreatedSwap] = useState<MarketplaceSwap | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const copy = DICTIONARY[language];

  useEffect(() => {
    const handle = apiClient.subscribe((event) => {
      if (event.type !== "unit.ping") return;
      if (
        event.payload.ping.unitId &&
        event.payload.ping.unitId !== unit.id &&
        unit.id !== "unit-north-01"
      ) {
        return;
      }
      setAlert({
        id: event.payload.ping.id || event.id,
        part: event.payload.ping.note ?? "Breakdown spare request",
        sku: event.payload.ping.note?.split(" · ")[0] ?? "SKF-6205-2RS",
        bounty: 218,
        startedAt: Date.now(),
        kind: "ALERT",
      });
      setResponded(false);
      setCreatedSwap(null);
      setError(null);
      setRemaining(60);
      setPhotoBase64(null);
      setPartCondition("NEW_WITH_PAPERS");
      setProvenanceNote("");
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate([120, 60, 120]);
      }
    });
    return () => handle.unsubscribe();
  }, [unit.id]);

  useEffect(() => {
    if (!alert) return;
    const tick = () => {
      const left = Math.max(0, 60 - Math.floor((Date.now() - alert.startedAt) / 1000));
      setRemaining(left);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [alert]);

  async function respond() {
    if (!alert) return;
    setSubmitting(true);
    setError(null);
    try {
      let verificationPhotoUrl: string | undefined;
      if (photoBase64) {
        try {
          const uploaded = await apiClient.uploadShelfPhoto({
            pingId: alert.id,
            imageBase64: photoBase64,
            mimeType: photoMime,
          });
          verificationPhotoUrl = uploaded.photoUrl;
        } catch (uploadErr) {
          notify(
            uploadErr instanceof Error
              ? `Photo upload skipped: ${uploadErr.message}`
              : "Photo upload unavailable; sending response without URL.",
            "error",
          );
        }
      }

      const normalizedProvenance =
        partCondition === "USED_NO_PAPERS" ? provenanceNote.trim() || null : null;

      const response = await apiClient.respondToPing(alert.id, {
        unitId: unit.id,
        status: available ? "YES_IN_STOCK" : "UNAVAILABLE",
        quantity: available ? Number(quantity) || 1 : 0,
        verificationPhotoUrl,
        partCondition,
        provenanceNote: normalizedProvenance,
      });

      const resolvedCondition =
        response.swap?.partCondition ?? response.partCondition ?? partCondition;
      const resolvedProvenance =
        response.swap?.provenanceNote ?? response.provenanceNote ?? normalizedProvenance;
      const resolvedInspectionStatus =
        response.swap?.inspectionStatus ??
        response.inspectionStatus ??
        (resolvedCondition === "USED_NO_PAPERS" ? "PENDING_QUARANTINE" : "NOT_REQUIRED");

      if (response.swap) {
        setCreatedSwap({
          ...response.swap,
          partCondition: resolvedCondition,
          provenanceNote: resolvedProvenance,
          inspectionStatus: resolvedInspectionStatus,
        });
        patchWorkflowState({
          swapId: response.swap.id,
          swapStatus: response.swap.status,
          sku: response.swap.sku,
          lenderUnitId: unit.id,
          lastPingId: alert.id,
          crisisId: alert.crisisId,
          partCondition: resolvedCondition,
          provenanceNote: resolvedProvenance,
          inspectionStatus: resolvedInspectionStatus,
          inspectionResult: response.swap.inspectionResult ?? null,
          burnInStatus: response.swap.burnInStatus ?? "NONE",
          machineRiskExposureInr:
            response.swap.machineRiskExposureInr ??
            (resolvedCondition === "USED_NO_PAPERS" ? 2_500_000 : undefined),
        });
      }

      apiClient.publish({
        v: 1,
        id: `inventory-${Date.now()}`,
        type: "inventory.updated",
        at: new Date().toISOString(),
        source: apiClient.isMock ? "mock" : "server",
        payload: {
          unitId: unit.id,
          items: unit.supplies ?? [],
          updatedAt: new Date().toISOString(),
          swapId: response.swap?.id,
          partCondition: resolvedCondition,
          provenanceNote: resolvedProvenance,
          inspectionStatus: resolvedInspectionStatus,
        },
      });

      setResponded(true);
      setAlert(null);
      notify(
        available
          ? resolvedCondition === "USED_NO_PAPERS"
            ? "Confirmed YES_IN_STOCK (Used / No Papers — Quarantine required)"
            : "Confirmed YES_IN_STOCK response"
          : "Marked UNAVAILABLE for this request",
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to submit response.";
      setError(msg);
      notify(msg, "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-xl">
      <div className="soft-card mb-5 flex gap-2 p-2">
        {(Object.keys(DICTIONARY) as Language[]).map((code) => (
          <button
            key={code}
            type="button"
            onClick={() => setLanguage(code)}
            className={`flex-1 rounded-xl border px-2 py-2.5 text-[10px] font-semibold uppercase tracking-[0.08em] transition sm:px-3 sm:text-[11px] sm:tracking-[0.14em] ${
              language === code
                ? "border-forest-deep bg-forest-main text-paper-bright shadow-sm"
                : "border-edge bg-paper-bright/70 text-ink-soft hover:border-forest-soft hover:bg-forest-pale"
            }`}
          >
            {code === "en" ? "English" : code === "hi" ? "हिंदी" : "मराठी"}
          </button>
        ))}
      </div>

      <section className="panel min-h-[60vh] p-4 sm:min-h-[70vh] sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-edge pb-5">
          <div className="min-w-0">
            <p className="label">{unit.name}</p>
            <p className="mt-2 text-xs font-medium tracking-[0.02em] text-muted">{unit.id}</p>
          </div>
          <span className="status-pill border-success text-success">
            <span className="mr-2 inline-block h-1.5 w-1.5 rounded-full bg-success" />
            {copy.listening}
          </span>
        </div>

        {error ? (
          <p className="soft-card border-danger mt-5 p-3 text-xs text-danger">{error}</p>
        ) : null}

        {alert ? (
          <div className="mt-6 animate-[flash_1s_ease-in-out_2] rounded-[22px] border border-warning/45 bg-gradient-to-b from-warning-soft to-paper-bright p-5 shadow-[inset_0_1px_0_rgba(255,253,248,0.9)]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="label text-warning">{copy.incoming}</p>
                <h2 className="mt-2 text-2xl font-bold tracking-[-0.03em] text-ink">
                  {alert.part}
                </h2>
                <p className="mt-1 break-all text-xs font-medium tracking-[0.06em] text-muted">
                  {alert.sku} · Ping {alert.id}
                </p>
              </div>
              <span className="status-pill border-warning text-warning">Live</span>
            </div>
            <div className="mt-5">
              <div className="flex justify-between text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                <span>Response window</span>
                <span className="text-ink">{remaining}s</span>
              </div>
              <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-edge/70">
                <div
                  className="h-full rounded-full bg-forest-main transition-[width] duration-1000"
                  style={{ width: `${(remaining / 60) * 100}%` }}
                />
              </div>
            </div>
            <div className="soft-card mt-5 flex flex-wrap items-center justify-between gap-3 border-danger/25 bg-danger-soft/70 p-4">
              <div>
                <span className="label text-danger">{copy.bounty}</span>
                <p className="mt-1 text-[11px] text-ink-soft">
                  Priority response incentive for this request
                </p>
              </div>
              <span className="text-2xl font-bold tracking-[-0.02em] text-danger">
                ₹{alert.bounty}
              </span>
            </div>

            <div className="mt-5 space-y-2.5">
              <p className="label">Part condition &amp; papers</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPartCondition("NEW_WITH_PAPERS")}
                  className={`rounded-full border px-3 py-2 text-[11px] font-semibold transition ${
                    partCondition === "NEW_WITH_PAPERS"
                      ? "border-forest-deep bg-forest-main text-paper-bright shadow-sm"
                      : "border-edge bg-paper-bright text-ink-soft hover:border-forest-soft hover:bg-forest-pale"
                  }`}
                >
                  New (With GST Papers)
                </button>
                <button
                  type="button"
                  onClick={() => setPartCondition("USED_NO_PAPERS")}
                  className={`rounded-full border px-3 py-2 text-[11px] font-semibold transition ${
                    partCondition === "USED_NO_PAPERS"
                      ? "border-amber-600 bg-amber-500 text-white shadow-sm"
                      : "border-amber-300 bg-amber-50/70 text-amber-900 hover:bg-amber-100"
                  }`}
                >
                  Used / No Papers
                </button>
              </div>
              {partCondition === "USED_NO_PAPERS" ? (
                <div className="rounded-xl border border-amber-400/70 bg-amber-50/90 p-3">
                  <label className="block">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-amber-900">
                      Provenance note (shared with buyer)
                    </span>
                    <input
                      type="text"
                      value={provenanceNote}
                      onChange={(event) => setProvenanceNote(event.target.value)}
                      placeholder="e.g., Pulled from idle Line 2 press (~400 hrs), no box"
                      className="control mt-1.5 w-full border-amber-300 bg-white px-3 py-2 text-xs text-ink"
                    />
                  </label>
                </div>
              ) : null}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setAvailable(true)}
                className={`min-h-14 rounded-2xl border px-3 py-3 text-xs font-bold leading-snug tracking-[0.01em] transition sm:min-h-16 sm:text-sm ${
                  available
                    ? "border-success bg-success text-paper-bright shadow-sm"
                    : "border-edge bg-paper-bright text-ink-soft hover:border-forest-soft hover:bg-forest-pale"
                }`}
              >
                {copy.haveStock}
              </button>
              <button
                type="button"
                onClick={() => setAvailable(false)}
                className={`min-h-14 rounded-2xl border px-3 py-3 text-xs font-bold leading-snug tracking-[0.01em] transition sm:min-h-16 sm:text-sm ${
                  !available
                    ? "border-danger bg-danger text-paper-bright shadow-sm"
                    : "border-edge bg-paper-bright text-ink-soft hover:border-danger/40 hover:bg-danger-soft/40"
                }`}
              >
                {copy.notAvailable}
              </button>
            </div>

            <label className="mt-5 block">
              <span className="label">{copy.quantity}</span>
              <input
                type="number"
                min={0}
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                disabled={!available}
                className="control mt-2 w-full px-4 py-3 text-lg font-semibold disabled:opacity-50"
              />
            </label>

            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={async (event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                try {
                  setPhotoMime(file.type || "image/jpeg");
                  setPhotoBase64(await readAsDataUrl(file));
                } catch (err) {
                  notify(err instanceof Error ? err.message : "Failed to read photo", "error");
                }
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="secondary-button mt-4 w-full px-4 py-3 text-[11px]"
            >
              {photoBase64 ? "Retake shelf photo" : copy.photo}
            </button>
            {photoBase64 ? (
              <div className="mt-3 overflow-hidden rounded-2xl border border-success/40 bg-paper-bright p-1 shadow-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photoBase64}
                  alt="Shelf verification"
                  className="h-28 w-full rounded-xl object-cover"
                />
              </div>
            ) : null}

            <button
              type="button"
              disabled={submitting}
              onClick={() => void respond()}
              className="primary-button mt-5 w-full px-4 py-4 text-sm disabled:opacity-50"
            >
              {submitting ? "Submitting…" : copy.confirm}
            </button>
          </div>
        ) : (
          <div className="mt-14 flex flex-col items-center px-2 py-10 text-center">
            <div className="relative grid h-24 w-24 place-items-center rounded-full border border-success/30 bg-success-soft text-4xl text-success shadow-sm">
              <span className="absolute inset-0 rounded-full border border-success/20" />
              ◉
            </div>
            <p className="mt-6 max-w-sm text-sm leading-7 text-ink-soft">
              {copy.idle.replace("{id}", unit.id)}
            </p>
            {responded ? (
              <div className="soft-card mt-5 w-full border-success/35 bg-success-soft px-4 py-4 text-sm font-medium text-success">
                <p>{copy.responded}</p>
                {createdSwap ? (
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                    <span className="chip">Swap {createdSwap.id} · {createdSwap.status}</span>
                    {createdSwap.partCondition === "USED_NO_PAPERS" ? (
                      <span className="inline-flex items-center rounded-full border border-amber-500/60 bg-amber-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.06em] text-amber-950">
                        ⚠️ Used / No Papers
                      </span>
                    ) : null}
                    <Link href="/crisis" className="secondary-button px-3 py-1.5 text-[10px]">
                      Open crisis console →
                    </Link>
                  </div>
                ) : null}
              </div>
            ) : null}
            <p className="mt-8 rounded-full border border-edge bg-paper/70 px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
              Broadcast a ping from /crisis or /ingest to trigger this view
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
