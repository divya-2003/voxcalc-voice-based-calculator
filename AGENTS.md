<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->
- Calculator math uses a hand-written recursive-descent parser (src/lib/calc); never eval/new Function, for safety and determinism.
- Keep the mobile calculator core in a viewport-height flex layout with flexible keypad tracks; supporting history and help remain outside it so equals stays reachable.
- AI word problems use createServerFn (src/lib/ai/*.functions.ts) with gateway code in *.server.ts; AI expressions are re-checked by the safe parser before use.
- Integrals/derivatives use src/lib/calc/symbolic.ts (own x-expression parser with formula + numeric fallback); matrix and unit math live in matrix.ts/units.ts — keeps all math eval-free and testable.
- Word problem Solve tries the deterministic speech-to-math parser first and only calls AI when it can't answer — saves AI usage.
- Shopping word problems (qty at price each, % off, GST) are parsed deterministically in src/lib/calc/shopping.ts before AI — instant and free.
- Cross-device sync is optional: localStorage stays the source while signed out; signed-in users merge local+cloud history (src/lib/sync, hooks/use-cloud-sync.ts) via RLS-scoped tables with realtime.
- Calcy is activation-gated: the mic never starts on page load; the user wakes it once (tap mic or M), after which only wake-worded speech acts and answers are spoken back. Statuses (off, ready, waiting, mic errors) show in the compact voice bar.
- The home page is the calculator only (header with hamburger, display, voice bar, toolbar, scientific keys, keypad). History, word problems, voice commands, advanced tools, keyboard help, and privacy all live in the hamburger menu's sections (menuSection state in src/routes/index.tsx); there is no desktop history side panel.
- Keep sidebar tools as full-page views managed by the calculator route so they retain live calculator callbacks without duplicating calculator state.
- Calculator preferences sync through calc_settings (SyncedSettings): dark, lang, angle, sci, and word-problem currency; word-problem currency state is owned by src/routes/index.tsx, not WordProblem or localStorage-only logic.
- Dated finance records are user-owned in Lovable Cloud; screenshot extraction stays server-side and only reviewed entries persist, keeping account data private and editable.
