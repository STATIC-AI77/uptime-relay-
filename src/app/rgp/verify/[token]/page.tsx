import { PageHeader } from "@/components/ui";
import { RgpVerifier } from "@/components/rgp-verifier";

export function generateStaticParams() {
  return [{ token: "RGP-DEMO-7F3A" }];
}

export default async function VerifyRgpPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return (
    <div className="mx-auto w-full max-w-xl">
      <PageHeader
        eyebrow="Gate security verification"
        title={`Pass ${token}`}
        description="Live scan result verified via GET /api/rgp/verify/:token for MIDC exit clearance."
      />
      <RgpVerifier token={token} />
    </div>
  );
}
