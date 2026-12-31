export function PageSkeleton({ title }: { title: string }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        <div className="mt-2 h-4 w-48 animate-pulse rounded bg-secondary" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="h-24 animate-pulse rounded-xl border border-border bg-card" />
        <div className="h-24 animate-pulse rounded-xl border border-border bg-card" />
        <div className="hidden h-24 animate-pulse rounded-xl border border-border bg-card lg:block" />
      </div>
      <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
        <div className="h-16 animate-pulse bg-card" />
        <div className="h-16 animate-pulse bg-card" />
        <div className="h-16 animate-pulse bg-card" />
      </div>
    </div>
  );
}
