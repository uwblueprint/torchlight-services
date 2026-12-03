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
