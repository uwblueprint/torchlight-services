import { Suspense } from "react";
import { SubmitExpense } from "./_components/submit-expense";
import { SubmitSkeleton } from "./_components/skeletons";

export default function SubmitExpensePage({ searchParams }: PageProps<"/worker/submit">) {
  return (
    <main className="mx-auto flex w-full max-w-[1320px] flex-col gap-6 px-4 py-6 sm:px-7 sm:py-8">
      <header>
        <h1 className="text-[28px] font-semibold tracking-tight text-text-primary">Add an expense</h1>
        <p className="mt-1 text-sm text-text-secondary">Upload the receipt, enter the details, and check coverage before saving.</p>
      </header>
      <Suspense fallback={<SubmitSkeleton />}>
        <SubmitExpense searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
