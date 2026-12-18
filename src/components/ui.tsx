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
    <div className="mb-7">
      <p className="label">{eyebrow}</p>
      <h1 className="mt-2 text-2xl font-bold uppercase tracking-[0.08em] text-white sm:text-3xl">
        {title}
      </h1>
      {description ? (
        <p className="mt-2 max-w-2xl text-xs leading-relaxed text-white/50">
          {description}
        </p>
      ) : null}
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
    <section className={`panel p-5 ${className}`}>
      <h2 className="label mb-4 border-b border-edge pb-3">{title}</h2>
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
    <div className="flex items-baseline justify-between gap-4 border-b border-edge/60 py-2 last:border-0">
      <span className="label">{label}</span>
      <span className="value text-right">{value}</span>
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
