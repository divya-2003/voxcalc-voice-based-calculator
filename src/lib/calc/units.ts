// Unit conversion tables: factor to the category's base unit.
export type UnitCategory = "length" | "mass" | "volume" | "area" | "speed" | "time" | "temperature";

export const UNITS: Record<UnitCategory, Record<string, number>> = {
  length: { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344 },
  mass: { mg: 1e-6, g: 0.001, kg: 1, t: 1000, oz: 0.028349523125, lb: 0.45359237 },
  volume: { ml: 0.001, l: 1, "m³": 1000, tsp: 0.00492892, tbsp: 0.0147868, cup: 0.236588, "fl oz": 0.0295735, gal: 3.78541 },
  area: { "cm²": 1e-4, "m²": 1, "km²": 1e6, "ft²": 0.09290304, acre: 4046.8564224, hectare: 10000 },
  speed: { "m/s": 1, "km/h": 1 / 3.6, mph: 0.44704, knot: 0.514444 },
  time: { s: 1, min: 60, h: 3600, day: 86400, week: 604800, year: 31557600 },
  temperature: { "°C": 1, "°F": 1, K: 1 },
};

export function convert(cat: UnitCategory, value: number, from: string, to: string): number {
  if (cat === "temperature") {
    const c = from === "°C" ? value : from === "°F" ? (value - 32) * 5 / 9 : value - 273.15;
    return to === "°C" ? c : to === "°F" ? c * 9 / 5 + 32 : c + 273.15;
  }
  const t = UNITS[cat];
  return (value * t[from]!) / t[to]!;
}
