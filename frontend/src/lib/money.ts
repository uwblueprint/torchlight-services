import type { Money, SignedMoney } from "@/lib/api/types";

const currency = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" });

// Intl formats the string exactly; never Number() it.
export function formatMoney(amount: Money | SignedMoney): string {
  return currency.format(amount as Intl.StringNumericLiteral);
}

// Reads the sign from the string; not arithmetic.
export function isNegative(amount: SignedMoney): boolean {
  return amount.startsWith("-");
}

// Reads the digits; not arithmetic.
export function isZero(amount: Money | SignedMoney): boolean {
  return /^-?0+\.00$/.test(amount);
}

export type AmountInput = { ok: true; amount: Money } | { ok: false; message: string };

// Normalizes what a person typed ("$1,234.5") to the wire format ("1234.50") with string edits only.
// A courtesy check: the API still validates the amount.
export function parseAmountInput(text: string): AmountInput {
  const typed = text.trim().replace(/^\$\s*/, "");
  if (typed === "") return { ok: false, message: "Enter the total amount." };
  if (typed.startsWith("-")) return { ok: false, message: "The amount can't be negative." };
  if (/[^\d.,]/.test(typed)) return { ok: false, message: "Use numbers only, like 24.50." };

  const match = /^(\d{1,3}(?:,\d{3})+|\d*)(?:\.(\d*))?$/.exec(typed);
  if (!match || (match[1] === "" && !match[2])) return { ok: false, message: "Enter an amount like 24.50." };
  const [, whole, fraction = ""] = match;
  if (fraction.length > 2) return { ok: false, message: "Use at most two decimal places." };

  const digits = whole.replaceAll(",", "").replace(/^0+(?=\d)/, "") || "0";
  return { ok: true, amount: `${digits}.${fraction.padEnd(2, "0")}` as Money };
}
