import Link from "next/link";
import { buttonStyles } from "@/components/button-styles";
import { Card } from "@/components/card";
import { EmptyState, ErrorState } from "@/components/states";
import { listCategoryBalances, listExpenses } from "@/lib/api/client";
import { apiFailureMessage, isApiFailure } from "@/lib/api/errors";
import type { BalanceTotals, CategoryBalanceList, ExpenseRecord, FiscalYear, ListResponse } from "@/lib/api/types";
import { formatMoney, isNegative } from "@/lib/money";
import { selectionHref } from "@/lib/selection";
import { ExpenseHistory } from "../../_components/expense-history";
import { CategoryBalances } from "./category-balances";

type FundingPanelProps = { participantId: string; fiscalYear: FiscalYear };

export async function FundingPanel({ participantId, fiscalYear }: FundingPanelProps) {
  let balances: CategoryBalanceList;
  let expenses: ListResponse<ExpenseRecord>;
  try {
    [balances, expenses] = await Promise.all([
      listCategoryBalances(participantId, fiscalYear),
      listExpenses(participantId, fiscalYear),
    ]);
  } catch (error) {
    if (!isApiFailure(error)) throw error;
    return (
      <Card>
        <ErrorState title="Couldn't load this participant's funding">{apiFailureMessage(error)}</ErrorState>
      </Card>
    );
  }

  return (
    <>
      {balances.totals ? (
        <>
          <FundingSummary totals={balances.totals} />
          <CategoryBalances rows={balances.items} />
        </>
      ) : (
        <Card>
          <EmptyState title={`No budget recorded for FY ${fiscalYear}`}>
            An admin hasn&apos;t set up this participant&apos;s budget for this fiscal year.
          </EmptyState>
        </Card>
      )}
      <ExpenseHistory
        expenses={expenses}
        fiscalYear={fiscalYear}
        title="Transaction history"
        description="Expenses and receipts recorded for this fiscal year."
        emptyAction={
          <Link href={selectionHref("/worker/submit", { participantId, fiscalYear })} className={buttonStyles.primary}>
            <span aria-hidden="true">+</span> Add expense
          </Link>
        }
      />
    </>
  );
}

// Totals come from the server; the browser never adds the category rows.
function FundingSummary({ totals }: { totals: BalanceTotals }) {
  const overBudget = isNegative(totals.remaining_amount);
  return (
    <dl className="grid divide-y divide-border-strong overflow-hidden rounded-xl border border-border-strong bg-bg-card sm:grid-cols-3 sm:divide-x sm:divide-y-0">
      <Metric label="Allocated" value={formatMoney(totals.allocated_amount)} />
      <Metric label="Spent" value={formatMoney(totals.spent_amount)} note="Pending expenses aren't included" />
      <Metric
        label="Available to plan"
        value={formatMoney(totals.remaining_amount)}
        note={overBudget ? "Over budget" : undefined}
        danger={overBudget}
      />
    </dl>
  );
}

function Metric({ label, value, note, danger = false }: { label: string; value: string; note?: string; danger?: boolean }) {
  return (
    <div className="flex flex-col gap-2 px-5 py-4">
      <dt className="text-[13px] text-text-secondary">{label}</dt>
      <dd className={`text-2xl font-semibold tracking-tight tabular-nums ${danger ? "text-status-danger-text" : "text-text-primary"}`}>{value}</dd>
      {note && <dd className={`text-xs ${danger ? "font-medium text-status-danger-text" : "text-text-secondary"}`}>{note}</dd>}
    </div>
  );
}
