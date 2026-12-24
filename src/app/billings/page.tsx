import { BillingsConsole } from "@/components/billings-console";
import { PageHeader } from "@/components/ui";

export default function BillingsPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Escrow ledger & invoices"
        title="Billings & transactions"
        description="Track every pending escrow, authorized hold, settled purchase, and demo transaction across MIDC swaps. Click any row to open its GST-style invoice."
      />
      <BillingsConsole />
    </div>
  );
}
