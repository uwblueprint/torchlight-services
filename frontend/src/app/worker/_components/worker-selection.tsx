import { connection } from "next/server";
import type { ReactNode } from "react";
import { Card } from "@/components/card";
import { EmptyState, ErrorState } from "@/components/states";
import { listParticipants } from "@/lib/api/client";
import { apiFailureMessage, isApiFailure } from "@/lib/api/errors";
import type { ParticipantSummary } from "@/lib/api/types";
import { currentFiscalYear, fiscalYearOptions, readSelection, type SearchParams, type Selection } from "@/lib/selection";
import { FiscalYearTabs } from "./fiscal-year-tabs";
import { ParticipantSwitcher } from "./participant-switcher";

export type SelectionContext = {
  selection: Selection;
  // Undefined when nothing is chosen or the URL names a participant outside the worker's assignments.
  selected: ParticipantSummary | undefined;
};

type WorkerSelectionProps = {
  searchParams: Promise<SearchParams>;
  basePath: string;
  children: (context: SelectionContext) => ReactNode;
};

// The participant and year picker every worker screen starts with, plus its no-assignment and error states.
export async function WorkerSelection({ searchParams, basePath, children }: WorkerSelectionProps) {
  const params = await searchParams;
  // The current year is per-request, never baked into a prerender.
  await connection();
  const yearOptions = fiscalYearOptions(currentFiscalYear(new Date()));
  const requested = readSelection(params, yearOptions);

  let participants: ParticipantSummary[];
  try {
    // shortcut: reads only the first page; fine while a worker has a handful of assignments, page it if that grows.
    participants = (await listParticipants()).items;
  } catch (error) {
    if (!isApiFailure(error)) throw error;
    return (
      <Card>
        <ErrorState title="Couldn't load your participants">{apiFailureMessage(error)}</ErrorState>
      </Card>
    );
  }

  if (participants.length === 0) {
    return (
      <Card>
        <EmptyState title="No participants assigned yet">
          An admin needs to assign a participant to you before you can work with their funding.
        </EmptyState>
      </Card>
    );
  }

  // A single assignment is selected for the worker. Any other ID in the URL is still requested, so the API's 403 shows.
  const selection: Selection = {
    ...requested,
    participantId: requested.participantId ?? (participants.length === 1 ? participants[0].id : null),
  };
  const selected = participants.find((participant) => participant.id === selection.participantId);

  return (
    <>
      <Card>
        <div className="flex flex-col gap-5 p-5 lg:flex-row lg:items-start lg:justify-between">
          <ParticipantSwitcher participants={participants} selection={selection} basePath={basePath} />
          <FiscalYearTabs options={yearOptions} selection={selection} basePath={basePath} />
        </div>
      </Card>
      {children({ selection, selected })}
    </>
  );
}

export function ParticipantHeading({ participant, children }: { participant: ParticipantSummary; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <h2 className="text-xl font-semibold tracking-tight text-text-primary">
        {participant.display_name}
        {participant.client_code && <span className="ml-2 text-sm font-normal text-text-secondary">{participant.client_code}</span>}
      </h2>
      {children}
    </div>
  );
}
