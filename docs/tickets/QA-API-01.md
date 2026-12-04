# QA-API-01 — Authorization matrix and integration test suite

**Area:** Testing (API security and integration)
**Depends on:** API-01, API-02, FILE-01, REVIEW-01, SHIFT-01, INVOICE-01, REPORT-01,
AUDIT-ARCHIVE-01, AUTH-01, AUDIT-LOG-01; INFRA-02 (CI already runs a live PostgreSQL service)
**Blocks:** production readiness; the release checklist needs this suite green

## Context

Each ticket lands its own tests, and they are good ones: AUTH-01 covers token verification and
role guards, API-01 covers 401/403/shape for one endpoint, DB-01 covers constraints and the
append-only trigger, and CI already applies, reverses, and diffs migrations against a real
Postgres 16 before running `pytest`.

What no ticket owns is the property that makes authorization trustworthy: **the same request
matrix applied to every endpoint, and cross-participant isolation**. Today, adding a route with
`Depends(require_active_staff)` where it should be `require_admin` passes every existing test.
That is the gap this ticket closes, before the pilot rather than after it.

## Scope

1. **Table-driven authorization matrix.** One parameterized test enumerates every registered route
   (read from the FastAPI app's routes, path parameters filled from fixtures) crossed with four
   callers — anonymous, worker assigned to the participant, worker *not* assigned, admin — and
   asserts the expected status. The expected matrix is a literal table in the test file, with one
   row per `(method, path)`; a route that is registered but missing from the table **fails the
   suite**, so a new endpoint cannot be added without stating who may call it.
2. **Cross-participant isolation.** A second parameterized test creates two participants with
   separate assignments, each with an expense, a receipt, and a shift, and asserts that worker A
   cannot read, list, update, void, or archive anything belonging to participant B — expected 404
   (outside scope) rather than 403 wherever the ticket documents that choice, consistently
   asserted per route.
3. **Worker-scope widening attempts.** Query-parameter bypasses: `?worker_id=`, `?participant_id=`
   for someone else, `?fiscal_year=` out of range, a receipt id from another participant in a URL,
   and a forged signed token (wrong receipt id, expired, tampered HMAC). Each must fail closed.
4. **Fixture builders.** `tests/factories.py` with synthetic participants, budgets, allocations,
   categories, staff users, assignments, expenses, shifts, and receipts, built inside the test's
   transaction and rolled back. No real names, emails, or amounts from source documents
   (decisions.md 6).
5. **Strict integration discipline.** `CI` already fails when `TEST_DATABASE_URL` is missing. Add
   the inverse guard: in CI, an integration test that *skips* fails the run, so a fixture mistake
   cannot turn the suite green. Local runs keep skipping when the database is absent.
6. **Security regression tests** beyond the matrix: no secrets in any response or log record
   (assert on captured logs for a token and a receipt's bytes), 413/415/422 paths return structured
   errors without stack traces, and the OpenAPI schema is not exposed outside development.
7. **Migration guard.** Keep CI's `alembic upgrade/downgrade/check` and add a test that every
   `one_of(...)` constraint in the models appears in the migrated schema, so a model/constraint
   drift is caught by a named assertion rather than by `alembic check` alone.

## Out of scope

- Unit-level coverage of business arithmetic; each ticket owns that.
- Performance/load testing, fuzzing, or an external penetration test.
- Frontend end-to-end tests (a separate ticket if the team wants Playwright later).
- Coverage thresholds. The matrix and isolation suites are the gate; a percentage is not.
- Authenticated flows against a real identity provider; AUTH-02 owns provider verification.

## Acceptance criteria

- Given a new route registered without a row in the matrix table, then the suite fails with the
  route named.
- Given `Depends(require_active_staff)` on an admin-only route, then the matrix test fails (worker
  gets 200 where the table expects 403) before review does.
- Given worker A requesting participant B's expense, receipt, shift, invoice, and archive, then
  every call returns the documented denial status and no data.
- Given a tampered or expired signed URL, then 403 and no file bytes are returned.
- Given a CI run where an integration test would skip, then the run fails.
- Given the full suite locally without `TEST_DATABASE_URL`, then unit tests pass and integration
  tests skip with a clear reason.
- Given any response body or captured log line from the matrix, then it contains no token, password,
  receipt bytes, or OCR text.

## Testing

This ticket *is* the testing work; its own verification is the suite running against CI's Postgres
service and failing when a route row is removed from the matrix (checked manually in review, and by
the deliberate-break test below).

- Add one test that mutates the matrix table in memory and asserts the harness reports a mismatch,
  proving the guard is live rather than decorative.
- Run the suite against the Docker Compose database locally to confirm parity with CI.

## Open decisions

- Denial status for out-of-scope rows: 404 (existence hidden) is the proposed default, and routes
  that already documented 403 must be reconciled in this ticket rather than left inconsistent.
- Whether the matrix should also assert response *shape* per role, not just the status code.
- Whether to add Playwright end-to-end coverage as a follow-on.

## References

- [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) — the live PostgreSQL service and
  migration gate this builds on.
- [`backend/tests/conftest.py`](../../backend/tests/conftest.py) — the existing CI guard.
- [`docs/tickets/AUTH-01.md`](AUTH-01.md) — the authorization primitives under test.
