import { Marketplace } from "@/components/marketplace";
import { PageHeader } from "@/components/ui";

export default function MarketplacePage() {
  return (
    <div>
      <PageHeader
        eyebrow="Industrial parts marketplace"
        title="List · browse · book"
        description="List available machine parts with up to five photos, browse stock from other MIDC organizations, and book directly into the Borrow-and-Replace swap flow."
      />
      <Marketplace />
    </div>
  );
}
