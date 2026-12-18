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
    { href: "/deck", label: "Pitch deck", note: "Problem, economics, and architecture" },
  ];

  return (
    <div>
      <div className="mb-7 border-l-4 border-accent bg-panel px-5 py-6">
        <p className="label">Mock-first relay console</p>
        <h1 className="mt-2 text-3xl font-bold uppercase tracking-[0.06em] text-white">
          UptimeRelay
        </h1>
        <p className="mt-3 max-w-2xl text-xs leading-relaxed text-white/55">
          Data mode: {apiClient.isMock ? "MOCK FIXTURES + BROADCASTCHANNEL" : "REAL REST + WSS"}
        </p>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Routes">
          <div className="space-y-2">
            {routes.map((route) => (
              <Link
                key={route.href}
                href={route.href}
                className="flex items-center justify-between border border-edge px-4 py-3 hover:border-accent"
              >
                <span className="text-sm text-white">{route.label}</span>
                <span className="text-[10px] uppercase tracking-[0.12em] text-white/40">
                  {route.note}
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
