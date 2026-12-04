// Participant and fiscal year shared across worker screens via URL search params.
import type { FiscalYear } from "@/lib/api/types";

export type Selection = { participantId: string | null; fiscalYear: FiscalYear };

export type SearchParams = Record<string, string | string[] | undefined>;

// shortcut: uses the calendar year because the fiscal-year boundary is unconfirmed (CONTRIBUTING); take it from the API once API-01 defines it.
export function currentFiscalYear(now: Date): FiscalYear {
  return now.getFullYear();
}

// Current year and the prior two, newest first.
export function fiscalYearOptions(current: FiscalYear): FiscalYear[] {
  return [current, current - 1, current - 2];
}

export function readSelection(params: SearchParams, yearOptions: FiscalYear[]): Selection {
  const participant = first(params.participant);
  const year = Number(first(params.fiscal_year));
  return {
    participantId: participant || null,
    // Anything outside the offered years falls back to the current one.
    fiscalYear: yearOptions.includes(year) ? year : yearOptions[0],
  };
}

export function selectionHref(pathname: string, { participantId, fiscalYear }: Selection): string {
  const query = new URLSearchParams();
  if (participantId) query.set("participant", participantId);
  query.set("fiscal_year", String(fiscalYear));
  return `${pathname}?${query}`;
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
