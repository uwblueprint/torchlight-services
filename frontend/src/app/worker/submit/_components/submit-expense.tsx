import { Suspense } from "react";
import { Card } from "@/components/card";
import { EmptyState, ErrorState } from "@/components/states";
import { listCategories, listExpenses } from "@/lib/api/client";
import { apiFailureMessage, isApiFailure } from "@/lib/api/errors";
import type { ExpenseRecord, FiscalYear, FundingCategory, ListResponse, ParticipantSummary } from "@/lib/api/types";
import { ExpenseHistory } from "../../_components/expense-history";
import { ParticipantHeading, WorkerSelection } from "../../_components/worker-selection";
import { ExpenseEntry } from "./expense-entry";
import { EntrySkeleton, HistorySkeleton } from "./skeletons";

const SUBMIT_PATH = "/worker/submit";

export function SubmitExpense({ searchParams }: Pick<PageProps<"/worker/submit">, "searchParams">) {
  return (
    <WorkerSelection searchParams={searchParams} basePath={SUBMIT_PATH}>
      {({ selection, selected }) =>
        selection.participantId ? (
          <>
            {/* The form is only for an assigned participant; any other ID still loads the list so the API's 403 shows. */}
            {selected && (
              <>
                <ParticipantHeading participant={selected} />
                {/* Keyed by participant only, so switching the year keeps the drafts. */}
                <Suspense key={selected.id} fallback={<EntrySkeleton />}>
                  <EntryPanel participant={selected} fiscalYear={selection.fiscalYear} />
                </Suspense>
              </>
            )}
            <Suspense key={`${selection.participantId}:${selection.fiscalYear}`} fallback={<HistorySkeleton />}>
              <RecordedExpenses participantId={selection.participantId} fiscalYear={selection.fiscalYear} />
            </Suspense>
          </>
        ) : (
          <Card>
            <EmptyState title="Choose a participant">Pick one of your participants above to add an expense for them.</EmptyState>
          </Card>
        )
      }
    </WorkerSelection>
  );
}

async function EntryPanel({ participant, fiscalYear }: { participant: ParticipantSummary; fiscalYear: FiscalYear }) {
  let categories: FundingCategory[];
  try {
    categories = (await listCategories()).items;
  } catch (error) {
    if (!isApiFailure(error)) throw error;
    return (
      <Card>
        <ErrorState title="Couldn't load the spending categories">{apiFailureMessage(error)}</ErrorState>
      </Card>
    );
  }
  return <ExpenseEntry participant={{ id: participant.id, display_name: participant.display_name }} fiscalYear={fiscalYear} categories={categories} />;
}

async function RecordedExpenses({ participantId, fiscalYear }: { participantId: string; fiscalYear: FiscalYear }) {
  let expenses: ListResponse<ExpenseRecord>;
  try {
    expenses = await listExpenses(participantId, fiscalYear);
  } catch (error) {
    if (!isApiFailure(error)) throw error;
    return (
      <Card>
        <ErrorState title="Couldn't load this participant's expenses">{apiFailureMessage(error)}</ErrorState>
      </Card>
    );
  }
  return (
    <ExpenseHistory
      expenses={expenses}
      fiscalYear={fiscalYear}
      title="Recorded expenses"
      // DB-01: a confirmed expense is voided and re-entered by an admin, never edited.
      description="Everything saved for this participant in this fiscal year. Rows from invoices, imports, or admins are read-only, and a confirmed expense is corrected by an admin, not edited."
    />
  );
}
