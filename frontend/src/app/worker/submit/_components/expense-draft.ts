import type { FieldErrors } from "@/lib/api/errors";
import type { CoverageEstimate, ExpenseCreate, FiscalYear, FundingCategory, Money, OcrStatus } from "@/lib/api/types";
import { parseAmountInput } from "@/lib/money";

// What the worker typed, kept as text so a draft can go back into the form unchanged.
export type DraftValues = {
  category_id: string;
  subcategory_id: string;
  other_category_desc: string;
  vendor_name: string;
  start_date: string;
  amount: string;
  note: string;
};

export const emptyValues: DraftValues = {
  category_id: "",
  subcategory_id: "",
  other_category_desc: "",
  vendor_name: "",
  start_date: "",
  amount: "",
  note: "",
};

export const fieldLabels: Record<keyof DraftValues, string> = {
  category_id: "Spending category",
  subcategory_id: "Subcategory",
  other_category_desc: "What the expense was for",
  vendor_name: "Store or vendor",
  start_date: "Date on receipt",
  amount: "Total amount",
  note: "Note",
};

// The uploaded receipt, by id. The file itself is dropped once the upload succeeds.
export type AttachedReceipt = { id: string; name: string; byteSize: number; ocrStatus: OcrStatus };

export type Estimate =
  | { ok: true; estimate: CoverageEstimate; fiscalYear: FiscalYear }
  | { ok: false; message: string; fiscalYear: FiscalYear };

export type SaveFailure = { message: string; fields: FieldErrors };

export type Draft = {
  key: string;
  values: DraftValues;
  receipt: AttachedReceipt | null;
  body: ExpenseCreate;
  estimate: Estimate;
  failure: SaveFailure | null;
};

// Courtesy checks that mirror the API, which validates everything again.
export function validateDraft(values: DraftValues, category: FundingCategory | undefined): { errors: FieldErrors; amount: Money | null } {
  const errors: FieldErrors = {};
  if (!category) errors.category_id = "Choose a spending category.";
  if (category && category.subcategories.length > 0 && !values.subcategory_id) errors.subcategory_id = "Choose a subcategory.";
  if (category?.requires_description && !values.other_category_desc.trim()) {
    errors.other_category_desc = "Describe what this expense was for.";
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(values.start_date)) errors.start_date = "Enter the date on the receipt.";
  const amount = parseAmountInput(values.amount);
  if (!amount.ok) errors.amount = amount.message;
  return { errors, amount: amount.ok ? amount.amount : null };
}

export function toCreateBody(
  values: DraftValues,
  amount: Money,
  category: FundingCategory,
  participantId: string,
  receipt: AttachedReceipt | null,
): ExpenseCreate {
  return {
    participant_id: participantId,
    receipt_id: receipt?.id ?? null,
    start_date: values.start_date,
    vendor_name: values.vendor_name.trim() || null,
    total_amount: amount,
    category_id: category.id,
    // Only sent where the category uses them, so a hidden field can't carry a stale value.
    subcategory_id: category.subcategories.length > 0 ? values.subcategory_id : null,
    other_category_desc: category.requires_description ? values.other_category_desc.trim() : null,
    family_informed_note: values.note.trim() || null,
    source_kind: "worker",
  };
}

const formFields: Record<string, keyof DraftValues> = {
  category_id: "category_id",
  subcategory_id: "subcategory_id",
  other_category_desc: "other_category_desc",
  vendor_name: "vendor_name",
  start_date: "start_date",
  total_amount: "amount",
  family_informed_note: "note",
};

// Puts the API's field errors on the form field they belong to; the rest are shown with the draft.
export function formErrors(failure: SaveFailure): { errors: FieldErrors; general: string[] } {
  const errors: FieldErrors = {};
  const general = failure.message ? [failure.message] : [];
  for (const [field, message] of Object.entries(failure.fields)) {
    const formField = formFields[field];
    if (formField) errors[formField] = message;
    else general.push(message);
  }
  return { errors, general };
}
