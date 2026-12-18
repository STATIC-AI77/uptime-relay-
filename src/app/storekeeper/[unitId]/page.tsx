import { StorekeeperResponder } from "@/components/storekeeper-responder";
import { apiClient } from "@/lib/api";

export function generateStaticParams() {
  return [
    { unitId: "unit-north-01" },
    { unitId: "unit-south-02" },
    { unitId: "unit-east-03" },
  ];
}

export default async function StorekeeperPage({
  params,
}: {
  params: Promise<{ unitId: string }>;
}) {
  const { unitId } = await params;
  const { unit } = await apiClient.getStorekeeper(unitId);
  return <StorekeeperResponder unit={unit} />;
}
