export function LoadingSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="mb-4 h-3 w-28 bg-white/10" />
      <div className="mb-8 h-8 w-64 bg-white/10" />
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="h-64 border border-edge bg-panel/50" />
        <div className="h-64 border border-edge bg-panel/50" />
      </div>
    </div>
  );
}
