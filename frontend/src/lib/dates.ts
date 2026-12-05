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

const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "numeric",
  day: "numeric",
  timeZone: STAFF_TIME_ZONE,
});

export function formatTimestamp(value: string): string {
  return timestampFormatter.format(new Date(value));
}

export function formatShortDate(value: string): string {
  return shortDateFormatter.format(new Date(value));
}

// Figma's "Last active" column reads Today / Yesterday / a date. Days are compared in the
// staff time zone, so an 11pm Toronto sign-in is still "Today", not tomorrow in UTC.
// A null value means the account has never been seen signed in.
export function formatLastActive(value: string | null): string {
  if (!value) return "Not yet";
  const day = dayFormatter.format(new Date(value));
  if (day === dayFormatter.format(new Date())) return "Today";
  if (day === dayFormatter.format(new Date(Date.now() - 24 * 60 * 60 * 1000))) return "Yesterday";
  return shortDateFormatter.format(new Date(value));
}
