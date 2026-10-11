export const CHEATS: { phrase: string; effect: string }[] = [
  { phrase: "Five plus three", effect: "Addition" },
  { phrase: "Twenty times four", effect: "Multiplication" },
  { phrase: "Fifty divided by five", effect: "Division" },
  { phrase: "Open parenthesis five plus three close parenthesis times two", effect: "Parentheses" },
  { phrase: "Three point five plus one", effect: "Decimals" },
  { phrase: "Negative seven plus ten", effect: "Negative numbers" },
  { phrase: "Two to the power of three", effect: "Exponents" },
  { phrase: "Square root of sixteen", effect: "Square roots" },
  { phrase: "Equals", effect: "Execute (also “Calculate”)" },
  { phrase: "Clear", effect: "Clear display" },
  { phrase: "Backspace", effect: "Delete last token" },
  { phrase: "Stop listening", effect: "Stop microphone" },
];

export function CheatSheet({ onTry }: { onTry: (phrase: string) => void }) {
  return (
    <section aria-labelledby="cheats-title" className="rounded-2xl border border-border bg-card p-4">
      <h2 id="cheats-title" className="font-display text-base font-semibold">Try these voice commands</h2>
      <p className="mb-3 text-xs text-muted-foreground">Tap one to try it without the microphone.</p>
      <ul className="grid gap-1 sm:grid-cols-2">
        {CHEATS.map((c) => (
          <li key={c.phrase}>
            <button onClick={() => onTry(c.phrase)}
              className="w-full rounded-lg px-2 py-1.5 text-left hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className="block text-sm">“{c.phrase}”</span>
              <span className="block text-[11px] text-muted-foreground">{c.effect}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
