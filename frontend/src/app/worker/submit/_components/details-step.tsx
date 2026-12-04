"use client";

import type { FormEvent } from "react";
import { buttonStyles } from "@/components/button-styles";
import { Field, inputStyles } from "@/components/form-field";
import type { FieldErrors } from "@/lib/api/errors";
import type { FundingCategory } from "@/lib/api/types";
import type { AttachedReceipt, DraftValues } from "./expense-draft";
import { AlertIcon } from "./icons";
import { ReceiptPanel } from "./receipt-file";
import { StepFooter } from "./stepper";

export const fieldId = (field: keyof DraftValues) => `expense-${field}`;

type DetailsStepProps = {
  categories: FundingCategory[];
  values: DraftValues;
  errors: FieldErrors;
  receipt: AttachedReceipt | null;
  onChange: (field: keyof DraftValues, value: string) => void;
  onBack: () => void;
  onReview: () => void;
};

export function DetailsStep({ categories, values, errors, receipt, onChange, onBack, onReview }: DetailsStepProps) {
  const category = categories.find((entry) => entry.id === values.category_id);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onReview();
  }

  // Shared props for each text control: bound value, error state, and the hint/error description.
  const control = (field: keyof DraftValues, describedBy: string | undefined) => ({
    id: fieldId(field),
    value: values[field],
    "aria-invalid": errors[field] ? true : undefined,
    "aria-describedby": describedBy,
  });

  return (
    // noValidate: the checks below give one message style; the API validates again either way.
    <form noValidate onSubmit={submit}>
      <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="flex flex-col gap-4 p-5">
          <Field id={fieldId("category_id")} label="Spending category" error={errors.category_id}>
            {(describedBy) => (
              <select {...control("category_id", describedBy)} onChange={(event) => onChange("category_id", event.target.value)} className={inputStyles}>
                <option value="">Choose a category</option>
                {categories.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                  </option>
                ))}
              </select>
            )}
          </Field>

          {/* Only for categories that define subcategories, and then required. */}
          {category && category.subcategories.length > 0 && (
            <Field id={fieldId("subcategory_id")} label="Subcategory" error={errors.subcategory_id}>
              {(describedBy) => (
                <select {...control("subcategory_id", describedBy)} onChange={(event) => onChange("subcategory_id", event.target.value)} className={inputStyles}>
                  <option value="">Choose a subcategory</option>
                  {category.subcategories.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          )}

          {category?.requires_description && (
            <Field
              id={fieldId("other_category_desc")}
              label="What the expense was for"
              hint="Required for this category."
              error={errors.other_category_desc}
            >
              {(describedBy) => (
                <input {...control("other_category_desc", describedBy)} onChange={(event) => onChange("other_category_desc", event.target.value)} className={inputStyles} />
              )}
            </Field>
          )}

          <h4 className="mt-2 text-base font-semibold text-text-primary">Receipt details</h4>
          <OcrNotice receipt={receipt} />

          <div className="grid gap-4 sm:grid-cols-2">
            <Field id={fieldId("vendor_name")} label="Store or vendor" optional error={errors.vendor_name}>
              {(describedBy) => (
                <input {...control("vendor_name", describedBy)} onChange={(event) => onChange("vendor_name", event.target.value)} autoComplete="off" className={inputStyles} />
              )}
            </Field>
            <Field id={fieldId("start_date")} label="Date on receipt" error={errors.start_date}>
              {(describedBy) => (
                <input {...control("start_date", describedBy)} type="date" onChange={(event) => onChange("start_date", event.target.value)} className={inputStyles} />
              )}
            </Field>
          </div>

          <Field id={fieldId("amount")} label="Total amount" error={errors.amount}>
            {(describedBy) => (
              <div className="relative">
                <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-text-secondary">
                  $
                </span>
                {/* Text, not type="number": the value stays a decimal string and is never parsed as a float. */}
                <input
                  {...control("amount", describedBy)}
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0.00"
                  onChange={(event) => onChange("amount", event.target.value)}
                  className={`${inputStyles} pl-7`}
                />
              </div>
            )}
          </Field>

          <Field id={fieldId("note")} label="Note" optional error={errors.note}>
            {(describedBy) => (
              <input
                {...control("note", describedBy)}
                placeholder="e.g. Receipt got wet, total was $120 at the counter"
                onChange={(event) => onChange("note", event.target.value)}
                className={inputStyles}
              />
            )}
          </Field>
        </div>
        <ReceiptPanel receipt={receipt} onChange={onBack} />
      </div>

      <StepFooter
        back={
          <button type="button" onClick={onBack} className="text-sm font-medium text-text-secondary hover:text-text-primary">
            Back
          </button>
        }
      >
        <button type="submit" className={buttonStyles.primary}>
          Review expense
        </button>
      </StepFooter>
    </form>
  );
}

// OCR is advisory: when it couldn't run, say so and let the worker type everything. It never blocks entry.
function OcrNotice({ receipt }: { receipt: AttachedReceipt | null }) {
  if (receipt?.ocrStatus === "failed") {
    return (
      <p className="flex items-center gap-2 rounded-lg bg-status-warning-bg px-3 py-2.5 text-[13px] text-status-warning-text">
        <AlertIcon />
        We couldn&apos;t read this receipt. Enter the details from it yourself.
      </p>
    );
  }
  if (receipt?.ocrStatus === "skipped") {
    return (
      <p className="flex items-center gap-2 rounded-lg bg-bg-chip px-3 py-2.5 text-[13px] text-text-body">
        <AlertIcon />
        This file type isn&apos;t read automatically. Enter the details from it yourself.
      </p>
    );
  }
  return null;
}
