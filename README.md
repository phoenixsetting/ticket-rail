# Well or Call

A phone-first drill app for learning to bartend. A ticket prints like a real bar POS, you build the drink by tapping (bottles and pours, method, serve, garnish), and you get your build side by side with the spec.

**Live:** https://phoenixsetting.github.io/ticket-rail/

On iPhone, open it in Safari, tap Share, then **Add to Home Screen**. It works offline once installed.

## How it works

- Three levels: one drink per ticket, multi-drink tickets where you pick the order, and the same against a timer.
- 24 classic drinks in packs of about five. Unlock the next pack as you get solid, or lock and unlock anything yourself.
- Specs follow the IBA recipe where one exists, otherwise the common US spec. The house spec always wins at a real bar.
- Progress stays on the device. To move it, use **Copy backup** and **Restore from box** at the bottom of the History tab.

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
