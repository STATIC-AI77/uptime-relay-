"use client";

import { useEffect, useRef, useState } from "react";
import type { Unit } from "../../contract/types";
import { apiClient } from "@/lib/api";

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
    responded: "Response sent to Factory A",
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
    responded: "फैक्ट्री A को जवाब भेजा गया",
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
    responded: "फॅक्ट्री A कडे उत्तर पाठवले",
    idle: "युनिट:{id} रियलटाइम चॅनेलशी जोडलेले आहे. शिफ्टदरम्यान हा पडदा खुला ठेवा.",
  },
} as const;

type Language = keyof typeof DICTIONARY;

interface AlertState {
  id: string;
  part: string;
  sku: string;
  bounty: number;
  startedAt: number;
  kind: "ALERT";
}

export function StorekeeperResponder({ unit }: { unit: Unit }) {
  const [language, setLanguage] = useState<Language>("en");
  const [alert, setAlert] = useState<AlertState | null>(null);
  const [remaining, setRemaining] = useState(60);
  const [available, setAvailable] = useState(true);
  const [quantity, setQuantity] = useState("4");
  const [photo, setPhoto] = useState<string | null>(null);
  const [responded, setResponded] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const copy = DICTIONARY[language];

  useEffect(() => {
    const handle = apiClient.subscribe((event) => {
      if (event.type !== "unit.ping") return;
      setAlert({
        id: event.id,
        part: "6205-ZZ bearing",
        sku: "BRG-6205ZZ",
        bounty: 218,
        startedAt: Date.now(),
        kind: "ALERT",
      });
      setResponded(false);
      setRemaining(60);
      setPhoto(null);
      if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate([120, 60, 120]);
    });
    return () => handle.unsubscribe();
  }, []);

  useEffect(() => {
    if (!alert) return;
    const tick = () => {
      const left = Math.max(0, 60 - Math.floor((Date.now() - alert.startedAt) / 1000));
      setRemaining(left);
      if (left === 0) setAlert(null);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [alert]);

  function respond() {
    void apiClient
      .ingestEvent({
        unitId: unit.id,
        type: "STATUS_REPORT",
        payload: {
          status: available ? "ONLINE" : "DEGRADED",
          sku: alert?.sku ?? "BRG-6205ZZ",
          quantity: Number(quantity) || 0,
          verificationPhoto: Boolean(photo),
        },
      })
      .then(() => {
        apiClient.publish({
          v: 1,
          id: `inventory-${Date.now()}`,
          type: "inventory.updated",
          at: new Date().toISOString(),
          source: "mock",
          payload: {
            unitId: unit.id,
            items: unit.supplies ?? [],
            updatedAt: new Date().toISOString(),
          },
        });
        setResponded(true);
        setAlert(null);
      });
  }

  return (
    <div className="mx-auto w-full max-w-xl">
      <div className="mb-5 flex gap-2">
        {(Object.keys(DICTIONARY) as Language[]).map((code) => (
          <button
            key={code}
            type="button"
            onClick={() => setLanguage(code)}
            className={`flex-1 border py-2 text-[11px] uppercase tracking-[0.14em] ${
              language === code ? "border-accent bg-accent text-black" : "border-edge text-white/50"
            }`}
          >
            {code === "en" ? "English" : code === "hi" ? "हिंदी" : "मराठी"}
          </button>
        ))}
      </div>

      <section className="panel min-h-[70vh] p-5">
        <div className="flex items-center justify-between border-b border-edge pb-4">
          <div>
            <p className="label">{unit.name}</p>
            <p className="mt-1 text-xs text-white/45">{unit.id}</p>
          </div>
          <span className="status-pill border-success text-success">
            <span className="mr-2 inline-block h-1.5 w-1.5 rounded-full bg-success" />
            {copy.listening}
          </span>
        </div>

        {alert ? (
          <div className="mt-5 animate-[flash_1s_ease-in-out_2] border-2 border-accent bg-accent/10 p-5">
            <p className="label text-accent">{copy.incoming}</p>
            <h2 className="mt-2 text-xl font-bold uppercase tracking-[0.05em] text-white">
              {alert.part}
            </h2>
            <p className="mt-1 text-xs text-white/50">{alert.sku}</p>
            <div className="mt-4">
              <div className="flex justify-between text-[10px] uppercase tracking-[0.12em] text-white/50">
                <span>Response window</span>
                <span>{remaining}s</span>
              </div>
              <div className="mt-1 h-2 w-full bg-white/10">
                <div
                  className="h-full bg-accent transition-[width] duration-1000"
                  style={{ width: `${(remaining / 60) * 100}%` }}
                />
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between border border-danger bg-danger/10 p-3">
              <span className="label text-danger/70">{copy.bounty}</span>
              <span className="text-lg font-bold text-danger">₹{alert.bounty}</span>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setAvailable(true)}
                className={`min-h-16 border-2 px-2 text-sm font-bold uppercase ${
                  available ? "border-success bg-success text-black" : "border-edge text-white/60"
                }`}
              >
                {copy.haveStock}
              </button>
              <button
                type="button"
                onClick={() => setAvailable(false)}
                className={`min-h-16 border-2 px-2 text-sm font-bold uppercase ${
                  !available ? "border-danger bg-danger text-white" : "border-edge text-white/60"
                }`}
              >
                {copy.notAvailable}
              </button>
            </div>

            <label className="mt-4 block">
              <span className="label">{copy.quantity}</span>
              <input
                type="number"
                min={0}
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                className="mt-1 w-full border border-edge bg-black/40 px-3 py-3 text-lg text-white outline-none"
              />
            </label>

            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) setPhoto(URL.createObjectURL(file));
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="mt-3 w-full border border-edge py-3 text-xs uppercase tracking-[0.12em] text-white/65 hover:border-accent"
            >
              {copy.photo}
            </button>
            {photo ? (
              <div className="mt-3 h-24 overflow-hidden border border-success">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo} alt="Shelf verification" className="h-full w-full object-cover" />
              </div>
            ) : null}

            <button
              type="button"
              onClick={respond}
              className="mt-4 w-full bg-accent py-4 text-sm font-bold uppercase tracking-[0.14em] text-black"
            >
              {copy.confirm}
            </button>
          </div>
        ) : (
          <div className="mt-16 text-center">
            <div className="mx-auto grid h-20 w-20 place-items-center rounded-full border border-success/40 text-3xl text-success">
              ◉
            </div>
            <p className="mt-5 text-sm text-white/70">{copy.idle.replace("{id}", unit.id)}</p>
            {responded ? (
              <p className="mt-4 border border-success bg-success/10 p-3 text-sm text-success">
                {copy.responded}
              </p>
            ) : null}
            <p className="mt-8 text-[10px] uppercase tracking-[0.14em] text-white/25">
              Trigger a laptop ping from /ingest to test this phone view
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
