import { DevTriggerPanel } from "@/components/dev-trigger-panel";
import { GhostUploader } from "@/components/ghost-uploader";
import { PageHeader, Panel } from "@/components/ui";
import { apiClient } from "@/lib/api";

export default function IngestPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Agent channel / ghost inventory"
        title="Ingest"
        description="Simulate MIDC pings, then upload messy factory inventory artifacts and inspect probabilistic extraction."
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <DevTriggerPanel />
        <Panel title="Contract">
          <pre className="overflow-x-auto text-xs leading-relaxed text-white/60">
{`POST /ingest
{
  "unitId": "unit-north-01",
  "type": "PING" | "STATUS_REPORT" | "SUPPLY_UPDATE",
  "payload": { },
  "observedAt": "ISO-8601"
}`}
          </pre>
          <p className="mt-4 text-[10px] uppercase tracking-[0.14em] text-white/35">
            Mode: {apiClient.isMock ? "mock" : "real"}
          </p>
        </Panel>
      </div>
      <div className="mt-5">
        <Panel title="Ghost Inventory Uploader">
          <GhostUploader />
        </Panel>
      </div>
    </div>
  );
}
