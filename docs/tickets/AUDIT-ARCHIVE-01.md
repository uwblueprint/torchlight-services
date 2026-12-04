# AUDIT-ARCHIVE-01 — Receipt archive export

**Area:** Reporting (document archive)
**Depends on:** FILE-01 (receipt objects and signed downloads), REPORT-01 (`exports` table and
private file storage), API-02 (expense rows), AUDIT-LOG-01
**Blocks:** FE-13 (the archive panel and audit-files table)

## Context

When the Ministry audits a participant, staff have to produce the receipts behind a period's
expenses. Today that means finding files by hand. The archive is the retrieval half of the
reporting story: given a participant and a date range, return one download containing the
receipts and a manifest that says what each file is.

The endpoint stub is `POST /api/v1/reports/receipt-archive`, and FE-13 proposes
`GET /api/v1/reports/receipt-archive?participant_id=&from=&to=&category_id=`. The work is
straightforward but the failure modes are not: partial archives, duplicate files when one receipt
backs several expenses, unbounded memory when someone selects a year, and leaking another
participant's documents through a filter.

## Scope

1. **`POST /api/v1/reports/receipt-archive`** — body `participant_id`, `from`, `to`, optional
   `category_id` and `expense_status`. Admin only. Builds a ZIP and returns an `exports` record
   (`kind='receipt_archive'`) with `filename`, `receipt_count`, `missing_count`, `byte_size`, and
   a short-lived signed `download_url`.
2. **Selection.** Expenses for that participant whose `start_date` falls in the range (optionally
   filtered by category and status, default: confirmed only, with `include_unconfirmed` as an
   explicit flag). Receipts are de-duplicated by `receipts.id`: one invoice backing two expenses
   appears once, and the manifest lists both expense ids against it.
3. **Archive contents.**
   - `manifest.csv` — receipt id, storage content type, receipt date, vendor, expense ids,
     participant, per-expense total/covered/uncovered, category, status, entry filename, SHA-256.
   - `NNN-<safe-vendor>-<yyyy-mm-dd>.<ext>` entries, numbered so sorting is stable and names carry
     no participant identity. Vendor text is slugified, truncated, and stripped of characters that
     are illegal or confusing in a ZIP.
   - A `README.txt` stating that the archive is a copy for audit purposes, with generation
     timestamp and the archive's own id.
4. **Bounds.** `archive_max_receipts` (provisional default 500) and `archive_max_bytes`
   (provisional 200 MiB). A request beyond either returns 413 with the actual counts and a
   suggested narrower range, which is exactly the FE-13 state. Streaming to a temp file is
   required: the archive must not be assembled in memory.
5. **Missing objects.** A receipt row whose object is gone is written to the manifest with
   `status=missing` and skipped as an entry; the archive still completes and reports
   `missing_count`. It is not a silent omission and not a hard failure.
6. **Authorization and audit.** Admin only; workers get 403 regardless of assignment. Generation
   writes `archive.generated` with the parameters and counts, in the same transaction as the export
   record. The download endpoint re-checks the session, the signed token, and the record's
   ownership scope.
7. **Determinism.** Entries are ordered by expense `start_date`, then receipt id; ZIP entry
   timestamps are fixed from the export record, not the filesystem, so two identical requests
   produce comparable archives.

## Out of scope

- Retention policy, legal hold, and deleting archives.
- Including OCR text or extraction output in the archive; the audit needs the document and the
  numbers, not a lossy transcription.
- Cross-participant archives (a whole-fiscal-year bundle for several people); not requested.
- Ministry submission or upload of the archive anywhere.
- Encrypting the ZIP with a password; the transport and the signed URL are the control, and a
  forgotten password makes an audit archive useless.

## Acceptance criteria

- Given a participant with four confirmed receipts in range, then the archive contains four
  entries plus `manifest.csv` and `README.txt`, and the manifest's hashes match the files.
- Given one receipt backing two expenses, then it appears once with both expense ids in the
  manifest.
- Given a range with no receipts, then 200 with `receipt_count: 0` and a valid archive containing
  only the manifest and README.
- Given a range above the receipt or byte limit, then 413 naming the limit and the actual count.
- Given a receipt whose object is missing, then the archive completes with `missing_count: 1`.
- Given a worker, then 403; given an expired download URL, then 403 while the record remains
  listed.
- Given a generated archive, then exactly one `archive.generated` event exists.
- An archive never contains a receipt for a participant other than the requested one.

## Testing

- Unit tests: selection and de-duplication, filename slugification, boundary dates (inclusive
  `from`/`to`), limit calculation, manifest formatting.
- Integration tests on live PostgreSQL with synthetic participants, expenses, and one-pixel
  receipt fixtures: entry counts, hashes, missing-object handling, audit rows, and the 413 path.
- A test opens the produced ZIP and asserts the entry list order is stable across two runs.

## Open decisions

- Maximum receipt count and byte size (provisional values above need product confirmation).
- Whether archives should default to confirmed-only or include drafts (proposed confirmed-only,
  with an explicit flag).
- Retention of generated archives and who may delete them.
- Whether the manifest should be CSV only or also a human-readable HTML index.

## References

- [`docs/tickets/REPORT-01.md`](REPORT-01.md) — the `exports` table and private storage this reuses.
- [`docs/tickets/FILE-01.md`](FILE-01.md) — object storage, signed URLs, missing-object behavior.
- [`docs/tickets/FE-13.md`](FE-13.md) — the archive panel and its states.
