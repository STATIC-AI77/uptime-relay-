export function LoadingSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="mb-4 h-3 w-28 rounded-full bg-forest-pale" />
      <div className="mb-8 h-9 w-72 rounded-2xl bg-forest-pale" />
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="h-64 rounded-3xl border border-edge bg-paper/70" />
        <div className="h-64 rounded-3xl border border-edge bg-paper/70" />
      </div>
    </div>
  );
}
