import { PageHeader } from "@/components/ui";
import { CrisisConsole } from "@/components/crisis-console";
import { apiClient } from "@/lib/api";
import { mockCrises, mockUnits } from "@/lib/mock-data";

export default async function CrisisPage() {
  let crises = mockCrises;
  let units = mockUnits;
  let backendError: string | null = null;

  try {
    const res = await apiClient.getCrises();
    crises = res.crises;
    units = res.units;
  } catch (error) {
    backendError =
      error instanceof Error
        ? error.message.slice(0, 140)
        : "Unable to reach the live backend API.";
  }

  return (
    <div>
      <PageHeader
        eyebrow="Factory A"
        title="Crisis Console"
        description="Search for a breakdown spare, ping nearby MIDC units, lock escrow, and issue a QR Returnable Gate Pass."
      />
      {backendError ? (
        <div className="mb-5 rounded-xl border border-warning/40 bg-warning-soft px-4 py-3 text-xs text-warning">
          <p className="font-semibold">Live backend unreachable — showing fallback data</p>
          <p className="mt-0.5 text-ink-soft">
            The API server at <span className="font-mono">{apiClient.apiOrigin}</span> did not respond cleanly. Start the backend or set <span className="font-mono">NEXT_PUBLIC_USE_MOCK=true</span> to test offline.
          </p>
        </div>
      ) : null}
      <CrisisConsole crises={crises} units={units} />
    </div>
  );
}
