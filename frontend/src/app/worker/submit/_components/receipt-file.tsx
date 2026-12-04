import type { ReactNode } from "react";
import type { AttachedReceipt } from "./expense-draft";
import { FileIcon } from "./icons";

// Byte counts, not money, so plain arithmetic is fine here.
export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// One file as a row: icon tile, name, a detail line, and optional actions.
export function ReceiptFile({ name, detail, children }: { name: string; detail: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border-strong bg-bg-card p-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-bg-chip text-text-secondary">
        <FileIcon className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-text-primary" title={name}>
          {name}
        </p>
        <div className="text-[13px] text-text-secondary">{detail}</div>
      </div>
      {children && <div className="flex gap-2">{children}</div>}
    </div>
  );
}

// Figma's right-hand receipt column. The preview area stays a placeholder: the file isn't kept after upload.
export function ReceiptPanel({ receipt, onChange }: { receipt: AttachedReceipt | null; onChange: () => void }) {
  return (
    <aside aria-label="Receipt" className="flex flex-col gap-3 border-t border-border-default bg-zinc-50 p-5 lg:border-t-0 lg:border-l">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-text-primary" title={receipt?.name}>
            {receipt?.name ?? "No receipt attached"}
          </p>
          <p className="text-[13px] text-text-secondary">
            {receipt ? `${formatBytes(receipt.byteSize)} · uploaded` : "An admin will follow up on the missing receipt."}
          </p>
        </div>
        <button type="button" onClick={onChange} className="shrink-0 text-sm font-medium text-brand-primary hover:text-brand-pressed focus-visible:outline-2 focus-visible:outline-brand-primary">
          {receipt ? "Replace" : "Add receipt"}
        </button>
      </div>
      {/* shortcut: no preview because the file isn't kept after upload; show FILE-01's signed URL (GET /receipts/{id}) once it exists. */}
      <div className="hidden min-h-56 flex-1 flex-col items-center justify-center gap-2 rounded-xl bg-bg-chip p-6 text-center text-[13px] text-text-secondary lg:flex">
        <FileIcon className="size-6" />
        {receipt ? "Receipt previews aren't available yet." : "No receipt for this expense."}
      </div>
    </aside>
  );
}
