import Link from "next/link";
import { DevTriggerPanel } from "@/components/dev-trigger-panel";
import { apiClient } from "@/lib/api";

const WORKFLOWS = [
  {
    href: "/crisis",
    title: "Crisis Console",
    description:
      "Search for a breakdown spare, ping nearby MIDC factories, lock escrow, and issue a gate pass.",
  },
  {
    href: "/marketplace",
    title: "Marketplace",
    description:
      "List surplus machine parts with photos, browse stock from other plants, and book directly.",
  },
  {
    href: "/billings",
    title: "Billings & Invoices",
    description:
      "Review pending escrows, authorized holds, and settled purchases. Click any record for its GST-style invoice.",
  },
  {
    href: "/storekeeper/unit-north-01",
    title: "Storekeeper Console",
    description:
      "Respond to incoming part pings, confirm shelf stock, and manage unit inventory.",
  },
  {
    href: "/rgp/RGP-DEMO-7F3A",
    title: "Returnable Gate Pass (RGP)",
    description:
      "Preview a GST-style QR gate pass and test the gate security verification flow.",
  },
  {
    href: "/immunity",
    title: "Cluster Immunity",
    description:
      "See shared spare pools, risk recommendations, and unit trust scores across MIDC zones.",
  },
];

export default function HomePage() {
  return (
    <div className="space-y-8">
      <section className="hero-panel px-6 py-8 sm:px-9 sm:py-10">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
              Find and move critical factory spares in minutes.
            </h1>
            <p className="mt-2.5 text-sm leading-6 text-white/75 sm:text-[15px]">
              Locate matching parts across Hingna and Butibori MIDC, hold payment safely in escrow via Razorpay, and release stock with a scannable QR Returnable Gate Pass.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              href="/crisis"
              className="inline-flex items-center justify-center rounded-lg bg-white px-4 py-2.5 text-xs font-semibold text-forest-deep transition hover:bg-[#f0eee8]"
            >
              Open Crisis Console
            </Link>
            <Link
              href="/marketplace"
              className="inline-flex items-center justify-center rounded-lg border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/20"
            >
              Browse Marketplace
            </Link>
          </div>
        </div>
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-forest-deep">Workspace</h2>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#e5e1d8] bg-white px-2.5 py-1 text-[11px] font-medium text-muted">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                apiClient.isMock ? "bg-amber-500" : "bg-success"
              }`}
              aria-hidden="true"
            />
            {apiClient.isMock ? "Mock mode" : "Live API"}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {WORKFLOWS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="group flex flex-col justify-between rounded-xl border border-[#e5e1d8] bg-white p-5 transition hover:border-forest-soft hover:bg-[#faf9f6]"
            >
              <div>
                <h3 className="text-sm font-semibold text-ink">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-5 text-muted">
                  {item.description}
                </p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-forest-main group-hover:text-forest-deep">
                Open
                <span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">
                  →
                </span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <span>More:</span>
        <Link href="/ingest" className="rounded-md border border-[#e5e1d8] bg-white px-2.5 py-1 font-medium text-ink-soft hover:border-forest-soft hover:text-forest-deep">
          Inventory Ingest
        </Link>
        <Link href="/org" className="rounded-md border border-[#e5e1d8] bg-white px-2.5 py-1 font-medium text-ink-soft hover:border-forest-soft hover:text-forest-deep">
          Organization Settings
        </Link>
        <Link href="/deck" className="rounded-md border border-[#e5e1d8] bg-white px-2.5 py-1 font-medium text-ink-soft hover:border-forest-soft hover:text-forest-deep">
          Pitch Deck
        </Link>
      </section>

      <details className="rounded-xl border border-[#e5e1d8] bg-white">
        <summary className="cursor-pointer px-4 py-3 text-xs font-semibold text-muted hover:text-forest-deep">
          Developer tools &amp; event simulator
        </summary>
        <div className="border-t border-[#ece8df] p-4">
          <DevTriggerPanel />
        </div>
      </details>
    </div>
  );
}
