import Link from "next/link";
import { Suspense } from "react";
import { buttonStyles } from "@/components/button-styles";
import { Card } from "@/components/card";
import { EmptyState } from "@/components/states";
import { selectionHref, type Selection } from "@/lib/selection";
import { ParticipantHeading, WorkerSelection } from "../../_components/worker-selection";
import { FundingPanel } from "./funding-panel";
import { FundingSkeleton } from "./skeletons";

const DASHBOARD_PATH = "/worker/dashboard";

export function Dashboard({ searchParams }: Pick<PageProps<"/worker/dashboard">, "searchParams">) {
  return (
    <WorkerSelection searchParams={searchParams} basePath={DASHBOARD_PATH}>
      {({ selection, selected }) => (
        <>
          {/* Only for an assigned participant, so actions never carry an ID the worker can't use. */}
          {selected && (
            <ParticipantHeading participant={selected}>
              <QuickActions selection={selection} />
            </ParticipantHeading>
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
      )}
    </WorkerSelection>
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
