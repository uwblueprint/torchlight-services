"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { FieldErrors } from "@/lib/api/errors";
import type { ExpenseCreate, FiscalYear, FundingCategory } from "@/lib/api/types";
import { checkCoverage, saveExpenses } from "../actions";
import { DetailsStep, fieldId } from "./details-step";
import { DraftBatch } from "./draft-batch";
import {
  emptyValues,
  formErrors,
  toCreateBody,
  validateDraft,
  type AttachedReceipt,
  type Draft,
  type DraftValues,
  type Estimate,
} from "./expense-draft";
import { ReviewStep } from "./review-step";
import { Stepper, steps, type Step } from "./stepper";
import { UploadStep } from "./upload-step";

type ExpenseEntryProps = {
  participant: { id: string; display_name: string };
  fiscalYear: FiscalYear;
  categories: FundingCategory[];
};

// The expense being reviewed, with its estimate once BE-01 answers.
type Pending = { body: ExpenseCreate; estimate: Estimate | null };

export function ExpenseEntry({ participant, fiscalYear, categories }: ExpenseEntryProps) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("upload");
  const [receipt, setReceipt] = useState<AttachedReceipt | null>(null);
  const [values, setValues] = useState<DraftValues>(emptyValues);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [general, setGeneral] = useState<string[]>([]);
  const [pending, setPending] = useState<Pending | null>(null);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const savingRef = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  const category = categories.find((entry) => entry.id === values.category_id);
  const stepIndex = steps.findIndex((entry) => entry.id === step);

  // Moves focus to the new step so keyboard and screen reader users land on it; not on first render.
  useEffect(() => {
    if (moved.current) headingRef.current?.focus();
    moved.current = true;
  }, [step, editingKey]);

  // Unsaved drafts live only in this page's state.
  useEffect(() => {
    if (drafts.length === 0) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [drafts.length]);

  function change(field: keyof DraftValues, value: string) {
    // A new category invalidates the old subcategory.
    setValues((current) => ({ ...current, [field]: value, ...(field === "category_id" && { subcategory_id: "" }) }));
    setErrors(({ [field]: _cleared, ...rest }) => rest);
  }

  function review() {
    const checked = validateDraft(values, category);
    setErrors(checked.errors);
    const firstInvalid = Object.keys(checked.errors)[0] as keyof DraftValues | undefined;
    if (firstInvalid || !category || !checked.amount) {
      if (firstInvalid) document.getElementById(fieldId(firstInvalid))?.focus();
      return;
    }
    const body = toCreateBody(values, checked.amount, category, participant.id, receipt);
    setPending({ body, estimate: null });
    setStep("review");
    void estimate(body);
  }

  async function estimate(body: ExpenseCreate) {
    setPending((current) => (current?.body === body ? { body, estimate: null } : current));
    let result: Estimate;
    try {
      const response = await checkCoverage({
        participant_id: participant.id,
        fiscal_year: fiscalYear,
        category_id: body.category_id ?? "",
        requested_amount: body.total_amount,
      });
      result = { ...response, fiscalYear };
    } catch {
      result = { ok: false, message: "The server didn't respond.", fiscalYear };
    }
    // Ignored if the worker has already moved on to a different expense.
    setPending((current) => (current?.body === body ? { body, estimate: result } : current));
  }

  function reset() {
    setStep("upload");
    setReceipt(null);
    setValues(emptyValues);
    setErrors({});
    setGeneral([]);
    setPending(null);
    setEditingKey(null);
  }

  function addToBatch() {
    if (!pending?.estimate) return;
    const draft: Draft = {
      key: editingKey ?? crypto.randomUUID(),
      values,
      receipt,
      body: pending.body,
      estimate: pending.estimate,
      failure: null,
    };
    setDrafts((current) => (editingKey ? current.map((entry) => (entry.key === editingKey ? draft : entry)) : [...current, draft]));
    setNotice(`${editingKey ? "Updated" : "Added"} ${draft.body.vendor_name ?? "the expense"} ${editingKey ? "in" : "to"} the batch.`);
    reset();
  }

  function edit(draft: Draft) {
    const shown = draft.failure ? formErrors(draft.failure) : { errors: {}, general: [] };
    setValues(draft.values);
    setReceipt(draft.receipt);
    setErrors(shown.errors);
    setGeneral(shown.general);
    setPending(null);
    setEditingKey(draft.key);
    setStep("details");
  }

  function remove(key: string) {
    setDrafts((current) => current.filter((entry) => entry.key !== key));
    if (key === editingKey) reset();
  }

  async function save() {
    // The ref blocks a second click that lands before the disabled state renders.
    if (savingRef.current || drafts.length === 0) return;
    savingRef.current = true;
    setSaving(true);
    setNotice("");
    const batch = drafts;
    try {
      const outcomes = new Map((await saveExpenses(batch.map(({ key, body }) => ({ key, body })))).map((entry) => [entry.key, entry]));
      const failed = batch.flatMap((draft) => {
        const outcome = outcomes.get(draft.key);
        return outcome && !outcome.saved ? [{ ...draft, failure: { message: outcome.message, fields: outcome.fields } }] : [];
      });
      const savedCount = batch.length - failed.length;
      // Saved rows leave the batch; drafts added during the save stay.
      setDrafts((current) => [...failed, ...current.filter((draft) => !outcomes.has(draft.key))]);
      setNotice(
        [
          savedCount > 0 && `Saved ${savedCount} ${savedCount === 1 ? "expense" : "expenses"}.`,
          failed.length > 0 && `${failed.length} couldn't be saved and ${failed.length === 1 ? "is" : "are"} still here with the reason.`,
        ]
          .filter(Boolean)
          .join(" "),
      );
      // The first failure opens in the form so its errors sit on the fields themselves.
      if (failed.length > 0) edit(failed[0]);
    } catch {
      // The request itself failed, so some rows may have been stored. Show the server's list before a retry.
      setNotice("The save didn't finish, so some expenses may not have saved. Check the list below before saving again.");
      router.refresh();
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <>
      <section aria-labelledby="add-expense-heading" className="overflow-hidden rounded-xl border border-border-strong bg-bg-card">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border-default px-5 py-4">
          <h2 id="add-expense-heading" className="text-lg font-semibold tracking-tight text-text-primary">
            {editingKey ? "Edit draft" : "New expense"}
          </h2>
          {editingKey && (
            <button type="button" onClick={reset} className="text-sm font-medium text-text-secondary hover:text-text-primary">
              Cancel editing
            </button>
          )}
        </header>
        <Stepper current={step} />
        <h3 ref={headingRef} tabIndex={-1} className="sr-only">
          Step {stepIndex + 1} of {steps.length}: {steps[stepIndex].label}
        </h3>

        {general.length > 0 && (
          <p role="alert" className="mx-5 mt-5 rounded-lg bg-status-danger-bg px-3 py-2 text-[13px] text-status-danger-text">
            {general.join(" ")}
          </p>
        )}

        {step === "upload" && (
          <UploadStep participantId={participant.id} receipt={receipt} onReceiptChange={setReceipt} onContinue={() => setStep("details")} />
        )}
        {step === "details" && (
          <DetailsStep
            categories={categories}
            values={values}
            errors={errors}
            receipt={receipt}
            onChange={change}
            onBack={() => setStep("upload")}
            onReview={review}
          />
        )}
        {step === "review" && pending && category && (
          <ReviewStep
            participantName={participant.display_name}
            body={pending.body}
            category={category}
            receipt={receipt}
            estimate={pending.estimate}
            editing={editingKey !== null}
            onEdit={() => setStep("details")}
            onChangeReceipt={() => setStep("upload")}
            onRetryEstimate={() => void estimate(pending.body)}
            onAdd={addToBatch}
          />
        )}
      </section>

      <DraftBatch
        drafts={drafts}
        categories={categories}
        editingKey={editingKey}
        saving={saving}
        notice={notice}
        onEdit={edit}
        onRemove={remove}
        onSave={() => void save()}
      />
    </>
  );
}
