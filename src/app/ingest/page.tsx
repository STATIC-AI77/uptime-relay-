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
      <div className="grid gap-6 lg:grid-cols-2">
        <DevTriggerPanel />
        <Panel title="Contract">
          <pre className="code-card">
{`POST /ingest
{
  "unitId": "unit-north-01",
  "type": "PING" | "STATUS_REPORT" | "SUPPLY_UPDATE",
  "payload": { },
  "observedAt": "ISO-8601"
}`}
          </pre>
          <p className="label mt-5">
            Mode: {apiClient.isMock ? "mock" : "real"}
          </p>
        </Panel>
      </div>
      <div className="mt-6">
        <Panel title="Ghost Inventory Uploader">
          <GhostUploader />
        </Panel>
      </div>
    </div>
  );
}
