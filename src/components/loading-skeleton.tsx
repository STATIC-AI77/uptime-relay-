export function LoadingSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="mb-4 h-3 w-28 rounded-full bg-forest-pale" />
      <div className="mb-8 h-9 w-56 max-w-full rounded-2xl bg-forest-pale sm:w-72" />
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="h-64 rounded-3xl border border-edge bg-paper/70" />
        <div className="h-64 rounded-3xl border border-edge bg-paper/70" />
      </div>
    </div>
  );
}
