"use client";

import { useState, type ChangeEvent, type DragEvent } from "react";
import { buttonStyles } from "@/components/button-styles";
import { uploadReceipt } from "@/lib/api/client";
import { ApiError, ApiResponseError, apiFailureMessage } from "@/lib/api/errors";
import type { AttachedReceipt } from "./expense-draft";
import { CheckIcon, FolderIcon, UploadIcon } from "./icons";
import { formatBytes, ReceiptFile } from "./receipt-file";
import { StepFooter } from "./stepper";

// FE-05's formats plus PNG, which FILE-01 also accepts. A hint only: the server sniffs the real type.
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.doc,.docx,application/pdf,image/jpeg,image/png,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

type Upload =
  | { status: "idle" }
  | { status: "uploading"; name: string; progress: number }
  // The file is held only so a failed upload can be retried.
  | { status: "failed"; name: string; message: string; file: File };

type UploadStepProps = {
  participantId: string;
  receipt: AttachedReceipt | null;
  onReceiptChange: (receipt: AttachedReceipt | null) => void;
  onContinue: () => void;
};

export function UploadStep({ participantId, receipt, onReceiptChange, onContinue }: UploadStepProps) {
  const [upload, setUpload] = useState<Upload>({ status: "idle" });
  const [dragging, setDragging] = useState(false);
  const uploading = upload.status === "uploading";

  async function start(file: File) {
    setUpload({ status: "uploading", name: file.name, progress: 0 });
    try {
      const stored = await uploadReceipt(file, participantId, (progress) =>
        setUpload((current) => (current.status === "uploading" ? { ...current, progress } : current)),
      );
      setUpload({ status: "idle" });
      onReceiptChange({ id: stored.id, name: file.name, byteSize: stored.byte_size, ocrStatus: stored.ocr_status });
    } catch (error) {
      setUpload({ status: "failed", name: file.name, message: uploadFailureMessage(error, file.name), file });
    }
  }

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Cleared at once: the input never shows a file, and the receipt is referenced by id from here on.
    event.target.value = "";
    if (file) void start(file);
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file && !uploading) void start(file);
  }

  const browse = (label: string, style: string) => (
    // A label around the input keeps the native picker, which is what works on phones.
    <label
      className={`${style} cursor-pointer has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-brand-primary`}
    >
      <FolderIcon />
      {label}
      <input type="file" accept={ACCEPT} onChange={pick} disabled={uploading} className="sr-only" />
    </label>
  );

  return (
    <>
      <div className="flex flex-col gap-3 p-5">
        <h4 className="text-base font-semibold text-text-primary">Receipt</h4>

        {receipt ? (
          <ReceiptFile
            name={receipt.name}
            detail={
              <span className="inline-flex items-center gap-1 text-status-success-text">
                <CheckIcon className="size-3.5" />
                Uploaded · {formatBytes(receipt.byteSize)}
              </span>
            }
          >
            {browse("Replace", buttonStyles.secondary)}
            <button type="button" onClick={() => onReceiptChange(null)} className={buttonStyles.secondary}>
              Remove
            </button>
          </ReceiptFile>
        ) : upload.status === "uploading" ? (
          <ReceiptFile name={upload.name} detail={`Uploading… ${Math.round(upload.progress * 100)}%`}>
            <progress value={upload.progress} max={1} aria-label={`Uploading ${upload.name}`} className="h-1.5 w-24 overflow-hidden rounded-full [&::-moz-progress-bar]:bg-brand-primary [&::-webkit-progress-bar]:bg-bg-chip [&::-webkit-progress-value]:bg-brand-primary" />
          </ReceiptFile>
        ) : (
          <div
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={drop}
            className={`flex flex-col items-center gap-2 rounded-xl border border-dashed px-6 py-10 text-center ${
              dragging ? "border-brand-primary bg-brand-soft" : "border-border-strong bg-zinc-50"
            }`}
          >
            <span className="grid size-10 place-items-center rounded-lg border border-border-strong bg-bg-card text-text-primary">
              <UploadIcon />
            </span>
            <p className="text-sm font-medium text-text-primary">
              <span className="hidden sm:inline">Drag and drop a receipt here</span>
              <span className="sm:hidden">Add a photo or file of the receipt</span>
            </p>
            {upload.status === "failed" && <p className="text-sm text-status-danger-text">{upload.message}</p>}
            {/* shortcut: no size limit is shown up front because FILE-01 has no endpoint that reports it; a 413 shows the server's limit. */}
            <p className="text-[13px] text-text-secondary">PDF, JPEG, PNG, or Word. A multi-page receipt is one file.</p>
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              {upload.status === "failed" && (
                <button type="button" onClick={() => void start(upload.file)} className={buttonStyles.secondary}>
                  Try again
                </button>
              )}
              {browse("Browse files", buttonStyles.primary)}
            </div>
          </div>
        )}
        <p aria-live="polite" className="sr-only">
          {upload.status === "failed" ? upload.message : receipt ? `${receipt.name} uploaded.` : ""}
        </p>
      </div>

      <StepFooter
        back={
          // A missing receipt is allowed (expenses.receipt_id is nullable); review follows up on it.
          !receipt && (
            <button type="button" onClick={onContinue} disabled={uploading} className="text-sm font-medium text-text-secondary hover:text-text-primary disabled:opacity-60">
              Continue without a receipt
            </button>
          )
        }
      >
        <button type="button" onClick={onContinue} disabled={!receipt || uploading} className={buttonStyles.primary}>
          Continue
        </button>
      </StepFooter>
    </>
  );
}

function uploadFailureMessage(error: unknown, name: string): string {
  if (error instanceof ApiError) {
    if (error.status === 415) return `${name} is not a supported file type.`;
    // The server reports its own limit, so none is hard-coded here.
    if (error.status === 413) return typeof error.detail === "string" ? error.detail : `${name} is larger than the server accepts.`;
    if (error.status >= 500 && !error.isNotImplemented) return `${name} didn't finish uploading. Try again.`;
    return apiFailureMessage(error);
  }
  if (error instanceof ApiResponseError) return "The server's reply to the upload couldn't be read. Try again.";
  return "The upload didn't reach the server. Check your connection and try again.";
}
