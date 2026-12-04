"use client";

import { buttonStyles } from "@/components/button-styles";
import { Skeleton } from "@/components/states";
import { StatusBadge } from "@/components/status-badge";
import type { ExpenseCreate, FundingCategory, Money } from "@/lib/api/types";
import { formatDate } from "@/lib/dates";
import { formatMoney, isZero } from "@/lib/money";
import type { AttachedReceipt, Estimate } from "./expense-draft";
import { ReceiptPanel } from "./receipt-file";
import { StepFooter } from "./stepper";

type ReviewStepProps = {
  participantName: string;
  body: ExpenseCreate;
  category: FundingCategory;
  receipt: AttachedReceipt | null;
  // Null while the estimate is loading.
  estimate: Estimate | null;
  editing: boolean;
  onEdit: () => void;
  onChangeReceipt: () => void;
  onRetryEstimate: () => void;
  onAdd: () => void;
};

export function ReviewStep(props: ReviewStepProps) {
  const { participantName, body, category, receipt, estimate, editing, onEdit, onChangeReceipt, onRetryEstimate, onAdd } = props;
  const subcategory = category.subcategories.find((entry) => entry.id === body.subcategory_id);

  return (
    <>
      <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="flex flex-col gap-4 p-5">
          <div className="flex items-center justify-between">
            <h4 className="text-base font-semibold text-text-primary">Review details</h4>
            <button type="button" onClick={onEdit} className="text-sm font-medium text-brand-primary hover:text-brand-pressed focus-visible:outline-2 focus-visible:outline-brand-primary">
              Edit
            </button>
          </div>
          <dl className="divide-y divide-border-default rounded-xl border border-border-strong px-4">
            <Row label="Participant" value={participantName} />
            <Row label="Spending category" value={category.name} />
            {subcategory && <Row label="Subcategory" value={subcategory.name} />}
            {body.other_category_desc && <Row label="What it was for" value={body.other_category_desc} />}
            <Row label="Store or vendor" value={body.vendor_name ?? "Not entered"} />
            <Row label="Date on receipt" value={formatDate(body.start_date)} />
            <Row label="Total amount" value={formatMoney(body.total_amount)} />
            <Row label="Receipt" value={receipt?.name ?? "None. An admin will follow up."} />
            {body.family_informed_note && <Row label="Note" value={body.family_informed_note} />}
          </dl>
          <CoverageCard estimate={estimate} categoryName={category.name} onRetry={onRetryEstimate} />
        </div>
        <ReceiptPanel receipt={receipt} onChange={onChangeReceipt} />
      </div>

      <StepFooter
        back={
          <button type="button" onClick={onEdit} className="text-sm font-medium text-text-secondary hover:text-text-primary">
            Back
          </button>
        }
      >
        {/* Waits for the estimate so the draft carries it; a failed estimate doesn't block. */}
        <button type="button" onClick={onAdd} disabled={!estimate} className={buttonStyles.primary}>
          {editing ? "Update draft" : "Add to batch"}
        </button>
      </StepFooter>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
      <dt className="shrink-0 text-sm text-text-secondary">{label}</dt>
      <dd className="min-w-0 text-sm font-medium break-words text-text-primary sm:text-right">{value}</dd>
    </div>
  );
}

// Figma coverage card. Every figure is BE-01's; nothing here is computed in the browser.
function CoverageCard({ estimate, categoryName, onRetry }: { estimate: Estimate | null; categoryName: string; onRetry: () => void }) {
  return (
    <section aria-labelledby="coverage-heading" aria-live="polite" aria-busy={!estimate} className="flex flex-col gap-3 rounded-xl border border-border-strong p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 id="coverage-heading" className="text-base font-semibold text-text-primary">
          Coverage
        </h4>
        {estimate?.ok && <CoverageBadge covered={estimate.estimate.covered_amount} outOfPocket={estimate.estimate.out_of_pocket_amount} />}
      </div>

      {!estimate ? (
        <>
          <span className="sr-only">Checking coverage…</span>
          <div className="grid gap-2 sm:grid-cols-2">
            <Skeleton className="h-14" />
            <Skeleton className="h-14" />
          </div>
        </>
      ) : estimate.ok ? (
        <>
          <div className="grid gap-2 sm:grid-cols-2">
            <Tile label="Passport covers" value={estimate.estimate.covered_amount} tone="text-status-success-text" />
            <Tile
              label="Out of pocket"
              value={estimate.estimate.out_of_pocket_amount}
              tone={isZero(estimate.estimate.out_of_pocket_amount) ? "text-text-primary" : "text-status-danger-text"}
            />
          </div>
          <p className="text-[13px] text-text-secondary">Remaining limits after this expense</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <Tile label="Remaining funding" value={estimate.estimate.remaining_allocated_budget} small />
            {estimate.estimate.remaining_category_cap !== null && (
              <Tile label={categoryName} value={estimate.estimate.remaining_category_cap} small />
            )}
          </div>
          <p className="text-[13px] text-text-secondary">
            <span className="font-medium text-text-primary">Estimate only, not an approval.</span> Checked against FY {estimate.fiscalYear}
            &apos;s remaining funding for this category. Other drafts in your batch aren&apos;t counted, and the split is
            recalculated when the expense is saved.
          </p>
        </>
      ) : (
        <div className="flex flex-col items-start gap-2">
          <p className="text-sm text-text-body">
            <span className="font-medium text-status-danger-text">Coverage couldn&apos;t be estimated.</span> {estimate.message}
          </p>
          <p className="text-[13px] text-text-secondary">You can still add this expense; the split is calculated when it&apos;s saved.</p>
          <button type="button" onClick={onRetry} className={buttonStyles.secondary}>
            Check again
          </button>
        </div>
      )}
    </section>
  );
}

// Reads which amounts are zero from the strings; no arithmetic.
function CoverageBadge({ covered, outOfPocket }: { covered: Money; outOfPocket: Money }) {
  if (isZero(outOfPocket)) return <StatusBadge tone="success">Fully covered</StatusBadge>;
  if (isZero(covered)) return <StatusBadge tone="danger">Not covered</StatusBadge>;
  return <StatusBadge tone="warning">Partly covered</StatusBadge>;
}

function Tile({ label, value, tone = "text-text-primary", small = false }: { label: string; value: Money; tone?: string; small?: boolean }) {
  return (
    <div className={`flex min-w-0 rounded-lg bg-zinc-50 px-3 py-2.5 ${small ? "flex-col gap-1" : "items-center justify-between gap-3"}`}>
      <span className="line-clamp-1 text-sm text-text-body" title={label}>
        {label}
      </span>
      <span className={`font-semibold tabular-nums ${small ? "text-base" : "text-lg"} ${tone}`}>{formatMoney(value)}</span>
    </div>
  );
}
