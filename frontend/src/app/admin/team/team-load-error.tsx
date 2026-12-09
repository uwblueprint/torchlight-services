import Link from "next/link";
import { ApiError, ApiResponseError } from "@/lib/api/errors";

type TeamLoadErrorProps = {
  error: unknown;
  /** What could not be opened, phrased for the sentence "Your account is not allowed to view …". */
  subject: string;
  title: string;
  linkHref: string;
  linkLabel: string;
};

function loadErrorDetail(error: unknown, subject: string): string {
  if (error instanceof ApiError) {
    if (error.status === 501) {
      return "The team API is not available yet. Team records appear here once the backend endpoint is live.";
    }
    if (error.status === 401 || error.status === 403) {
      return `Your account is not allowed to view ${subject}.`;
    }
    return `The team API returned error ${error.status}. Try again or check the API logs.`;
  }

  if (error instanceof ApiResponseError) {
    return "The team API returned a response that did not match the shared contract. The page is refusing to render malformed data.";
  }

  return "The team API could not be reached. Check that the backend is running and try again.";
}

// Shared by the directory and the member detail page so both screens fail the same way.
export function TeamLoadError({ error, subject, title, linkHref, linkLabel }: TeamLoadErrorProps) {
  return <section className="onboarding-error" role="alert">
    <p className="stub-eyebrow">Unable to load</p>
    <h2>{title}</h2>
    <p>{loadErrorDetail(error, subject)}</p>
    <Link className="onboarding-text-link" href={linkHref}>{linkLabel}</Link>
  </section>;
}
