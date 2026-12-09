"use client";

import { buttonStyles } from "@/components/button-styles";

// Unexpected failures only (backend unreachable, bugs); API errors render in-page.
export default function WorkerDashboardError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-7 sm:py-8">
      <div aria-live="polite" className="flex flex-col items-center gap-2 rounded-xl border border-border-strong bg-bg-card px-6 py-10 text-center">
        <p className="text-base font-semibold text-status-danger-text">The dashboard couldn&apos;t load</p>
        <p className="max-w-md text-sm text-text-secondary">The server may be unavailable. Check your connection and try again.</p>
        <button type="button" onClick={() => retry()} className={`${buttonStyles.secondary} mt-2`}>
          Try again
        </button>
      </div>
    </main>
  );
}
