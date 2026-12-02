# Ticket Rail

A phone-first drill app for learning to bartend. Tickets print like a real bar POS, she builds each drink by tapping (ingredients + amounts, method, serve, garnish), and gets a side-by-side of her build vs. the spec. Built for one learner (my partner) who has hospitality and service experience and wants to walk into a bar job interview without getting an eye roll.

Status: working v1, prototyped in Claude chat, now moving to a real repo. Next milestone: installable PWA hosted on GitHub Pages.

## Who it's for and what she said

The learner is the product owner. Her feedback has already shaped the app, and it beats my guesses:

- **Tickets must look like a real POS.** Full item name, modifiers on indented lines (`ROCKS`, `SALT`, brand calls). No made-up shorthand like "OF". She called it out immediately.
- **Families are welcome but never forced.** Explaining one drink through a drink she doesn't know ("a Margarita is a Sidecar with tequila") bounced off her. Families are named after the drink she *does* know and only show *after* she answers. She later came around to the idea via the *Cocktail Codex*.
- **Side-by-side results.** "Yours" vs "Spec", row by row, green or red. Plus two little glass drawings (hers vs spec).
- **Color matters.** Bottle types and the Method / Serve / Garnish sections each have their own color. All-same buttons confused her.
- **Unlock packs of ~5 as she improves**, but she can lock and unlock anything herself.
- **Levels:** 1 = one drink. 2 = multi-drink tickets, she picks the order. 3 = same with a timer (testing recall speed).

When in doubt, build the smallest version and let her react. Her reaction is the spec.

## Architecture

- **One file: `index.html`.** HTML + CSS + vanilla JS, no framework, no build step, no dependencies. Google Fonts (Archivo, IBM Plex Mono) are the only external load. Keep it this way unless there's a real reason not to.
- **State lives in `localStorage`** under key `ticketrail.v1`: `{drinks, prog, packs, deleted, level, pace}`. There is no backend. Backup/restore is a JSON copy-paste in the Packs tab (includes progress).
- **Migration on load:** default drinks (matched by `id`) are replaced with the current `DEFAULTS` unless the user edited them (`edited: true`). Missing defaults are added unless in `deleted`. User-made drinks are kept with `pack: 'custom'`. **Any change to the data shape must keep this migration working**, because her real progress is in there.
- Views are routed on `location.hash`: `#drill`, `#dictionary`, `#edit` (labeled "Packs").

### Key data

- `DEFAULTS`: the 24 drinks. Each has `id, pack, name, family, color, glass, method, methodAlt?, serve, garnish[] (first = canonical), ingredients[], tickets[], iba, note`.
- Ingredient: `{name, amt, accept[], alts?[{name, amts[]}], optional?}`. Amounts are tokens from `AMTS` (`'1.5 oz'`, `'2 dash'`, `'top'`, `'float'`…). `fmt()` renders them (`1½ oz`).
- Ticket: `{mods[], serve?, garnish?[], base?}`. `serve`/`garnish` override the drink defaults; `base` swaps the first ingredient (e.g. `VODKA` on a Martini).
- `PACKS` p1–p5 + `custom`. `S.packs[id] = true` means unlocked.
- Progress per drink: Leitner box 1–5. Right → box+1, wrong → box 1. "Solid" = box ≥ 3. Next pack is suggested at 80% solid.
- `CAT` = ingredient categories + colors. `GL` = glass SVG shapes. `glassSVG()` draws the glass from `glass` text keywords, `color`, serve, garnish.

### Grading rules

- Each ingredient, method, serve, and garnish is graded separately. Optional ingredients are never penalized. Alts (Rye for Bourbon, syrup for a sugar cube) count as correct. `accept[]` covers common real-world variations.
- **Order of operations (levels 2–3) is coached, not scored.** Working bartenders disagree, and the right order depends on the bar's ice. The coach uses one common logic: blended first, stirred-on-ice, built, shaken-on-ice, served-up, hot last.

## Content rules

- **Specs:** IBA official recipe where one exists, converted to oz. Otherwise the common US spec, labeled as such. Every card says *the house spec wins at a real bar.* Don't present any spec as the only right one.
- **Copy voice:** calm, direct, plain words, like a trainer standing next to her at the well. **No em dashes anywhere in UI copy.** Use periods, commas, or "...".
- No emoji icons. Labels in sentence case.

## Design rules

- Look: walnut bar top, thermal-paper tickets, copper accent. Works in light, dark, and system themes (`light-dark()` CSS vars).
- **No purple** unless explicitly asked.
- Phone first: 44px tap targets, 16px inputs, nothing overflows a 360px screen. One motion only (the ticket printing on a new round), off under `prefers-reduced-motion`.

## Hosting and deploy

- **Host on GitHub Pages.** Do **not** suggest or use Vercel, ever (conflict with my employer). Netlify-style alternatives only if Pages truly can't do something.
- No secrets, no keys, no backend, so a public repo is fine.
- **Moving her progress:** localStorage doesn't carry across domains. Before switching her over, she taps **Copy backup** on the old page (Packs tab) and **Restore from box** on the new one. That moves drinks, packs, and progress.

## Next up (in order)

1. **Repo + Pages:** `index.html` at the root, Pages serving from `main`.
2. **Make it an installable PWA:** `manifest.webmanifest` (name "Ticket Rail", standalone, theme color from the walnut/copper palette, no purple), app icons (192, 512, maskable; a simple ticket or glass mark), and a small service worker that caches `index.html` + fonts for offline use. Register it from `index.html`. Test "Add to Home Screen" on iOS Safari and Android Chrome.
3. **Split files only if it helps.** Pulling `DEFAULTS` into `drinks.js` or `drinks.json` is fine if editing gets painful. Keep zero-build.
4. Later ideas, only after she asks: house-spec mode (her bar's recipes override classics), a "call drinks" quick-ticket pack (`TITO'S SODA LIME`, `JAMESON NEAT WATER BACK`), stats on which component she misses most (`prog.miss` already tracks it).

## Testing

There's no test suite yet. What's been working:

- `node --check` on the extracted `<script>` for syntax.
- A Node harness that stubs `document`/`localStorage`, evals the script, and checks: migration from old saved data, every default drink and ticket grades as perfect when built from its own spec, every amount is in `AMTS`, every garnish is in `GARN`, the rail has every ingredient when all packs are unlocked, and a level 2 round runs end to end.
- Playwright + Chrome screenshots at 390×844 in light and dark: drill, order stage, results, Packs, Dictionary.

Worth formalizing into `tests/` early. The "every drink grades perfect against itself" check catches most data mistakes.

## Working with me

- I want the *why* before big changes. Give me a short plan, then build.
- I'm the builder; she's the product owner. If a change affects how she learns, ask whether I've run it by her.
- Keep it small. This is a gift and a learning tool, not a startup.
