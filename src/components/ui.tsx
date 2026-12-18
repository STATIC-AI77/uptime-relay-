import type { ReactNode } from "react";

export function PageHeader({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="mb-8">
      <p className="label flex items-center gap-2">
        <span className="inline-block h-1.5 w-1.5 rounded-full bg-purple" />
        {eyebrow}
      </p>
      <h1 className="page-title mt-3">{title}</h1>
      {description ? <p className="page-description mt-3">{description}</p> : null}
    </div>
  );
}

export function Panel({
  title,
  children,
  className = "",
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel p-6 ${className}`}>
      <h2 className="panel-title mb-5 border-b border-edge pb-3">{title}</h2>
      {children}
    </section>
  );
}

export function Field({
  label,
  value,
}: {
  label: string;
  value: ReactNode;
}) {
  return (
    <div className="field-row">
      <span className="label shrink-0">{label}</span>
      <span className="value min-w-0 break-words text-left sm:text-right">{value}</span>
    </div>
  );
}

export function StatusPill({ status }: { status: string }) {
  const tone =
    status === "ONLINE" || status === "ACTIVE" || status === "GOLD"
      ? "border-success text-success"
      : status === "OFFLINE" || status === "CRITICAL" || status === "EXPIRED"
        ? "border-danger text-danger"
        : "border-warning text-warning";
  return <span className={`status-pill ${tone}`}>{status}</span>;
}
