# INVOICE-01 — Uncovered-cost tracking

**Area:** API (invoice status)
**Depends on:** API-02 (confirmed expenses and the split), AUDIT-LOG-01 (status history), DB-01
(`expenses.invoice_status`, `invoice_payer_name`, `family_informed_note`)
**Blocks:** FE-12

## Context

When Passport does not cover an expense, someone pays the rest: the family, a partner
organization, or Torchlight itself. Janella tracks those by hand today. The app's job is narrow —
record how much is uncovered, who is responsible, and where the invoice stands — and explicitly
not to send invoices, collect money, or decide who should pay.

`expenses` already stores the split (`covered_amount + out_of_pocket_amount = total_amount`), so
the uncovered figure is arithmetic the server does, plus `invoice_status` and
`invoice_payer_name`, both deliberately free of CHECK constraints because the allowed values are
unconfirmed (DB-01 left a comment saying exactly that). Nothing reads or writes them.

## Scope

1. **Value catalog.** One module-level constant defines the proposed invoice statuses —
   `not_invoiced`, `draft`, `sent`, `resolved`, `written_off` — and the proposed payer list —
   family/caregiver, partner organization, Torchlight absorbs, undecided. The API validates
   against them; the frontend renders whatever `GET /api/v1/invoices/options` returns, so a
   changed policy is a server-side edit, not a client release. No DB CHECK until Torchlight
   confirms (the column stays open by design).
2. **`PUT /api/v1/expenses/{id}/invoice`** — admin only. Body: `payer_name`, `invoice_amount`,
   `invoice_status`, `family_informed_note`. Rules:
   - The expense must be `confirmed` and have `out_of_pocket_amount > 0`; otherwise 409 with the
     reason (a fully covered expense has nothing to invoice).
   - `invoice_amount` must be positive and not exceed `out_of_pocket_amount`; the remainder stays
     visibly uncovered.
   - `not_invoiced` clears the payer (or keeps it as a draft note); moving out of `not_invoiced`
     requires a payer.
   - Writes `expense.invoice_updated` with the changed field names and the new status.
   - Re-saving with no changes is a no-op and writes no event.
3. **`GET /api/v1/invoices/options`** — `{statuses: [...], payers: [...]}` with labels, admin only,
   so FE-12 never hardcodes four payer values.
4. **`GET /api/v1/invoices?status=&fiscal_year=&payer=&cursor=`** — a projection over expenses,
   not a new table: one invoice per expense is the confirmed workflow, and a second table would
   imply multiple invoices per expense before anyone has asked for that. Fields: expense id,
   participant, fiscal year, expense date, total, covered, uncovered, invoice amount, payer,
   status, `expense_voided`, `updated_at`.
5. **Uncovered list.** FE-12's queue is `GET /api/v1/expenses?has_out_of_pocket=true&...`, which
   API-02 owns; this ticket confirms the filter semantics (confirmed only, positive out-of-pocket)
   and does not reimplement it.
6. **Void interaction.** A voided expense keeps its invoice fields and appears with
   `expense_voided: true`. Nothing is deleted or reset automatically: a human decides whether the
   invoice is written off or reissued, and the audit trail keeps both facts.
7. **No money movement.** No email, no SMS, no payment provider, no accounting sync. The response
   and the UI both describe this as tracking, not billing.

## Out of scope

- Sending invoices, accepting payment, refunds, or receipts for payments.
- Notifying the family automatically.
- Deciding the payer policy; the catalog is a placeholder list to confirm.
- Multiple invoices or partial payments against one expense (would need a real invoices table and
  a migration; not requested).
- Aging reports, reminders, or revenue recognition.

## Acceptance criteria

- Given a confirmed expense with $40 uncovered, when an admin sets payer "Family" and status
  `sent`, then 200 with the values persisted and one `expense.invoice_updated` event.
- Given status `resolved` with no payer, then 422 naming `payer_name`.
- Given an invoice amount above `out_of_pocket_amount`, then 422; the row is unchanged.
- Given a fully covered expense, then `PUT` is 409 with an explanation.
- Given a draft or voided expense, then `PUT` is 409.
- Given a worker, then 403 on every route here.
- Given a voided expense with an invoice, then it still appears in `GET /invoices` flagged
  `expense_voided: true`.
- Given the options endpoint, then the response drives the UI's payer and status choices, with no
  duplicated list in the client.

## Testing

- Unit tests with a fake session: validation rules, status/payer coupling, no-op saves, 409s,
  money-string output.
- Integration tests on live PostgreSQL: persistence across reload, the projection's reconciliation
  with the expense split, audit rows on change only, and a voided expense still listed.
- Synthetic expenses only, with amounts that do not come from any source document.

## Open decisions

- The allowed statuses and payers (the catalog is a proposal).
- Whether an invoice amount below the uncovered amount represents a partial write-off, a partial
  payment, or an error — currently allowed and displayed as a remainder.
- Whether invoice history beyond `audit_events` is ever needed; today it is not.
- The "family informed" note's structure (free text vs informed-at timestamp plus channel).

## References

- [`docs/tickets/FE-12.md`](FE-12.md) — the screens and the proposed contract.
- [`docs/tickets/API-02.md`](API-02.md) — expense lifecycle, void rules, and the split.
- [`docs/tickets/DB-01.md`](DB-01.md) — why the invoice columns have no constraints yet.
