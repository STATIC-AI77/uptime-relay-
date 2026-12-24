import { OrgSettings } from "@/components/org-settings";
import { PageHeader } from "@/components/ui";

export default function OrgPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Organization"
        title="Manage Organization"
        description="View and update your factory profile, MIDC zone, GSTIN, and listed inventory directly via the UptimeRelay backend."
      />
      <OrgSettings />
    </div>
  );
}
