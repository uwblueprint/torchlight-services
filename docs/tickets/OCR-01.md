# OCR-01 — Document normalization

**Area:** OCR (file to raster pages)
**Depends on:** FILE-01 (validated, privately stored object), DB-01 (`receipts.content_type`)
**Blocks:** OCR-02 (extraction reads normalized pages), REVIEW-01 (a review workspace needs a
previewable page)

## Context

`app/services/ocr/normalizer.py` raises `NotImplementedError` behind a documented TODO: validate
the file signature and size, rasterize PDFs with a bounded page count and resolution, normalize
JPEG/PNG orientation, decide what to do with Word documents, clean up temporary files, and reject
everything else. `NormalizedPage` and `DocumentKind` already describe the output.

Nothing renders a page yet, so every ticket downstream of OCR has been writable but not runnable.
This ticket stops at *bounded raster pages + explicit failures*: it makes no claim about reading
text. That is OCR-02, and the split matters because rasterization is where an unbounded PDF turns
into a memory or disk incident.

The optional `ocr` dependency group (`pyproject.toml`) already lists `Pillow`, `pdf2image`, and
`python-docx`. `backend/Dockerfile` installs none of the system binaries those need, so the image
must gain Poppler (`poppler-utils`, for `pdftoppm`) here; Tesseract belongs to OCR-02.

## Scope

1. **Validation before work.** Check the magic bytes, not the filename extension: `%PDF-`,
   `\xFF\xD8\xFF` (JPEG), `\x89PNG\r\n\x1a\n`. Enforce the configured maximum size (owned by
   FILE-01's `receipt_max_bytes`). Raise `UnsupportedDocumentError` for anything else — Excel
   included, despite the source notes listing it.
2. **PDF rasterization.** `pdf2image.convert_from_path(..., dpi=max_dpi, first_page=1,
   last_page=page_cap, fmt="png", thread_count=1)` into a `TemporaryDirectory`.
   - Page cap and DPI come from settings (`ocr_max_pages` default 10, `ocr_dpi` default 300).
   - A document longer than the cap raises `DocumentNormalizationError` rather than silently
     processing the first ten pages; an audit-row or review flag that says "truncated" would be a
     lie about what staff are seeing.
   - Any per-page failure aborts the document, naming the page number.
3. **Image normalization.** Open with Pillow, apply `ImageOps.exif_transpose` so a phone photo is
   upright, convert to `L` (grayscale), save as PNG. Preserve the page count at one.
4. **Word documents.** Accepted as an upload by FILE-01, not rasterized here. Return no pages and
   signal manual entry: the caller maps `DocumentKind.WORD` to `ExtractionStatus.NEEDS_REVIEW`
   with a message naming the format. `python-docx` stays an optional dependency for the day
   Torchlight confirms Word receipts need text extraction; do not build that path now.
5. **Cleanup.** Temporary pages are deleted in a `finally` block, on success and on every error
   path. The caller owns the directory for the duration of OCR-02's run and nothing outlives the
   request.
6. **No content in logs.** Log the receipt id, page count, and failure type. Never the source
   path with a participant name, extracted text, or file bytes. No network access: normalization
   is local and deterministic.

## Out of scope

- Recognizing text, confidence, or fields (OCR-02).
- Storing the normalized pages; they are request-scoped scratch files.
- Server-side rendering for the review UI (REVIEW-01 uses FILE-01's preview, which is the
  original object).
- OCR of Word documents, handwriting, or multi-language input.
- Choosing the page cap and DPI with Torchlight; they ship as configuration defaults to confirm.

## Acceptance criteria

- Given a three-page PDF, when normalized, then three `NormalizedPage` records are produced at
  the configured DPI with sequential page numbers.
- Given a PDF longer than `ocr_max_pages`, then `DocumentNormalizationError` names the limit and
  no pages are returned.
- Given a JPEG with an EXIF orientation of 6, then the single page is upright and grayscale.
- Given a PNG, then one page is returned and its format is PNG.
- Given a `.docx`, then no pages are returned and the result is flagged for manual review.
- Given a `.xlsx` or a text file renamed to `.pdf`, then `UnsupportedDocumentError` (415 at the
  API boundary).
- Given any failure, then the temporary directory is empty afterwards.
- No log line contains receipt text, a participant name, or file bytes.

## Testing

- Unit tests build fixtures at runtime with Pillow (a multipage PDF via
  `save(..., save_all=True, append_images=[...])`, a rotated JPEG, a PNG, a `.docx` written by
  `python-docx`), so no binary fixture enters the repository.
- Page-cap and cleanup tests assert on the temp directory after the exception.
- Poppler-dependent tests are marked and run in the Docker image and CI, where the binary is
  installed; skipping them silently in a local environment is acceptable only because CI runs
  them.

## Open decisions

- The page cap and DPI are defaults, not Torchlight requirements.
- Whether Word receipts should be text-extracted at all, or enter manual review by policy.

## References

- [`backend/README.md`](../../backend/README.md) — OCR packaging and the "no AI" boundary.
- [`app/services/ocr/schemas.py`](../../backend/app/services/ocr/schemas.py) — `NormalizedPage`.
- [`docs/tickets/OCR-02.md`](OCR-02.md) — the extraction ticket this feeds.
