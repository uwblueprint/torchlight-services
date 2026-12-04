import { Skeleton } from "@/components/states";

export function SubmitSkeleton() {
  return (
    // EntrySkeleton carries the one loading announcement.
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 rounded-xl border border-border-strong bg-bg-card p-5">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-10 w-full max-w-sm" />
        <div className="flex gap-2">
          <Skeleton className="h-12 w-36" />
          <Skeleton className="h-12 w-36" />
        </div>
      </div>
      <EntrySkeleton />
    </div>
  );
}

export function EntrySkeleton() {
  return (
    <div role="status" className="flex flex-col gap-4 rounded-xl border border-border-strong bg-bg-card p-5">
      <span className="sr-only">Loading the expense form…</span>
      <Skeleton className="h-5 w-40" />
      <Skeleton className="mx-auto h-10 w-64" />
      <Skeleton className="h-44 w-full" />
    </div>
  );
}

export function HistorySkeleton() {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border-strong bg-bg-card p-5">
      <Skeleton className="h-5 w-44" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
    </div>
  );
}
