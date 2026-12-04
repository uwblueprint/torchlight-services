// Non-negative decimal string with two places, like "1234.50"; never convert to a number or do math on it.
export type Money = string & { readonly __brand: "Money" };

// Signed decimal string with two places, like "-125.00"; used only for computed remainders that may go below zero.
export type SignedMoney = string & { readonly __brand: "SignedMoney" };

export type IsoDate = string;

export type IsoDateTime = string;

export type FiscalYear = number;

export const userRoles = ["admin", "passport_worker"] as const;
export type UserRole = (typeof userRoles)[number];

export const userStatuses = ["invited", "active", "suspended", "deactivated"] as const;
export type UserStatus = (typeof userStatuses)[number];

export type User = {
  id: string;
  display_name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
};

export type ParticipantSummary = {
  id: string;
  display_name: string;
  client_code: string | null;
  is_active: boolean;
};

// All amounts are computed by the backend.
export type CategoryBalance = {
  category_id: string;
  category_code: string;
  category_name: string;
  fiscal_year: FiscalYear;
  allocated_amount: Money;
  projected_amount: Money;
  spent_amount: Money;
  // Negative when confirmed spending exceeds the allocation; do not clamp.
  remaining_amount: SignedMoney;
};

// Proposed for API-01: participant-year totals, so the browser never sums category rows.
export type BalanceTotals = {
  allocated_amount: Money;
  spent_amount: Money;
  remaining_amount: SignedMoney;
};

// `totals` is null when no budget is recorded for that year; zero is a real budget.
export type CategoryBalanceList = ListResponse<CategoryBalance> & {
  totals: BalanceTotals | null;
};

export type FundingSubcategory = {
  id: string;
  name: string;
};

// Proposed for API-01: the active catalog. `requires_description` marks the category whose expenses
// must say what they were (DB-01's "Other"), so the browser never keys on a category code.
export type FundingCategory = {
  id: string;
  code: string;
  name: string;
  requires_description: boolean;
  // Empty when the category has none; when it has some, an expense must pick one.
  subcategories: FundingSubcategory[];
};

// FE-07's proposed BE-01 request. An estimate only: nothing is saved.
export type CoverageRequest = {
  participant_id: string;
  fiscal_year: FiscalYear;
  category_id: string;
  requested_amount: Money;
};

export type CoverageEstimate = {
  requested_amount: Money;
  covered_amount: Money;
  out_of_pocket_amount: Money;
  // Both are what is left after this estimate.
  remaining_allocated_budget: Money;
  // Null when no confirmed cap applies to the category.
  remaining_category_cap: Money | null;
};

export const ocrStatuses = ["pending", "succeeded", "failed", "skipped"] as const;
export type OcrStatus = (typeof ocrStatuses)[number];

// FILE-01's upload response. It never carries a file URL; expenses reference the receipt by id.
export type Receipt = {
  id: string;
  participant_id: string;
  content_type: string;
  byte_size: number;
  ocr_status: OcrStatus;
  created_at: IsoDateTime;
};

// API-02's create body. fiscal_year, coverage, and statuses are server-owned and never sent.
export type ExpenseCreate = {
  participant_id: string;
  receipt_id: string | null;
  start_date: IsoDate;
  vendor_name: string | null;
  total_amount: Money;
  category_id: string | null;
  subcategory_id: string | null;
  other_category_desc: string | null;
  // The worker's note; API-02 has no other worker-written note field.
  family_informed_note: string | null;
  source_kind: "worker";
};

export const expenseStatuses =["draft", "awaiting_worker_confirmation", "confirmed", "rejected", "voided"] as const;
export type ExpenseStatus = (typeof expenseStatuses)[number];

export const reviewStatuses = ["not_required", "pending", "reviewed", "needs_correction"] as const;
export type ReviewStatus = (typeof reviewStatuses)[number];

export const expenseSourceKinds = ["worker", "admin", "day_program_invoice", "import", "other"] as const;
export type ExpenseSourceKind = (typeof expenseSourceKinds)[number];

export type ExpenseRecord = {
  id: string;
  participant_id: string;
  fiscal_year: FiscalYear;
  receipt_id: string | null;
  // Null until a category is chosen.
  category_id: string | null;
  category_name: string | null;
  other_category_desc: string | null;
  source_kind: ExpenseSourceKind;
  vendor_name: string | null;
  start_date: IsoDate;
  end_date: IsoDate | null;
  total_amount: Money;
  covered_amount: Money;
  out_of_pocket_amount: Money;
  status: ExpenseStatus;
  review_status: ReviewStatus;
  created_at: IsoDateTime;
};

export type ListResponse<T> = {
  items: T[];
  total: number;
  next_cursor: string | null;
};

export type ValidationIssue = {
  loc: (string | number)[];
  msg: string;
  type: string;
};

// FastAPI default: a string, or a list of issues for 422.
export type ApiErrorBody = {
  detail: string | ValidationIssue[];
};
