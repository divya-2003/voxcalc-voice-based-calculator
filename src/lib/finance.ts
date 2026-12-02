export type FinancePeriod = "day" | "month" | "year";

export type FinanceRecord = {
  id: string;
  transaction_date: string;
  direction: "credit" | "debit";
  amount: number;
  description: string;
  source: "manual" | "receipt" | "statement";
};

export function periodBounds(period: FinancePeriod, date: string): { start: string; end: string } {
  const [yearText = "", monthText = "", dayText = ""] = date.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error("Choose a valid date.");
  }
  if (period === "day") return { start: date, end: nextDate(date) };
  if (period === "month") {
    const start = `${yearText}-${monthText}-01`;
    const nextMonth = month === 12 ? `${year + 1}-01-01` : `${yearText}-${String(month + 1).padStart(2, "0")}-01`;
    return { start, end: nextMonth };
  }
  return { start: `${yearText}-01-01`, end: `${year + 1}-01-01` };
}

function nextDate(date: string): string {
  const [yearText = "", monthText = "", dayText = ""] = date.split("-");
  const dateObj = new Date(Date.UTC(Number(yearText), Number(monthText) - 1, Number(dayText) + 1));
  return `${dateObj.getUTCFullYear()}-${String(dateObj.getUTCMonth() + 1).padStart(2, "0")}-${String(dateObj.getUTCDate()).padStart(2, "0")}`;
}

export function summarizeTransactions(items: FinanceRecord[], period: FinancePeriod, date: string) {
  const { start, end } = periodBounds(period, date);
  const filtered = items.filter((item) => item.transaction_date >= start && item.transaction_date < end);
  const credits = filtered.filter((item) => item.direction === "credit").reduce((sum, item) => sum + item.amount, 0);
  const debits = filtered.filter((item) => item.direction === "debit").reduce((sum, item) => sum + item.amount, 0);
  const cents = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
  return { items: filtered, credits: cents(credits), debits: cents(debits), balance: cents(credits - debits) };
}