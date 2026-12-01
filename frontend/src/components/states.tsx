import type { ReactNode } from "react";
import { RetryButton } from "@/components/retry-button";

type StateProps = { title: string; children?: ReactNode; action?: ReactNode };

export function EmptyState({ title, children, action }: StateProps) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <p className="text-base font-semibold text-text-primary">{title}</p>
      {children && <div className="max-w-md text-sm text-text-secondary">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ title, children }: StateProps) {
  return (
    <div aria-live="polite" className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <p className="text-base font-semibold text-status-danger-text">{title}</p>
      {children && <div className="max-w-md text-sm text-text-secondary">{children}</div>}
      <div className="mt-2">
        <RetryButton />
      </div>
    </div>
  );
}

// Grey block standing in for content while it streams in.
export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-md bg-bg-chip ${className}`} />;
}
