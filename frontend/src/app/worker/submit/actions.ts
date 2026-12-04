"use server";

import { refresh } from "next/cache";
import { createExpense, estimateCoverage } from "@/lib/api/client";
import { ApiError, ApiResponseError, apiFailureMessage, fieldErrors, type FieldErrors } from "@/lib/api/errors";
import type { CoverageEstimate, CoverageRequest, ExpenseCreate } from "@/lib/api/types";

// These forward the request to the API unchanged and add no access: the API checks the session, the
// assignment, and every field. Results are plain data because thrown errors lose their detail in production.

export type CoverageResult = { ok: true; estimate: CoverageEstimate } | { ok: false; message: string };

export async function checkCoverage(request: CoverageRequest): Promise<CoverageResult> {
  try {
    return { ok: true, estimate: await estimateCoverage(request) };
  } catch (error) {
    if (!(error instanceof ApiError || error instanceof ApiResponseError)) throw error;
    return { ok: false, message: refusalMessage(error) };
  }
}

export type SaveOutcome = { key: string; saved: true } | { key: string; saved: false; message: string; fields: FieldErrors };

export async function saveExpenses(drafts: { key: string; body: ExpenseCreate }[]): Promise<SaveOutcome[]> {
  const outcomes: SaveOutcome[] = [];
  // shortcut: one request per draft, in order, so each row fails on its own; move to API-02's list body once it defines per-row results.
  for (const { key, body } of drafts) {
    try {
      await createExpense(body);
      outcomes.push({ key, saved: true });
    } catch (error) {
      // A 2xx with an unreadable body was still stored; sending it again would duplicate the expense.
      if (error instanceof ApiResponseError) outcomes.push({ key, saved: true });
      else if (error instanceof ApiError) outcomes.push({ key, saved: false, ...saveFailure(error) });
      else {
        // Keep going: earlier rows may already be saved, and the caller must learn which.
        console.error("Saving an expense failed", error);
        outcomes.push({ key, saved: false, message: "This expense didn't reach the server. Try saving again.", fields: {} });
      }
    }
  }
  // Re-renders the page in the same response, so the saved rows show as the server stored them.
  if (outcomes.some((outcome) => outcome.saved)) refresh();
  return outcomes;
}

function saveFailure(error: ApiError): { message: string; fields: FieldErrors } {
  if (Array.isArray(error.detail)) {
    const { fields, general } = fieldErrors(error.detail);
    return { message: general.join(" "), fields };
  }
  if (error.status >= 500 && !error.isNotImplemented) return { message: "The server couldn't save this expense. Try again.", fields: {} };
  return { message: refusalMessage(error), fields: {} };
}

// A refusal about this request (a conflict, no allocation for the year) carries the API's own explanation.
function refusalMessage(error: ApiError | ApiResponseError): string {
  if (error instanceof ApiError && typeof error.detail === "string" && [404, 409, 422].includes(error.status)) return error.detail;
  if (error instanceof ApiError && Array.isArray(error.detail)) return error.detail.map((issue) => issue.msg).join(" ");
  return apiFailureMessage(error);
}
