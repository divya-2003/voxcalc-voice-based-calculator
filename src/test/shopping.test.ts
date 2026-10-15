import { describe, it, expect } from "vitest";
import { parseShopping } from "@/lib/calc/shopping";
import { evaluate } from "@/lib/calc/evaluator";
import { formatMoney } from "@/lib/calc/currency";

const run = (s: string) => evaluate(parseShopping(s)!, "deg");

describe("Indian English shopping problems", () => {
  it("notebooks with 10% off in INR is ₹121.50", () => {
    expect(formatMoney(run("I bought 3 notebooks at 45 rupees each and got 10% off"), "INR")).toBe("₹121.50");
  });
  it("spoken words", () => expect(run("three notebooks at forty five rupees each with ten percent off")).toBeCloseTo(121.5));
  it("rs prefix and discount of", () => expect(run("2 pens for Rs. 20 each, discount of 5%")).toBeCloseTo(38));
  it("adds GST", () => expect(run("4 books at ₹100 each plus 18% GST")).toBeCloseTo(472));
  it("non-shopping text returns null", () => expect(parseShopping("what is the capital of india")).toBeNull());
});
