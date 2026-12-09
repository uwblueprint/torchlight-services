// Fictional data only. Output still goes through parse.ts, so fixtures can't drift.
// The session is a passport worker assigned to the first two participants.
import type { ApiTransport } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type {
  BalanceTotals,
  CategoryBalance,
  CategoryBalanceList,
  ExpenseRecord,
  ListResponse,
  Money,
  ParticipantSummary,
  SignedMoney,
} from "@/lib/api/types";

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

const COMMUNITY = {
  category_id: "00000000-0000-4000-8000-0000000000c4",
  category_code: "p1-04",
  category_name:
    "Community activities e.g. participation in sporting/recreational activities, museums, park admissions, bowling, movies, etc.",
};
const CAMP = { category_id: "00000000-0000-4000-8000-0000000000c7", category_code: "p1-07", category_name: "Camp" };
const TRANSPORTATION = {
  category_id: "00000000-0000-4000-8000-0000000000c9",
  category_code: "p1-09",
  category_name: "Transportation provided by agency, taxis, parking, public transit (not annual)",
};
const TECHNOLOGY = { category_id: "00000000-0000-4000-8000-000000000c19", category_code: "p1-19", category_name: "Technology" };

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

export const fixtureTransport: ApiTransport = async (path) => {
  const url = new URL(path, "http://fixtures.local");
  const fiscalYear = Number(url.searchParams.get("fiscal_year"));

  if (url.pathname === "/participants") return list(participants.filter((entry) => assignedIds.has(entry.id)));

  const match = url.pathname.match(/^\/participants\/([^/]+)\/(balances|expenses)$/);
  if (match) {
    const participant = assignedParticipant(decodeURIComponent(match[1]));
    if (match[2] === "balances") {
      const budget = budgets[participant.id]?.[fiscalYear];
      return { ...list(budget?.rows ?? []), totals: budget?.totals ?? null } satisfies CategoryBalanceList;
    }
    return list(expenses.filter((row) => row.participant_id === participant.id && row.fiscal_year === fiscalYear));
  }

  // Unknown paths act like an unbuilt route instead of returning fake data.
  throw new ApiError(501, `No fixture for ${url.pathname}`);
};
