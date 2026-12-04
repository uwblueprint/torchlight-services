# REPORT-01 — Monthly Ministry workbook export

**Area:** Reporting (export generation)
**Depends on:** API-02 (confirmed expenses), DB-01, FILE-01 (private storage for generated
files), AUDIT-LOG-01, **the supplied Ministry spreadsheet template**
**Blocks:** FE-13 (the month-end screen); AUDIT-ARCHIVE-01 reuses the export record it introduces

## Context

Each month the office prepares one participant's expenses so Patty can type them into the
PassportONE portal by hand. The app's contribution is a workbook in the Ministry's own template
with copy/paste-ready rows. It does not submit anything to the portal (decisions.md 4), and it
does not invent the template: the column layout is supplied and versioned outside this repository.

`POST /api/v1/reports/monthly-export` returns 501. There is also no record of what has been
generated, so FE-13's "audit files" table and its "re-download the last export" affordance have
nothing to read — that is why this ticket introduces a small `exports` table rather than streaming
a one-off file.

Nothing here can be finished without the template. Guessing columns would produce a plausible
spreadsheet that staff must retype, which is worse than no export.

## Scope

1. **Template ingestion.** An `.xlsx` template lives at
   `backend/app/reports/templates/ministry-monthly-<version>.xlsx`, with a `TEMPLATE_VERSION`
   constant and a checksum checked at startup. The generator opens it with `openpyxl`, writes data
   rows starting at the documented first data row and sheet name, and leaves headers, formulas,
   styles, and print settings untouched. If the template is missing or its checksum does not
   match, the endpoint returns 503 with an operator-facing message: no export is generated from a
   guessed layout.
2. **`exports` table** (migration `0002`, following DB-01's new-table rule: RLS enabled, no
   policies, no client-side access): `id`, `kind` (`monthly_workbook` | `receipt_archive`),
   `parameters` (JSONB), `storage_key`, `filename`, `content_type`, `byte_size`, `row_count`,
   `status` (`ready` | `failed`), `created_by_id`, `created_at`. Generated files are stored through
   FILE-01's private storage interface, never in a public directory.
3. **`POST /api/v1/reports/monthly-export`** — body `participant_id`, `fiscal_year`, `month`.
   - Selects **confirmed** expenses whose `start_date` falls in the month, ordered by
     `start_date, id`.
   - Writes one workbook row per expense with the template's columns; amounts are numbers with two
     decimals (not strings) so the Ministry template's formulas keep working.
   - Returns the export record: `id`, `filename`, `row_count`, `template_version`,
     `unconfirmed_expense_count`, `download_url` (short-lived, signed, same mechanism as FILE-01).
   - Filename: `torchlight-<client_code or short id>-<yyyy>-<mm>-v<template_version>.xlsx`;
     documents are never named after a person.
   - Zero confirmed expenses is a valid empty workbook — 200 with `row_count: 0` and
     `unconfirmed_expense_count` telling the truth — not an error. FE-13 warns instead of blocking.
   - Writes `export.generated` (or `export.failed` with the error class, never a stack trace) in
     the same transaction as the record.
4. **`GET /api/v1/exports?participant_id=&kind=&cursor=`** and
   **`GET /api/v1/exports/{id}/content`** — admin only, signed download, `Content-Disposition:
   attachment`, `Cache-Control: private, no-store`. Rows for participants outside an admin's
   scope do not exist for workers.
5. **Determinism.** The same participant, month, and template version produce identical cell values
   and row order; no timestamps inside the workbook, no random ids in the filename. This is what
   makes the acceptance test comparable to the template.
6. **Dependencies.** Add `openpyxl` to the backend dependencies (currently absent) with a pinned
   range; it is a pure-Python package, so the Docker image needs no system library.

## Out of scope

- Submitting to PassportONE or any Ministry API (decisions.md 4).
- Editing or maintaining the template in code; the supplied file is versioned externally.
- Multi-participant or multi-month bundles (FE-13 asks for one participant and month at a time).
- Hours, mileage, or invoice columns unless the actual template has them; the template decides.
- The portal-submission tracker on FE-13 — that status is entered by staff, never inferred here.
- Retention and deletion of generated exports; the archive ticket records the open decision.

## Acceptance criteria

- Given the supplied template and a participant with three confirmed expenses in a month, then the
  workbook's header cells match the template byte for byte and it contains exactly three data
  rows in date order.
- Given expenses in the month that are not confirmed, then they are excluded and the
  `unconfirmed_expense_count` is accurate.
- Given no expenses, then a valid empty workbook is returned with `row_count: 0`.
- Given a missing template file, then 503 and no `exports` row with status `ready`.
- Given a generated export, then exactly one `export.generated` event exists and the download
  requires an authenticated admin.
- Given the same request twice, then both workbooks are identical in content (row order and
  values).
- Given an expired download URL, then 403 and the export record remains listed.
- No real participant or receipt data appears in any test or fixture.

## Testing

- Unit tests: row selection and ordering, month boundary (first and last day, month end on the
  31st, February), empty month, filename composition, template checksum failure.
- Integration tests on live PostgreSQL with synthetic participants and expenses, asserting the
  workbook's cell values by reopening it with `openpyxl` and one audit event.
- A CI guard fails if the packaged template's checksum differs from `TEMPLATE_VERSION`, so a
  silent template swap is noticed.

## Open decisions

- The actual template file, its version, sheet name, first data row, and whether it expects one
  workbook per participant per month (the plan above assumes so).
- Fiscal-year label versus calendar month in the filename.
- Whether a generated export should be retained indefinitely, matching the receipt archive.

## References

- [`docs/tickets/FE-13.md`](FE-13.md) — the screen, its states, and the proposed contract.
- [`docs/tickets/API-02.md`](API-02.md) — confirmed-expense selection and the fiscal-year helper.
- [`docs/tickets/AUDIT-ARCHIVE-01.md`](AUDIT-ARCHIVE-01.md) — the second `exports` kind.
