# Well or Call

Formerly "Ticket Rail". Display name only: the repo, Pages URL, `localStorage` keys (`ticketrail.v1`), backup `app:'ticket-rail'` field, cache prefix, and file names keep the old name on purpose.

A phone-first drill app for learning to bartend. Tickets print like a real bar POS, she builds each drink by tapping (ingredients + amounts, method, serve, garnish), and gets a side-by-side of her build vs. the spec. Built for one learner (my partner) who has hospitality and service experience and wants to walk into a bar job interview without getting an eye roll.

Status: working v1, prototyped in Claude chat, now moving to a real repo. Next milestone: installable PWA hosted on GitHub Pages.

## Who it's for and what she said

The learner is the product owner. Her feedback has already shaped the app, and it beats my guesses:

- **Tickets must look like a real POS.** Full item name, modifiers on indented lines (`ROCKS`, `SALT`, brand calls). No made-up shorthand like "OF". She called it out immediately.
- **Families are welcome but never forced.** Explaining one drink through a drink she doesn't know ("a Margarita is a Sidecar with tequila") bounced off her. Families are named after the drink she *does* know and only show *after* she answers. She later came around to the idea via the *Cocktail Codex*. Spec cards in Packs now show a one-line family anchor up front, because there she's reading to study. In the drill, the family note still only shows after she answers.
- **Side-by-side results.** "Yours" vs "Spec", row by row, green or red. Plus two little glass drawings (hers vs spec).
- **Color matters.** Bottle types and the Method / Serve / Garnish sections each have their own color. All-same buttons confused her.
- **Unlock packs of ~5 as she improves**, but she can lock and unlock anything herself.
- **Levels:** 1 = one drink. 2 = multi-drink tickets, she picks the order. 3 = same with a timer (testing recall speed).
- **Pour in one motion.** Adding a bottle and then setting its amount separately meant she forgot the amount, and blank amounts reset progress on drinks she knew. Tapping a bottle opens the pour picker (double jigger + other pours). The bottle only goes in the tin with an amount.
- **Study before drilling, and ease new drinks in.** She unlocked a pack and five unknown drinks hit the drill at once, with no way to read them first. Packs is now a recipe book she can browse (locked packs too), and new drinks trickle into the drill two a day. The app stays a drill: no learning mode, no intros, no practice tickets.
- **A house-choice garnish isn't an error.** She put a lime wedge on a Margarita and got marked wrong. Garnish now grades in three tiers (see Grading rules). A fair substitute passes with a note naming the classic.

When in doubt, build the smallest version and let her react. Her reaction is the spec.

## Architecture

- **One file: `index.html`.** HTML + CSS + vanilla JS, no framework, no build step, no dependencies. Google Fonts (Archivo, IBM Plex Mono) are the only external load. Keep it this way unless there's a real reason not to.
- **State lives in `localStorage`** under key `ticketrail.v1`: `{drinks, prog, packs, deleted, level, pace}`. There is no backend. Backup/restore is a JSON copy-paste under "Your data" at the bottom of History (includes progress, history, review log and flags).
- **History lives under its own key**, `ticketrail.v1.log`: `{history, reviews}`. In memory they're `S.history` and `S.reviews`, but `save()` strips them from the main key. If the phone runs out of room, only the log write fails: `saveLog()` drops the oldest quarter of history (flagged tickets last), then of reviews, and retries. Drinks and progress always save. A missing or bad log key means empty history.
- **Migration on load:** default drinks (matched by `id`) are replaced with the current `DEFAULTS` unless the user edited them (`edited: true`). Missing defaults are added unless in `deleted`. User-made drinks are kept with `pack: 'custom'`. **Any change to the data shape must keep this migration working**, because her real progress is in there.
- Views are routed on `location.hash`: `#drill`, `#dictionary`, `#edit` (labeled "Packs"), `#edit/<packId>` for a pack's carousel, `#history`, and `#history/<id>` for one ticket.
- **Dictionary is bar terms only** (`TERMS`, with search). Drink specs live in Packs.
- **History ends with "Your data"**: the backup box (Copy backup, Restore from box), Copy flags, and Reset everything (two taps). It's her record, so it lives there, not in Packs.
- **Packs is the recipe book.** A search box at the top filters all drinks to spec cards. Each pack card is a link to its carousel (`#edit/p2`: native scroll-snap, Prev/Next, arrow keys, "3 of 5"). Lock/Unlock sits on the card's top line but outside the browse link, so browsing never unlocks. Browsing works for locked packs and changes nothing. The drink editor sits below the packs.

### Key data

- `DEFAULTS`: the 24 drinks. Each has `id, pack, name, family, color, glass, method, methodAlt?, serve, garnish[] (first = canonical), ingredients[], tickets[], iba, note`.
- Ingredient: `{name, amt, accept[], alts?[{name, amts[]}], optional?}`. Amounts are tokens from `AMTS` (`'1.5 oz'`, `'2 dash'`, `'top'`, `'float'`…). `fmt()` renders them (`1½ oz`).
- Ticket: `{mods[], serve?, garnish?[], base?}`. `serve`/`garnish` override the drink defaults; `base` swaps the first ingredient (e.g. `VODKA` on a Martini). A `garnish` override means the ticket *calls* the garnish (strict grading). `NO SALT` / `NO SUGAR` / `NO RIM` mods (`NOMOD`) remove a garnish from the spec without calling one, so those tickets have no `garnish` override.
- `prog[id].miss`: `{ingredients, amounts, method, serve, garnish}`. `ingredients` = wrong, missing, or extra bottle. `amounts` = right bottle, wrong amount. Saves from before the pour picker lack `amounts` (added on first miss), and their old `ingredients` counts include amount misses.
- Pour picker: `pours(name)` picks the pours that fit a bottle (bitters get dashes, spirits get oz, soda gets top/splash, unknown bottles get everything), plus every amount any saved drink uses for that bottle, so a spec amount is always pickable.
- `PACKS` p1–p5 + `custom`. `S.packs[id] = true` means unlocked.
- Progress per drink: Leitner box 1–5. Right → box+1, wrong → box 1. "Solid" = box ≥ 3. Next pack is suggested at 80% solid.
- `S.history`: one entry per rung-in ticket, newest last, capped at 1000. `{id, ts, level, pace (L3), limitSec, elapsedSec, chk, tbl, srv, order[], items[], flags[]}`. Each item: `{drinkId, drinkName, drink:{family, glass, color}, ticket:{mods, serve, garnish, base}, build:{ings, method, serve, garnish}, expected, result}`. `expected` is a copy of `expected()` at ring time, so editing or deleting a drink never changes an old ticket. `result` is `{ingredients, amounts, method, serve, garnish}` as `'ok'|'miss'` plus `ok`.
- History detail rebuilds a round with `fromEntry()` and renders it with the same `ticketHTML()` / `results()` as the live drill. The table re-grades the stored build against the stored spec, so a later grading-rule change shows in old detail tables. List markers and the review log use the saved `result` and never change.
- `S.reviews`: the flat review log FSRS will read. One row per drink per ticket, capped at 5000: `{ts, drinkId, ok, parts:{ingredients, amounts, method, serve, garnish}, level, elapsedSec}`.
- Flags ("This should've counted."): on `entry.flags`, one per drink per ticket, `{ts, drinkId, part, row, yours, spec, note}`. `part` is a result key or `'drink'` if she didn't tap a row. Flags never change a grade, progress, or the review log. They're feedback for me. "Copy flags" (History, under Your data) makes a plain-text list: `[2026-12-02] Margarita, garnish: built Lime wedge, spec Lime wheel. Note: '...'`.
- `anchor` (optional) on a drink: one line explaining it through a drink she likely knows, shown at the top of its spec card. "Margarita family: rum instead of tequila, simple syrup instead of triple sec." The starter five are the anchors and have none. Editable as "Family line" in the editor.
- **Trickle:** `S.introduced[drinkId]` = timestamp of the first ticket the drink printed on (set in `newRound()`). `pickDrinks()` lets in at most `NEW_PER_DAY` (2) not-yet-introduced drinks per local calendar day, at most one per ticket while known drinks exist. If nothing unlocked is known, the ticket uses today's two and nothing else. Lock/unlock never touches `introduced`, so re-unlocking never re-trickles. Known drinks get `0`, so they don't count against today: on first load (migration) that's the starter pack, her own drinks, and anything with `prog.seen > 0` or a history entry (`knownIntro()`). Not "any prog entry": `pickDrinks()` creates empty prog entries for weighting. Drinks she makes in the editor start known. Undefined = shows a "New" tag on its spec card.
- `CAT` = ingredient categories + colors. `GL` = glass SVG shapes. `glassSVG()` draws the glass from `glass` text keywords, `color`, serve, garnish.

### Grading rules

- Each ingredient, method, serve, and garnish is graded separately. Optional ingredients are never penalized. Alts (Rye for Bourbon, syrup for a sugar cube) count as correct. `accept[]` covers common real-world variations.
- **Garnish has three tiers** (`gradeGarn()`):
  1. **The ticket calls the garnish** (`TWIST`, `OLIVE`, `SALT`, `SUGAR RIM`; the ticket has a `garnish` override): exact match only.
  2. **The spec has a garnish and the ticket doesn't mention it:** a garnish from the same family as one on the spec passes, green with a note ("Lime wheel is the classic. Lime wedge works too."). A different family is wrong.
  3. **The spec's list includes `None`** (Daiquiri, Irish Coffee): no garnish passes, and so does any garnish that doesn't change the taste, as a flourish. `STRONG` garnishes (Olive, Salt rim, Sugar rim, Celery & lemon wedge) never pass as a flourish.
  - `NO SALT` means no salt rim, not no garnish. Lime on a NO SALT Margarita passes; salt fails with "The ticket says NO SALT."
  - Families (`GFAM`): lime (wheel, wedge); lemon (wheel, wedge, twist); orange (slice, peel); flag (orange slice & cherry, orange peel & cherry, lemon wheel & cherry); mint (sprig, sprig & lime). Everything else is its own family, including Salt rim and Sugar rim, which are not interchangeable. A plain fruit is a different family from its flag (orange slice fails on a Whiskey Sour).
- **Order of operations (levels 2–3) is coached, not scored.** Working bartenders disagree, and the right order depends on the bar's ice. The coach uses one common logic: blended first, stirred-on-ice, built, shaken-on-ice, served-up, hot last.

## Content rules

- **Specs:** IBA official recipe where one exists, converted to oz. Otherwise the common US spec, labeled as such. Every card says *the house spec wins at a real bar.* Don't present any spec as the only right one.
- **Copy voice:** calm, direct, plain words, like a trainer standing next to her at the well. **No em dashes anywhere in UI copy.** Use periods, commas, or "...".
- No emoji icons. Labels in sentence case.
- The name comes from the bar question "Well or call?", asked when a guest orders without naming a brand.

## Design rules

- Look: walnut bar top, thermal-paper tickets, copper accent. Works in light, dark, and system themes (`light-dark()` CSS vars).
- **No purple** unless explicitly asked.
- Phone first: 44px tap targets, 16px inputs, nothing overflows a 360px screen. One motion only (the ticket printing on a new round), off under `prefers-reduced-motion`.

## Hosting and deploy

- **Host on GitHub Pages.** Do **not** suggest or use Vercel, ever (conflict with my employer). Netlify-style alternatives only if Pages truly can't do something.
- No secrets, no keys, no backend, so a public repo is fine.
- **Bump the service worker version on every deploy.** `VERSION` in `sw.js` (e.g. `'2026-12-02.1'`). A changed `sw.js` is how her installed home-screen app learns there's an update: the new worker installs and waits, she sees "New version ready. Tap to update.", and tapping it activates the new worker and reloads once. Old caches are deleted on activate. `index.html` is network-first (with `cache: 'no-cache'`, since Pages lets browsers reuse files for 10 minutes), so the page itself is fresh whenever she has signal. Icons, manifest, and fonts are cache-first. Updates never touch `localStorage`.
- **Moving her progress:** localStorage doesn't carry across domains. Before switching her over, she taps **Copy backup** on the old page (bottom of History) and **Restore from box** on the new one. That moves drinks, packs, and progress.

## Next up (in order)

1. **Repo + Pages:** `index.html` at the root, Pages serving from `main`.
2. **Make it an installable PWA:** `manifest.webmanifest` (name "Well or Call", standalone, theme color from the walnut/copper palette, no purple), app icons (192, 512, maskable; a simple ticket or glass mark), and a small service worker that caches `index.html` + fonts for offline use. Register it from `index.html`. Test "Add to Home Screen" on iOS Safari and Android Chrome.
3. **History before spacing and stars.** Ticket history, the review log and flags are in. FSRS spacing (replacing Leitner box picks in `pickDrinks()`) and progress stars come next and read `S.reviews`, not the tickets.
4. **Split files only if it helps.** Pulling `DEFAULTS` into `drinks.js` or `drinks.json` is fine if editing gets painful. Keep zero-build.
5. Later ideas, only after she asks: house-spec mode (her bar's recipes override classics), a "call drinks" quick-ticket pack (`TITO'S SODA LIME`, `JAMESON NEAT WATER BACK`), stats on which component she misses most (`prog.miss` already tracks it).

## Testing

Run `node tests/run.js` (no dependencies). It pulls the app `<script>` out of `index.html`, runs it against a stub `document`/`localStorage`, and checks:

- Data: every amount is in `AMTS`, every garnish is in `GARN`, every default drink and ticket grades perfect (no garnish note) when built from its own spec, the rail has every ingredient and alt when all packs are unlocked, and the pour picker offers every spec, accepted, and alt amount for each bottle.
- Pour picker: a bottle can't enter the tin without an amount, cancel adds nothing, tapping a tin row changes the amount, no duplicate bottles.
- Garnish tiers: wedge on a plain Margarita passes with a note, olive on a Margarita fails, salt on NO SALT fails, olive on a TWIST Martini fails, plus flourish and family cases.
- Migration from old saved data, and amount misses tracked apart from bottle misses.
- Recipe book and trickle: Dictionary has no drink cards, a pack link opens its carousel, browsing a locked pack unlocks and introduces nothing, Packs search, anchor lines on every non-starter default, the New tag, 2 new a day and 1 per ticket, the next day's two, re-unlock not re-trickling, the all-new edge case, migration pre-marking known drinks with 0, and `introduced` in backup/restore/reset.
- History: one entry per rung ticket with a copied spec, the 1000 cap, a full phone pruning the log while progress still saves, editing or deleting a drink leaving old entries alone, review rows matching history, flags saving without changing grades, and old backups (with no history, or a bare drink array) still restoring.
- A level 2 round built from spec runs end to end, clicked through the real handlers.

The harness hooks in by replacing the script's final `route();\n}`. If you change how the script ends, update `tests/run.js`.

For visuals: screenshots at 390×844 in light and dark (drill, picker, order stage, results, Packs, Dictionary).

## Working with me

- I want the *why* before big changes. Give me a short plan, then build.
- I'm the builder; she's the product owner. If a change affects how she learns, ask whether I've run it by her.
- Keep it small. This is a gift and a learning tool, not a startup.
