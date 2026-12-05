# AUDIT-LOG-01 — Audit event persistence and the audit read API

**Area:** API (audit trail)
**Depends on:** DB-01 (`audit_events`, append-only trigger), AUTH-01 (actor identity)
**Blocks:** REVIEW-01, INVOICE-01, REPORT-01, AUDIT-ARCHIVE-01, FE-02 (training
acknowledgement), FE-11, FE-12, FE-13

## Context

AUTH-01 already writes invitation events through `record_event()` in `app/services/audit.py`, in
the same transaction as the change it describes, and DB-01's migration makes `audit_events`
append-only (UPDATE and DELETE rejected by trigger). That is the narrow slice the session work
needed.

What is missing is everything that makes an audit trail usable and consistent: a defined set of
action names instead of ad-hoc strings, sanitization of `safe_details` enforced in one place, a
read API for the history panels, and the training acknowledgement that FE-02 renders and the API
currently hardcodes to `null` (`app/api/v1/endpoints/users.py`) while its POST returns 501.

Without this ticket every write ticket invents its own event names and its own notion of "safe"
details, and the audit trail becomes a log with no contract.

## Scope

1. **Action registry.** A module-level catalog (`app/services/audit_actions.py`) of the actions
   this product records, as constants and an enum, with the owning ticket in a docstring:
   `user.invited`, `user.invitation_resent`, `user.training_acknowledged`, `user.suspended`,
   `participant.budget_updated`, `participant.allocation_updated`, `expense.created`,
   `expense.updated`, `expense.confirmed`, `expense.rejected`, `expense.voided`,
   `expense.reviewed`, `expense.invoice_updated`, `receipt.uploaded`, `receipt.ocr_completed`,
   `receipt.ocr_failed`, `export.generated`, `export.failed`, `archive.generated`. Recording an
   action outside the registry raises, so a typo cannot create a phantom history.
2. **Entity types.** `user`, `participant`, `expense`, `receipt`, `shift`, `export`, `archive` —
   validated against the same registry.
3. **Sanitization.** One helper enforces the DB-01 rule before insert: `safe_details` is a flat
   dict of scalars, keys matching `token|password|secret|authorization|cookie|ocr_text|bytes` are
   rejected, strings are truncated to a documented length, and nested structures are flattened or
   refused. The intent is that no caller has to remember the rule, and a test proves that a
   violator fails rather than silently writing receipt text into the trail.
4. **Transaction integration.** `record_event()` keeps its current shape (append in the caller's
   session; the caller commits) so an event never describes a change that rolled back. Document
   the rule in the module: **the event and the change share one commit**. A request id is captured
   from middleware into `audit_events.request_id`.
5. **Read API.** `GET /api/v1/audit-events` — admin only — filters `entity_type`, `entity_id`,
   `actor_id`, `action`, `from`, `to`; ordered `occurred_at DESC, id`; `{items, total,
   next_cursor}` with an opaque cursor; each row returns actor display name, action, entity,
   timestamp, and `safe_details`. No endpoint offers update or delete, matching the trigger.
6. **Training acknowledgement.** Migration `0002` adds `users.training_acknowledged_at
   (timestamptz, null)`; `POST /api/v1/users/me/training-acknowledgement` records it
   idempotently (a second call returns the first timestamp and writes no second event) and emits
   `user.training_acknowledged`; `GET /api/v1/users/onboarding` returns the timestamp instead of
   the hardcoded `null`, and `training_material` gains a `training_material_version` so a later
   material change does not imply everyone acknowledged the new one.
7. **Retention.** Stated rather than built: events are kept for the life of the deployment;
   pruning is out of scope because append-only audit history is the point. Any retention change is
   a recorded decision first.

## Out of scope

- Log shipping, dashboards, or alerting on audit events.
- Reading audit data into the monthly Ministry workbook.
- Audit of read access (who viewed a receipt); only state changes are recorded.
- Pruning, archiving, or exporting audit history itself (AUDIT-ARCHIVE-01 covers receipts).
- Authentication events in the identity provider (sign-in history lives there).

## Acceptance criteria

- Given any write endpoint from API-02, REVIEW-01, INVOICE-01, FILE-01, OCR-02, REPORT-01, or
  AUDIT-ARCHIVE-01, then exactly one event is written and it shares the change's transaction; a
  forced rollback leaves neither.
- Given `record_event(action="expense.approved")` (not in the registry), then the call raises and
  nothing is written.
- Given `safe_details={"receipt_text": "..."}`, then the call raises; given an over-long string,
  then it is truncated to the documented limit.
- Given an admin, when `GET /audit-events?entity_type=expense&entity_id=X`, then only that
  expense's events return, newest first; a worker gets 403 and an anonymous caller 401.
- Given `POST /users/me/training-acknowledgement` twice, then both return the same timestamp and
  one event exists.
- Given an acknowledged user, then `GET /users/onboarding` reports their timestamp, and an
  unacknowledged user still reports `null`.
- Given a direct `UPDATE`/`DELETE` on `audit_events`, then PostgreSQL still rejects it (DB-01
  regression test).

## Testing

- Unit tests: registry validation, sanitizer rejection and truncation, the read endpoint's filters
  and ordering with a fake session.
- Integration tests on live PostgreSQL: rollback leaves no event, the append-only trigger still
  fires, idempotent acknowledgement, and the onboarding field flipping from `null` to a timestamp.
- AUTH-01's existing invitation tests must keep passing unchanged; this ticket adds to that path,
  it does not rewrite it.

## Open decisions

- The truncation length for summary strings and whether an attempt-to-log-sensitive-data should
  fail the request or be dropped with a server-side warning. Fail closed is the proposed default.
- Whether the acknowledgement needs a per-version row rather than one timestamp (the material
  version field exists so this can be revisited without a data migration).

## References

- [`app/services/audit.py`](../../backend/app/services/audit.py) — the helper this ticket finishes.
- [`docs/tickets/DB-01.md`](DB-01.md) — `audit_events`, append-only trigger.
- [`docs/tickets/AUTH-01.md`](AUTH-01.md) — the first writer.
