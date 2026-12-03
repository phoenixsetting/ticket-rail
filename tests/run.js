// Well or Call test harness. No dependencies: node tests/run.js
// Pulls the app <script> out of index.html, runs it against a stub DOM, and checks data + grading.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const m = html.match(/<script>\n(\{[\s\S]*?\n\})\n<\/script>/);
if (!m) throw new Error('Could not find the app script block in index.html');
const ANCHOR = '\nroute();\n}';
if (!m[1].endsWith(ANCHOR)) throw new Error('App script no longer ends with route(); }');
// Expose internals for testing. Getters keep cur and pick live.
const SRC = m[1].slice(0, -2) + `
globalThis.__TR={get S(){return S},DEFAULTS,AMTS,GARN,expected,grade,gradeGarn,pours,poolNames,newRound,ring,drill,hist,hList,results,ticketHTML,fromEntry,flagLines,saveLog,dict,edit,specCard,pickDrinks,newToday,packsBody,
  get pq(){return pq},set pq(v){pq=v},get cur(){return cur},set cur(v){cur=v},get pick(){return pick},get flagFor(){return flagFor},set hFilter(v){hFilter=v}};
}`;

function boot(saved, opts = {}) {
  const store = new Map(saved ? [['ticketrail.v1', JSON.stringify(saved)]] : []);
  if (opts.log) store.set('ticketrail.v1.log', JSON.stringify(opts.log));
  const els = {}, handlers = {};
  const el = id => els[id] || (els[id] = { id, innerHTML: '', textContent: '', hidden: false, focus() {}, classList: { toggle() {} } });
  const document = {
    getElementById: el, querySelector: () => null, querySelectorAll: () => [],
    addEventListener: (t, f) => (handlers[t] = handlers[t] || []).push(f),
  };
  const ctx = {
    document, console, JSON, Math, Date, Set, Map, Object, Array, String, Number,
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => {
      // opts.quota: the log key throws past this many characters, like a full phone
      if (opts.quota && k === 'ticketrail.v1.log' && String(v).length > opts.quota) throw new Error('QuotaExceededError');
      store.set(k, String(v)); } },
    location: { hash: '#drill', protocol: 'file:' }, navigator: { clipboard: { writeText: t => { ctx.clipboard = t; return { then: f => f() }; } } },
    addEventListener() {}, setInterval: () => 0, scrollTo() {},
  };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  const T = ctx.__TR;
  T.click = (act, val) => {
    const btn = { dataset: { act, val: val == null ? undefined : String(val) } };
    for (const f of handlers.click || []) f({ target: { closest: () => btn } });
  };
  T.saved = () => JSON.parse(store.get('ticketrail.v1'));
  T.savedLog = () => JSON.parse(store.get('ticketrail.v1.log') || 'null');
  T.el = el; T.ctx = ctx; T.store = store;
  return T;
}

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) pass++; else { fail++; console.log('  FAIL ' + msg); } };
const section = name => console.log(name);

// Put one specific drink + ticket on the rail at level 1.
function setRound(T, id, ti = 0) {
  T.S.level = 1; T.cur = null; T.newRound();
  const d = T.S.drinks.find(x => x.id === id), it = T.cur.items[0];
  it.d = d; it.t = (d.tickets && d.tickets[ti]) || { mods: [] };
  it.b = { ings: [], method: null, serve: null, garnish: null };
  return it;
}
const specBuild = (e, garnish) => ({
  ings: e.ings.filter(i => !i.optional).map(i => ({ name: i.name, amt: i.amt })),
  method: e.method, serve: e.serve, garnish: garnish === undefined ? e.garnish[0] : garnish,
});
const D = (T, id) => T.S.drinks.find(x => x.id === id);
const gradeG = (T, id, ti, g) => { const d = D(T, id), e = T.expected(d, d.tickets[ti]); return T.grade(e, specBuild(e, g)); };

/* ---------------- data ---------------- */
{
  section('Data');
  const T = boot();
  const amtOK = a => T.AMTS.includes(a);
  for (const d of T.DEFAULTS) {
    for (const i of d.ingredients) {
      ok(amtOK(i.amt), `${d.name}: ${i.name} amount ${i.amt} not in AMTS`);
      for (const a of i.accept || []) ok(amtOK(a), `${d.name}: ${i.name} accept ${a} not in AMTS`);
      for (const al of i.alts || []) for (const a of al.amts) ok(amtOK(a), `${d.name}: alt ${al.name} ${a} not in AMTS`);
    }
    for (const g of d.garnish) ok(T.GARN.includes(g), `${d.name}: garnish ${g} not in GARN`);
    for (const t of d.tickets || []) for (const g of t.garnish || []) ok(T.GARN.includes(g), `${d.name}: ticket garnish ${g} not in GARN`);
  }
  // Every drink and every ticket grades perfect, with no note, when built from its own spec.
  for (const d of T.S.drinks) for (const t of (d.tickets && d.tickets.length ? d.tickets : [{ mods: [] }])) {
    const e = T.expected(d, t), r = T.grade(e, specBuild(e));
    ok(r.ok, `${d.name} [${(t.mods || []).join(', ') || 'plain'}] does not grade perfect against its own spec`);
    ok(!r.garnNote, `${d.name} [${(t.mods || []).join(', ')}] canonical garnish has a note: ${r.garnNote}`);
  }
  // Rail has every bottle when all packs are unlocked, and the picker offers every spec amount for it.
  for (const k in T.S.packs) T.S.packs[k] = true;
  for (const p of ['p1', 'p2', 'p3', 'p4', 'p5']) T.S.packs[p] = true;
  const rail = T.poolNames();
  for (const d of T.DEFAULTS) for (const i of d.ingredients) {
    ok(rail.includes(i.name), `rail is missing ${i.name}`);
    for (const a of [i.amt, ...(i.accept || [])]) ok(T.pours(i.name).includes(a), `picker for ${i.name} has no ${a} (${d.name})`);
    for (const al of i.alts || []) {
      ok(rail.includes(al.name), `rail is missing alt ${al.name}`);
      for (const a of al.amts) ok(T.pours(al.name).includes(a), `picker for ${al.name} has no ${a} (${d.name})`);
    }
  }
  for (const n of rail) ok(T.pours(n).length > 0, `picker for ${n} is empty`);
  ok(T.pours('Angostura bitters').every(a => /dash/.test(a)), 'bitters should only offer dashes');
  ok(T.pours('Vodka').includes('1.5 oz') && !T.pours('Vodka').includes('top'), 'spirits get oz, not top');
  ok(T.pours('Club soda').includes('top') && T.pours('Club soda').includes('splash'), 'soda gets top and splash');
  ok(T.pours('Mystery bottle').length === T.AMTS.length, 'unknown bottle shows every pour');
}

/* ---------------- pour picker ---------------- */
{
  section('Pour picker');
  const T = boot();
  const it = setRound(T, 'margarita');
  T.click('add', 'Tequila');
  ok(it.b.ings.length === 0, 'tapping a bottle must not put it in the tin yet');
  ok(T.pick && T.pick.name === 'Tequila' && T.pick.k === -1, 'tapping a bottle opens the picker');
  T.click('pcancel');
  ok(it.b.ings.length === 0 && !T.pick, 'cancel adds nothing and closes the picker');
  T.click('add', 'Tequila'); T.click('pour', '2 oz');
  ok(it.b.ings.length === 1 && it.b.ings[0].amt === '2 oz', 'picking an amount adds the bottle with that amount');
  ok(!T.pick, 'picking an amount closes the picker');
  ok(it.b.ings.every(i => i.amt), 'no bottle in the tin without an amount');
  T.click('amt', 0); T.click('pour', '1.5 oz');
  ok(it.b.ings.length === 1 && it.b.ings[0].amt === '1.5 oz', 'tapping a tin row changes its amount');
  T.click('add', 'Tequila');
  ok(T.pick && T.pick.k === 0, 'tapping a bottle already in the tin edits it');
  T.click('pour', '2 oz');
  ok(it.b.ings.length === 1 && it.b.ings[0].amt === '2 oz', 'no duplicate bottle');
}

/* ---------------- garnish tiers ---------------- */
{
  section('Garnish tiers');
  const T = boot();
  // Margarita tickets: 0 = ROCKS SALT, 1 = UP NO SALT, 2 = ROCKS (no garnish call)
  let r = gradeG(T, 'margarita', 2, 'Lime wedge');
  ok(r.ok && r.garnish && /classic/.test(r.garnNote), 'wedge on a plain Margarita passes with a note');
  ok(r.garnNote === 'Lime wheel is the classic. Lime wedge works too.', 'note names the classic: ' + r.garnNote);
  ok(!/—/.test(r.garnNote), 'no em dash in notes');
  ok(!gradeG(T, 'margarita', 2, 'Olive').garnish, 'olive on a Margarita fails');
  ok(!gradeG(T, 'margarita', 2, 'Sugar rim').garnish, 'sugar rim on a Margarita fails (rims are not interchangeable)');
  r = gradeG(T, 'margarita', 1, 'Salt rim');
  ok(!r.garnish && /NO SALT/.test(r.garnNote), 'salt on a NO SALT ticket fails and says why');
  ok(gradeG(T, 'margarita', 1, 'Lime wheel').garnish, 'lime wheel on NO SALT passes');
  ok(gradeG(T, 'margarita', 1, 'Lime wedge').garnish, 'lime wedge on NO SALT passes');
  ok(!gradeG(T, 'margarita', 0, 'Lime wheel').garnish, 'ROCKS SALT ticket: lime instead of salt fails (ticket calls it)');
  // Martini tickets: 0 = GIN UP TWIST, 1 = GIN UP OLIVE
  r = gradeG(T, 'martini', 0, 'Olive');
  ok(!r.garnish && /calls for Lemon twist/.test(r.garnNote), 'olive on a TWIST Martini fails and says why');
  ok(!gradeG(T, 'martini', 0, 'Lemon wheel').garnish, 'TWIST is strict: a lemon wheel fails');
  ok(!gradeG(T, 'martini', 1, 'Lemon twist').garnish, 'OLIVE is strict: a twist fails');
  // Tier 3: spec allows none
  ok(gradeG(T, 'daiquiri', 0, 'None').garnish, 'Daiquiri with no garnish passes');
  ok(gradeG(T, 'daiquiri', 0, 'Lime wedge').garnish, 'Daiquiri with a lime wedge passes');
  r = gradeG(T, 'irish-coffee', 0, 'Cherry');
  ok(r.garnish && /flourish/.test(r.garnNote), 'Irish Coffee with a cherry passes as a flourish');
  ok(!gradeG(T, 'irish-coffee', 0, 'Olive').garnish, 'Irish Coffee with an olive fails');
  ok(!gradeG(T, 'irish-coffee', 0, 'Salt rim').garnish, 'Irish Coffee with a salt rim fails');
  // Families
  ok(gradeG(T, 'tom-collins', 0, 'Orange slice & cherry').garnish, 'orange flag passes on a Tom Collins');
  ok(!gradeG(T, 'whiskey-sour', 0, 'Orange slice').garnish, 'plain orange slice fails on a Whiskey Sour (different family from the flag)');
  ok(!gradeG(T, 'moscow-mule', 0, 'None').garnish, 'no garnish fails when the spec has one');
}

/* ---------------- progress + migration ---------------- */
{
  section('Migration and progress');
  const old = {
    drinks: [
      { id: 'margarita', name: 'Margarita', edited: true, pack: 'p1', family: 'Margarita', glass: 'Coupe', method: 'Shaken', serve: 'Up',
        garnish: ['Salt rim', 'Lime wheel'], ingredients: [{ name: 'Tequila', amt: '2 oz', accept: [] }],
        tickets: [{ mods: ['UP', 'NO SALT'], serve: 'Up', garnish: ['Lime wheel'] }] },
      { id: 'martini', name: 'Old copy', pack: 'p1', garnish: ['Olive'], ingredients: [], tickets: [] },
      { id: 'd123', name: 'House Mule', garnish: ['Lime wedge'], ingredients: [{ name: 'Vodka', amt: '2 oz', accept: [] }], tickets: [{ mods: [] }] },
    ],
    prog: { martini: { box: 4, seen: 9, right: 8, miss: { ingredients: 1, method: 0, serve: 0, garnish: 0 } } },
    deleted: ['mai-tai'], packs: { p1: true, custom: true }, level: 2, pace: 'Rush',
  };
  const T = boot(old);
  const ids = T.S.drinks.map(d => d.id);
  ok(D(T, 'margarita').edited && D(T, 'margarita').ingredients.length === 1, 'edited default is kept');
  ok(D(T, 'martini').name === 'Martini' && D(T, 'martini').ingredients.length > 1, 'unedited default is refreshed');
  ok(D(T, 'd123').pack === 'custom', 'user drink gets pack custom');
  ok(!ids.includes('mai-tai'), 'deleted default stays deleted');
  ok(T.DEFAULTS.filter(d => d.id !== 'mai-tai').every(d => ids.includes(d.id)), 'missing defaults are added');
  ok(T.S.prog.martini.box === 4 && T.S.level === 2 && T.S.pace === 'Rush', 'progress and settings survive');
  // Edited Margarita keeps its old NO SALT ticket, which stays strict.
  const e = T.expected(D(T, 'margarita'), D(T, 'margarita').tickets[0]);
  ok(e.call && !T.gradeGarn(e, 'Lime wedge').ok, 'old edited NO SALT ticket still grades strictly');
  // Right bottle, wrong amount: counts as an amount miss, not a bottle miss. Old prog has no amounts field.
  const it = setRound(T, 'martini', 0);
  const ex = T.expected(it.d, it.t);
  it.b = specBuild(ex); it.b.ings[0].amt = '0.5 oz';
  T.ring();
  const p = T.saved().prog.martini;
  ok(p.box === 1 && p.miss.amounts === 1 && p.miss.ingredients === 1, `amount miss tracked separately (got ${JSON.stringify(p.miss)})`);
  // Wrong bottle: counts as an ingredient miss, not an amount miss.
  const it2 = setRound(T, 'martini', 0);
  it2.b = specBuild(T.expected(it2.d, it2.t)); it2.b.ings[0].name = 'Tequila';
  T.ring();
  const p2 = T.saved().prog.martini;
  ok(p2.miss.ingredients === 2 && p2.miss.amounts === 1, `bottle miss tracked separately (got ${JSON.stringify(p2.miss)})`);
}

/* ---------------- level 2 end to end ---------------- */
{
  section('Level 2 round');
  const T = boot();
  for (const p of ['p1', 'p2', 'p3', 'p4', 'p5']) T.S.packs[p] = true;
  for (let n = 0; n < 20; n++) {
    T.S.level = 2; T.cur = null; T.drill();
    const c = T.cur;
    ok(c.items.length >= 2 && c.stage === 'order', 'level 2 starts on the order stage');
    c.items.forEach((_, i) => T.click('ord', c.items.length - 1 - i));
    T.click('begin');
    ok(c.stage === 'build', 'begin moves to build');
    for (let k = 0; k < c.items.length; k++) {
      const it = c.items[c.order[k]], e = T.expected(it.d, it.t);
      for (const i of e.ings.filter(i => !i.optional)) { T.click('add', i.name); T.click('pour', i.amt); }
      T.click('method', e.method); T.click('serve', e.serve); T.click('garnish', e.garnish[0]);
      T.click(k < c.items.length - 1 ? 'nextitem' : 'ring');
    }
    ok(c.stage === 'done' && c.items.every(it => it.res && it.res.ok), `level 2 round built from spec is clean (${c.items.map(i => i.d.name).join(', ')})`);
  }
}

/* ---------------- history, review log, flags ---------------- */
// Build the current single-drink round from spec, optionally with a garnish, and ring it in.
function ringSpec(T, id, ti, garnish) {
  const it = setRound(T, id, ti), e = T.expected(it.d, it.t);
  it.b = specBuild(e, garnish); T.ring(); return it;
}
{
  section('History');
  const T = boot();
  ok(T.S.history.length === 0 && T.S.reviews.length === 0, 'existing users start with empty history');
  ok(!('history' in T.saved()), 'history is not written to the main key');
  T.el('v-history'); T.hist();
  ok(/Ring in a ticket and it'll show up here/.test(T.el('v-history').innerHTML), 'empty state copy');

  // Every rung ticket makes exactly one entry, with a copied spec.
  for (let n = 1; n <= 5; n++) { ringSpec(T, 'margarita', 2); ok(T.S.history.length === n, 'one history entry per ticket'); }
  let h = T.S.history[4], x = h.items[0];
  ok(h.id && h.ts && h.level === 1 && h.order.length === 1 && h.chk && h.tbl && h.srv, 'entry has id, ts, level, order, chk, tbl, srv');
  ok(x.drinkId === 'margarita' && x.drinkName === 'Margarita', 'entry names the drink');
  ok(x.expected && x.expected.ings.length && x.expected.garnish.includes('Lime wheel'), 'entry has the expected spec');
  ok(x.expected !== T.cur.items[0].e && x.expected.ings !== T.S.drinks.find(d => d.id === 'margarita').ingredients, 'expected is copied, not referenced');
  ok(x.result.ok === true && ['ingredients', 'amounts', 'method', 'serve', 'garnish'].every(k => x.result[k] === 'ok'), 'clean result');
  ok(T.savedLog().history.length === 5, 'history saves to its own key');
  ok(T.cur.hid === h.id, 'live round knows its history entry');

  // Amount miss vs bottle miss in the result.
  let it = setRound(T, 'martini', 0); let e = T.expected(it.d, it.t);
  it.b = specBuild(e); it.b.ings[0].amt = '0.5 oz'; T.ring();
  x = T.S.history.at(-1).items[0];
  ok(x.result.amounts === 'miss' && x.result.ingredients === 'ok' && x.result.ok === false, 'right bottle, wrong amount: amounts miss only');
  it = setRound(T, 'martini', 0); e = T.expected(it.d, it.t);
  it.b = specBuild(e); it.b.ings[0].name = 'Tequila'; T.ring();
  x = T.S.history.at(-1).items[0];
  ok(x.result.ingredients === 'miss' && x.result.amounts === 'ok', 'wrong bottle: ingredients miss');

  // Review log rows match history.
  const rows = T.S.history.flatMap(h => h.items.map(x => ({ h, x })));
  ok(T.S.reviews.length === rows.length, `review log has one row per drink per ticket (${T.S.reviews.length} vs ${rows.length})`);
  ok(rows.every(({ h, x }, i) => { const r = T.S.reviews[i]; const { ok: o, ...pt } = x.result;
    return r.ts === h.ts && r.drinkId === x.drinkId && r.ok === o && r.level === h.level && r.elapsedSec === h.elapsedSec && JSON.stringify(r.parts) === JSON.stringify(pt); }), 'review rows match history');

  // Editing a drink's spec doesn't change an old entry.
  const before = JSON.stringify(T.S.history[0]);
  const mg = T.S.drinks.find(d => d.id === 'margarita');
  mg.ingredients[0].amt = '4 oz'; mg.garnish = ['Olive']; mg.edited = true; mg.name = 'House Margarita';
  ok(JSON.stringify(T.S.history[0]) === before, 'editing a drink leaves old entries alone');
  const rv = T.fromEntry(T.S.history[0]);
  ok(rv.items[0].res.ok && /Margarita/.test(T.results(rv)) && !/House Margarita/.test(T.results(rv)), 'old entry still grades clean against its copied spec');
  // Deleted drink still renders.
  T.S.drinks = T.S.drinks.filter(d => d.id !== 'margarita');
  T.hist(T.S.history[0].id);
  ok(/Margarita/.test(T.el('v-history').innerHTML) && /Back to history/.test(T.el('v-history').innerHTML), 'detail renders after the drink is deleted');

  // Level 2 round: one entry with order and every item.
  for (const p of ['p1', 'p2', 'p3', 'p4', 'p5']) T.S.packs[p] = true;
  T.S.level = 2; T.cur = null; T.drill();
  const c = T.cur; c.items.forEach((_, i) => T.click('ord', i)); T.click('begin');
  for (let k = 0; k < c.items.length; k++) {
    const it = c.items[c.order[k]], e = T.expected(it.d, it.t);
    for (const i of e.ings.filter(i => !i.optional)) { T.click('add', i.name); T.click('pour', i.amt); }
    T.click('method', e.method); T.click('serve', e.serve); T.click('garnish', e.garnish[0]);
    T.click(k < c.items.length - 1 ? 'nextitem' : 'ring');
  }
  h = T.S.history.at(-1);
  ok(h.level === 2 && h.items.length === c.items.length && JSON.stringify(h.order) === JSON.stringify(c.order), 'level 2 ticket is one entry with order');
  T.hist(h.id);
  ok(/Order of operations/.test(T.el('v-history').innerHTML), 'detail shows the coach note on multi-drink tickets');

  // List, filters, search
  T.hFilter = 'All'; ok((T.hList().match(/class="hrow"/g) || []).length === T.S.history.length, 'list shows every ticket');
  T.hFilter = 'Missed only'; ok((T.hList().match(/class="hrow"/g) || []).length === 2, 'missed filter');
  T.hFilter = 'Flagged'; ok(/No tickets match/.test(T.hList()), 'flagged filter, none yet');
  T.hFilter = 'All';
}
{
  section('History cap and storage');
  const T = boot();
  for (let n = 0; n < 1010; n++) ringSpec(T, 'daiquiri', 0);
  ok(T.S.history.length === 1000 && T.savedLog().history.length === 1000, 'history caps at 1000');
  ok(T.S.reviews.length === 1010, 'review log keeps rows past the history cap');
  ok(T.S.history[0].ts <= T.S.history.at(-1).ts, 'oldest dropped first');

  // A full phone: the log prunes, drinks and progress still save.
  const F = boot(null, { quota: 60000 });
  for (let n = 0; n < 80; n++) ringSpec(F, 'daiquiri', 0);
  const lg = F.savedLog();
  ok(lg && lg.history.length > 0 && lg.history.length < 80, `log prunes when storage is full (kept ${lg && lg.history.length})`);
  ok(F.saved().prog.daiquiri.seen === 80, 'progress keeps saving when the log is full');
}
{
  section('Flags');
  const T = boot();
  ringSpec(T, 'margarita', 2, 'Olive');
  const h = T.S.history[0], prog = JSON.stringify(T.S.prog), res = JSON.stringify(h.items[0].result), rev = JSON.stringify(T.S.reviews);
  ok(/This should've counted\./.test(T.results()), 'results show the flag button');
  T.click('flag', h.id + '|0');
  ok(T.flagFor && T.flagFor.hid === h.id, 'flag opens the box');
  ok(/What did you do, and why is it right\?/.test(T.el('v-drill').innerHTML), 'flag box asks for a note');
  const rows = T.el('v-drill').innerHTML.match(/data-act="fpart" data-val="(\d+)"[^>]*><b>Garnish/);
  T.click('fpart', rows[1]);
  T.el('fl-note').value = 'House uses olives.';
  T.click('fsave');
  ok(!T.flagFor && h.flags.length === 1, 'flag saved');
  const f = h.flags[0];
  ok(f.ts && f.drinkId === 'margarita' && f.part === 'garnish' && f.note === 'House uses olives.', 'flag has ts, drinkId, part, note');
  ok(JSON.stringify(T.S.prog) === prog && JSON.stringify(h.items[0].result) === res && JSON.stringify(T.S.reviews) === rev, 'flag changes no grade, progress or review');
  ok(T.savedLog().history[0].flags.length === 1, 'flag is saved to storage');
  ok(/Flagged\. Tap to edit\./.test(T.results()), 'flagged drink shows on results');
  T.hFilter = 'Flagged'; ok((T.hList().match(/class="hrow"/g) || []).length === 1 && /tag fl/.test(T.hList()), 'flagged marker in history');
  // Edit replaces, never duplicates
  T.click('flag', h.id + '|0'); T.click('fsave');
  ok(h.flags.length === 1, 'editing a flag keeps one per drink');
  const line = T.flagLines();
  ok(/^\[\d{4}-\d\d-\d\d\] Margarita, garnish: built Olive, spec Salt rim or Lime wheel or Lime wedge\. Note: 'House uses olives\.'$/.test(line), 'copy flags line: ' + line);
  ok(!/—/.test(line), 'no em dash in copied flags');
  T.ctx.location.hash = '#history';
  T.click('flagcopy');
  ok(T.ctx.clipboard === line, 'Copy flags puts the list on the clipboard');
  // Flag from history detail, whole drink
  ringSpec(T, 'daiquiri', 0, 'Olive');
  const h2 = T.S.history[1];
  T.ctx.location.hash = '#history/' + h2.id;
  T.click('flag', h2.id + '|0'); T.el('fl-note').value = ''; T.click('fsave');
  ok(h2.flags[0].part === 'drink' && /Daiquiri, whole drink\.$/.test(T.flagLines().split('\n')[1]), 'flag with no row is the whole drink');
  T.click('flag', h2.id + '|0'); T.click('fremove');
  ok(h2.flags.length === 0, 'a flag can be removed');
}
{
  section('Backup and restore');
  const T = boot();
  ringSpec(T, 'margarita', 2, 'Olive');
  T.click('flag', T.S.history[0].id + '|0'); T.el('fl-note').value = 'x'; T.click('fsave');
  T.ctx.location.hash = '#history';
  T.click('export');
  const backup = JSON.parse(T.ctx.clipboard);
  ok(backup.history.length === 1 && backup.reviews.length === 1 && backup.history[0].flags.length === 1, 'backup includes history, reviews and flags');
  // Restore on a fresh phone
  const R = boot();
  R.ctx.location.hash = '#history';
  R.el('io').value = JSON.stringify(backup); R.click('import');
  ok(R.S.history.length === 1 && R.S.reviews.length === 1 && R.S.history[0].flags.length === 1 && R.savedLog().history.length === 1, 'restore brings back history and flags');
  ok(/Restored/.test(R.el('iomsg').textContent), 'restore message');
  // An old backup without history still restores and keeps the phone's history.
  const { history, reviews, ...old } = backup;
  old.prog = { martini: { box: 3, seen: 4, right: 3 } };
  R.el('io').value = JSON.stringify(old); R.click('import');
  ok(R.S.prog.martini.box === 3 && R.S.history.length === 1, 'old backup restores progress and keeps history');
  // Old-old: a bare drink array
  R.el('io').value = JSON.stringify(backup.drinks); R.click('import');
  ok(R.S.drinks.length === backup.drinks.length && R.S.history.length === 1, 'drink-array backup still restores');
  // Reset clears history
  R.click('reset'); R.click('reset');
  ok(R.S.history.length === 0 && R.savedLog().history.length === 0, 'reset everything clears history');
}
{
  section('Old saved data with a log key');
  const T = boot({ drinks: [], prog: {} }, { log: { history: 'junk' } });
  ok(Array.isArray(T.S.history) && T.S.history.length === 0, 'a bad log key starts empty instead of crashing');
}

/* ---------------- dictionary, recipe book, trickle ---------------- */
const intro = T => Object.keys(T.S.introduced);
{
  section('Dictionary and Packs');
  const T = boot();
  T.dict();
  const dh = T.el('v-dictionary').innerHTML;
  ok(!/class="card"/.test(dh) && !/Margarita/.test(dh) && /<dl>/.test(dh) && /Jigger/.test(dh), 'Dictionary is terms only');
  T.ctx.location.hash = '#edit'; T.edit();
  let ph = T.el('v-edit').innerHTML;
  ok(/href="#edit\/p2"/.test(ph) && /data-act="unlock" data-val="p2"/.test(ph), 'pack card links to its carousel, unlock is a separate button');
  const link = ph.match(/<a [^>]*href="#edit\/p2">([\s\S]*?)<\/a>/);
  ok(link && !/data-act/.test(link[1]), 'unlock button is not inside the browse link');
  const before = JSON.stringify(T.S.packs), ib = JSON.stringify(T.S.introduced);
  T.ctx.location.hash = '#edit/p2'; T.edit();
  ph = T.el('v-edit').innerHTML;
  ok(/id="car"/.test(ph) && (ph.match(/class="slide"/g) || []).length === 5 && /1 of 5/.test(ph), 'tapping a pack opens its carousel with 5 cards');
  ok(/Daiquiri/.test(ph) && /tag lk">Locked/.test(ph) && /data-act="cprev"/.test(ph) && /data-act="cnext"/.test(ph), 'carousel shows a locked pack with Prev and Next');
  T.click('cnext'); T.click('cprev');
  ok(JSON.stringify(T.S.packs) === before && JSON.stringify(T.S.introduced) === ib && !T.S.packs.p2, 'browsing a locked pack unlocks nothing and introduces nothing');
  T.ctx.location.hash = '#edit/nope'; T.edit();
  ok(/id="pq"/.test(T.el('v-edit').innerHTML), 'unknown pack falls back to the list');
  T.pq = 'orgeat';
  ok(/Mai Tai/.test(T.packsBody()) && (T.packsBody().match(/class="card"/g) || []).length === 1, 'Packs search filters to matching spec cards');
  T.pq = '';
  // Anchor line and New tag
  const D2 = id => T.S.drinks.find(d => d.id === id);
  const dq = T.specCard(D2('daiquiri'));
  ok(/class="anchor">Margarita family: rum instead of tequila, simple syrup instead of triple sec\./.test(dq), 'anchor line on a non-anchor drink');
  ok(/tag new">New/.test(dq), 'New tag on a drink not yet introduced');
  const mg = T.specCard(D2('margarita'));
  ok(!/class="anchor"/.test(mg) && !/tag new/.test(mg), 'anchor drinks have no anchor line, and starter drinks are not new');
  for (const d of T.DEFAULTS) {
    if (d.pack !== 'p1') ok(d.anchor && /^[^.]+family: |^Martini glass/.test(d.anchor), `${d.name} has an anchor line`);
    ok(!/—/.test(d.anchor || ''), `${d.name} anchor has no em dash`);
  }
}
{
  section('Trickle');
  const T = boot();
  const p1 = T.DEFAULTS.filter(d => d.pack === 'p1').map(d => d.id);
  ok(p1.every(id => T.S.introduced[id] === 0) && T.newToday() === 0, 'a new install starts with the starter five known');
  T.click('unlock', 'p2');
  const p2 = T.DEFAULTS.filter(d => d.pack === 'p2').map(d => d.id);
  ok(p2.every(id => T.S.introduced[id] == null), 'unlocking a pack introduces nothing by itself');
  let maxNew = 0;
  for (let n = 0; n < 60; n++) {
    T.S.level = n % 2 ? 2 : 1; T.cur = null;
    const before = new Set(intro(T));
    T.newRound();
    const fresh = T.cur.items.filter(it => !before.has(it.d.id)).length;
    maxNew = Math.max(maxNew, fresh);
    ok(T.cur.items.length > 0, 'every ticket has a drink');
  }
  const today = p2.filter(id => T.S.introduced[id]);
  ok(today.length === 2 && T.newToday() === 2, `at most 2 new drinks a day (got ${today.length})`);
  ok(maxNew <= 1, 'at most one new drink per ticket while known drinks exist');
  // Next day: two more.
  for (const id of today) T.S.introduced[id] -= 86400000;
  for (let n = 0; n < 60; n++) { T.cur = null; T.newRound(); }
  ok(p2.filter(id => T.S.introduced[id] != null).length === 4 && T.newToday() === 2, 'two more the next day');
  // Re-lock and re-unlock never re-trickles.
  const snap = JSON.stringify(T.S.introduced);
  T.click('lock', 'p2'); T.click('unlock', 'p2');
  ok(JSON.stringify(T.S.introduced) === snap, 're-unlocking leaves introduced drinks alone');
  const seen = new Set();
  for (let n = 0; n < 80; n++) { T.S.level = 1; T.cur = null; T.newRound(); seen.add(T.cur.items[0].d.id); }
  ok(today.every(id => seen.has(id)), 'introduced drinks come straight back after re-unlock');
  ok(p2.filter(id => T.S.introduced[id] != null).length === 4, 'and no new ones come in past today\'s two');
  // Saved, so it survives a reload.
  ok(JSON.stringify(T.saved().introduced) === JSON.stringify(T.S.introduced), 'introduced is saved');
}
{
  section('Trickle edge: nothing introduced');
  const T = boot();
  T.S.introduced = {}; for (const k in T.S.packs) T.S.packs[k] = false; T.S.packs.p2 = true;
  T.S.level = 2; T.cur = null; T.newRound();
  ok(T.cur && T.cur.items.length === 2 && T.cur.items.every(it => it.d.pack === 'p2'), 'with nothing known, the ticket uses today\'s two and nothing else');
  for (let n = 0; n < 30; n++) { T.cur = null; T.newRound(); ok(T.cur && T.cur.items.length >= 1, 'still a ticket'); }
  ok(Object.keys(T.S.introduced).length === 2, 'no third new drink today');
  T.S.introduced = {}; for (let i = 0; i < 2; i++) T.S.introduced['x' + i] = Date.now();
  T.cur = null; T.drill();
  ok(T.cur === null && /today's new drinks/.test(T.el('v-drill').innerHTML), 'if nothing is left today, a calm empty state, no error');
}
{
  section('Trickle migration');
  const old = {
    drinks: [], packs: { p1: true, p2: true, custom: true }, level: 1,
    prog: { daiquiri: { box: 3, seen: 4, right: 3 }, cosmopolitan: { box: 1, seen: 0, right: 0 } },
  };
  const log = { history: [{ id: 'h1', ts: 1, level: 1, order: [0], items: [{ drinkId: 'gimlet', drinkName: 'Gimlet', expected: { ings: [], garnish: ['None'], methodAlt: [] }, build: { ings: [] }, result: { ok: false } }], flags: [] }], reviews: [] };
  const T = boot(old, { log });
  ok(T.S.introduced.daiquiri === 0 && T.S.introduced.gimlet === 0, 'drinks she has drilled or has history for are pre-marked introduced');
  ok(T.S.introduced.cosmopolitan == null && T.S.introduced['lemon-drop'] == null, 'an empty prog entry does not count as known');
  ok(T.newToday() === 0, 'pre-marked drinks do not use up today\'s new ones');
  ok(T.S.prog.daiquiri.box === 3 && T.S.history.length === 1 && T.S.packs.p2, 'progress, history and packs survive');
  // Restore: a backup with introduced keeps it; an old backup without it derives it.
  T.ctx.location.hash = '#history';
  T.click('export'); const bk = JSON.parse(T.ctx.clipboard);
  ok(bk.introduced && bk.introduced.daiquiri === 0, 'backup includes introduced');
  const R = boot(); R.ctx.location.hash = '#history';
  R.el('io').value = JSON.stringify(bk); R.click('import');
  ok(JSON.stringify(R.S.introduced) === JSON.stringify(bk.introduced), 'restore brings introduced back');
  const { introduced, ...oldBk } = bk;
  R.el('io').value = JSON.stringify(oldBk); R.click('import');
  ok(R.S.introduced.daiquiri === 0 && R.S.introduced.margarita === 0 && R.S.introduced.cosmopolitan == null, 'an old backup derives introduced');
  R.click('reset'); R.click('reset');
  ok(Object.keys(R.S.introduced).sort().join() === R.DEFAULTS.filter(d => d.pack === 'p1').map(d => d.id).sort().join(), 'reset starts with the starter five known');
}

/* ---------------- your data lives in History ---------------- */
{
  section('Your data in History');
  const T = boot();
  T.ctx.location.hash = '#edit'; T.edit();
  const ph = T.el('v-edit').innerHTML;
  ok(!/data-act="export"/.test(ph) && !/data-act="flagcopy"/.test(ph) && !/data-act="reset"/.test(ph) && !/id="io"/.test(ph), 'Packs has no backup, flags or reset');
  ok(/data-act="new"/.test(ph), 'the drink editor stays in Packs');
  T.ctx.location.hash = '#history'; T.hist();
  const hh = T.el('v-history').innerHTML;
  ok(/<h2>Your data<\/h2>/.test(hh) && /data-act="export"/.test(hh) && /data-act="import"/.test(hh) && /data-act="flagcopy"/.test(hh) && /data-act="reset"/.test(hh), 'History list ends with backup, flags and reset');
  ok(hh.indexOf('id="hres"') < hh.indexOf('Your data'), 'your data comes after the ticket list');
  ringSpec(T, 'daiquiri', 0);
  T.hist(T.S.history[0].id);
  ok(!/data-act="export"/.test(T.el('v-history').innerHTML), 'a ticket detail does not show the backup box');
  T.hist(); T.click('reset');
  ok(/Tap again to reset/.test(T.el('v-history').innerHTML) && T.S.history.length === 1, 'reset asks for a second tap');
  T.click('reset');
  ok(T.S.history.length === 0 && /Ring in a ticket/.test(T.el('v-history').innerHTML), 'second tap resets and History re-renders');
}

/* ---------------- rename: Well or Call (display only) ---------------- */
{
  section('Rename');
  const strip = t => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  ok(!/Ticket Rail/.test(strip(html)), 'no "Ticket Rail" left in index.html outside comments');
  ok(/<title>Well or Call<\/title>/.test(html) && /<h1>Well or Call<\/h1>/.test(html) && /apple-mobile-web-app-title" content="Well or Call"/.test(html), 'title, header and iOS home-screen title say Well or Call');
  const mf = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'manifest.webmanifest'), 'utf8'));
  ok(mf.name === 'Well or Call' && mf.short_name === 'Well or Call', 'manifest name and short_name');
  ok(/const KEY='ticketrail\.v1'/.test(html), 'storage key keeps the old name');
  // Existing saved data under the old keys loads with progress, history and flags.
  const saved = { drinks: [], prog: { martini: { box: 4, seen: 9, right: 8 } }, packs: { p1: true, p2: true, custom: true }, level: 2, pace: 'Rush', introduced: { martini: 0 } };
  const log = { history: [{ id: 'h1', ts: 1, level: 1, order: [0], items: [{ drinkId: 'martini', drinkName: 'Martini', expected: { ings: [], garnish: ['Olive'], methodAlt: [] }, build: { ings: [] }, result: { ok: false } }], flags: [{ ts: 2, drinkId: 'martini', part: 'garnish', row: 'Garnish', yours: 'None', spec: 'Olive', note: 'n' }] }], reviews: [{ ts: 1, drinkId: 'martini', ok: false, parts: {}, level: 1, elapsedSec: 5 }] };
  const T = boot(saved, { log });
  ok(T.S.prog.martini.box === 4 && T.S.level === 2 && T.S.packs.p2 && T.S.history.length === 1 && T.S.history[0].flags.length === 1 && T.S.reviews.length === 1, 'existing data under ticketrail.v1 loads intact');
  ok(T.saved().prog.martini.box === 4 && T.savedLog().history[0].flags.length === 1, 'and saves back under the same keys');
  // Backups still say app: 'ticket-rail', and old ones restore.
  T.ctx.location.hash = '#history'; T.click('export');
  ok(JSON.parse(T.ctx.clipboard).app === 'ticket-rail', 'new backups keep app: ticket-rail');
  const R = boot(); R.ctx.location.hash = '#history';
  const oldBk = { app: 'ticket-rail', v: 1, drinks: T.DEFAULTS.slice(0, 5), prog: { margarita: { box: 3, seen: 5, right: 4 } }, packs: { p1: true, custom: true }, deleted: [], level: 1, pace: 'Standard' };
  R.el('io').value = JSON.stringify(oldBk); R.click('import');
  ok(R.S.prog.margarita.box === 3 && R.S.drinks.length === 5 && /Restored 5 drinks and your progress/.test(R.el('iomsg').textContent), 'an old ticket-rail backup restores');
  R.el('io').value = '{"nope":1}'; R.click('import');
  ok(/Well or Call backup/.test(R.el('iomsg').textContent), 'restore error uses the new name');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
