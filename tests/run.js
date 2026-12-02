// Ticket Rail test harness. No dependencies: node tests/run.js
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
globalThis.__TR={S,DEFAULTS,AMTS,GARN,expected,grade,gradeGarn,pours,poolNames,newRound,ring,drill,
  get cur(){return cur},set cur(v){cur=v},get pick(){return pick}};
}`;

function boot(saved) {
  const store = new Map(saved ? [['ticketrail.v1', JSON.stringify(saved)]] : []);
  const els = {}, handlers = {};
  const el = id => els[id] || (els[id] = { id, innerHTML: '', textContent: '', hidden: false, focus() {}, classList: { toggle() {} } });
  const document = {
    getElementById: el, querySelector: () => null, querySelectorAll: () => [],
    addEventListener: (t, f) => (handlers[t] = handlers[t] || []).push(f),
  };
  const ctx = {
    document, console, JSON, Math, Date, Set, Map, Object, Array, String, Number,
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)) },
    location: { hash: '#drill', protocol: 'file:' }, navigator: {},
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

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
