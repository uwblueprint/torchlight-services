"use client";

import { buttonStyles } from "@/components/button-styles";
import { Card } from "@/components/card";
import { StatusBadge } from "@/components/status-badge";
import type { FundingCategory } from "@/lib/api/types";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { fieldLabels, formErrors, type Draft, type DraftValues } from "./expense-draft";

type DraftBatchProps = {
  drafts: Draft[];
  categories: FundingCategory[];
  editingKey: string | null;
  saving: boolean;
  // Result of the last save, shown and announced.
  notice: string;
  onEdit: (draft: Draft) => void;
  onRemove: (key: string) => void;
  onSave: () => void;
};

export function DraftBatch({ drafts, categories, editingKey, saving, notice, onEdit, onRemove, onSave }: DraftBatchProps) {
  const count = drafts.length;
  return (
    <Card
      title={count > 0 ? `Ready to save (${count})` : "Ready to save"}
      description="Drafts stay on this page until you save them. Switching participant or leaving the page discards them."
    >
      {count === 0 ? (
        <p className="px-5 pb-5 text-sm text-text-secondary">Expenses you add will wait here so you can check them before saving.</p>
      ) : (
        <ul className="border-t border-border-default">
          {drafts.map((draft) => (
            <DraftRow
              key={draft.key}
              draft={draft}
              category={categories.find((entry) => entry.id === draft.body.category_id)}
              editing={draft.key === editingKey}
              disabled={saving}
              onEdit={() => onEdit(draft)}
              onRemove={() => onRemove(draft.key)}
            />
          ))}
        </ul>
      )}

      <div className="flex flex-col gap-3 border-t border-border-default bg-zinc-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <p aria-live="polite" className="text-sm text-text-body">
          {notice || (editingKey ? "Finish or cancel the draft you're editing before saving." : "")}
        </p>
        {/* Disabled while a save is in flight, so a double click can't send the batch twice. */}
        <button type="button" onClick={onSave} disabled={count === 0 || saving || editingKey !== null} className={buttonStyles.primary}>
          {saving ? "Saving…" : count === 1 ? "Save 1 expense" : count > 1 ? `Save ${count} expenses` : "Save expenses"}
        </button>
      </div>
    </Card>
  );
}

type DraftRowProps = {
  draft: Draft;
  category: FundingCategory | undefined;
  editing: boolean;
  disabled: boolean;
  onEdit: () => void;
  onRemove: () => void;
};

function DraftRow({ draft, category, editing, disabled, onEdit, onRemove }: DraftRowProps) {
  const { body, estimate, receipt, failure } = draft;
  const subcategory = category?.subcategories.find((entry) => entry.id === body.subcategory_id);
  const name = body.vendor_name ?? body.other_category_desc ?? "No store or vendor";
  const problems = failure ? formErrors(failure) : null;

  return (
    <li className={`flex flex-col gap-2 border-b border-border-default px-5 py-4 last:border-b-0 ${editing ? "bg-brand-soft" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-text-primary">
            {name}
            <StatusBadge tone="neutral">{editing ? "Editing" : "Draft, not saved"}</StatusBadge>
          </p>
          <p className="mt-0.5 line-clamp-2 text-[13px] text-text-secondary">
            {formatDate(body.start_date)} · {category?.name}
            {subcategory && ` · ${subcategory.name}`}
          </p>
        </div>
        <p className="shrink-0 text-sm font-semibold tabular-nums text-text-primary">{formatMoney(body.total_amount)}</p>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-text-secondary">
        {estimate.ok ? (
          <span>
            Estimate for FY {estimate.fiscalYear}: Passport {formatMoney(estimate.estimate.covered_amount)} · out of pocket{" "}
            {formatMoney(estimate.estimate.out_of_pocket_amount)}
          </span>
        ) : (
          <span>No coverage estimate; it&apos;s calculated when saved.</span>
        )}
        {receipt ? (
          <span className="truncate">Receipt: {receipt.name}</span>
        ) : (
          <span className="inline-flex items-center gap-2">
            <StatusBadge tone="warning">No receipt</StatusBadge>
            An admin will follow up.
          </span>
        )}
      </div>

      {problems && (
        <div className="rounded-lg bg-status-danger-bg px-3 py-2 text-[13px] text-status-danger-text">
          <p className="font-medium">Not saved. {problems.general.join(" ") || "Fix the fields below, then save again."}</p>
          {Object.keys(problems.errors).length > 0 && (
            <ul className="mt-1 list-disc pl-5">
              {Object.entries(problems.errors).map(([field, message]) => (
                <li key={field}>
                  {fieldLabels[field as keyof DraftValues]}: {message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {!editing && (
        <div className="flex gap-4">
          <button type="button" onClick={onEdit} disabled={disabled} className="text-sm font-medium text-brand-primary hover:text-brand-pressed disabled:opacity-60">
            Edit<span className="sr-only"> {name}</span>
          </button>
          <button type="button" onClick={onRemove} disabled={disabled} className="text-sm font-medium text-text-secondary hover:text-text-primary disabled:opacity-60">
            Remove<span className="sr-only"> {name}</span>
          </button>
        </div>
      )}
    </li>
  );
}
