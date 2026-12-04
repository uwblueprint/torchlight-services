import { ApiError, ApiResponseError } from "@/lib/api/errors";
import {
  categoryBalanceList,
  categoryList,
  coverageEstimate,
  errorDetail,
  expenseList,
  expenseRecord,
  participantList,
  receipt,
} from "@/lib/api/parse";
import type {
  CategoryBalanceList,
  CoverageEstimate,
  CoverageRequest,
  ExpenseCreate,
  ExpenseRecord,
  FiscalYear,
  FundingCategory,
  ListResponse,
  ParticipantSummary,
  Receipt,
} from "@/lib/api/types";

// A body makes the request a JSON POST.
export type ApiTransport = (path: string, body?: unknown) => Promise<unknown>;

// Multipart upload that reports progress as a 0–1 fraction.
export type UploadTransport = (path: string, form: FormData, onProgress: (fraction: number) => void) => Promise<unknown>;

const API_PREFIX = "/api/v1";

// Inlined at build time, so production bundles drop the fixtures import.
export const mocksEnabled = process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_USE_MOCKS === "true";

function apiUrl(path: string): string {
  // The server has no origin, so it skips the rewrite and calls the backend directly.
  const origin = typeof window === "undefined" ? (process.env.BACKEND_URL ?? "http://localhost:8000") : "";
  return `${origin}${API_PREFIX}${path}`;
}

const httpTransport: ApiTransport = async (path, body) => {
  const response = await fetch(
    apiUrl(path),
    body === undefined
      ? { headers: { Accept: "application/json" } }
      : { method: "POST", headers: { Accept: "application/json", "Content-Type": "application/json" }, body: JSON.stringify(body) },
  );

  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    throw new ApiError(response.status, errorDetail(body));
  }

  try {
    return await response.json();
  } catch {
    throw new ApiResponseError(path, "body is not valid JSON");
  }
};

// Picked once from the flag, never as a fallback after a failed request.
async function transport(): Promise<ApiTransport> {
  if (mocksEnabled) {
    const { fixtureTransport } = await import("@/lib/api/fixtures");
    return fixtureTransport;
  }
  return httpTransport;
}

// XHR because fetch can't report upload progress.
const xhrUpload: UploadTransport = (path, form, onProgress) =>
  new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", apiUrl(path));
    request.setRequestHeader("Accept", "application/json");
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    request.onload = () => {
      let body: unknown;
      try {
        body = JSON.parse(request.responseText);
      } catch {
        body = undefined;
      }
      if (request.status < 200 || request.status >= 300) reject(new ApiError(request.status, errorDetail(body ?? null)));
      else if (body === undefined) reject(new ApiResponseError(path, "body is not valid JSON"));
      else resolve(body);
    };
    // The same failure fetch reports when no response arrives.
    request.onerror = () => reject(new TypeError("Network request failed"));
    request.send(form);
  });

async function get(path: string): Promise<unknown> {
  return (await transport())(path);
}

async function post(path: string, body: unknown): Promise<unknown> {
  return (await transport())(path, body);
}

export async function listParticipants(): Promise<ListResponse<ParticipantSummary>> {
  const path = "/participants";
  return participantList(await get(path), path);
}

export async function listCategoryBalances(participantId: string, fiscalYear: FiscalYear): Promise<CategoryBalanceList> {
  const path = `/participants/${encodeURIComponent(participantId)}/balances?fiscal_year=${fiscalYear}`;
  return categoryBalanceList(await get(path), path);
}

export async function listExpenses(participantId: string, fiscalYear: FiscalYear): Promise<ListResponse<ExpenseRecord>> {
  const path = `/participants/${encodeURIComponent(participantId)}/expenses?fiscal_year=${fiscalYear}`;
  return expenseList(await get(path), path);
}

export async function listCategories(): Promise<ListResponse<FundingCategory>> {
  const path = "/categories";
  return categoryList(await get(path), path);
}

// Calculates only; it never creates an expense.
export async function estimateCoverage(request: CoverageRequest): Promise<CoverageEstimate> {
  const path = "/coverage";
  return coverageEstimate(await post(path, request), path);
}

export async function createExpense(body: ExpenseCreate): Promise<ExpenseRecord> {
  const path = "/expenses";
  return expenseRecord(await post(path, body), path);
}

// Browser only: the file goes straight to FILE-01 so the caller can show progress.
export async function uploadReceipt(file: File, participantId: string, onProgress: (fraction: number) => void): Promise<Receipt> {
  const path = "/receipts";
  const form = new FormData();
  form.append("file", file);
  form.append("participant_id", participantId);
  const upload = mocksEnabled ? (await import("@/lib/api/fixtures")).fixtureUpload : xhrUpload;
  return receipt(await upload(path, form, onProgress), path);
}
