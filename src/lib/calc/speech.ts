// Deterministic spoken-text -> math expression normalizer.

export type SpeechCommand = "evaluate" | "clear" | "backspace" | "stop";
export type SpeechResult =
  | { kind: "command"; command: SpeechCommand }
  | { kind: "expression"; expression: string; evaluate: boolean }
  | { kind: "error"; message: string; raw: string };

const UNITS: Record<string, number> = {
  zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const SCALES: Record<string, number> = { thousand: 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, crore: 1e7, crores: 1e7, million: 1e6, billion: 1e9 };

/** Replaces runs of spoken number words with digits ("forty five" -> "45"). */
export function numberWordsToDigits(text: string): string {
  const words = text.split(" ");
  const out: string[] = [];
  let group: string[] = [];
  const flush = () => { if (group.length) out.push(String(wordsToNumber(group))); group = []; };
  words.forEach((w, k) => {
    if (isNumWord(w)) group.push(w);
    else if (w === "and" && group.length && isNumWord(words[k + 1] ?? "")) { /* skip */ }
    else { flush(); out.push(w); }
  });
  flush();
  return out.join(" ");
}

// Longest phrases first.
const PHRASES: [RegExp, string][] = [
  [/\b(inverse sine|arc sine|arcsine) of\b/g, " asin( "],
  [/\b(inverse cosine|arc cosine|arccosine) of\b/g, " acos( "],
  [/\b(inverse tangent|arc tangent|arctangent) of\b/g, " atan( "],
  [/\b(sine|sin) of\b/g, " sin( "], [/\b(cosine|cos) of\b/g, " cos( "], [/\b(tangent|tan) of\b/g, " tan( "],
  [/\b(sine|sin)\b/g, " sin( "], [/\b(cosine|cos)\b/g, " cos( "], [/\b(tangent|tan)\b/g, " tan( "],
  [/\b(natural log|natural logarithm|ln) of\b/g, " ln( "], [/\b(natural log|natural logarithm|ln)\b/g, " ln( "],
  [/\b(log|logarithm) of\b/g, " log( "], [/\b(log|logarithm)\b/g, " log( "],
  [/\b(absolute value|abs) of\b/g, " abs( "],
  [/\bfactorial\b/g, " ! "],
  [/\bsquared\b/g, " ^ 2 "], [/\bcubed\b/g, " ^ 3 "],
  [/\b(pi|π)\b/g, " pi "], [/\beuler'?s number\b/g, " e "],
  [/\bsquare root of\b/g, " sqrt( "],
  [/\bsquare root\b/g, " sqrt( "],
  [/\bto the power of\b/g, " ^ "],
  [/\braised to\b/g, " ^ "],
  [/\bopen (parenthesis|parentheses|bracket)\b/g, " ( "],
  [/\bclose (parenthesis|parentheses|bracket)\b/g, " ) "],
  [/\bmultiplied by\b/g, " * "],
  [/\bmultiply by\b/g, " * "],
  [/\bdivided by\b/g, " / "],
  [/\bdivide by\b/g, " / "],
  [/\btake away\b/g, " - "],
  [/\bdecimal point\b/g, " point "],
  [/\b(percent|percentage)\b/g, " % "],
  [/\b(plus|add)\b/g, " + "],
  [/\b(minus|subtract)\b/g, " - "],
  [/\b(times|into|x)\b/g, " * "],
  [/\b(over|slash)\b/g, " / "],
  [/\bnegative\b/g, " neg "],
];

const FNS = ["sqrt(", "sin(", "cos(", "tan(", "asin(", "acos(", "atan(", "log(", "ln(", "abs("];
const isNumWord = (w: string) => w in UNITS || w in TENS || w === "hundred" || w in SCALES;

export function cleanText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[,]/g, "")
    .replace(/[.!?;:]+\s*$/, "")
    .replace(/([a-z])-([a-z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}

function wordsToNumber(words: string[]): number {
  let total = 0, current = 0;
  for (const w of words) {
    if (w in UNITS) current += UNITS[w]!;
    else if (w in TENS) current += TENS[w]!;
    else if (w === "hundred") current = (current || 1) * 100;
    else if (w in SCALES) { total += (current || 1) * SCALES[w]!; current = 0; }
  }
  return total + current;
}

export function parseSpeech(raw: string): SpeechResult {
  let text = cleanText(raw);
  if (!text) return { kind: "error", message: "No speech detected", raw };

  if (/^(stop listening|stop)$/.test(text)) return { kind: "command", command: "stop" };
  if (/^(all clear|clear|clear all|reset|start over|start again)$/.test(text)) return { kind: "command", command: "clear" };
  if (/^(delete|backspace|undo)$/.test(text)) return { kind: "command", command: "backspace" };
  if (/^(calculate|equals|equal|equal to|is equal to)$/.test(text)) return { kind: "command", command: "evaluate" };

  let evaluateFlag = false;
  text = text.replace(/^(what is|what's|calculate|compute)\s+/, "");
  const tail = /\s*(equals|equal to|equal|is equal to|calculate|=)$/;
  if (tail.test(text)) { evaluateFlag = true; text = text.replace(tail, ""); }

  // Separate symbols from adjacent characters so "5+3" or "10%" tokenizes.
  text = text.replace(/([+\-*/×÷^%()=!])/g, " $1 ").replace(/×/g, "*").replace(/÷/g, "/");
  for (const [re, rep] of PHRASES) text = text.replace(re, rep);

  const words: string[] = text.split(/\s+/).filter(Boolean);
  const W = (k: number): string => words[k] ?? "";
  const out: string[] = [];
  const unknown: string[] = [];
  let i = 0;
  while (i < words.length) {
    const w = W(i);
    if (w === "neg") { out.push("-"); i++; continue; }
    if (/^\d*\.?\d+$/.test(w) || /^\d+\.$/.test(w)) {
      let num = w;
      // "3 point 5" mixed form
      if (W(i + 1) === "point" && W(i + 2) && (/^\d+$/.test(W(i + 2)) || W(i + 2) in UNITS)) {
        i += 2;
        let dec = "";
        while (i < words.length && (/^\d+$/.test(W(i)) || (W(i) in UNITS && (UNITS[W(i)] ?? 99) < 10))) {
          dec += /^\d+$/.test(W(i)) ? W(i) : String(UNITS[W(i)]);
          i++;
        }
        out.push(`${num}.${dec}`);
        continue;
      }
      out.push(num); i++; continue;
    }
    if (isNumWord(w) || (w === "point" && W(i + 1) in UNITS)) {
      const group: string[] = [];
      while (i < words.length) {
        const cur = W(i);
        if (isNumWord(cur)) { group.push(cur); i++; continue; }
        if (cur === "and" && group.length && isNumWord(W(i + 1) ?? "")) { i++; continue; }
        break;
      }
      let num = group.length ? String(wordsToNumber(group)) : "0";
      if (W(i) === "point") {
        let dec = "";
        let j = i + 1;
        while (j < words.length && ((W(j) in UNITS && (UNITS[W(j)] ?? 99) < 10) || /^\d+$/.test(W(j)))) {
          dec += /^\d+$/.test(W(j)) ? W(j) : String(UNITS[W(j)]);
          j++;
        }
        if (dec) { num = `${num}.${dec}`; i = j; }
      }
      out.push(num);
      continue;
    }
    if (["+", "-", "*", "/", "^", "%", "(", ")", "!", "pi", "e", ...FNS].includes(w)) { out.push(w); i++; continue; }
    if (w === "point") { out.push("."); i++; continue; }
    if (["and", "the", "by", "please", "of"].includes(w)) { i++; continue; }
    unknown.push(w); i++;
  }

  if (unknown.length) {
    return { kind: "error", message: `Couldn't understand "${unknown.join(" ")}"`, raw };
  }
  const expression = out.join("").replace(/([a-z]+)\(\(/g, "$1(");
  if (!expression) return { kind: "error", message: "No math found in speech", raw };
  return { kind: "expression", expression: closeParens(expression), evaluate: evaluateFlag };
}

// sqrt( opened by voice without a spoken close gets closed automatically.
function closeParens(e: string): string {
  const open = (e.match(/\(/g) || []).length - (e.match(/\)/g) || []).length;
  const sqrtCount = (e.match(/[a-z]+\(/g) || []).length;
  return open > 0 && open <= sqrtCount ? e + ")".repeat(open) : e;
}

// Wake phrase "Hey Calcy" (tolerates common speech-to-text spellings).
const WAKE = /^(?:hey|hi|hello|okay|ok)?\s*(?:calcy|calci|calcie|calcee|kalki|kelsey|calc e|cal see|calsea|calky|calculator)\b[\s,]*/;
/** Returns the text after the wake phrase, or null if the wake phrase is absent. */
export function extractWake(raw: string): string | null {
  const t = cleanText(raw).replace(/[,]/g, "");
  const m = t.match(WAKE);
  if (!m || (!/^(hey|hi|hello|okay|ok)/.test(t) && !/^(calcy|calci|calcie)/.test(t))) return null;
  return t.slice(m[0].length).trim();
}
