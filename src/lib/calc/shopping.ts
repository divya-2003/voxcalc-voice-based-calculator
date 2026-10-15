// Deterministic parser for everyday (incl. Indian English) shopping word problems:
// "3 notebooks at 45 rupees each with 10% off" -> 3*45*(1-10/100). No AI needed.
import { cleanText, numberWordsToDigits } from "./speech";

const NUM = String.raw`(\d+(?:\.\d+)?)`;
const CUR = String.raw`(?:₹|rs\.?|inr|rupees?|bucks|dollars?|\$|€|£)?`;

export function parseShopping(raw: string): string | null {
  let t = numberWordsToDigits(cleanText(raw))
    .replace(/(\d)\s*(?:\/-)/g, "$1")
    .replace(/\bper cent\b|\bpercent(?:age)?\b/g, "%")
    .replace(/(\d)\s+%/g, "$1%")
    .replace(/(₹|rs\.?|\$|€|£)\s*(\d)/g, "$2");
  t = t.replace(/\s+/g, " ");

  const each = new RegExp(String.raw`${NUM}\s+(?:[a-z]+\s+){0,3}?(?:at|for|@|of|costing)\s+${CUR}\s*${NUM}\s*${CUR}\s*(?:each|apiece|a piece|per (?:piece|item|unit|one)|each one|per)\b`);
  const m = t.match(each);
  if (!m) return null;
  let expr = `${m[1]}*${m[2]}`;

  const off = t.match(new RegExp(String.raw`${NUM}%\s*(?:off|discount|less|rebate|concession)`)) ??
    t.match(new RegExp(String.raw`(?:discount|off|rebate|concession) of ${NUM}%`));
  if (off) expr = `${expr}*(1-${off[1]}/100)`;

  const tax = t.match(new RegExp(String.raw`${NUM}%\s*(?:gst|tax|vat)`)) ?? t.match(new RegExp(String.raw`(?:gst|tax|vat) of ${NUM}%`));
  if (tax) expr = `${expr}*(1+${tax[1]}/100)`;
  return expr;
}
