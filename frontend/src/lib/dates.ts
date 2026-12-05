// Staff timestamps are Toronto wall-clock time: the team works in one time zone, and the server
// and the browser must agree on the day, so the zone is pinned rather than taken from the viewer.
const STAFF_TIME_ZONE = "America/Toronto";

const timestampFormatter = new Intl.DateTimeFormat("en-CA", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: STAFF_TIME_ZONE,
});

const shortDateFormatter = new Intl.DateTimeFormat("en-CA", {
  month: "short",
  day: "numeric",
  timeZone: STAFF_TIME_ZONE,
});

export function formatTimestamp(value: string): string {
  return timestampFormatter.format(new Date(value));
}

export function formatShortDate(value: string): string {
  return shortDateFormatter.format(new Date(value));
}
