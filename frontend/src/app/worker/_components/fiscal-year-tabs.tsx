import Link from "next/link";
import type { FiscalYear } from "@/lib/api/types";
import { selectionHref, type Selection } from "@/lib/selection";

type FiscalYearTabsProps = { options: FiscalYear[]; selection: Selection; basePath: string };

export function FiscalYearTabs({ options, selection, basePath }: FiscalYearTabsProps) {
  return (
    <nav aria-label="Fiscal year" className="flex shrink-0 flex-col gap-2">
      <span className="text-sm font-medium text-text-primary">Fiscal year</span>
      <div className="inline-flex w-fit rounded-lg bg-bg-chip p-1">
        {options.map((year) => {
          const active = year === selection.fiscalYear;
          return (
            <Link
              key={year}
              href={selectionHref(basePath, { ...selection, fiscalYear: year })}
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
