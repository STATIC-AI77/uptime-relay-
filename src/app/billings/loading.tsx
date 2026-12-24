export default function BillingsLoading() {
  return (
    <div className="space-y-6">
      <div className="h-20 w-72 animate-pulse rounded-2xl bg-paper/80" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="soft-card h-24 animate-pulse bg-paper/70" />
        ))}
      </div>
      <div className="panel h-80 animate-pulse bg-paper/70" />
    </div>
  );
}
