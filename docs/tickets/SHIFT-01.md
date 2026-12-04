# SHIFT-01 — Hours and mileage logging

**Area:** API (worker shifts)
**Depends on:** DB-01 (`shift_logs`), AUTH-01 (worker identity, assignment boundary),
AUDIT-LOG-01 (corrections)
**Blocks:** FE-06; REPORT-01 may later include hours (not in the MVP export)

## Context

`shift_logs` exists with careful constraints: `shift_end > shift_start` when both are present,
`shift_end` requires `shift_start`, `mileage_km >= 0`, and at least one of a shift or mileage
(`has_shift_or_mileage`) so a row can never be empty. `status` is deliberately a free Text column
with no CHECK and no default, because the allowed values are unconfirmed.

No endpoint writes it. FE-06 has a form for "hours & mileage" and a proposed contract
(`GET/POST/PATCH /api/v1/shifts`). The research notes also warn against inventing mileage rates or
meal rules, so this ticket records distance and time, and computes hours — nothing else. Rates,
reimbursement amounts, and approval policy stay out.

## Scope

1. **`POST /api/v1/shifts`** — `participant_id`, `service_date`, `shift_start`, `shift_end`,
   `mileage_km`, `notes`. Workers may log only for a participant with an open assignment; admins
   may log for anyone.
   - Times arrive as ISO 8601 with an offset and are stored as `timestamptz` (UTC). The offset is
     required, not assumed: a log written in one zone must not silently shift.
   - `service_date` is required even when times are present; it is the day the work or trip
     belongs to for reporting, and a shift that crosses midnight would otherwise have no single
     answer. If a client omits it, derive it from the start time in the supplied offset.
   - Validations: end after start, duration at most 24 hours, mileage at most two decimals and
     within `Numeric(10,2)`, no negative values, and either times or mileage present (the DB
     constraints are the backstop, the API returns field-level 422s).
   - `status` starts at `logged` (proposed; see open decisions).
2. **`GET /api/v1/shifts`** — filters `fiscal_year`, `from`, `to`, `participant_id`,
   `worker_id` (admin only), `status`; worker-scoped to their own rows and their assigned
   participants; `{items, total, next_cursor}`, ordered `service_date DESC, id`. Each row returns
   the derived `hours` (`shift_end − shift_start`, `None` for a mileage-only row) so the client
   never does timestamp arithmetic, plus `mileage_km` as a decimal string.
3. **`PATCH /api/v1/shifts/{id}`** — allowed while `status='logged'`, by the owning worker or an
   admin; the same validations apply, and changing times changes the derived hours. Every
   correction writes `shift.updated` with the names of the changed fields (not the full row).
   A shift whose status is past `logged` (approved, exported) is 409: correct it with a new entry
   or an explicit admin void, not by rewriting history.
4. **`POST /api/v1/shifts/{id}/void`** — admin only, sets `voided`; rows are never deleted, so a
   reporting export can be reconciled after the fact.
5. **Fiscal year.** Filtering uses the one shared helper (`app/services/fiscal.py`, from API-02)
   applied to `service_date`; this ticket must not define a second boundary.
6. **No money.** No mileage rate, no reimbursement amount, no per-diem or meal logic is stored or
   computed. The schema has no rate column and this ticket does not add one.

## Out of scope

- Mileage rates, reimbursement, or converting kilometres to dollars.
- Overtime, break deductions, rounding rules, or shift approval workflows beyond the status
  transitions above.
- Scheduling or planned shifts (that is `activity_plans`, unowned for now).
- Including hours in the monthly Ministry workbook; the template does not ask for them, and
  REPORT-01 stays receipt/expense based.
- GPS or route tracking.

## Acceptance criteria

- Given a worker with an open assignment, when logging a shift with both times, then 201, the row
  is stored in UTC, and `hours` equals the duration.
- Given `shift_end` before `shift_start`, then 422 on `shift_end`.
- Given neither times nor mileage, then 422 (and the DB constraint would reject it).
- Given a mileage-only entry, then `hours` is `null` and `mileage_km` is returned as a
  two-decimal string.
- Given a timestamp without an offset, then 422 rather than a silent server-local interpretation.
- Given an unassigned participant, then 403 for a worker and 201 for an admin.
- Given a worker's list request, then only their own rows and their assigned participants' rows
  appear; no `worker_id` filter can widen that.
- Given a shift with status `exported`, then `PATCH` is 409 and `/void` still works for an admin.
- No response contains a rate, a dollar amount derived from mileage, or a rounded hour total.

## Testing

- Unit tests with a fake session: authorization matrix, validation messages, hours derivation
  (including DST-crossing timestamps supplied with offsets), response formatting.
- Integration tests on live PostgreSQL: the four CHECK constraints through the API, timezone
  round-trip (`stored UTC` reads back the same instant), cursor paging on a shared date, and audit
  rows on update and void.
- No real participant or staff data; fixtures create synthetic users and participants.

## Open decisions

- Allowed `status` values. Proposed `logged`, `approved`, `exported`, `voided`; until Torchlight
  confirms, the API validates against this set and no DB CHECK is added (DB-01 deliberately left
  the column open).
- Whether a worker can log a shift for a participant they are no longer assigned to (retroactive
  entry after an assignment ends).
- Whether overlapping shifts for the same worker should be rejected; this ticket does not reject
  them, because a split shift and a data-entry mistake look identical without a policy.

## References

- [`docs/tickets/DB-01.md`](DB-01.md) — `shift_logs` constraints and the unconfirmed status column.
- [`docs/tickets/FE-06.md`](FE-06.md) — the client and its timezone requirement.
- [`docs/tickets/API-02.md`](API-02.md) — the shared fiscal-year helper.
