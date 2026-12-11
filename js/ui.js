/* UI for the scoring app. Reads window.GAME_DATA (built by tools/make-data.js) + ScoreEngine. No rules here. */
(function () {
  'use strict';
  var D = window.GAME_DATA, E = window.ScoreEngine;
  if (!D) { document.body.innerHTML = '<p style="padding:20px;color:#fff">js/data.js missing. Double-click check.bat once (it builds it), then reload.</p>'; return; }
  var VER = '0.6.4'; // keep equal to VERSION.txt (effect-doctor checks/fixes this); shown in the footer
  var EN = D.lang.en, L = EN, db = E.mkDb(D.lists, D.fx), KEY = 'remix-cosmos-v1', ac = null;
  function merge(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; for (k in b) o[k] = (a[k] && typeof a[k] === 'object' && b[k] && typeof b[k] === 'object') ? merge(a[k], b[k]) : b[k]; return o; }
  function setLang(c) { if (!D.lang[c]) c = 'en'; st.lang = c; L = c === 'en' ? EN : merge(EN, D.lang[c]); document.documentElement.lang = c; }
  function beep(f) {
    if (!st.snd) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      var o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
      o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.13);
    } catch (e) {}
  }
  var TYPES = ['HERO', 'ALLY', 'VILLAIN', 'EQUIPMENT', 'CONDITION', 'LOCATION', 'MANEUVER'];
  var PICK = E.PICKS; // from engine.js: {tag:1} = also choose a tag, {self:1} = may pick itself, {types} = allowed targets
  var st = { hand: [], tab: 'HERO', open: null, gal: false, gw: false, sort: 'alpha', q: '', pad: '', lang: 'en', snd: false, md: 0, he: false }, undo = null;

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fill(s, m) { return String(s == null ? '' : s).replace(/\{(\w+)\}/g, function (_, k) { return m[k] == null ? '' : m[k]; }); }
  function sg(n) { return n > 0 ? '+' + n : '' + n; }
  function tagL(t) { return (L.tags && L.tags[t]) || t; }
  function txt(c) { return esc(c.text || '').replace(/\{(\w+)\}/g, function (_, t) { return '[' + esc(tagL(t)) + ']'; }); }
  function tagsHtml(arr, s) { // tag chips; repeats collapse to 'x2'; s = this card's Magic slots (shows what each Magic icon counts as)
    var k = 0, o = [], n = {};
    arr.forEach(function (t) {
      var key = t, lab = esc(tagL(t));
      if (t === 'magic' && s) { var x = s[k++]; if (x && x.chosen) { key = 'magic>' + x.chosen; lab += '&rarr;' + esc(tagL(x.chosen)); } }
      if (!n[key]) { n[key] = { t: t, lab: lab, c: 0 }; o.push(key); }
      n[key].c++;
    });
    return o.length ? '<span class="tags">' + o.map(function (key) { var x = n[key]; return '<i class="tg g-' + x.t + '">' + x.lab + (x.c > 1 ? ' x' + x.c : '') + '</i>'; }).join('') + '</span>' : '';
  }
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.hand) st.hand = s.hand.filter(function (h) { return db.cards[h.id]; });
      st.gal = !!(s && s.gal); st.gw = !!(s && s.gw); st.sort = (s && s.sort === 'base') ? 'base' : 'alpha';
      st.pad = (s && typeof s.pad === 'string') ? s.pad : '';
      st.md = (s && +s.md > 0) ? Math.floor(+s.md) : 0; st.he = !!(s && s.he);
      st.snd = !!(s && s.snd); st.lang = (s && s.lang) || 'en';
    } catch (e) {}
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ hand: st.hand, gal: st.gal, gw: st.gw, md: st.md, he: st.he, sort: st.sort, pad: st.pad, snd: st.snd, lang: st.lang })); } catch (e) {} }
  function ev() { return E.evaluate(db, { hand: st.hand, galactus: st.gal, galWin: st.gal && st.gw, opp: st.md, heOk: st.he }); }
  function idx(id) { for (var i = 0; i < st.hand.length; i++) if (st.hand[i].id === id) return i; return -1; }

  function srcTxt(a) { // 'Human Torch, Groot x2, Research Lab (Magic)': which cards give the count (x2 = card has 2 such icons)
    return (a || []).map(function (s) { return esc(s.name) + (s.n > 1 ? ' x' + s.n : '') + (s.magic ? ' (' + esc(L.via || 'Magic') + (s.magic > 1 ? ' x' + s.magic : '') + ')' : ''); }).join(', ');
  }
  function part(p) {
    if (p.s === 'moonopp') return esc(fill(L.moonOppPart || "Opponents' Intel/Guardian icons (counter): {count} x +3", { count: p.count })) + ' = <b>' + sg(p.v) + '</b>';
    if (p.s === 'highevo') return esc(p.ok ? (L.heYes || 'Condition fulfilled (6+ card types in discard)') : (L.heNo || 'Condition not fulfilled (-20)')) + ' = <b>' + sg(p.v) + '</b>';
    var m = { n: sg(p.n), count: p.count, tag: p.tag ? tagL(p.tag) : '', a: p.a ? tagL(p.a) : '', b: p.b ? tagL(p.b) : '',
              type: p.type ? (L.types[p.type] || p.type) : '', of: p.of, s: p.s };
    var s = '';
    if (p.k === 'pair') {
      var A = srcTxt(p.srcA), B = srcTxt(p.srcB);
      if (A || B) s = ' <span class="src">(' + esc(tagL(p.a)) + ': ' + (A || '-') + '; ' + esc(tagL(p.b)) + ': ' + (B || '-') + ')</span>';
    } else if (p.src && p.src.length) s = ' <span class="src">(' + srcTxt(p.src) + ')</span>';
    return esc(fill(L.part[p.k] || p.k, m)) + s + ' = <b>' + sg(p.v) + '</b>';
  }
  function pickForm(h, i) {
    var o = '<div><label>' + esc(L.target) + ' <select data-pick="target" data-i="' + i + '"><option value="">' + esc(L.none) + '</option>';
    st.hand.forEach(function (x) {
      if ((PICK[h.id].self || x.id !== h.id) && (!PICK[h.id].types || PICK[h.id].types.indexOf(curType[x.id] || db.cards[x.id].type) >= 0)) o += '<option value="' + x.id + '"' + (h.pick && h.pick.target === x.id ? ' selected' : '') + '>' + esc(db.cards[x.id].name) + '</option>';
    });
    o += '</select></label>';
    if (PICK[h.id] && PICK[h.id].tag && h.pick && h.pick.target && db.cards[h.pick.target]) {
      var seen = {};
      o += ' <label>' + esc(L.tag) + ' <select data-pick="tag" data-i="' + i + '"><option value="">' + esc(L.none) + '</option>';
      db.cards[h.pick.target].tags.concat((db.cards[h.pick.target].flip || {}).tags || []).forEach(function (t) {
        if (seen[t]) return; seen[t] = 1;
        o += '<option value="' + t + '"' + (h.pick.tag === t ? ' selected' : '') + '>' + esc(tagL(t)) + '</option>';
      });
      o += '</select></label>';
    }
    return o + '</div>';
  }
  var curType = {}; // card id -> type of the face currently shown (engine rows)
  var mgSlots = {}; // uid -> magic slots from the engine (set in render)
  function magicForm(r) { // one select per Magic icon: the player chooses what it counts as (scoring step 1)
    var s = mgSlots[r.uid]; if (!s || !s.length) return '';
    var o = '<div class="det mgp">';
    s.forEach(function (x, n) {
      o += '<div><label>' + esc(L.magic) + (s.length > 1 ? ' ' + (n + 1) : '') + ' <select data-magic="' + x.uid + '" data-key="' + x.key + '"><option value="">' + esc(L.none) + '</option>';
      Object.keys(L.tags).forEach(function (t) {
        if (t === 'magic') return;
        o += '<option value="' + t + '"' + (x.chosen === t ? ' selected' : '') + '>' + esc(tagL(t)) + '</option>';
      });
      o += '</select></label></div>';
    });
    return o + '</div>';
  }
  function extraForm(r) { // Moondragon: manual counter for neighbours' hands. High Evolutionary: 'condition fulfilled' toggle.
    if (r.id === 'moondragon') return '<div class="det"><div>' + esc(L.moonOppLbl || "Intel + Guardian icons in left/right opponents' hands") + ': <button class="chip" data-act="md" data-id="-1" aria-label="-1">&minus;</button> <b>' + st.md + '</b> <button class="chip" data-act="md" data-id="1" aria-label="+1">+</button></div></div>';
    if (r.id === 'high-evolutionary') return '<div class="det"><button class="chip' + (st.he ? ' on' : '') + '" data-act="he">' + esc(L.heBtn || 'Condition fulfilled (6+ card types in discard)') + ': ' + (st.he ? 'Yes' : 'No') + '</button></div>';
    return '';
  }
  function rowHtml(r, i) {
    var h = st.hand[i], c = db.cards[r.id], open = st.open === r.id, d = '';
    if (open) {
      d = '<div class="det">';
      if (r.blanked) d += '<div>' + esc(L.blanked) + '</div>';
      else {
        d += '<div>' + esc(L.base) + ': <b>' + sg(r.base) + '</b></div>';
        r.parts.forEach(function (p) { d += '<div>' + part(p) + '</div>'; });
      }
      if (r.transformed) d += '<div>' + esc(L.transformed) + ': ' + esc(r.name) + '</div>';
      d += '<div class="txt">' + txt(r.transformed && c.flip ? c.flip : c) + '</div>';
      if (h && PICK[r.id] !== undefined) d += pickForm(h, i);
      if (h) d += '<button data-act="rm" data-id="' + r.id + '">' + esc(L.remove) + '</button>';
      d += '</div>';
    }
    var ty = r.type, rl = esc(L.remove); // r.type = CURRENT face (a transformed card changes type)
    return '<div class="row t-' + ty + (r.blanked ? ' blank' : '') + (open ? ' open' : '') + '"><div class="rt">' +
      '<button class="x" data-act="rm" data-id="' + r.id + '" aria-label="' + rl + '" title="' + rl + '">&#10005;</button>' +
      '<button class="head" data-act="open" data-id="' + r.id + '">' +
      '<span class="nm">' + esc(r.name) + '<small>' + esc(L.types[ty] || ty) + '</small>' + tagsHtml(r.tags || [], mgSlots[r.uid]) + '</span>' +
      '<span class="pts' + (r.total < 0 ? ' neg' : '') + '">' + sg(r.total) + '</span></button></div>' + magicForm(r) + extraForm(r) + d + '</div>';
  }

  function render() {
    var r = ev();
    curType = {}; r.rows.forEach(function (w) { curType[w.id] = w.type; });
    mgSlots = {}; (r.magic || []).forEach(function (s) { (mgSlots[s.uid] = mgSlots[s.uid] || []).push(s); });
    $('total').textContent = r.total; $('ttl').textContent = L.title.replace(/\s*-\s*Scoring$/, '');
    $('status').textContent = (!st.hand.length) ? '' : (r.valid ? '' : fill(L.invalid, { n: r.rawTotal }));
    $('hh').textContent = L.hand + ' (' + st.hand.length + ')';
    $('gal').textContent = L.galactus; $('gal').className = 'chip' + (st.gal ? ' on' : '');
    $('galwin').textContent = L.galWin || 'Galactus win?'; $('galwin').hidden = !st.gal; $('galwin').className = 'chip' + (st.gw ? ' on' : '');
    $('sort').textContent = st.sort === 'base' ? (L.sortBase || 'Sort: base value') : (L.sortAlpha || 'Sort: A-Z');
    $('undo').textContent = L.undo; $('undo').hidden = !undo;
    var n = '', seen = {};
    if (r.win) n += '<div class="note win">' + esc(L.win) + '</div>';
    if (st.gal) n += '<div class="note">' + esc(fill(L.galTags, { n: r.galactusTags })) + ' ' + esc(fill(L.galAdj || 'Galactus adjustment in your total: {n}.', { n: sg(r.galAdj) })) + ' ' + esc(L.galExtra || 'Galactus is also an extra VILLAIN card in your hand (last row): he counts for Collector, Battleworld, tags and Gorr.') + '</div>';
    (r.warnings || []).forEach(function (w) {
      var key = w.k + w.id; if (seen[key]) return; seen[key] = 1;
      n += '<div class="note">' + esc(fill((L.warn && L.warn[w.k]) || ('{name}: ' + w.k), { name: db.cards[w.id].name })) + '</div>';
    });
    $('notes').innerHTML = n;
    var hh = r.rows.map(function (row, i) { return rowHtml(row, i); }).join('');
    $('hand').innerHTML = hh || '<p class="note">' + esc(L.empty) + '</p>';
    $('tabs').innerHTML = TYPES.map(function (t) {
      return '<button class="chip t-' + t + (st.tab === t ? ' on' : '') + '" data-act="tab" data-id="' + t + '">' + esc(L.types[t]) + '</button>';
    }).join('');
    var list = '', q = st.q.trim().toLowerCase(), found = 0;
    $('tabs').hidden = !!q;
    var shown = [];
    D.lists.forEach(function (l) {
      l.cards.forEach(function (c) {
        if (c.id === 'galactus') return;
        if (q) {
          var hay = [c.name, c.text || '', (c.tags || []).map(tagL).join(' '), L.types[c.type] || c.type].join(' ').toLowerCase();
          if (hay.indexOf(q) < 0) return;
        } else if (c.type !== st.tab) return;
        shown.push(c);
      });
    });
    shown.sort(function (a, b) { // A-Z (default) or base value high to low, ties A-Z
      var d = st.sort === 'base' ? (b.base || 0) - (a.base || 0) : 0;
      return d || a.name.localeCompare(b.name);
    });
    shown.forEach(function (c) {
        found++;
        var tg = tagsHtml(c.tags || []);
        list += '<button class="pick t-' + c.type + (idx(c.id) >= 0 ? ' in' : '') + '" data-act="add" data-id="' + c.id + '"><b class="bv">' + sg(c.base) +
          '</b><span class="pn">' + esc(c.name) + (q ? '<small>' + esc(L.types[c.type] || c.type) + '</small>' : '') + tg + '</span><i class="ck">&#10003;</i></button>';
    });
    if (q && !found) list = '<p class="note">' + esc(L.noMatch) + '</p>';
    $('list').innerHTML = list;
    $('q').placeholder = L.search;
    $('padh').textContent = L.pad; $('padadd').textContent = L.padAdd; $('padclr').textContent = L.padClear;
    $('foot').textContent = L.footer + ' v' + VER;
    $('snd').textContent = st.snd ? L.soundOn : L.soundOff; $('snd').className = 'chip' + (st.snd ? ' on' : '');
    var codes = Object.keys(D.lang), sel = $('lang');
    sel.hidden = codes.length < 2; sel.setAttribute('aria-label', L.language || 'Language');
    sel.innerHTML = codes.map(function (c) { return '<option value="' + c + '"' + (c === st.lang ? ' selected' : '') + '>' + esc(D.lang[c].name || c) + '</option>'; }).join('');
    document.title = L.title;
    save();
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    var a = b.getAttribute('data-act'), id = b.getAttribute('data-id'), i;
    if (a === 'add') { i = idx(id); if (i >= 0) { st.hand.splice(i, 1); beep(330); } else { st.hand.push({ id: id, pick: {} }); beep(660); } }
    else if (a === 'rm') { i = idx(id); if (i >= 0) st.hand.splice(i, 1); st.open = null; }
    else if (a === 'open') st.open = (st.open === id) ? null : id;
    else if (a === 'tab') st.tab = id;
    else if (a === 'gal') st.gal = !st.gal;
    else if (a === 'galwin') st.gw = !st.gw;
    else if (a === 'md') st.md = Math.max(0, st.md + (+id || 0));
    else if (a === 'he') st.he = !st.he;
    else if (a === 'sort') st.sort = st.sort === 'base' ? 'alpha' : 'base';
    else if (a === 'snd') { st.snd = !st.snd; beep(660); }
    else if (a === 'reset') { if (st.hand.length) undo = { hand: st.hand, gal: st.gal, gw: st.gw, md: st.md, he: st.he }; st.hand = []; st.gal = false; st.gw = false; st.md = 0; st.he = false; st.open = null; beep(220); }
    else if (a === 'undo' && undo) { st.hand = undo.hand; st.gal = undo.gal; st.gw = undo.gw; st.md = undo.md; st.he = undo.he; undo = null; }
    render();
  });
  document.addEventListener('change', function (e) {
    var s = e.target; if (!s.getAttribute) return;
    if (s.getAttribute('data-magic') !== null) { // Magic icon choice, stored on the hand item as magic['face:k']
      var m = st.hand[+s.getAttribute('data-magic')]; if (!m) return;
      m.magic = m.magic || {}; m.magic[s.getAttribute('data-key')] = s.value || undefined; render(); return;
    }
    if (!s.getAttribute('data-pick')) return;
    var h = st.hand[+s.getAttribute('data-i')], k = s.getAttribute('data-pick'); if (!h) return;
    h.pick = h.pick || {}; h.pick[k] = s.value || undefined;
    if (k === 'target') h.pick.tag = undefined;
    render();
  });
  $('lang').addEventListener('change', function () { setLang(this.value); render(); });
  $('q').addEventListener('input', function () { st.q = this.value; render(); });
  $('pad').addEventListener('input', function () { st.pad = this.value; save(); });
  $('padadd').addEventListener('click', function () {
    var t = ev().total, p = $('pad');
    var n = st.pad.split('\n').filter(function (x) { return x.trim(); }).length + 1;
    p.value = st.pad = st.pad + (st.pad && !/\n$/.test(st.pad) ? '\n' : '') + L.padMe + ' ' + n + ': ' + t + '\n';
    p.focus(); save();
  });
  $('padclr').addEventListener('click', function () { $('pad').value = st.pad = ''; save(); });
  load(); setLang(st.lang); $('pad').value = st.pad; render();
})();
