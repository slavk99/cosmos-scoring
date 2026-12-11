/* Scoring engine - Marvel REMIX: The Cosmos. Pure functions, no DOM.
   Rules traced to notes/Rules Summary.md (rulebook pp5-8).
   Order: 1 alter tags (stones/Toxin) -> 2 transform -> 3 blank -> 4 score.
   Magic icons count as any tag: the PLAYER chooses (hand item .magic = {'face:k': tag}, k = k-th magic icon on the face shown). Unchosen magic counts as no tag + warning 'magic'. Resolved in step 1 (before transform/blank).
   Tag alterations (Toxin, Power Stone, Reality Stone) are remembered per card (dbl/rs) and re-applied if the card transforms. */
(function (root) {
  'use strict';
  var TABLE = { 3: 3, 4: 5, 5: 10, 6: 20, 7: 35 }; // Collector
  // Cards whose text makes the player pick a card (+ a tag). self: may pick itself. types: allowed target types. tag: also needs a tag.
  var PICKS = {
    'reality-stone': { tag: 1 },
    'power-stone': {},
    'toxin': { tag: 1, self: 1, types: ['HERO', 'ALLY', 'VILLAIN'] },
    'venom-space-knight': { tag: 1, types: ['ALLY'] },
    'mantis': { types: ['HERO', 'ALLY'], own: 1 },   // own: special() warns itself (no tag needed)
    'carnage': { types: ['VILLAIN'], own: 1 },
    'annihilus': { own: 1 }
  };

  function mkDb(lists, fx) {
    var cards = {};
    lists.forEach(function (l) { (l.cards || l).forEach(function (c) { cards[c.id] = c; }); });
    return { cards: cards, fx: (fx && fx.fx) || fx || {} };
  }
  function build(db, state) {
    var items = (state.hand || []).slice();
    if (state.galactus) items.push({ id: 'galactus' }); // extra card in every hand
    return items.map(function (it, i) {
      var d = db.cards[it.id];
      if (!d) throw new Error('unknown card: ' + it.id);
      return { uid: i, id: it.id, pick: it.pick || {}, face: 0, def: d, d: d,
               tags: (d.tags || []).slice(), magic: it.magic || {}, blanked: false, xf: false, dbl: [], rs: null };
    });
  }
  function fxOf(ctx, c) { var f = ctx.fx[c.id] || {}; return c.face === 1 ? (f.f1 || {}) : f; }
  function byId(cards, id, self) {
    for (var i = 0; i < cards.length; i++) if (cards[i].id === id && cards[i] !== self) return cards[i];
    return null;
  }
  function tg(ctx, c) { // tags with magic resolved by the player ('*tag' = magic acting as tag, '*' = not chosen yet)
    var k = 0;
    return c.tags.map(function (t) {
      if (t !== 'magic') return t;
      var a = c.magic[c.face + ':' + (k++)];
      return a ? '*' + a : '*';
    });
  }
  function live(ctx) { return ctx.cards.filter(function (c) { return !c.blanked; }); }
  // Sources of a tag count: [{id, name, n, magic}] one entry per live card that has it (magic = how many of n come from a Magic icon the player set to this tag).
  function src(ctx, tag, skip, nm) {
    var out = [];
    live(ctx).forEach(function (c) {
      if (c === skip) return;
      var n = 0, m = 0;
      tg(ctx, c).forEach(function (t) { if (t === tag) n++; else if (!nm && t === '*' + tag) { n++; m++; } });
      if (n) out.push({ id: c.id, name: c.d.name, n: n, magic: m });
    });
    return out;
  }
  function cnt(ctx, tag, skip, nm) { return src(ctx, tag, skip, nm).reduce(function (a, s) { return a + s.n; }, 0); }
  function srcT(ctx, type) { return live(ctx).filter(function (c) { return c.d.type === type; }).map(function (c) { return { id: c.id, name: c.d.name, n: 1, magic: 0 }; }); }
  function tc(ctx, type) { return live(ctx).filter(function (c) { return c.d.type === type; }).length; }
  function hasStone(ctx, c) { return tg(ctx, c).some(function (t) { return t === 'stone' || t === '*stone'; }); }
  function eBase(ctx, c) { return (ctx.zs && hasStone(ctx, c)) ? 0 : c.d.base; }

  // Conditions: 't:x' other card has tag; 'c:id'; 'T:TYPE'; 'g:A:B' more A than B; ['all'|'any',..]; ['n',k,'t:x']
  function ev(cond, self, ctx) {
    if (typeof cond === 'string') {
      var k = cond.charAt(0), v = cond.slice(2);
      if (k === 't') return cnt(ctx, v, self) > 0;
      if (k === 'c') return live(ctx).some(function (c) { return c !== self && c.id === v; });
      if (k === 'T') return live(ctx).some(function (c) { return c !== self && c.d.type === v; });
      if (k === 'g') { var p = v.split(':'); return tc(ctx, p[0]) > tc(ctx, p[1]); }
      throw new Error('bad cond ' + cond);
    }
    var op = cond[0];
    if (op === 'all') return cond.slice(1).every(function (x) { return ev(x, self, ctx); });
    if (op === 'any') return cond.slice(1).some(function (x) { return ev(x, self, ctx); });
    if (op === 'n') return cnt(ctx, cond[2].slice(2), self) >= cond[1];
    throw new Error('bad cond op ' + op);
  }

  // Step 1: effects that add/alter tags. Remembered on the target card so a later transform keeps them.
  function applyAlt(t) {
    if (t.rs) { var i = t.tags.indexOf(t.rs); if (i >= 0) t.tags[i] = 'magic'; }
    t.dbl.forEach(function (x) {
      if (x === '*') t.tags = t.tags.concat(t.tags);        // Power Stone: double all tags
      else if (t.tags.indexOf(x) >= 0) t.tags.push(x);       // Toxin: double one tag
    });
  }
  function alter(ctx) {
    ctx.cards.forEach(function (c) {
      var sp = PICKS[c.id], p = c.pick;
      if (!sp || !p || !p.target || c.id === 'venom-space-knight') return;
      var t = byId(ctx.cards, p.target, sp.self ? null : c); // Toxin may choose itself
      if (!t || (sp.types && sp.types.indexOf(t.d.type) < 0)) return;
      if (c.id === 'reality-stone' && p.tag) t.rs = p.tag;
      if (c.id === 'power-stone') t.dbl.push('*');
      if (c.id === 'toxin' && p.tag) t.dbl.push(p.tag);
    });
    ctx.cards.forEach(applyAlt);
  }
  // Step 2: transform (repeat until stable; a transform stays once done)
  function tfLoop(ctx) {
    var ch = true;
    while (ch) {
      ch = false;
      ctx.cards.forEach(function (c) {
        var f = fxOf(ctx, c);
        if (c.face === 0 && f.tf && c.def.flip && ev(f.tf, c, ctx)) {
          c.face = 1; c.d = c.def.flip; c.tags = (c.def.flip.tags || []).slice(); c.xf = true; applyAlt(c); ch = true;
        }
      });
    }
  }
  function transform(ctx) {
    tfLoop(ctx);
    ctx.cards.forEach(function (c) { // Venom, Space Knight: copy a tag on one ALLY. Needs an ALLY in hand (the same ALLY that transforms him), so it runs AFTER the transform.
      if (c.id !== 'venom-space-knight') return;
      if (!ctx.cards.some(function (x) { return x !== c && x.d.type === 'ALLY'; })) return;
      var t = c.pick.target ? byId(ctx.cards, c.pick.target, c) : null;
      if (t && t.d.type === 'ALLY' && c.pick.tag && t.tags.indexOf(c.pick.tag) >= 0) c.tags.push(c.pick.tag);
      else ctx.warn.push({ k: 'pick', id: c.id });
    });
    tfLoop(ctx); // a copied tag may trigger another transform
  }
  // Step 3: blank (each blanking stays; repeat so cascades settle)
  function blank(ctx) {
    var ch = true;
    while (ch) {
      ch = false;
      ctx.cards.forEach(function (c) {
        if (c.blanked) return;
        var f = fxOf(ctx, c);
        if (f.b && !ev(f.b, c, ctx)) { c.blanked = true; ch = true; }
      });
    }
    ctx.zs = ctx.cards.some(function (c) { return !c.blanked && fxOf(ctx, c).zs; }); // Adam Warlock
  }

  function nums(ctx, t, kinds) { // numbers printed before 'for each'/'with' on a card (Mantis, Carnage)
    var out = [];
    ((ctx.fx[t.id] && (t.face ? (ctx.fx[t.id].f1 || {}) : ctx.fx[t.id]).e) || []).forEach(function (e) {
      if (kinds.indexOf(e.k) >= 0 && e.n > 0) out.push(e.n);
    });
    return out;
  }
  function pickTarget(ctx, c, types) {
    var t = c.pick.target ? byId(ctx.cards, c.pick.target, c) : null;
    if (!t || t.blanked || (types && types.indexOf(t.d.type) < 0)) { ctx.warn.push({ k: 'pick', id: c.id }); return null; }
    return t;
  }
  function special(e, c, ctx) {
    var s = e.s, n, v = 0;
    if (s === 'collector') {
      var best = 0;
      ['ALLY', 'CONDITION', 'EQUIPMENT', 'HERO', 'LOCATION', 'MANEUVER', 'VILLAIN'].forEach(function (T) { best = Math.max(best, tc(ctx, T)); });
      return { v: TABLE[Math.min(best, 7)] || 0, n: best };
    }
    if (s === 'matriarch') {
      var set = {}; live(ctx).forEach(function (x) { tg(ctx, x).forEach(function (t) { if (t !== '*') set[t.replace('*', '')] = 1; }); });
      n = Object.keys(set).length; return { v: n > 6 ? -20 : 0, n: n };
    }
    if (s === 'highevo') {
      var ty = {}; (ctx.discard || []).forEach(function (id) { var d = ctx.db.cards[id]; if (d) ty[d.type] = 1; });
      n = Object.keys(ty).length; return { v: (ctx.heOk || n >= 6) ? 0 : -20, n: n, ok: !!(ctx.heOk || n >= 6) }; // ctx.heOk = player's 'condition fulfilled' button
    }
    if (s === 'moonopp') return { v: 3 * ctx.opp, n: ctx.opp }; // Moondragon: +3 per Intel/Guardian icon in neighbours' hands, counted by hand with the counter button
    if (s === 'inbetweener') {
      var hi = 0, lo = 0;
      live(ctx).forEach(function (x) { if (x === c) return; if (x.d.base > c.d.base) hi++; if (x.d.base < c.d.base) lo++; });
      return { v: (hi >= 3 && lo >= 3) ? 0 : -15, n: hi * 10 + lo };
    }
    if (s === 'battleworld') {
      var h = tc(ctx, 'HERO'), vl = tc(ctx, 'VILLAIN'), pr = Math.min(h, vl);
      return { v: 10 * pr - 20 * (Math.max(h, vl) - pr), n: pr };
    }
    if (s === 'sakaar') {
      n = (ctx.discard || []).filter(function (id) { var d = ctx.db.cards[id]; return d && d.type === 'HERO'; }).length;
      return { v: 5 * n, n: n };
    }
    var t;
    if (s === 'mantis') {
      t = pickTarget(ctx, c, ['HERO', 'ALLY']); if (!t) return { v: 0 };
      return { v: Math.max.apply(null, [0].concat(nums(ctx, t, ['each', 'with', 'pair', 'eachT', 'zero']))), n: 0, of: t.id };
    }
    if (s === 'carnage') {
      t = pickTarget(ctx, c, ['VILLAIN']); if (!t) return { v: 0 };
      return { v: Math.max.apply(null, [0].concat(nums(ctx, t, ['each', 'pair', 'eachT', 'zero']))), n: 0, of: t.id };
    }
    if (s === 'annihilus') {
      t = pickTarget(ctx, c, null); if (!t) return { v: 0 };
      var a = [0]; if (t.d.base < 0) a.push(-t.d.base);
      ((ctx.fx[t.id] && ctx.fx[t.id].e) || []).forEach(function (x) { if (x.n < 0) a.push(-x.n); if (x.neg) a.push(x.neg); });
      return { v: Math.max.apply(null, a), n: 0, of: t.id };
    }
    throw new Error('unknown special ' + s);
  }
  function eff(e, c, ctx) {
    var k = e.k, p = { k: k }, n;
    if (k === 'each') { n = cnt(ctx, e.t, e.o ? c : null, e.nm); p.tag = e.t; p.n = e.n; p.count = n; p.v = e.n * n; p.src = src(ctx, e.t, e.o ? c : null, e.nm); }
    else if (k === 'with') { p.n = e.n; p.v = ev(e.c, c, ctx) ? e.n : 0; p.cond = e.c; }
    else if (k === 'pair') { var a = cnt(ctx, e.a), b = cnt(ctx, e.b); p.a = e.a; p.b = e.b; p.n = e.n; p.count = Math.min(a, b); p.v = e.n * p.count; p.srcA = src(ctx, e.a); p.srcB = src(ctx, e.b); }
    else if (k === 'eachT') { n = tc(ctx, e.T); p.type = e.T; p.n = e.n; p.count = n; p.v = e.n * n; p.src = srcT(ctx, e.T); }
    else if (k === 'zero') { var z = live(ctx).filter(function (x) { return eBase(ctx, x) === 0; }); n = z.length; p.n = e.n; p.count = n; p.v = e.n * n; p.src = z.map(function (x) { return { id: x.id, name: x.d.name, n: 1, magic: 0 }; }); }
    else if (k === 'pen') { p.n = e.n; p.cond = e.u; p.v = ev(e.u, c, ctx) ? 0 : e.n; }
    else if (k === 'sp') { var r = special(e, c, ctx); p.s = e.s; p.count = r.n; p.of = r.of; p.ok = r.ok; p.v = r.v; }
    else throw new Error('bad effect ' + k);
    return p;
  }

  function runOnce(db, state) {
    var ctx = { cards: build(db, state), fx: db.fx, db: db, discard: state.discard || [], warn: [], zs: false, heOk: !!state.heOk, opp: Math.max(0, +state.opp || 0) };
    alter(ctx); transform(ctx); blank(ctx);
    var rows = [], sum = 0;
    ctx.cards.forEach(function (c) {
      var row = { uid: c.uid, id: c.id, name: c.d.name, type: c.d.type, transformed: c.xf, blanked: c.blanked, base: 0, bonus: 0, total: 0, parts: [], tags: c.tags.slice() };
      if (!c.blanked) {
        row.base = eBase(ctx, c);
        (fxOf(ctx, c).e || []).forEach(function (e) { var p = eff(e, c, ctx); row.parts.push(p); row.bonus += p.v; });
        row.total = row.base + row.bonus;
      }
      sum += row.total; rows.push(row);
    });
    var lv = live(ctx);
    var hero = lv.some(function (c) { return c.d.type === 'HERO' || c.d.type === 'ALLY'; });
    var vil = lv.some(function (c) { return c.d.type === 'VILLAIN'; });
    var gt = {}; // different tags on HERO/ALLY/EQUIPMENT (Galactus)
    lv.forEach(function (c) { if (['HERO', 'ALLY', 'EQUIPMENT'].indexOf(c.d.type) >= 0) tg(ctx, c).forEach(function (t) { if (t !== '*') gt[t.replace('*', '')] = 1; }); });
    var stones = lv.filter(function (c) { return hasStone(ctx, c); }).length;
    var slots = []; // magic icons the player must choose (only on cards that are not blanked)
    ctx.cards.forEach(function (c) {
      var k = 0;
      if (c.blanked) return;
      c.tags.forEach(function (t) {
        if (t !== 'magic') return;
        var key = c.face + ':' + (k++);
        slots.push({ uid: c.uid, id: c.id, key: key, chosen: c.magic[key] || '' });
        if (!c.magic[key]) ctx.warn.push({ k: 'magic', id: c.id });
      });
    });
    ctx.cards.forEach(function (c) {
      var sp = PICKS[c.id];
      if (c.id === 'mind-stone') ctx.warn.push({ k: 'mind-stone', id: c.id });
      if (sp && !sp.own && c.id !== 'venom-space-knight') { // Venom warns in transform(); Mantis/Carnage/Annihilus in special()
        var t = c.pick.target ? byId(ctx.cards, c.pick.target, sp.self ? null : c) : null;
        if (!t || (sp.types && sp.types.indexOf(t.d.type) < 0) || (sp.tag && !c.pick.tag)) ctx.warn.push({ k: 'pick', id: c.id });
      }
    });
    // Galactus card text: fewer than 7 different tags (HERO/ALLY/EQUIPMENT) = -30 for you; if you have the most = +15 (state.galWin = player says they win it).
    var gTags = Object.keys(gt).length, galAdj = state.galactus ? (gTags < 7 ? -30 : 0) + (state.galWin ? 15 : 0) : 0;
    return { total: (hero && vil) ? sum + galAdj : 0, rawTotal: sum, valid: hero && vil, rows: rows, magic: slots,
             galactusTags: gTags, galAdj: galAdj,
             win: lv.some(function (c) { return c.id === 'infinity-gauntlet'; }) && stones >= 6,
             warnings: ctx.warn };
  }

  // Magic icons are NOT auto-optimised: the player chooses (item.magic). r.magic lists the slots [{uid,id,key,chosen}] for the UI.
  function evaluate(db, state) { return runOnce(db, state); }
  // Galactus (rulebook text): fewer than 7 different tags = -30; most different tags = +15. results: [{total, galactusTags}]
  function applyGalactus(results) {
    var mx = Math.max.apply(null, results.map(function (r) { return r.galactusTags; }));
    return results.map(function (r) { return r.total + (r.galactusTags < 7 ? -30 : 0) + (r.galactusTags === mx ? 15 : 0); });
  }

  var api = { mkDb: mkDb, evaluate: evaluate, applyGalactus: applyGalactus, PICKS: PICKS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ScoreEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
