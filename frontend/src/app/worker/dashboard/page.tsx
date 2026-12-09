import { Suspense } from "react";
import { Dashboard } from "./_components/dashboard";
import { DashboardSkeleton } from "./_components/skeletons";

export default function WorkerDashboardPage({ searchParams }: PageProps<"/worker/dashboard">) {
  return (
    <main className="mx-auto flex w-full max-w-[1320px] flex-col gap-6 px-4 py-6 sm:px-7 sm:py-8">
      <header>
        <h1 className="text-[28px] font-semibold tracking-tight text-text-primary">Funding &amp; activity</h1>
        <p className="mt-1 text-sm text-text-secondary">Budgets and spending for the participants assigned to you.</p>
      </header>
      <Suspense fallback={<DashboardSkeleton />}>
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
