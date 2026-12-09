import { Skeleton } from "@/components/states";

export function DashboardSkeleton() {
  return (
    // FundingSkeleton carries the one loading announcement.
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 rounded-xl border border-border-strong bg-bg-card p-5">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-10 w-full max-w-sm" />
        <div className="flex gap-2">
          <Skeleton className="h-12 w-36" />
          <Skeleton className="h-12 w-36" />
        </div>
      </div>
      <FundingSkeleton />
    </div>
  );
}

export function FundingSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-6">
      <span className="sr-only">Loading funding and activity…</span>
      <div className="grid gap-px overflow-hidden rounded-xl border border-border-strong bg-border-strong sm:grid-cols-3">
        {[0, 1, 2].map((key) => (
          <div key={key} className="flex flex-col gap-3 bg-bg-card px-5 py-4">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-7 w-32" />
          </div>
        ))}
      </div>
      {[0, 1].map((key) => (
        <div key={key} className="flex flex-col gap-3 rounded-xl border border-border-strong bg-bg-card p-5">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
    </div>
  );
}
