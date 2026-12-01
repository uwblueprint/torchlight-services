import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { buttonStyles } from "@/components/button-styles";
import { Card } from "@/components/card";
import { EmptyState, ErrorState } from "@/components/states";
import { listParticipants } from "@/lib/api/client";
import { apiFailureMessage, isApiFailure } from "@/lib/api/errors";
import type { FiscalYear, ParticipantSummary } from "@/lib/api/types";
import { currentFiscalYear, fiscalYearOptions, readSelection, selectionHref, type Selection } from "@/lib/selection";
import { FundingPanel } from "./funding-panel";
import { ParticipantSwitcher } from "./participant-switcher";
import { FundingSkeleton } from "./skeletons";

const DASHBOARD_PATH = "/worker/dashboard";

export async function Dashboard({ searchParams }: Pick<PageProps<"/worker/dashboard">, "searchParams">) {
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
          An admin needs to assign a participant to you before their funding shows up here.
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
          <ParticipantSwitcher participants={participants} selection={selection} basePath={DASHBOARD_PATH} />
          <FiscalYearTabs options={yearOptions} selection={selection} />
        </div>
      </Card>

      {/* Only for an assigned participant, so actions never carry an ID the worker can't use. */}
      {selected && (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-xl font-semibold tracking-tight text-text-primary">
            {selected.display_name}
            {selected.client_code && <span className="ml-2 text-sm font-normal text-text-secondary">{selected.client_code}</span>}
          </h2>
          <QuickActions selection={selection} />
        </div>
      )}

      {selection.participantId ? (
        // Keyed so switching participant or year shows the skeleton instead of stale figures.
        <Suspense key={`${selection.participantId}:${selection.fiscalYear}`} fallback={<FundingSkeleton />}>
          <FundingPanel participantId={selection.participantId} fiscalYear={selection.fiscalYear} />
        </Suspense>
      ) : (
        <Card>
          <EmptyState title="Choose a participant">Pick one of your participants above to see their funding and activity.</EmptyState>
        </Card>
      )}
    </>
  );
}

function FiscalYearTabs({ options, selection }: { options: FiscalYear[]; selection: Selection }) {
  return (
    <nav aria-label="Fiscal year" className="flex shrink-0 flex-col gap-2">
      <span className="text-sm font-medium text-text-primary">Fiscal year</span>
      <div className="inline-flex w-fit rounded-lg bg-bg-chip p-1">
        {options.map((year) => {
          const active = year === selection.fiscalYear;
          return (
            <Link
              key={year}
              href={selectionHref(DASHBOARD_PATH, { ...selection, fiscalYear: year })}
              aria-current={active ? "true" : undefined}
              className={`rounded-md px-3 py-1.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-brand-primary ${
                active ? "bg-bg-card text-text-primary shadow-sm" : "text-text-secondary hover:text-text-primary"
              }`}
            >
              FY {year}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

// Carries the selection so FE-05/06/07 open on the same participant and year.
function QuickActions({ selection }: { selection: Selection }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Link href={selectionHref("/worker/calculator", selection)} className={buttonStyles.secondary}>
        Check coverage
      </Link>
      <Link href={selectionHref("/worker/shifts", selection)} className={buttonStyles.secondary}>
        Log hours &amp; mileage
      </Link>
      <Link href={selectionHref("/worker/submit", selection)} className={buttonStyles.primary}>
        <span aria-hidden="true">+</span> Add expense
      </Link>
    </div>
  );
}
