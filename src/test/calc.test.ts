import { describe, it, expect } from "vitest";
import { evaluate, formatNumber } from "@/lib/calc/evaluator";
import { parseSpeech } from "@/lib/calc/speech";

const ev = (s: string) => formatNumber(evaluate(s));

describe("evaluator", () => {
  it("precedence", () => expect(ev("2+3*4")).toBe("14"));
  it("parens", () => expect(ev("(2+3)*4")).toBe("20"));
  it("power right-assoc and unary", () => { expect(ev("2^3^2")).toBe("512"); expect(ev("-2^2")).toBe("-4"); });
  it("percent", () => { expect(ev("200*10%")).toBe("20"); expect(ev("50%")).toBe("0.5"); });
  it("sqrt", () => expect(ev("sqrt(16)")).toBe("4"));
  it("float cleanup", () => expect(ev("0.1+0.2")).toBe("0.3"));
  it("negative zero", () => expect(ev("-0")).toBe("0"));
  it("errors", () => {
    expect(() => evaluate("5/0")).toThrow("Cannot divide by zero");
    expect(() => evaluate("(2+3")).toThrow("Unmatched parentheses");
    expect(() => evaluate("2+")).toThrow("Incomplete expression");
  });
});

const exp = (s: string) => { const r = parseSpeech(s); return r.kind === "expression" ? r.expression : r.kind; };

describe("speech", () => {
  it("compound", () => expect(exp("twenty-five plus three")).toBe("25+3"));
  it("hundreds", () => expect(exp("one hundred and five")).toBe("105"));
  it("thousands", () => expect(exp("two thousand five hundred")).toBe("2500"));
  it("decimals", () => expect(exp("three point five times two")).toBe("3.5*2"));
  it("negative", () => expect(exp("negative five plus 2")).toBe("-5+2"));
  it("ops", () => {
    expect(exp("10 divided by 2")).toBe("10/2");
    expect(exp("8 multiplied by 3")).toBe("8*3");
    expect(exp("9 take away 4")).toBe("9-4");
    expect(exp("2 to the power of 3")).toBe("2^3");
    expect(exp("square root of 16")).toBe("sqrt(16)");
    expect(exp("200 times 10 percent")).toBe("200*10%");
    expect(exp("open bracket 2 plus 3 close bracket times 4")).toBe("(2+3)*4");
  });
  it("terminal equals", () => expect(parseSpeech("nine plus six equals.")).toEqual({ kind: "expression", expression: "9+6", evaluate: true }));
  it("commands", () => {
    expect(parseSpeech("All clear")).toEqual({ kind: "command", command: "clear" });
    expect(parseSpeech("backspace")).toEqual({ kind: "command", command: "backspace" });
    expect(parseSpeech("stop listening")).toEqual({ kind: "command", command: "stop" });
    expect(parseSpeech("calculate")).toEqual({ kind: "command", command: "evaluate" });
  });
  it("ambiguous keeps raw", () => { const r = parseSpeech("banana plus two"); expect(r.kind).toBe("error"); if (r.kind === "error") expect(r.raw).toBe("banana plus two"); });
});

import { loadHistory, saveHistory, makeRecord, HISTORY_KEY } from "@/lib/calc/history";
describe("history", () => {
  const rec = () => makeRecord({ transcript: null, normalizedExpression: "1+1", result: "2", inputMethod: "manual" });
  it("uses versioned key", () => { saveHistory([rec()], localStorage); expect(localStorage.getItem("voicecalc.history.v1")).toContain("1+1"); expect(HISTORY_KEY).toBe("voicecalc.history.v1"); });
  it("corrupt data falls back", () => { localStorage.setItem(HISTORY_KEY, "{bad"); expect(Array.isArray(loadHistory(localStorage))).toBe(true); });
  it("quota failure keeps memory", () => {
    const broken = { setItem: () => { throw new Error("quota"); }, getItem: () => null, removeItem: () => {} } as unknown as Storage;
    expect(saveHistory([rec()], broken)).toBe(false);
    expect(loadHistory(broken)).toHaveLength(1);
  });
});

describe("scientific", () => {
  it("trig deg/rad", () => { expect(ev("sin(30)")).toBe("0.5"); expect(ev("cos(90)")).toBe("0"); expect(formatNumber(evaluate("sin(pi/2)", "rad"))).toBe("1"); });
  it("logs", () => { expect(ev("log(1000)")).toBe("3"); expect(ev("ln(e)")).toBe("1"); expect(() => evaluate("log(0)")).toThrow(); });
  it("factorial", () => { expect(ev("5!")).toBe("120"); expect(() => evaluate("2.5!")).toThrow(); });
  it("abs and pi", () => { expect(ev("abs(-3)")).toBe("3"); expect(ev("2*π")).toBe("6.28318530718"); });
  it("speech", () => {
    expect(exp("sine of 30")).toBe("sin(30)");
    expect(exp("log of 100")).toBe("log(100)");
    expect(exp("5 factorial")).toBe("5!");
    expect(exp("pi times 2")).toBe("pi*2");
    expect(exp("3 squared")).toBe("3^2");
    expect(parseSpeech("start over")).toEqual({ kind: "command", command: "clear" });
  });
});

import { extractWake } from "@/lib/calc/speech";
describe("wake phrase", () => {
  it("strips hey calcy", () => expect(extractWake("Hey, Calcy, what is two plus four?")).toBe("what is two plus four"));
  it("recognizes the spoken hey calc variant", () => expect(extractWake("Hey Calc what is two plus four")).toBe("what is two plus four"));
  it("recognizes Calcy without a greeting", () => expect(extractWake("Calcy, five plus three")).toBe("five plus three"));
  it("ignores speech without wake phrase", () => expect(extractWake("two plus four")).toBeNull());
  it("wake only", () => expect(extractWake("Hey Calcy")).toBe(""));
  it("full flow", () => expect(exp(extractWake("Hey Calcy what is two plus four")!)).toBe("2+4"));
});

import { historyToCsv } from "@/lib/calc/csv";
describe("csv export", () => {
  it("includes expression, result, timestamp and method with escaping", () => {
    const csv = historyToCsv([{ id: "1", transcript: 'say "hi", ok', normalizedExpression: "-2+3", result: "1", inputMethod: "voice", timestamp: 0 }]);
    const [head, row] = csv.split("\r\n");
    expect(head).toBe("Expression,Result,Timestamp,Input method,Transcript");
    expect(row).toBe(`"'-2+3",1,1970-01-01T00:00:00.000Z,Voice,"say ""hi"", ok"`);
  });
});

import { parseX, diff, integrate, toStr, evalX, numericIntegral } from "@/lib/calc/symbolic";
import { determinant, inverse, multiply } from "@/lib/calc/matrix";
import { convert } from "@/lib/calc/units";
describe("advanced tools", () => {
  it("derivative of x^3 at 2 is 12", () => expect(evalX(diff(parseX("x^3")), 2)).toBeCloseTo(12));
  it("integral of x^2 from 0 to 3 is 9", () => { const F = integrate(parseX("x^2"))!; expect(evalX(F, 3) - evalX(F, 0)).toBeCloseTo(9); });
  it("integral formula of 3x^2", () => expect(toStr(integrate(parseX("3x^2"))!)).toContain("x^3"));
  it("numeric integral fallback", () => expect(numericIntegral(parseX("x*sin(x)"), 0, Math.PI)).toBeCloseTo(Math.PI, 5));
  it("det [[1,2],[3,4]] = -2", () => expect(determinant([[1, 2], [3, 4]])).toBeCloseTo(-2));
  it("A * A^-1 = I", () => { const m = multiply([[1, 2], [3, 4]], inverse([[1, 2], [3, 4]])); expect(m[0]![0]).toBeCloseTo(1); expect(m[0]![1]).toBeCloseTo(0); });
  it("10 km = 6.2137 mi", () => expect(convert("length", 10, "km", "mi")).toBeCloseTo(6.2137, 3));
  it("100 °C = 212 °F", () => expect(convert("temperature", 100, "°C", "°F")).toBeCloseTo(212));
});
