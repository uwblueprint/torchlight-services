import type { ValidationIssue } from "@/lib/api/types";

export type FieldErrors = Record<string, string>;

// Non-2xx response, including 501 and 404.
export class ApiError extends Error {
  readonly status: number;
  readonly detail: string | ValidationIssue[] | null;

  constructor(status: number, detail: string | ValidationIssue[] | null) {
    super(`API request failed with ${status}${typeof detail === "string" ? `: ${detail}` : ""}`);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }

  get isNotImplemented(): boolean {
    return this.status === 501;
  }

  get isNotFound(): boolean {
    return this.status === 404;
  }
}

// Expected failures a screen renders itself; anything else should reach error.tsx.
export function isApiFailure(error: unknown): error is ApiError | ApiResponseError {
  return error instanceof ApiError || error instanceof ApiResponseError;
}

export function apiFailureMessage(error: ApiError | ApiResponseError): string {
  if (error instanceof ApiResponseError) return "The server sent data this page doesn't understand.";
  switch (error.status) {
    case 401:
      return "Your session has ended. Sign in again.";
    case 403:
      return "You don't have access to this record.";
    case 404:
      return "This record doesn't exist.";
    case 422:
      return "The link has an invalid ID or filter.";
    case 501:
      return "This part of the API isn't built yet.";
    default:
      return "Something went wrong while loading this page.";
  }
}

// FastAPI names the field last in `loc` (["body", "total_amount"], or ["body", 0, "total_amount"] in a list body).
// Issues without a field, like a malformed body, stay general.
export function fieldErrors(issues: ValidationIssue[]): { fields: FieldErrors; general: string[] } {
  const fields: FieldErrors = {};
  const general: string[] = [];
  for (const issue of issues) {
    const field = issue.loc.at(-1);
    if (issue.loc[0] === "body" && typeof field === "string" && field !== "body") fields[field] ??= issue.msg;
    else general.push(issue.msg);
  }
  return { fields, general };
}

// 2xx response whose body breaks the contract.
export class ApiResponseError extends Error {
  readonly field: string;

  constructor(field: string, problem: string) {
    super(`Invalid API response at ${field}: ${problem}`);
    this.name = "ApiResponseError";
    this.field = field;
  }
}
