# REVIEW-01 — Admin receipt review and correction

**Area:** API (review queue, corrections, decisions)
**Depends on:** API-02 (expense rows and the correction rules), FILE-01 (preview), OCR-02
(`ocr_status`, `ocr_confidence`, field candidates), AUDIT-LOG-01 (review history)
**Blocks:** FE-11; FE-13 reads reviewed receipts

## Context

FE-11 draws a queue, a review workspace, reviewer attribution, a correction form, and a
follow-up lane. Everything it calls is missing: `app/api/v1/endpoints/receipts.py` has no read
route, OCR results have nowhere to be displayed, and `expenses.review_status` is only ever
`not_required` because nothing sets it.

The schema already models review as a property of the **expense**, not the receipt — one invoice
can back several expenses, and each needs its own category decision. That is why FE-11's proposed
`GET /api/v1/receipts?review_status=…` cannot be the queue: `receipts` has no `review_status`.
This ticket defines the queue as an expense read that embeds its receipt, and asks FE-11 to follow
it. The workspace still previews the receipt, because that is the document being read.

Reviews are a human decision. Nothing here auto-approves, auto-categorizes, or "accepts all";
decisions.md 5 and the source notes rule that out.

## Scope

1. **Queue.** `GET /api/v1/expenses?review_status=pending,needs_correction&participant_id=&category_id=&from=&to=&cursor=`
   (API-02's list endpoint, admin-only for review filters), extended here with:
   - an embedded `receipt` object (`id`, `content_type`, `ocr_status`, `ocr_confidence`,
     `preview_url`) so the queue renders without N follow-up calls;
   - `flags: [{"code": "missing_category"|"missing_amount"|"low_confidence"|"no_receipt",
     "message": "..."}]`;
   - filters in the URL, cursor pagination, ordering `created_at ASC` so the oldest issue comes
     first;
   - `review_status='not_required'` never appears, even when explicitly requested (422).
   - `low_confidence` uses one configured threshold (`review_confidence_threshold`, provisional
     0.75) and compares it against the chosen amount's confidence, not the mean page confidence.
2. **`GET /api/v1/expenses/{id}`** — the workspace payload: expense, split amounts, participant,
   category and subcategory names, receipt metadata with a signed preview URL, OCR candidates
   (values plus confidence plus source page), and reviewer fields.
3. **Corrections.** `PATCH /api/v1/expenses/{id}` delegates to API-02's edit rules (draft and
   awaiting-worker-confirmation only). Review-specific fields are added here:
   `review_status`, `review_note`, `category_id`/`subcategory_id`/`other_category_desc`,
   `vendor_name`, `start_date`, `total_amount`.
   - Correcting an amount or category recomputes the coverage split in the same transaction; the
     reviewer sees the new split in the response.
   - A confirmed expense cannot be corrected: 409 with "void and re-enter" (DB-01). Voiding and
     re-entering is the documented path and stays automatic nowhere.
4. **Decision.** `POST /api/v1/expenses/{id}/review` with
   `{decision: "reviewed" | "needs_correction", note, assignee_id?}`:
   - `reviewed` requires a category and a positive total (the confirmed-expense constraints);
     sets `review_status='reviewed'`, `reviewed_by_id`, `reviewed_at` together.
   - `needs_correction` sets the status, keeps the note, and does not require a category.
   - Both write `expense.reviewed` with the decision and the changed field names only.
   - Idempotent by design: re-reviewing a reviewed expense is allowed and supersedes the previous
     decision, with both events in history.
5. **Concurrency.** Add `expenses.updated_at` (migration `0002`, DB-01's new-table/column rule
   applies) and require `If-Unmodified-Since`-style `expected_updated_at` on writes from this
   ticket. A stale value is 409 with the current payload so FE-11 can "reload and retry" instead
   of silently overwriting another admin's correction.
6. **History.** `GET /api/v1/audit-events?entity_type=expense&entity_id={id}` (AUDIT-LOG-01) is
   what the workspace's history panel reads; this ticket adds no second history table.
7. **Authorization.** Admin only for the queue, decisions, and review filters. A worker may see
   their own expense's review note but cannot set `review_status` (403).

## Out of scope

- Improving extraction accuracy or confidence thresholds — OCR-02 owns the numbers, this ticket
  owns the display and the threshold setting.
- Bulk review, "accept all", or any automatic categorization.
- Deleting receipts or expenses; retention is unresolved.
- Reopening a confirmed expense (void and re-enter instead).
- Editing amounts through the invoice fields; INVOICE-01 owns those.

## Acceptance criteria

- Given a `pending` expense with low OCR confidence, then it appears in the queue with a
  `low_confidence` flag and a human-readable confidence value.
- Given `review_status=not_required` in the query, then 422 rather than an unfiltered list.
- Given a correction to amount and category, then one transaction updates the row, recomputes the
  split (still `covered + out_of_pocket = total`), and writes exactly one event.
- Given a save with a stale `expected_updated_at`, then 409 and no partial write.
- Given `decision='reviewed'` with no category, then 422 naming `category_id`.
- Given a confirmed expense, then corrections are 409 and the response says how to proceed.
- Given a worker, then the queue and decisions are 403.
- Given a reviewed expense, then `reviewed_by_id` and `reviewed_at` are both set and the history
  endpoint shows the decision with its actor.

## Testing

- Unit tests with a fake session: queue filters, flag computation at the threshold boundary,
  decision validation, 409 on stale timestamps.
- Integration tests on live PostgreSQL: the split recompute after an amount correction, the
  reviewed-by/timestamp pairing, optimistic concurrency with two sessions, audit rows.
- OCR confidence values come from fixtures in `ocr_extracted_data`; no real receipt is read.

## Open decisions

- The confidence threshold (provisional 0.75) needs a product decision; it is configuration, not
  a constant in the query.
- Who owns `needs_correction` follow-ups (assignee field) — the schema has no assignee column yet;
  if the team wants per-item ownership, this ticket adds it.
- Whether a reviewed expense can be reopened by an admin; the current answer is no.

## References

- [`docs/tickets/FE-11.md`](FE-11.md) — the screens and the proposed contract this adjusts.
- [`docs/tickets/OCR-02.md`](OCR-02.md) — where confidence and candidates come from.
- [`docs/tickets/API-02.md`](API-02.md) — edit rules and the lifecycle.
