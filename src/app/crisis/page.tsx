import { PageHeader } from "@/components/ui";
import { CrisisConsole } from "@/components/crisis-console";
import { apiClient } from "@/lib/api";

export default async function CrisisPage() {
  const { crises, units } = await apiClient.getCrises();
  return (
    <div>
      <PageHeader
        eyebrow="Factory A command center"
        title="Crisis console"
        description="Crisis console & MIDC radar map: burn economics, voice search, 3-tier rescue paths, and live storekeeper responses."
      />
      <CrisisConsole crises={crises} units={units} />
    </div>
  );
}
