// Fictional data only. Output still goes through parse.ts, so fixtures can't drift.
// The session is a passport worker assigned to the first two participants.
// Writes live in memory until the dev server reloads.
import type { ApiTransport, UploadTransport } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type {
  BalanceTotals,
  CategoryBalance,
  CategoryBalanceList,
  CoverageEstimate,
  ExpenseRecord,
  FundingCategory,
  ListResponse,
  Money,
  OcrStatus,
  ParticipantSummary,
  Receipt,
  SignedMoney,
  ValidationIssue,
} from "@/lib/api/types";
import { passportCategories } from "@/lib/passport-categories";

const money = (value: string) => value as Money;
const signedMoney = (value: string) => value as SignedMoney;

const ALEX = "00000000-0000-4000-8000-000000000001";
const JORDAN = "00000000-0000-4000-8000-000000000002";
const RILEY = "00000000-0000-4000-8000-000000000003";

const participants: ParticipantSummary[] = [
  { id: ALEX, display_name: "Alex Sample", client_code: "DEMO-001", is_active: true },
  { id: JORDAN, display_name: "Jordan Placeholder", client_code: "DEMO-002", is_active: true },
  { id: RILEY, display_name: "Riley Example", client_code: null, is_active: false },
];

const assignedIds = new Set([ALEX, JORDAN]);

const fixtureId = (suffix: string) => `00000000-0000-4000-8000-${suffix.padStart(12, "0")}`;

// DB-01 seeded the same transcription; "Other types (please specify)" (p1-13) is the one that needs a description.
const catalog: FundingCategory[] = passportCategories.map((category) => ({
  id: fixtureId(`c${category.id}`),
  code: `p1-${String(category.id).padStart(2, "0")}`,
  name: category.name,
  requires_description: category.id === 13,
  subcategories: (category.subcategories ?? []).map((name, index) => ({ id: fixtureId(`d${category.id}${index}`), name })),
}));

function balanceCategory(number: number) {
  const category = catalog[number - 1];
  return { category_id: category.id, category_code: category.code, category_name: category.name };
}

const COMMUNITY = balanceCategory(4);
const CAMP = balanceCategory(7);
const TRANSPORTATION = balanceCategory(9);
const TECHNOLOGY = balanceCategory(19);

type Budget = { totals: BalanceTotals; rows: CategoryBalance[] };

// Keyed by participant, then fiscal year. A missing year means no budget recorded.
const budgets: Record<string, Record<number, Budget>> = {
  [ALEX]: {
    2026: {
      totals: { allocated_amount: money("4000.00"), spent_amount: money("967.75"), remaining_amount: signedMoney("3032.25") },
      rows: [
        { ...COMMUNITY, fiscal_year: 2026, allocated_amount: money("1500.00"), projected_amount: money("1200.00"), spent_amount: money("342.75"), remaining_amount: signedMoney("1157.25") },
        { ...CAMP, fiscal_year: 2026, allocated_amount: money("2000.00"), projected_amount: money("2000.00"), spent_amount: money("0.00"), remaining_amount: signedMoney("2000.00") },
        // Overspent on purpose: negative remainders are real data.
        { ...TECHNOLOGY, fiscal_year: 2026, allocated_amount: money("500.00"), projected_amount: money("500.00"), spent_amount: money("625.00"), remaining_amount: signedMoney("-125.00") },
      ],
    },
    2024: {
      totals: { allocated_amount: money("1000.00"), spent_amount: money("0.00"), remaining_amount: signedMoney("1000.00") },
      rows: [
        { ...CAMP, fiscal_year: 2024, allocated_amount: money("1000.00"), projected_amount: money("0.00"), spent_amount: money("0.00"), remaining_amount: signedMoney("1000.00") },
      ],
    },
  },
  [JORDAN]: {
    2026: {
      totals: { allocated_amount: money("800.00"), spent_amount: money("125.50"), remaining_amount: signedMoney("674.50") },
      rows: [
        { ...TRANSPORTATION, fiscal_year: 2026, allocated_amount: money("800.00"), projected_amount: money("600.00"), spent_amount: money("125.50"), remaining_amount: signedMoney("674.50") },
      ],
    },
  },
};

const expenses: ExpenseRecord[] = [
  {
    id: "00000000-0000-4000-8000-0000000000e1",
    participant_id: ALEX,
    fiscal_year: 2026,
    receipt_id: "00000000-0000-4000-8000-0000000000a1",
    category_id: COMMUNITY.category_id,
    category_name: COMMUNITY.category_name,
    other_category_desc: null,
    source_kind: "worker",
    vendor_name: "Example Bowling Lanes",
    start_date: "2026-05-14",
    end_date: null,
    total_amount: money("342.75"),
    covered_amount: money("342.75"),
    out_of_pocket_amount: money("0.00"),
    status: "confirmed",
    review_status: "reviewed",
    created_at: "2026-05-15T16:20:00Z",
  },
  {
    id: "00000000-0000-4000-8000-0000000000e2",
    participant_id: ALEX,
    fiscal_year: 2026,
    receipt_id: null,
    category_id: null,
    category_name: null,
    other_category_desc: null,
    source_kind: "worker",
    vendor_name: null,
    start_date: "2026-06-02",
    end_date: null,
    total_amount: money("48.00"),
    covered_amount: money("48.00"),
    out_of_pocket_amount: money("0.00"),
    status: "draft",
    review_status: "pending",
    created_at: "2026-06-02T19:05:00Z",
  },
  {
    id: "00000000-0000-4000-8000-0000000000e4",
    participant_id: ALEX,
    fiscal_year: 2026,
    receipt_id: "00000000-0000-4000-8000-0000000000a4",
    category_id: TECHNOLOGY.category_id,
    category_name: TECHNOLOGY.category_name,
    other_category_desc: null,
    source_kind: "worker",
    vendor_name: "Sample Electronics",
    start_date: "2026-08-19",
    end_date: null,
    total_amount: money("700.00"),
    covered_amount: money("625.00"),
    out_of_pocket_amount: money("75.00"),
    status: "confirmed",
    review_status: "reviewed",
    created_at: "2026-08-19T21:10:00Z",
  },
  {
    id: "00000000-0000-4000-8000-0000000000e5",
    participant_id: ALEX,
    fiscal_year: 2026,
    receipt_id: "00000000-0000-4000-8000-0000000000a5",
    category_id: CAMP.category_id,
    category_name: CAMP.category_name,
    other_category_desc: null,
    source_kind: "day_program_invoice",
    vendor_name: "Demo Day Camp",
    start_date: "2026-09-08",
    end_date: "2026-09-12",
    total_amount: money("400.00"),
    covered_amount: money("400.00"),
    out_of_pocket_amount: money("0.00"),
    status: "awaiting_worker_confirmation",
    review_status: "pending",
    created_at: "2026-09-13T14:00:00Z",
  },
  {
    id: "00000000-0000-4000-8000-0000000000e6",
    participant_id: ALEX,
    fiscal_year: 2026,
    receipt_id: null,
    category_id: COMMUNITY.category_id,
    category_name: COMMUNITY.category_name,
    other_category_desc: null,
    source_kind: "worker",
    vendor_name: "Example Cinema",
    start_date: "2026-10-03",
    end_date: null,
    total_amount: money("32.00"),
    covered_amount: money("32.00"),
    out_of_pocket_amount: money("0.00"),
    status: "voided",
    review_status: "not_required",
    created_at: "2026-10-03T18:45:00Z",
  },
  {
    id: "00000000-0000-4000-8000-0000000000e3",
    participant_id: JORDAN,
    fiscal_year: 2026,
    receipt_id: "00000000-0000-4000-8000-0000000000a3",
    category_id: TRANSPORTATION.category_id,
    category_name: TRANSPORTATION.category_name,
    other_category_desc: null,
    source_kind: "admin",
    vendor_name: "Sample City Transit",
    start_date: "2026-07-21",
    end_date: null,
    total_amount: money("150.50"),
    covered_amount: money("125.50"),
    out_of_pocket_amount: money("25.00"),
    status: "confirmed",
    review_status: "not_required",
    created_at: "2026-07-22T13:40:00Z",
  },
];

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function list<T>(items: T[]): ListResponse<T> {
  return { items, total: items.length, next_cursor: null };
}

const MONEY_PATTERN = /^\d+\.\d{2}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// Mirrors the API's checks: malformed ID 422, unknown 404, not assigned 403.
function assignedParticipant(id: string): ParticipantSummary {
  if (!UUID_PATTERN.test(id)) {
    throw new ApiError(422, [{ loc: ["path", "participant_id"], msg: "Input should be a valid UUID", type: "uuid_parsing" }]);
  }
  const participant = participants.find((entry) => entry.id === id);
  if (!participant) throw new ApiError(404, "Participant not found");
  if (!assignedIds.has(participant.id)) throw new ApiError(403, "Not assigned to this participant");
  return participant;
}

// Stand-in for BE-01, in integer cents. Only the fake backend does money math.
const cents = (amount: string) => BigInt(amount.replace(".", ""));
function toMoney(value: bigint): Money {
  const digits = value.toString().padStart(3, "0");
  return money(`${digits.slice(0, -2)}.${digits.slice(-2)}`);
}

// No caps are confirmed, so only the category's remaining allocation limits coverage.
function split(participantId: string, fiscalYear: number, categoryId: string | null, requested: Money): CoverageEstimate | null {
  const row = budgets[participantId]?.[fiscalYear]?.rows.find((entry) => entry.category_id === categoryId);
  if (!row) return null;
  const remaining = cents(row.remaining_amount);
  const available = remaining > BigInt(0) ? remaining : BigInt(0);
  const covered = cents(requested) < available ? cents(requested) : available;
  return {
    requested_amount: requested,
    covered_amount: toMoney(covered),
    out_of_pocket_amount: toMoney(cents(requested) - covered),
    remaining_allocated_budget: toMoney(available - covered),
    remaining_category_cap: null,
  };
}

const issue = (field: string, msg: string): ValidationIssue => ({ loc: ["body", field], msg, type: "value_error" });

function estimate(body: Record<string, unknown>): CoverageEstimate {
  const participant = assignedParticipant(String(body.participant_id));
  const requested = String(body.requested_amount);
  if (!MONEY_PATTERN.test(requested)) throw new ApiError(422, [issue("requested_amount", "Enter an amount with two decimal places.")]);
  const result = split(participant.id, Number(body.fiscal_year), String(body.category_id), money(requested));
  if (!result) throw new ApiError(404, `No allocation is recorded for this category in FY ${body.fiscal_year}.`);
  return result;
}

const SERVER_OWNED = ["fiscal_year", "covered_amount", "out_of_pocket_amount", "status", "review_status"];

function createExpense(body: Record<string, unknown>): ExpenseRecord {
  const participant = assignedParticipant(String(body.participant_id));
  const issues = SERVER_OWNED.filter((field) => field in body).map((field) => issue(field, "This field is set by the server."));
  const text = (field: string) => (typeof body[field] === "string" ? (body[field] as string) : null);

  const startDate = text("start_date") ?? "";
  if (!DATE_PATTERN.test(startDate) || Number.isNaN(Date.parse(startDate))) issues.push(issue("start_date", "Enter a valid date."));
  const total = text("total_amount") ?? "";
  if (!MONEY_PATTERN.test(total)) issues.push(issue("total_amount", "Enter an amount with two decimal places."));
  // Mirrors confirmed_amount_positive so the amount field's server-error path can be exercised; API-02 decides drafts.
  else if (cents(total) === BigInt(0)) issues.push(issue("total_amount", "Enter an amount greater than zero."));

  const category = catalog.find((entry) => entry.id === body.category_id) ?? null;
  const description = text("other_category_desc");
  if (body.category_id != null && !category) issues.push(issue("category_id", "Choose a category from the list."));
  if (description !== null && description.trim() === "") issues.push(issue("other_category_desc", "Describe the expense or leave it out."));
  if (category?.requires_description && !description?.trim()) issues.push(issue("other_category_desc", "Describe what this expense was for."));
  if (category && category.subcategories.length > 0 && !category.subcategories.some((entry) => entry.id === body.subcategory_id)) {
    issues.push(issue("subcategory_id", "Choose a subcategory for this category."));
  }
  if (body.subcategory_id != null && !category?.subcategories.length) issues.push(issue("subcategory_id", "This category has no subcategories."));
  if (body.receipt_id != null && !UUID_PATTERN.test(String(body.receipt_id))) issues.push(issue("receipt_id", "Input should be a valid UUID"));
  if (issues.length > 0) throw new ApiError(422, issues);

  // shortcut: calendar year, the same provisional boundary as selection.ts; API-02 derives it server-side.
  const fiscalYear = Number(startDate.slice(0, 4));
  const coverage = split(participant.id, fiscalYear, category?.id ?? null, money(total));
  const record: ExpenseRecord = {
    id: crypto.randomUUID(),
    participant_id: participant.id,
    fiscal_year: fiscalYear,
    receipt_id: text("receipt_id"),
    category_id: category?.id ?? null,
    category_name: category?.name ?? null,
    other_category_desc: description,
    source_kind: "worker",
    vendor_name: text("vendor_name"),
    start_date: startDate,
    end_date: null,
    total_amount: money(total),
    // Without an allocation row nothing is covered; creating never fails on coverage.
    covered_amount: coverage?.covered_amount ?? money("0.00"),
    out_of_pocket_amount: coverage?.out_of_pocket_amount ?? money(total),
    status: "draft",
    review_status: "not_required",
    created_at: new Date().toISOString(),
  };
  expenses.push(record);
  return record;
}

const RECEIPT_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];
// FILE-01's provisional default, enforced here so the 413 path can be exercised.
const RECEIPT_MAX_BYTES = 10 * 1024 * 1024;

// Runs in the browser. A file named with "upload-fail" fails to upload; "ocr-fail" uploads but can't be read.
export const fixtureUpload: UploadTransport = async (_path, form, onProgress) => {
  const file = form.get("file");
  const participant = assignedParticipant(String(form.get("participant_id")));
  if (!(file instanceof File)) throw new ApiError(422, [issue("file", "Field required")]);
  for (const fraction of [0.2, 0.45, 0.7, 1]) {
    await new Promise((resolve) => setTimeout(resolve, 300));
    onProgress(fraction);
  }
  if (file.name.includes("upload-fail")) throw new ApiError(503, "Receipt storage is unavailable.");
  if (!RECEIPT_TYPES.includes(file.type)) throw new ApiError(415, "Upload a PDF, JPEG, PNG, or Word document.");
  if (file.size > RECEIPT_MAX_BYTES) throw new ApiError(413, "Receipts can be at most 10 MB.");
  const ocrStatus: OcrStatus = file.type.includes("word") ? "skipped" : file.name.includes("ocr-fail") ? "failed" : "pending";
  return {
    id: crypto.randomUUID(),
    participant_id: participant.id,
    content_type: file.type,
    byte_size: file.size,
    ocr_status: ocrStatus,
    created_at: new Date().toISOString(),
  } satisfies Receipt;
};

export const fixtureTransport: ApiTransport = async (path, body) => {
  const url = new URL(path, "http://fixtures.local");
  const fiscalYear = Number(url.searchParams.get("fiscal_year"));

  if (body !== undefined) {
    const fields = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
    if (url.pathname === "/coverage") return estimate(fields);
    if (url.pathname === "/expenses") return createExpense(fields);
    throw new ApiError(501, `No fixture for POST ${url.pathname}`);
  }

  if (url.pathname === "/participants") return list(participants.filter((entry) => assignedIds.has(entry.id)));
  if (url.pathname === "/categories") return list(catalog);

  const match = url.pathname.match(/^\/participants\/([^/]+)\/(balances|expenses)$/);
  if (match) {
    const participant = assignedParticipant(decodeURIComponent(match[1]));
    if (match[2] === "balances") {
      const budget = budgets[participant.id]?.[fiscalYear];
      return { ...list(budget?.rows ?? []), totals: budget?.totals ?? null } satisfies CategoryBalanceList;
    }
    // API-02 orders by start_date descending.
    const rows = expenses.filter((row) => row.participant_id === participant.id && row.fiscal_year === fiscalYear);
    return list(rows.toSorted((a, b) => b.start_date.localeCompare(a.start_date)));
  }

  // Unknown paths act like an unbuilt route instead of returning fake data.
  throw new ApiError(501, `No fixture for ${url.pathname}`);
};
