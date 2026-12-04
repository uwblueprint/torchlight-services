# API-02 — The expense ledger

**Area:** API (expense writes and balances)
**Depends on:** DB-01 (`expenses`, `receipts`, `category_allocations`), BE-01 (`BudgetCalculator`),
AUTH-01 (session, participant assignment boundary), AUDIT-LOG-01 (event persistence)
**Blocks:** REVIEW-01 (corrections need rows to correct), INVOICE-01 (overages are expense
columns), FE-05, FE-10, FE-12; balances also feed FE-04 / FE-07 / FE-09

## Context

`POST /api/v1/expenses` returns 501 with a TODO naming everything this ticket is: validate
participant scope, create a draft, use BE-01 for coverage, apply the approved ledger timing rules,
preserve ownership/source, and write an audit event.

The pieces exist in isolation. DB-01 shipped the table with unusually specific constraints —
`covered_amount + out_of_pocket_amount = total_amount`, a confirmed expense must have a positive
total and a `category_id`, a subcategory must belong to its category, and three indexes exist for
balances and the review queue. BE-01 shipped a `Decimal`-only calculator with tests. Nothing calls
it from the API, and no endpoint reads an expense back, so the ledger is a schema and a calculator
with no route between them.

This is the central write path of the product: every other backend ticket either feeds it
(receipts, OCR, shifts) or reports on it (invoices, exports, the dashboard).

## Scope

1. **`POST /api/v1/expenses` (and a list body for FE-05's batch entry).** Accepted fields:
   `participant_id`, `start_date`, `end_date`, `vendor_name`, `receipt_number`, `ticket_count`,
   `total_amount`, `category_id`, `subcategory_id`, `other_category_desc`, `receipt_id`,
   `source_kind`, `family_informed_note`. Rejected from the client: `fiscal_year`,
   `covered_amount`, `out_of_pocket_amount`, `status`, `review_status`.
   - `fiscal_year` is derived server-side from `start_date` by one helper
     (`app/services/fiscal.py`) that SHIFT-01 and the reports also call, so the boundary is
     defined once. The boundary itself is still unconfirmed (DB-01 open decision); the helper
     encodes the provisional calendar year and says so in a comment.
   - Coverage is computed **at creation** by `BudgetCalculator.calculate_expense_split()` from the
     participant's remaining allocation and the category's spent amount for that fiscal year,
     inside the same transaction that reads them. The client's preview (FE-07) is only a preview.
   - Rows are created as `status='draft'`, `review_status='not_required'`. A missing category is
     allowed on a draft (DB-01 decision 2) and blocks confirmation.
2. **`GET /api/v1/expenses`.** Filters: `participant_id`, `fiscal_year`, `status`,
   `review_status`, `category_id`, `reviewed_by_id`, `has_out_of_pocket` (bool),
   `from`/`to` on `start_date`, `cursor`. Response is the `{items, total, next_cursor}` shape the
   frontend already parses, amounts as decimal strings, ordered `start_date DESC, id`. Workers see
   only expenses for participants they have an **open** assignment for; admins see everything. The
   cursor is opaque and stable (`start_date`, `id`), not an offset.
3. **`PATCH /api/v1/expenses/{id}`.** Field corrections, allowed only while `status='draft'` or
   `awaiting_worker_confirmation`, and only by the submitting worker (own draft) or an admin.
   Recomputes coverage when the amount or category changes. A confirmed expense is immutable
   except for review and invoice fields: 409 with a message pointing at void-and-re-enter
   (DB-01's documented rule).
4. **Lifecycle endpoints.** `POST /api/v1/expenses/{id}/submit`,
   `/confirm`, `/reject`, `/void` — explicit transitions rather than a free-form status field:
   - `draft → awaiting_worker_confirmation` (submit)
   - `awaiting_worker_confirmation → confirmed | rejected` (worker or admin)
   - `draft | awaiting_worker_confirmation | confirmed → voided` (admin)
   - Confirm re-checks the budget: a category and a positive total are required (the CHECKs would
     fire anyway; the API returns 422 with the field name), and if headroom has fallen below the
     stored split the call returns 409 with the recalculated split. It never silently rewrites a
     confirmed amount.
   - `voided` is terminal; the row stays visible in lists and balances exclude it.
5. **`GET /api/v1/participants/{id}/balances?fiscal_year=`.** Per category: `allocated_amount`,
   `spent_amount` (confirmed only), `pending_amount` (draft + awaiting), `remaining_amount`
   (`allocated − spent`, floored at zero for display but returned as computed), plus participant
   totals. One grouped query over `category_allocations` and `expenses`, not a per-category loop.
   Participant scope is checked through `participant_assignments` (open row), never a client id.
6. **Money and errors.** All amounts are decimal strings with two places; floats, NaN, and
   negatives are 422. Currency errors from BE-01's `TypeError`/`ValueError` are translated to
   field-level 422s, not 500s. Over-allocation is not an error: the split puts the remainder in
   `out_of_pocket_amount`, which is the product's whole point.
7. **Audit.** `expense.created`, `expense.updated`, `expense.submitted`, `expense.confirmed`,
   `expense.rejected`, `expense.voided`, written in the same transaction; the confirmed/voided
   events carry the safe numeric snapshot.

## Out of scope

- Creating expenses from OCR output; REVIEW-01 attaches a receipt and a human decides.
- The review workflow and category correction rules (REVIEW-01).
- Invoice payer/status (INVOICE-01).
- Participant and budget writes, the dashboard aggregate, and the participant *directory* reads:
  still owned by API-01's remaining scope.
- Submitting or syncing anything to PassportONE (decisions.md 4).
- Deleting expenses. Void instead, so history stays.
- Deciding which statuses count toward `spent_amount` beyond the confirmed-only rule stated above
  — that is a ledger-timing decision still marked unconfirmed.

## Acceptance criteria

- Given an admin and a valid body, when `POST /expenses`, then 201 with a draft whose
  `covered + out_of_pocket = total` and whose `fiscal_year` matches `start_date`.
- Given a request that includes `fiscal_year` or `covered_amount`, then 422 naming the field as
  server-owned.
- Given a worker and an unassigned participant, then 403; given no token, 401.
- Given a worker's own draft, then `PATCH` succeeds; given another worker's draft, then 404 (not
  403 — the row is outside their scope).
- Given a confirmed expense, then `PATCH` of `total_amount` is 409 and `/void` still works.
- Given confirmation with no `category_id`, then 422 on `category_id`.
- Given headroom of $50 and a $200 request, then `covered` is $50 and `out_of_pocket` is $150.
- Given confirmation after headroom dropped, then 409 with the current split, and the stored row is
  unchanged.
- Given two categories with confirmed expenses, then balances reconcile exactly with the sum of
  `covered_amount`, and pending expenses appear only in `pending_amount`.
- Given any write, then exactly one audit event exists and a rolled-back transaction leaves none.

## Testing

- Unit tests with a fake session: authorization matrix (anon/worker-own/worker-other/admin),
  request-field rejection, error translation, response shape and money formatting.
- Integration tests on live PostgreSQL (rolled back): coverage split against real allocations,
  balance aggregation and rounding, confirmed-needs-category constraint, void history, cursor
  paging with duplicate `start_date` values.
- `tests/test_budget_calculator.py` already covers the arithmetic; this ticket tests the wiring,
  not the maths, and must not duplicate it.

## Open decisions

- Fiscal-year boundary and which statuses count as spent (DB-01 open decisions 1–2).
- Whether a worker may edit a draft after submitting it, or must ask an admin.
- Batch size limit for FE-05's list body.

## References

- [`docs/tickets/DB-01.md`](DB-01.md) — expense constraints and the void-not-edit rule.
- [`docs/tickets/API-01.md`](API-01.md) — the read-side helpers and the remaining participant reads.
- [`docs/tickets/FE-05.md`](FE-05.md), [`docs/tickets/FE-10.md`](FE-10.md) — the clients.
