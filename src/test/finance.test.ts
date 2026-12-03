import { describe, expect, it } from "vitest";
import { periodBounds, summarizeTransactions, type FinanceRecord } from "@/lib/finance";

const rows: FinanceRecord[] = [
  { id: "1", transaction_date: "2026-03-01", direction: "credit", amount: 100, description: "Pay", source: "manual" },
  { id: "2", transaction_date: "2026-03-15", direction: "debit", amount: 23.45, description: "Bill", source: "statement" },
  { id: "3", transaction_date: "2026-03-15", direction: "credit", amount: 1.2, description: "Refund", source: "receipt" },
  { id: "4", transaction_date: "2026-04-01", direction: "debit", amount: 9, description: "Other month", source: "manual" },
  { id: "5", transaction_date: "2027-01-01", direction: "credit", amount: 5, description: "Other year", source: "manual" },
];

describe("dated finance summaries", () => {
  it("includes the selected exact day and calculates credit, debit, and net", () => {
    const result = summarizeTransactions(rows, "day", "2026-03-15");
    expect(result.items.map((row) => row.id)).toEqual(["2", "3"]);
    expect(result.credits).toBe(1.2);
    expect(result.debits).toBe(23.45);
    expect(result.balance).toBe(-22.25);
  });
  it("includes all and only transactions in the selected month", () => {
    expect(summarizeTransactions(rows, "month", "2026-03-10").items.map((row) => row.id)).toEqual(["1", "2", "3"]);
    expect(periodBounds("month", "2026-12-10")).toEqual({ start: "2026-12-01", end: "2027-01-01" });
  });
  it("includes all and only transactions in the selected year", () => {
    expect(summarizeTransactions(rows, "year", "2026-01-01").items.map((row) => row.id)).toEqual(["1", "2", "3", "4"]);
  });
});