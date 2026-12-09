import type { IsoDate } from "@/lib/api/types";

// UTC on both sides, so a YYYY-MM-DD date never shifts a day in the viewer's time zone.
const dateFormat = new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeZone: "UTC" });

export function formatDate(date: IsoDate): string {
  return dateFormat.format(new Date(`${date}T00:00:00Z`));
}
