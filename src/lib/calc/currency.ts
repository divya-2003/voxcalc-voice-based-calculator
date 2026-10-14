export const CURRENCIES: [string, string][] = [
  ["INR", "Indian rupee"], ["USD", "US dollar"], ["EUR", "Euro"], ["GBP", "British pound"],
  ["JPY", "Japanese yen"], ["AUD", "Australian dollar"], ["CAD", "Canadian dollar"], ["AED", "UAE dirham"], ["SGD", "Singapore dollar"],
];

export function formatMoney(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency, maximumFractionDigits: 2 }).format(value);
  } catch {
    return `${value} ${currency}`;
  }
}
