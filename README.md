# Well or Call

A phone-first drill app for learning to bartend. A ticket prints like a real bar POS, you build the drink by tapping (bottles and pours, method, serve, garnish), and you get your build side by side with the spec.

The name comes from the bar question "Well or call?", asked when a guest orders without naming a brand.

**Live:** https://phoenixsetting.github.io/ticket-rail/

On iPhone, open it in Safari, tap Share, then **Add to Home Screen**. It works offline once installed.

## How it works

- **Drill.** Three levels: one drink per ticket, multi-drink tickets where you pick the order, and the same against a timer. Tap a bottle and pick the pour on a jigger, so nothing goes in the tin without an amount. A fair garnish swap (a lime wedge for a wheel) passes with a note naming the classic.
- **Packs.** 24 classic drinks in packs of about five, as a recipe book. Tap a pack to swipe through its spec cards, locked or not. Each card explains the drink through one you likely know ("Margarita family: rum instead of tequila..."). Unlock the next pack as you get solid, or lock and unlock anything yourself. New drinks come into the drill two a day.
- **History.** Every ticket you ring in, newest first, with filters and search. Tap one to see the results again. If a grade looks wrong, tap "This should've counted." to flag it.
- **Dictionary.** Bar terms, with search.
- Specs follow the IBA recipe where one exists, otherwise the common US spec. The house spec always wins at a real bar.
- Progress stays on the device. To move it, use **Copy backup** and **Restore from box** at the bottom of the History tab. Copy flags is there too.

## Run it locally

It's one `index.html` with no build step and no dependencies.

```bash
python3 -m http.server 8765
```

Then open http://localhost:8765.

## Test

```bash
node tests/run.js
```

## Deploy

GitHub Pages serves `main`. **Bump `VERSION` in `sw.js` on every deploy.** That's how the installed app knows to show "New version ready. Tap to update."

See [CLAUDE.md](CLAUDE.md) for the data shape, grading rules, and design notes.
