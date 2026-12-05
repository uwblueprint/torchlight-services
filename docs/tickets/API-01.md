# API-01 — Admin read APIs: the team directory

**Area:** API (read endpoints)
**Depends on:** AUTH-01 (staff session, `require_admin`), DB-01 (`users`,
`participant_assignments`)
**Blocks:** FE-02 (the directory renders from this, not from fixtures), FE-09 / FE-10 (the same
shape for participant reads), FE-04 / FE-07 / FE-08 (see *Remaining scope* — those reads are
this ticket's, not built yet)

## Context

FE-01 defined `GET /users/onboarding` in the fixture layer
(`frontend/src/lib/api/fixtures.ts`), and FE-02 renders `/admin/team` from it. Every part of
that contract is validated on the frontend (`parse.ts`, `OnboardingOverview`), but the endpoint
itself was never written: the directory only works while the mocks are compiled in, and with
mocks off the fetch 404s.

The gap existed because the contract was invented from the frontend side and no backend ticket
claimed it. AUTH-01 delivered the session lookup and the invitation *writes*; DB-01 delivered the
tables. Reading "every staff member plus their onboarding state" fell between the two, so this
ticket takes it. It is deliberately narrow: one admin-only read that unblocks the largest
frontend ticket, in the shape the client already parses.

## Delivered here

`GET /api/v1/users/onboarding` — administrator only (`require_admin`), so a passport worker gets
403 and an anonymous caller 401.

```json
{
  "users": {
    "items": [
      {
        "id": "0f2c…",
        "display_name": "Dana Whitfield",
        "email": "dana@torchlight.example",
        "role": "passport_worker",
        "status": "invited",
        "invited_at": "2026-11-30T18:04:11Z",
        "open_assignment_count": 0,
        "training_acknowledgement": null
      }
    ],
    "total": 1,
    "next_cursor": null
  },
  "approved_email_domains": ["torchlight.example"],
  "training_material": "Privacy, receipts, and expense expectations",
  "resend_available": false
}
```

Notes on the fields:

- `invited_at` is the row's creation time. An invitation is recorded as an `invited` row
  (AUTH-01), so creation and invitation are the same event; there is no separate invite table.
- `open_assignment_count` counts `participant_assignments` rows with `ended_at IS NULL` for that
  user, in one grouped query — not one query per row.
- `training_acknowledgement` is always `null`. Recording an acknowledgment is the 501 stub that
  AUDIT-LOG-01 replaces; returning a shaped `null` now keeps the client parser honest.
- `resend_available` is `false` until AUTH-02 can deliver mail. The resend endpoint exists and
  records the admin's retry, but offering "resend" while nothing is sent would promise an email
  the platform cannot deliver.
- `approved_email_domains` is the API's own allowlist (`STAFF_EMAIL_DOMAINS`). When it is empty,
  every invitation is refused with 422, so an empty array here explains why the invite form
  cannot succeed.
- `training_material` is the material name the checklist refers to. The copy lives in the API so
  the frontend does not carry its own version of it; AUDIT-LOG-01 owns the record behind it.

Ordering is `display_name`, then `id` for stability. There is no pagination: Torchlight has a few
dozen staff and the client filters and sorts in memory, so `next_cursor` stays `null` until a page
size is actually needed.

## Remaining scope of this ticket (not implemented)

Naming these here so the gap that produced this ticket does not reappear. Each is blocked on
confirmed contracts, not on this endpoint:

- Participant reads and per-participant balances (FE-04, FE-07, FE-09, FE-10).
- `GET /api/v1/dashboard/summary?fiscal_year=` aggregate (FE-08).
- Any per-member detail read: FE-02's detail page finds its member in the overview response, so
  no `GET /users/{id}` exists yet.
- Pagination, filtering, and server-side sorting for the directory.

Participant-scoped reads must go through the assignment boundary (`ended_at IS NULL`) rather than
trusting a client-supplied id (DB-01, AUTH-01).

## Acceptance criteria

- Given an active admin, when `GET /api/v1/users/onboarding` is called, then 200 with the shape
  above, one entry per `users` row, ordered by display name.
- Given a passport worker, when the same endpoint is called, then 403; unauthenticated is 401.
- Given a worker with two open assignments and one ended assignment, then
  `open_assignment_count` is 2.
- Given `STAFF_EMAIL_DOMAINS` unset, then `approved_email_domains` is `[]` and `resend_available`
  remains `false`.
- Given the frontend with mocks off, then `/admin/team` lists real rows and `/admin/team/[id]`
  opens a member.

## Testing

- `tests/test_users_directory.py` — authorization (401 / 403 / 200), exact response shape, count
  merging, empty directory, and `resend_available: false`, against a fake session.
- `tests/integration/test_directory_api.py` — the real query against live PostgreSQL: counts from
  open versus ended assignments, ordering, and the admin-only guard, in a rolled-back
  transaction. Skipped without `TEST_DATABASE_URL`, refused in CI without it.

## References

- [`docs/tickets/AUTH-01.md`](AUTH-01.md) — session, roles, invitation records.
- [`docs/tickets/DB-01.md`](DB-01.md) — `users`, `participant_assignments`, `audit_events`.
- [`docs/tickets/FE-02.md`](FE-02.md) — the client that consumes this response.
