# FILE-01 — Private receipt storage and intake

**Area:** API (upload, private object storage, retrieval)
**Depends on:** DB-01 (`receipts`), AUTH-01 (session, assignment boundary), the upload policy
decision (accepted types, maximum size, retention)
**Blocks:** OCR-01/OCR-02 (they read a stored object), REVIEW-01 (preview), FE-05 (upload),
FE-11 (review preview), AUDIT-ARCHIVE-01 (archive source)

## Context

`POST /api/v1/receipts` returns 501 with a TODO that already states the rules: validate the type
and size, authorize, associate the file with a participant and an expense, store metadata, and
never expose a public URL. `app/services/storage/receipts.py` is a three-method protocol (`put`,
`open`, `delete`) with `NotImplementedError` bodies. `receipts` exists in the schema with
`storage_key`, `content_type`, `ocr_status`, and uploader identity.

Receipts are the most sensitive data the product holds — vendor names, amounts, and often a
family's address — so this ticket is as much about what cannot happen (public bucket, guessable
key, unauthenticated read, filename-derived path) as about the happy path. Retention, virus
scanning, and a production storage provider are unresolved; the local adapter ships now and the
production one waits for the hosting decision.

The accepted formats come from the source notes: PDF, JPEG, Word — plus PNG, which OCR-01 already
handles. Excel is explicitly not accepted despite appearing in some notes.

## Scope

1. **Configuration.** `receipt_max_bytes` (provisional default 10 MiB, documented as such),
   `receipt_allowed_types` (`application/pdf`, `image/jpeg`, `image/png`, and the Word MIME
   types), `receipt_storage_dir` (local adapter root, default `backend/var/receipts`, outside
   anything the web server serves), `receipt_url_ttl_seconds` (default 300).
2. **`POST /api/v1/receipts`** — `multipart/form-data` with the file plus `participant_id` and an
   optional `expense_id`.
   - Content type is sniffed from magic bytes, not trusted from the request header; a text file
     named `.pdf` is 415.
   - Oversize is 413, reported with the configured limit; the partially read upload is discarded.
   - Authorization: an admin, or a worker with an open assignment for that participant. Otherwise
     403 for an existing participant, 404 when the participant is outside the caller's scope.
   - The object key is server-generated (`receipts/{uuid4}/{ext}`), the original filename is kept
     in metadata only, and the extension is derived from the sniffed type.
   - Insert the `receipts` row with `ocr_status='pending'`, the uploader, the storage key, and the
     content type; link the expense when `expense_id` is supplied (the expense's participant must
     match).
   - 201 returns the receipt id, participant, content type, byte size, `ocr_status`, and created
     time. No URL.
   - Emit `receipt.uploaded` through AUDIT-LOG-01. If storage succeeds and the insert fails, delete
     the object; if the insert succeeds and storage fails, nothing is inserted — one of the two
     must not be left behind.
3. **`GET /api/v1/receipts/{id}`** — metadata plus a short-lived signed relative URL
   (`/api/v1/receipts/{id}/content?token=…`). The token is an HMAC over receipt id and expiry,
   signed with an app secret; it is not an authorization bypass, and the content route re-checks
   the session and scope as well as the token.
4. **`GET /api/v1/receipts/{id}/content`** — streams from storage with
   `Content-Disposition: inline` for PDF/JPEG/PNG and `attachment` for Word,
   `X-Content-Type-Options: nosniff`, and `Cache-Control: private, no-store`. A missing object is
   410 with a logged error, not a traceback.
5. **Local adapter.** Atomic write (temp file in the destination directory, then `os.replace`),
   keys resolved under the configured root with traversal rejected, restrictive file permissions
   where the platform allows, and `delete` implemented but not wired to any endpoint.
6. **Logging.** Receipt id, byte size, content type, and outcome. Never the filename, bytes, or a
   participant name.

## Out of scope

- OCR: the upload marks `ocr_status='pending'` and stops (OCR-02 extracts).
- Virus/malware scanning — no scanner is available; record it as an accepted risk for the pilot or
  block serving until one exists.
- Retention, legal hold, and deletion endpoints; the policy is unresolved and deletion is
  destructive.
- Choosing the production object store; the protocol is the seam for that decision.
- Word processing beyond storage and a download response.
- Public or unsigned URLs under any circumstance.

## Acceptance criteria

- Given a valid PDF as an admin, then 201, one `receipts` row, and the object exists under the
  configured root.
- Given a `.pdf` containing plain text, then 415 and no row.
- Given a file larger than `receipt_max_bytes`, then 413 and no object.
- Given a worker and an unassigned participant, then 403/404 and no row.
- Given a metadata request, then the response contains a signed URL with an expiry and no public
  link.
- Given an expired or tampered token, then 403; given no session, then 401.
- Given a Word upload, then the content response is an attachment, not inline.
- Given a deleted object, then the metadata endpoint still returns the row and the content endpoint
  returns 410.
- Given a failure between storage and insert, then neither an orphan object nor an orphan row
  remains.
- No response, log line, or audit event contains file bytes or the original filename's path.

## Testing

- Unit tests against a temporary directory with a fake session: magic-byte validation, size
  limit, key generation, traversal rejection, token signing and expiry.
- Integration tests on live PostgreSQL: row creation, expense linkage, and the authorization
  matrix; objects are written to a pytest temporary directory.
- Generated fixtures only — a one-pixel PNG and a Pillow-built PDF — never a real receipt.

## Open decisions

- Maximum upload size and the retention period (both needed before production).
- Whether a receipt may be uploaded before the expense exists (the schema allows it; the UI does
  not need it yet).
- Malware scanning and the production storage provider.

## References

- [`app/services/storage/receipts.py`](../../backend/app/services/storage/receipts.py) — the
  protocol this implements.
- [`docs/tickets/OCR-01.md`](OCR-01.md), [`docs/tickets/REVIEW-01.md`](REVIEW-01.md),
  [`docs/tickets/AUDIT-ARCHIVE-01.md`](AUDIT-ARCHIVE-01.md) — consumers.
