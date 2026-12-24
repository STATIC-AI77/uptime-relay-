import Link from "next/link";
import { DevTriggerPanel } from "@/components/dev-trigger-panel";
import { Panel } from "@/components/ui";
import { apiClient } from "@/lib/api";

export default function HomePage() {
  const routes = [
    { href: "/crisis", label: "Crisis board", note: "Live severity + affected units" },
    { href: "/storekeeper/unit-north-01", label: "Storekeeper", note: "Unit inventory + ping log" },
    { href: "/ingest", label: "Ingest", note: "Simulate agent reports" },
    { href: "/rgp/RGP-DEMO-7F3A", label: "Relief goods pass", note: "Redeem token check" },
    { href: "/immunity", label: "Immunity", note: "Resilience scoring" },
    { href: "/marketplace", label: "Marketplace", note: "List, browse, and book parts" },
    { href: "/org", label: "Organization", note: "Manage profile, zone & listings" },
    { href: "/deck", label: "Pitch deck", note: "Problem, economics, and architecture" },
  ];

  return (
    <div className="space-y-6">
      <div className="hero-panel px-5 py-7 sm:px-9 sm:py-11">
        <div className="relative z-10">
          <p className="inline-flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.2em] text-paper-bright/80">
            <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-purple" aria-hidden="true" />
            Mock-first relay console
          </p>
          <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-paper-bright sm:text-5xl">
            UptimeRelay
          </h1>
          <div className="mt-5 inline-flex max-w-full flex-wrap items-center gap-2 rounded-2xl border border-paper-bright/20 bg-paper-bright/10 px-3.5 py-1.5 text-[10px] font-medium tracking-[0.04em] text-paper-bright/90 backdrop-blur-sm sm:rounded-full sm:text-[11px] sm:tracking-[0.06em]">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-lavender" aria-hidden="true" />
            <span className="break-all sm:break-normal">
              Data mode:{" "}
              {apiClient.isMock
                ? "MOCK FIXTURES + BROADCASTCHANNEL"
                : `LIVE REST · ${apiClient.apiOrigin}`}
            </span>
          </div>
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Routes">
          <div className="space-y-2.5">
            {routes.map((route) => (
              <Link
                key={route.href}
                href={route.href}
                className="route-card group flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-3"
              >
                <span className="text-sm font-semibold text-ink">{route.label}</span>
                <span className="flex items-center gap-2 text-[10px] uppercase tracking-[0.12em] text-muted">
                  <span>{route.note}</span>
                  <span className="text-forest-main transition-transform group-hover:translate-x-0.5" aria-hidden="true">
                    →
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </Panel>
        <DevTriggerPanel />
      </div>
    </div>
  );
}
