# AUTH-01 — Staff session, roles, and invitation records

**Area:** API and security
**Depends on:** DB-01 (`users`, `participant_assignments`, `audit_events`)
**Blocks:** FE-02 (real invite and session seam), FE-03 (sign-in and route protection), API-01 / API-02, FILE-01, REVIEW-01, REPORT-01, QA-API-01
**Follow-up:** AUTH-02 — provider account, invitation email delivery, session revocation, and
MFA. Not written yet; it is scoped once the provider direction is confirmed.

## Context

The application has two staff roles: `admin` and `passport_worker`. Participants and
caregivers do not have accounts in this phase. Staff accounts are created only by an
administrator; there is no public sign-up, and an invitee can never choose a role or grant
themselves participant access (decisions.md 8).

Until now the frontend has had no real session. `frontend/src/lib/auth.ts` returns a
hardcoded `DEMO_ADMIN` when fixtures are on and `null` otherwise, so every admin route is
403 in a real build, and the backend verifies nothing. The participant, receipt, and report
routes are 501 stubs, so no protected record is exposed yet — but nothing stops them being
built on a missing identity boundary.

This ticket builds that boundary. It verifies a staff access token issued by the configured
identity provider, resolves the staff row from the verified email, enforces role and account
status in reusable FastAPI dependencies, exposes the session lookup the frontend consumes,
and records administrator invitations.

The provider direction is still provisional (decisions.md 8), so the ticket deliberately
separates what is provider-independent from what needs a provisioned Supabase project.
Everything below can be built, tested, and reviewed today; AUTH-02 attaches the provider
account and the email transport.

## Deliverables

### 1. Token verification

- Verify the access token's signature against the provider's JWKS, plus issuer, audience,
  expiry, and not-before, with a small clock skew allowance.
- Accept an explicit algorithm allowlist (RS256 and ES256 only). Reject `alg: none`, HS256,
  and any token whose `kid` is absent from the key set.
- Cache the JWKS in memory with a TTL and refresh once on an unknown `kid`, so key rotation
  does not require a deploy and a bad `kid` does not cause a fetch per request.
- Require a verified email claim. An unverified email is not an identity.
- Fail closed when the issuer or key set is not configured: every protected request is 401,
  and the server logs the misconfiguration instead of accepting traffic.
- One module owns provider specifics, so swapping providers does not leak into endpoints.

### 2. Session resolution

- Look the staff row up by the verified, lowercased email — the DB-01 join key. Never create
  a row from token claims, and never take role, status, or participant access from the token.
- Return 401 for a missing, malformed, expired, or unverifiable token, and for an email with
  no `users` row.
- Return 403 for a row that exists but is `invited`, `suspended`, or `deactivated`. A
  suspended account is rejected on the next request even with an unexpired token, because
  the status check reads the database every time.

### 3. Authorization dependencies

- `require_active_staff` and `require_admin`, reusable across routers.
- Admin-only: staff invitations and resends, and every admin portal route once the records
  behind them exist.
- A worker hitting an admin-only endpoint receives 403, not a redirect and not a filtered
  list. UI-level hiding is not an access boundary.
- Assignment-scoped worker access (`participant_assignments.ended_at IS NULL`) stays the
  rule, but its enforcement lands with the participant endpoints in API-01 / API-02. Those
  endpoints must check an open assignment and never a browser-supplied worker id. This
  ticket adds no participant reads and no unused authorization helper.

### 4. Session endpoint

- `GET /api/v1/auth/session` returns the DB-01 `User` shape already consumed by the
  frontend: `id`, `display_name`, `email`, `role`, `status`.
- 401 when there is no valid staff session. 403 when the account exists but is not active.

### 5. Invitation records

- Admin-only `POST /api/v1/users/invitations` accepting `{email, display_name, role}`.
- Normalize the email (lowercase, trim) before validating or storing it; `users` enforces
  the same rule. Reject a malformed address and a domain outside the approved allowlist with
  422 and a field-level detail. Reject a duplicate with 409 and a readable conflict. Accept
  only `admin` and `passport_worker`.
- Create the row as `invited`. The operation is idempotent in the sense that a repeat is a
  readable conflict, not a second account, and the row can be re-issued.
- Record `staff.invitation_recorded` as an `audit_events` row with the acting admin, the
  target user id, and the role. No email address, name, token, or other PII in
  `safe_details`.

### 6. Invitation resend

- Admin-only `POST /api/v1/users/{user_id}/invitations/resend`.
- Only `invited` accounts may be re-issued; every other status is 409. Unknown id is 404.
- Records `staff.invitation_reissued` as an audit event.

### 7. Frontend session seam

- Replace the fixture-only body of `getAdminSession()` in `frontend/src/lib/auth.ts` with the
  real lookup: forward the staff session cookie to `GET /api/v1/auth/session` and return the
  `User`, or `null` on 401/403.
- Fixtures stay available only for `next dev` with `NEXT_PUBLIC_USE_MOCKS=true`, and the
  production build keeps rejecting mocks (`frontend/next.config.ts`).
- `requireAdmin()` keeps calling `forbidden()`, so an unauthenticated or non-admin visitor
  gets the server-rendered 403 page and no protected markup, with no redirect loop.
- Sign-in, cookie issuance, and the worker/admin route split remain FE-03. This ticket only
  defines the cookie contract that FE-03 will satisfy.

## Data contract

DB-01 remains authoritative. AUTH-01 adds no columns, no token table, and no second history
table.

- `users.email` is the unique, lowercased, trimmed join key to the provider account.
- `users.status` is `invited | active | suspended | deactivated`; `users.role` is
  `admin | passport_worker`.
- An open `participant_assignments` row is a worker's authorization to act for that
  participant.
- `audit_events` records actor, action, entity, time, and JSONB `safe_details`.

## API and error contract

| Case | Status |
|---|---|
| No credential, malformed token, bad signature, expired, wrong issuer/audience | 401 |
| Valid token, no `users` row | 401 |
| Valid token, row `invited` / `suspended` / `deactivated` | 403 |
| Authenticated worker calling an admin-only endpoint | 403 |
| Invitation created | 201 |
| Duplicate email | 409 |
| Resend for a non-`invited` account | 409 |
| Disallowed domain, invalid role, malformed email | 422 with a field-level detail |
| Unknown user id | 404 |

Responses never echo access tokens, refresh tokens, service-role keys, or auth headers.

## Configuration

Documented in `.env.example` without real values:

- `AUTH_ISSUER` — provider issuer URL. Required; empty means no protected request succeeds.
- `AUTH_AUDIENCE` — expected audience, default `authenticated`.
- `AUTH_JWKS_URL` — defaults to `<issuer>/.well-known/jwks.json`.
- `AUTH_JWKS_CACHE_SECONDS` — default 600.
- `AUTH_CLOCK_SKEW_SECONDS` — default 60.
- `STAFF_EMAIL_DOMAINS` — comma-separated approved allowlist. Empty rejects every
  invitation; the domain never grants a role.

## Acceptance criteria

- An anonymous `GET /api/v1/auth/session` returns 401. An active admin receives 200 with
  only their own row. A worker receives their own row from the session endpoint and 403
  from every admin-only endpoint.
- A suspended or deactivated user with an otherwise valid, unexpired token is rejected with
  403 on the next request.
- An invited address outside the allowlist is rejected with 422; a duplicate is 409; the
  accepted case stores a normalized `invited` row.
- Role values other than the two staff roles are rejected; nothing in the token can raise a
  caller to admin.
- Creating and re-issuing an invitation both write an `audit_events` row with the acting
  admin and a timestamp, and neither stores tokens or participant data in `safe_details`.
- Resend on a `suspended` account returns 409 and creates no audit event.
- FE-02 renders the admin portal from the real session and shows the server-rendered 403
  page when the session is absent, with fixtures still working under `NEXT_PUBLIC_USE_MOCKS`.
- `ruff check .` and `pytest` pass in `backend/`; `npm run lint`, `npm run typecheck`, and
  `npm run build` pass in `frontend/`.

## Verification

- Backend unit tests use a locally generated key pair and a stubbed JWKS document; no
  network, no provider account, no real invitation.
- Backend integration tests run against an isolated PostgreSQL database via
  `TEST_DATABASE_URL` and cover the authorization matrix: anonymous, invited, active worker,
  suspended, deactivated, active admin, duplicate invite, disallowed domain, and resend
  status rules. They skip when `TEST_DATABASE_URL` is unset, and CI fails if it is missing.
- Frontend verification: lint, typecheck, and build, plus a manual check that the admin
  portal renders with a session and returns the 403 page without one.

## Deferred to AUTH-02 (provider-gated)

These need a provisioned provider project and are not faked here:

- Supabase project, region, and the confirmation of the provider direction.
- Sending invitation and resend email; recording delivery failure and retry. Until then an
  invitation is a recorded intent and the resend action re-issues that record.
- Invitation acceptance callback, expired/reused/mismatched invite handling, and activation.
- Session revocation through the provider admin API, and the propagation delay to document.
- Rate limiting on invite and resend.
- Suspend / reactivate / deactivate endpoints and last-admin protection.
- MFA, SSO, password policy, and custom email templates.

## Out of scope

- Participant or caregiver accounts and self-service signup.
- Participant directory and workspace UI: FE-09 and FE-10.
- Sign-in screens, the worker portal, and post-login routing: FE-03.
- Training acknowledgment persistence: AUDIT-LOG-01 and FE-02.

## Safety

- [x] No real participant data or production credentials are needed for this ticket.
- Use synthetic staff accounts and a test-only email domain.
- Never commit `.env`, provider keys, invitation tokens, or session cookies.
- Do not expose participant or receipt data until this ticket and the matching API
  authorization checks are complete.

## References

- [`docs/decisions.md`](../decisions.md) — provisional provider direction and open security
  decisions.
- [`docs/tickets/DB-01.md`](DB-01.md) — `users`, `participant_assignments`, `audit_events`.
- [`docs/tickets/FE-02.md`](FE-02.md) — admin-operated invite and onboarding flow.
- [`docs/tickets/FE-03.md`](FE-03.md) — sign-in, session, and role routing.
- [`backend/README.md`](../../backend/README.md) — backend ticket map.
