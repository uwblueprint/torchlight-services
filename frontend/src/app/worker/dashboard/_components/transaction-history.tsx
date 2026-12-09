import Link from "next/link";
import { buttonStyles } from "@/components/button-styles";
import { Card } from "@/components/card";
import { EmptyState } from "@/components/states";
import { StatusBadge, type BadgeTone } from "@/components/status-badge";
import { tableStyles as t } from "@/components/table-styles";
import type { ExpenseRecord, ExpenseStatus, FiscalYear, ListResponse } from "@/lib/api/types";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { selectionHref } from "@/lib/selection";

// Every lifecycle state keeps its own label; none collapse into "done".
const statuses: Record<ExpenseStatus, { label: string; tone: BadgeTone }> = {
  draft: { label: "Draft", tone: "neutral" },
  awaiting_worker_confirmation: { label: "Awaiting worker confirmation", tone: "warning" },
  confirmed: { label: "Confirmed", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
  voided: { label: "Voided", tone: "neutral" },
};

type TransactionHistoryProps = {
  expenses: ListResponse<ExpenseRecord>;
  participantId: string;
  fiscalYear: FiscalYear;
};

export function TransactionHistory({ expenses, participantId, fiscalYear }: TransactionHistoryProps) {
  if (expenses.items.length === 0) {
    return (
      <Card title="Transaction history">
        <EmptyState
          title={`No expenses recorded for FY ${fiscalYear}`}
          action={
            <Link href={selectionHref("/worker/submit", { participantId, fiscalYear })} className={buttonStyles.primary}>
              <span aria-hidden="true">+</span> Add expense
            </Link>
          }
        >
          Expenses and receipts for this participant will be listed here.
        </EmptyState>
      </Card>
    );
  }

  return (
    <Card title="Transaction history" description="Expenses and receipts recorded for this fiscal year.">
      <div className={t.scroll}>
        <table className={`${t.table} min-w-[720px]`}>
          <thead className={t.head}>
            <tr>
              <th scope="col" className={t.headCell}>Date</th>
              <th scope="col" className={t.headCell}>Description</th>
              <th scope="col" className={t.headCell}>Category</th>
              <th scope="col" className={`${t.headCell} ${t.numeric}`}>Amount &amp; coverage</th>
              <th scope="col" className={t.headCell}>Status</th>
              <th scope="col" className={t.headCell}>Receipt</th>
            </tr>
          </thead>
          <tbody>
            {expenses.items.map((expense) => (
              <ExpenseRow key={expense.id} expense={expense} />
            ))}
          </tbody>
        </table>
      </div>
      {expenses.next_cursor && (
        // shortcut: shows the first page only; add cursor paging (FE-10 shares it) once a year outgrows one page.
        <p className="border-t border-border-default px-5 py-3 text-[13px] text-text-secondary">
          Showing the first {expenses.items.length} of {expenses.total} expenses.
        </p>
      )}
    </Card>
  );
}

function ExpenseRow({ expense }: { expense: ExpenseRecord }) {
  const status = statuses[expense.status];
  return (
    <tr className={t.row}>
      <td className={`${t.cell} whitespace-nowrap`}>
        {formatDate(expense.start_date)}
        {expense.end_date && <span className="block text-xs text-text-secondary">to {formatDate(expense.end_date)}</span>}
      </td>
      <td className={`${t.cell} min-w-36`}>{expense.vendor_name ?? expense.other_category_desc ?? <span className="text-text-secondary">No description</span>}</td>
      <td className={`${t.cell} min-w-44 max-w-56`}>
        {/* Seeded category names run long; clamp visually, keep the full name for screen readers and the tooltip. */}
        {expense.category_name ? (
          <span title={expense.category_name} className="line-clamp-2">{expense.category_name}</span>
        ) : (
          <span className="text-text-secondary">Not categorized</span>
        )}
      </td>
      <td className={`${t.cell} ${t.numeric}`}>
        <span className="block font-medium">{formatMoney(expense.total_amount)}</span>
        <span className="block text-xs text-text-secondary">Passport {formatMoney(expense.covered_amount)}</span>
        <span className="block text-xs text-text-secondary">Out of pocket {formatMoney(expense.out_of_pocket_amount)}</span>
      </td>
      <td className={`${t.cell} min-w-32`}>
        <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
      </td>
      {/* shortcut: names the receipt but can't open it; link to FILE-01's signed URL (GET /receipts/{id}) once it exists. */}
      <td className={`${t.cell} whitespace-nowrap`}>{expense.receipt_id ? "Attached" : <span className="text-text-secondary">No receipt</span>}</td>
    </tr>
  );
}
