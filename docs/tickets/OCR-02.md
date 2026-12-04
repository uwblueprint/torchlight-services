# OCR-02 — Local Tesseract extraction and deterministic parsing

**Area:** OCR (text to advisory fields)
**Depends on:** OCR-01 (normalized pages), FILE-01 (the stored object), DB-01 (`receipts.ocr_*`)
**Blocks:** REVIEW-01 (the queue sorts on extraction status and confidence), FE-11

## Context

`app/services/ocr/engine.py` and `parser.py` are documented stubs. Between them they hold the part
of the product that is easiest to get wrong: OCR output is a **suggestion that a person confirms**.
Research notes are explicit that no AI or external vision service may be used (decisions.md 5), so
this is local Tesseract plus deterministic pattern matching — reproducible, inspectable, and free
to run.

The database already has the destination: `receipts.ocr_status` (`pending`/`succeeded`/`failed`/
`skipped`), `ocr_confidence` (0–1, CHECK-constrained), and `ocr_extracted_data` (JSONB). No
endpoint writes them, and `app/api/v1/endpoints/receipts.py` still returns 501.

## Scope

1. **Engine.** `LocalTesseractEngine.extract(image_path)` imports `pytesseract` inside the method
   (lazy, so unrelated imports keep working without the optional extra), checks the binary, and
   calls `image_to_string` with `lang` and `timeout` from settings (`ocr_language` default `eng`,
   `ocr_timeout_seconds` default 20) and `--oem 3`. Missing package or binary raises
   `OcrEngineUnavailableError` carrying a setup message for an operator, not for end users.
   `image_to_data` supplies per-word confidences; the engine returns the page text and a mean
   confidence, never fancy per-field intelligence.
2. **Parser.** `ReceiptFieldParser.parse(raw_text, *, engine_confidence)` is pure and deterministic:
   - **Amount:** collect every money-shaped candidate (`,` or `.` thousands, `$`, optional
     space). Rank by label proximity — a line containing `TOTAL`/`AMOUNT DUE`/`BALANCE` outranks a
     bare number; `SUBTOTAL`, `TAX`, `HST`, `GST`, `CHANGE`, `TENDER` lines are demoted. When two
     candidates tie at the top score, return both in `message` and set
     `ExtractionStatus.NEEDS_REVIEW` rather than guessing.
   - **Date:** accept `YYYY-MM-DD`, `YYYY/MM/DD`, `MM/DD/YYYY`, `DD-MM-YYYY`, and month-name
     forms. A numeric `03/04/2026` with no other evidence is ambiguous; flag it instead of
     picking an order.
   - **Vendor:** first line that is not an address, a date, a total, or a phone number, with a
     deliberately low confidence. A wrong vendor is cheaper to fix than a wrong total.
   - Keep field-level OCR confidence separate from parser confidence: `OcrField.confidence` is the
     engine's, and the parser's own certainty lives in the status and message.
   - No match yields `NEEDS_REVIEW` with an explicit empty candidate via `missing_field()`.
3. **Orchestration.** `extract_receipt(receipt_id)` loads the private object through FILE-01's
   storage interface, normalizes it (OCR-01), runs the engine page by page, joins page text with
   page markers, parses, and persists:
   - `ocr_status`: `succeeded` when the amount and date are both single candidates, `failed` when
     normalization or the engine raised, `skipped` for Word documents.
   - `ocr_confidence`: the engine confidence of the chosen amount line, clamped to 0–1.
   - `ocr_extracted_data`: `{fields: {amount, date, vendor}, page_count, engine, engine_version,
     parsed_at}` — candidates with provenance only. The raw text is **not** stored: it is
     receipt content, and it can be recomputed.
4. **Endpoint.** `POST /api/v1/receipts/{id}/extract`, allowed for the uploading worker on an
   assigned participant and for any admin, synchronous (one receipt is seconds, not minutes),
   idempotent: a re-run replaces the previous result and returns it. 503 with a setup detail when
   Tesseract is unavailable; the row stays `pending` in that case.
5. **Audit and logging.** `receipt.ocr_completed` / `receipt.ocr_failed` via AUDIT-LOG-01, with
   status, page count, and confidence — no text, no vendor, no amount.
6. **Image.** `backend/Dockerfile` installs `tesseract-ocr` and `tesseract-ocr-eng`; the `ocr`
   extra installs `pytesseract` and `Pillow`. The API reports OCR as unavailable, not broken,
   until both are present.

## Out of scope

- Any network OCR service, LLM, or ML model. This is a stated product boundary, not an
  implementation shortcut.
- Guaranteeing accuracy on handwriting, crumpled receipts, or non-English text.
- Line-item extraction (quantity, unit price, per-item category). The Ministry ledger needs a
  total, a date, and a vendor.
- Categorizing or approving an expense. OCR never assigns `category_id`, `review_status`, or
  `status`; REVIEW-01 is where a human decides.
- Async job queue: a receipt that times out returns a failure the user can retry.
- Reprocessing every receipt after a parser change; out of scope until there is a need.

## Acceptance criteria

- Given a synthetic receipt reading `TOTAL $42.19` and a date, then the amount candidate is
  `42.19` and `ocr_status` is `succeeded`.
- Given a receipt with a subtotal and a total, then the total wins; given two equal-scoring
  totals, then the result is `NEEDS_REVIEW` and both candidates are named.
- Given text with no date, then `date.value` is `None` and the status is `NEEDS_REVIEW`.
- Given `03/04/2026` with no other evidence, then the date is reported ambiguous, not silently
  interpreted.
- Given a `.docx` receipt, then `ocr_status` is `skipped` and no engine call is made.
- Given Tesseract absent, then the endpoint returns 503 with an operator-facing message and the
  row is unchanged.
- Given a successful run, then `ocr_confidence` is within 0–1, `ocr_extracted_data` holds no raw
  text, and exactly one audit event exists.
- No endpoint changes `review_status`, `category_id`, or expense status as a side effect.

## Testing

- Parser tests are pure and use text fixtures written inline (Canadian amounts, `1 234,56`
  European variants that must not be mistaken for a total, tax subtotal ambiguity, no match, a
  month-name date).
- Engine tests render text onto an image with Pillow, so they need the binary; they run in Docker
  and CI and fail loudly when it is missing there.
- An integration test covers `pending → succeeded`, `pending → failed`, and a re-run replacing
  the row, inside a rolled-back transaction.

## Open decisions

- The low-confidence threshold that sends a receipt to review lives in REVIEW-01, not here, but
  the two must agree on where confidence comes from.
- Whether an OCR failure should re-queue automatically or require a human retry.

## References

- [`docs/tickets/OCR-01.md`](OCR-01.md) — normalization, page caps, Poppler.
- [`docs/tickets/REVIEW-01.md`](REVIEW-01.md) — the human decision that follows.
- [`decisions.md`](../decisions.md) — no-AI OCR boundary.
