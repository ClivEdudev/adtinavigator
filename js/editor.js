/* ADTI room details editor
   Fills in data/campus.json one question at a time: floors, opening hours, then every side of every corridor.
   Works on the main site (editor.html) and as its own site (see config.js): it reads the building shapes and the
   published rooms from the main site, previews drafts in it, and can publish straight to the GitHub repository. */
{
const CFG = Object.assign({ main: '', repo: 'ClivEdudev/adtinavigator', branch: 'main', path: 'data/campus.json' }, window.ADTI_EDITOR_CONFIG || {});
const MAIN = String(CFG.main || '').replace(/\/+$/, '');
const SAME = !MAIN || MAIN === location.origin;
const mainUrl = p => SAME ? p : MAIN + '/' + p;
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
{ const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Source+Serif+4:opsz,wght@8..60,600;8..60,700&display=swap'; document.head.appendChild(l); }
const loadScript = src => new Promise((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = bad; document.head.appendChild(s); });
const store = { get: k => { try { return localStorage.getItem(k) } catch (e) { return null } }, set: (k, v) => { try { localStorage.setItem(k, v); return true } catch (e) { return false } }, del: k => { try { localStorage.removeItem(k) } catch (e) { } } };
const clone = o => JSON.parse(JSON.stringify(o));

(async function boot() {
  if (!window.ADTI_GEO && !SAME) { try { await loadScript(MAIN + '/js/geo.js?d=' + new Date().toISOString().slice(0, 10)) } catch (e) { } }
  if (!window.ADTI_GEO) { try { await loadScript('js/geo.js?v=11') } catch (e) { } }
  if (!window.ADTI_GEO) { $('#card').innerHTML = '<h2>The building shapes could not load</h2><p class="help">Check your connection and reload the page.</p>'; return; }
  init();
})();

function init() {
const GEO = window.ADTI_GEO, { BLD, BLOCKS, TYPES, SIZE_NAMES, HOURS_TYPES, DAY_NAMES, DEFAULT_HOURS } = GEO;
const KEY = 'adti-campus-draft', DONE_KEY = 'adti-editor-done', POS_KEY = 'adti-editor-pos', TOKEN_KEY = 'adti-gh-token';
const EDIT = BLOCKS.filter(b => !b.closed);
const HB = Object.keys(BLD).filter(k => !BLD[k].closed);
const PREF = { eS: 'E-', w1: 'E1-', w2: 'E2-', w3: 'E3-', w4: 'E4-', nA: 'E5-', n1: 'E6-', nB: 'E7-', ib: 'K-', ir: 'A-', cf: 'O-', bx: 'B-' };
const card = $('#card'), outline = $('#outline'), jump = $('#jump'), savedEl = $('#saved'), bar = $('#bar');
let D = null, PUB = null, Q = [], qi = 0, done = new Set(), U = [], RD = [], pendingSnap = false;
const openDet = new Set(), panel = { k: null };
const sideShort = (blk, side) => (blk.sides[side] || '').split(' (')[0];
const blkTitle = blk => blk.b === 'eco' ? 'Economics · ' + blk.label : BLD[blk.b].short + (blk.b === 'cafe' ? '' : ' building');
const hasHours = t => HOURS_TYPES.includes(t);

/* ---------- saving and undo ---------- */
let saveT = null;
function save(now) {
  clearTimeout(saveT);
  const go = () => { const ok = store.set(KEY, JSON.stringify(D)); const t = new Date(); savedEl.textContent = ok ? `Saved on this device · ${t.getHours()}:${String(t.getMinutes()).padStart(2, '0')}` : 'Could not save on this device'; };
  if (now) go(); else saveT = setTimeout(go, 300);
}
const saveDone = () => store.set(DONE_KEY, JSON.stringify([...done]));
function snap() { U.push(JSON.stringify(D)); if (U.length > 80) U.shift(); RD = []; undoBtns(); }
function undoBtns() { $('#undo').disabled = !U.length; $('#redo').disabled = !RD.length; }
function restore(from, to) { if (!from.length) return; to.push(JSON.stringify(D)); D = JSON.parse(from.pop()); normalize(); buildQ(); save(); render(); undoBtns(); }
$('#undo').addEventListener('click', () => restore(U, RD));
$('#redo').addEventListener('click', () => restore(RD, U));
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'z' && !e.shiftKey) { e.preventDefault(); restore(U, RD); }
  else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); restore(RD, U); }
});

/* ---------- keep the data in step with the floors and the fixed staircases ---------- */
function normalize() {
  D.blocks = D.blocks || {}; D.hours = D.hours || {}; D.version = Math.max(3, D.version || 0);
  for (const b of HB) if (!D.hours[b]) D.hours[b] = clone(DEFAULT_HOURS);
  for (const blk of EDIT) {
    const B = D.blocks[blk.id] || (D.blocks[blk.id] = { floors: 1, levels: {} });
    B.levels = B.levels || {};
    if (blk.wing) B.floors = Math.min(B.floors, D.blocks.eS.floors);
    for (let f = 1; f <= B.floors; f++) {
      if (!B.levels[f]) B.levels[f] = B.levels[f - 1] ? copyLevel(blk, B.levels[f - 1], f - 1, f) : {};
      const L = B.levels[f];
      if (blk.open) { L.rooms = L.rooms || []; continue; }
      for (const side of ['lo', 'hi']) {
        const { segs } = GEO.segments(blk, f, side, D);
        const cur = L[side] || [];
        if (cur.length === segs.length) continue;
        const all = cur.flat(), live = segs.map((s, i) => s.a1 - s.a0 > .5 ? i : -1).filter(i => i >= 0), lists = segs.map(() => []);
        all.forEach((r, k) => lists[live[Math.min(live.length - 1, Math.floor(k * live.length / Math.max(1, all.length)))]].push(r));
        L[side] = lists;
      }
    }
  }
}
/* a room number moved to another floor: E-214 on floor 2 becomes E-314 on floor 3; anything else is left blank */
function numFloor(num, from, to) {
  const m = /^(.*?)(\d)(\d{2,})([A-Za-z]?)$/.exec(String(num || '').trim());
  return m && +m[2] === from ? m[1] + to + m[3] + m[4] : '';
}
function copyLevel(blk, L, from, to) {
  const c = clone(L), fix = l => l.forEach(r => r.num = numFloor(r.num, from, to));
  if (blk.open) fix(c.rooms || []); else ['lo', 'hi'].forEach(s => (c[s] || []).forEach(fix));
  return c;
}
function buildQ() {
  Q = [{ k: 'floors', key: 'floors' }, { k: 'hours', key: 'hours' }];
  for (const blk of EDIT) { const n = D.blocks[blk.id].floors; for (let f = 1; f <= n; f++) for (const side of blk.open ? ['all'] : ['lo', 'hi']) Q.push({ k: 'side', blk, f, side, key: `${blk.id}:${f}:${side}` }); }
  Q.push({ k: 'review', key: 'review' });
  if (qi >= Q.length) qi = Q.length - 1;
}
const listsOf = (blk, f, side) => { const L = D.blocks[blk.id].levels[f]; return blk.open ? [L.rooms] : L[side]; };
const roomCount = (blk, f, side) => listsOf(blk, f, side).reduce((s, l) => s + l.filter(r => r.n).length, 0);
function* allRooms(data) {
  const src = data || D;
  for (const blk of EDIT) { const B = src.blocks[blk.id]; if (!B) continue;
    for (let f = 1; f <= B.floors; f++) { const L = B.levels[f]; if (!L) continue;
      for (const side of blk.open ? ['all'] : ['lo', 'hi']) { const lists = blk.open ? [L.rooms || []] : (L[side] || []);
        for (let si = 0; si < lists.length; si++) for (let ri = 0; ri < lists[si].length; ri++) yield { blk, f, side, si, ri, r: lists[si][ri] }; } } }
}
const where = x => `${blkTitle(x.blk)} · floor ${x.f}${x.side === 'all' ? '' : ' · ' + sideShort(x.blk, x.side)}`;

/* ---------- outline ---------- */
function renderOutline() {
  const btn = (i, label, small, key) => `<button data-q="${i}" ${qi === i ? 'aria-current="step"' : ''}><span>${esc(label)}${small != null ? ` <small>${esc(small)}</small>` : ''}</span>${key ? `<span class="dot ${done.has(key) ? 'done' : ''}"></span>` : ''}</button>`;
  let h = '<h3>Start</h3>' + btn(0, 'Floors of each building', null, 'floors') + btn(1, 'Opening hours', null, 'hours');
  let opts = `<option value="0">Floors of each building</option><option value="1">Opening hours</option>`, last = null;
  Q.forEach((q, i) => {
    if (q.k !== 'side') return;
    if (q.blk !== last) { if (last) opts += '</optgroup>'; h += `<h3>${esc(blkTitle(q.blk))}</h3>`; last = q.blk; opts += `<optgroup label="${esc(blkTitle(q.blk))}">`; }
    const lab = `Floor ${q.f}${q.side === 'all' ? '' : ' · ' + sideShort(q.blk, q.side)}`;
    h += btn(i, lab, roomCount(q.blk, q.f, q.side) + ' rooms', q.key);
    opts += `<option value="${i}">${esc(lab)}</option>`;
  });
  opts += '</optgroup>';
  h += '<h3>Finish</h3>' + btn(Q.length - 1, 'Review, export and publish');
  opts += `<option value="${Q.length - 1}">Review, export and publish</option>`;
  outline.innerHTML = h; jump.innerHTML = opts; jump.value = qi;
  bar.style.width = Math.round(qi / (Q.length - 1) * 100) + '%';
  const cur = outline.querySelector('[aria-current]'); if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
}
outline.addEventListener('click', e => { const b = e.target.closest('button[data-q]'); if (b) goTo(+b.dataset.q); });
jump.addEventListener('change', () => goTo(+jump.value));
function goTo(i, focus) {
  qi = Math.max(0, Math.min(Q.length - 1, i)); store.set(POS_KEY, String(qi)); panel.k = null; openDet.clear(); render();
  if (focus) { const row = card.querySelector(`.row[data-s="${focus.si}"][data-r="${focus.ri}"]`); if (row) { row.classList.add('flash'); row.scrollIntoView({ block: 'center' }); row.querySelector('.nm').focus(); return; } }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function next() { const q = Q[qi]; if (q.k !== 'review') { done.add(q.key); saveDone(); } goTo(qi + 1); }

/* ---------- the floor-plan diagram ---------- */
function plan(blk, f, side) {
  const blocks = BLOCKS.filter(b => b.b === blk.b && !b.closed);
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const b of blocks) { const p = GEO.toXZ(b, b.a0, b.c0), q = GEO.toXZ(b, b.a1, b.c1); x0 = Math.min(x0, p.x, q.x); x1 = Math.max(x1, p.x, q.x); z0 = Math.min(z0, p.z, q.z); z1 = Math.max(z1, p.z, q.z); }
  const W = x1 - x0, fs = Math.max(1.2, W / 90), m = Math.max(6, W * .08);
  const rect = (b, a0, a1, c0, c1, cls) => { const p = GEO.toXZ(b, a0, c0), q = GEO.toXZ(b, a1, c1); return `<rect class="${cls}" x="${Math.min(p.x, q.x)}" y="${Math.min(p.z, q.z)}" width="${Math.abs(q.x - p.x)}" height="${Math.abs(q.z - p.z)}"/>`; };
  let h = '';
  for (const b of blocks) if (b !== blk && f <= D.blocks[b.id].floors) h += rect(b, b.a0, b.a1, b.c0, b.c1, 'blk');
  h += rect(blk, blk.a0, blk.a1, blk.c0, blk.c1, 'cur');
  const mid = (blk.c0 + blk.c1) / 2, cLo = mid - 1.5, cHi = mid + 1.5;
  if (!blk.open) h += rect(blk, blk.a0, blk.a1, cLo, cHi, 'cor');
  for (const sd of blk.open ? ['all'] : ['lo', 'hi']) {
    const cA = sd === 'all' || sd === 'lo' ? blk.c0 : cHi, cB = sd === 'all' ? blk.c1 : sd === 'lo' ? cLo : blk.c1;
    for (const t of GEO.tokens(blk, f, sd, D)) {
      const cls = t.k === 'stairs' ? 'st' : t.k === 'open' ? 'op' : 'rm' + (sd === side ? ' on' : '');
      h += rect(blk, t.a0, t.a1, cA, cB, cls);
      const len = t.a1 - t.a0, c = GEO.toXZ(blk, (t.a0 + t.a1) / 2, (cA + cB) / 2);
      const lab = t.k === 'stairs' ? 'Stairs' : t.k === 'open' ? (t.wing ? 'Wing' : '') : (t.num || '');
      if (lab && len > fs * 1.6) h += `<text class="num" x="${c.x}" y="${c.z + fs * .35}" style="font-size:${fs}px">${esc(lab)}</text>`;
    }
    if (sd === side) {
      h += rect(blk, blk.a0 - .6, blk.a1 + .6, cA - .6, cB + .6, 'band');
      const c = (cA + cB) / 2, p = GEO.toXZ(blk, blk.a0 - 1, c), u = GEO.toXZ(blk, blk.a0 - 4.5, c - 2), v = GEO.toXZ(blk, blk.a0 - 4.5, c + 2);
      h += `<polygon class="arr" points="${p.x},${p.z} ${u.x},${u.z} ${v.x},${v.z}"/>`;
      const lt = GEO.toXZ(blk, blk.a0 - 6, c);
      h += `<text class="lbl" x="${lt.x}" y="${lt.z}" style="font-size:${fs * 1.5}px" text-anchor="${blk.axis === 'x' ? 'end' : 'middle'}" dominant-baseline="middle">Start</text>`;
    }
  }
  { const G = GEO.GATE, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, ang = Math.atan2(G.z - cz, G.x - cx), k = (Math.round(ang / (Math.PI / 4)) + 8) % 8;
    const ARW = ['\u2192', '\u2198', '\u2193', '\u2199', '\u2190', '\u2196', '\u2191', '\u2197'][k], dx = Math.cos(ang), dz = Math.sin(ang);
    const tx = dx > .35 ? x1 + m - 1 : dx < -.35 ? x0 - m + 1 : cx, tz = dz > .35 ? z1 + m - fs * .6 : dz < -.35 ? z0 - m + fs * 2 : cz, an = dx > .35 ? 'end' : dx < -.35 ? 'start' : 'middle';
    h += `<text class="lbl" x="${tx}" y="${tz}" style="font-size:${fs * 1.3}px" text-anchor="${an}">${dx < -.35 ? ARW + ' Main gate' : 'Main gate ' + ARW}</text>`; }
  return `<svg class="plan" viewBox="${x0 - m} ${z0 - m} ${W + 2 * m} ${z1 - z0 + 2 * m}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Floor plan of ${esc(blkTitle(blk))}, floor ${f}, with this side highlighted">${h}</svg>`;
}

/* ---------- opening hours widget ---------- */
function hoursHTML(h, target, inherit) {
  const own = !!h, hh = h || inherit || DEFAULT_HOURS, br = (hh.b || '').split(/[–-]/).map(s => s.trim());
  return `<div class="hw" data-target="${target}">
    ${inherit !== undefined ? `<label class="chk"><input type="checkbox" class="hinh" ${own ? '' : 'checked'}> Same hours as the building <small>(${esc(inherit ? GEO.hoursText(inherit) : 'not set')})</small></label>` : ''}
    <div class="hgrid" ${inherit !== undefined && !own ? 'hidden' : ''}>
      <div class="days" role="group" aria-label="Open on">${DAY_NAMES.map((d, i) => `<label><input type="checkbox" class="hd" value="${i + 1}" ${(hh.days || []).includes(i + 1) ? 'checked' : ''}><span>${d}</span></label>`).join('')}</div>
      <div class="times"><label>Opens<input type="time" class="ho" value="${esc(hh.o || '')}"></label><label>Closes<input type="time" class="hc" value="${esc(hh.c || '')}"></label>
      <label>Lunch from<input type="time" class="hb1" value="${esc(br[0] || '')}"></label><label>until<input type="time" class="hb2" value="${esc(br[1] || '')}"></label></div>
    </div></div>`;
}
function readHours(hw) {
  const inh = hw.querySelector('.hinh');
  if (inh && inh.checked) return null;
  const v = c => (hw.querySelector(c) || {}).value || '', b1 = v('.hb1'), b2 = v('.hb2');
  return { days: [...hw.querySelectorAll('.hd:checked')].map(x => +x.value), o: v('.ho'), c: v('.hc'), b: b1 && b2 ? b1 + '–' + b2 : '' };
}

/* ---------- question cards ---------- */
const ICON = { stairs: '<svg viewBox="0 0 24 24"><path d="M3 20h5v-5h5v-5h5V5h3"/></svg>', wing: '<svg viewBox="0 0 24 24"><path d="M4 12h16M14 6l6 6-6 6"/></svg>' };
const typeOpts = v => Object.entries(TYPES).map(([k, l]) => `<option value="${k}"${k === v ? ' selected' : ''}>${esc(l)}</option>`).join('');
const sizeOpts = v => Object.entries(SIZE_NAMES).map(([k, l]) => `<option value="${k}"${k === v ? ' selected' : ''}>${esc(l)}</option>`).join('');
function rowHTML(blk, r, si, ri, n) {
  const key = si + ':' + ri, open = openDet.has(key), hrs = hasHours(r.t), inh = D.hours[blk.b];
  const extra = [r.m ? r.m + ' m' : '', r.al ? 'search words' : '', r.nt ? 'note' : ''].filter(Boolean).join(' · ');
  return `<div class="row${open ? ' open' : ''}" data-s="${si}" data-r="${ri}">
    <span class="i">${ri + 1}</span>
    <input class="num" value="${esc(r.num)}" placeholder="No." aria-label="Room number" autocomplete="off">
    <input class="nm" value="${esc(r.n)}" placeholder="Name, e.g. Lecture room" aria-label="Room name" autocomplete="off">
    <select class="t" aria-label="Kind of room">${typeOpts(r.t)}</select>
    <select class="s" aria-label="Size" ${r.m ? 'disabled title="Exact length is set"' : ''}>${sizeOpts(r.s || 'S')}</select>
    <span class="tools"><button type="button" data-a="up" aria-label="Move up" title="Move up" ${ri === 0 ? 'disabled' : ''}>↑</button><button type="button" data-a="down" aria-label="Move down" title="Move down" ${ri === n - 1 ? 'disabled' : ''}>↓</button><button type="button" data-a="dup" aria-label="Duplicate" title="Duplicate">⧉</button><button type="button" data-a="more" aria-label="More details" title="Search words, exact size, note${hrs ? ', hours' : ''}" aria-expanded="${open}">…</button><button type="button" data-a="del" aria-label="Remove room" title="Remove">✕</button></span>
    ${hrs || extra ? `<div class="sub">${hrs ? `<span class="hsum">${esc(r.h ? GEO.hoursText(r.h) : (inh ? GEO.hoursText(inh) + ' (building)' : 'No hours'))}</span>` : ''}${extra ? `<span class="xtra">${esc(extra)}</span>` : ''}</div>` : ''}
    <div class="det" ${open ? '' : 'hidden'}>
      <label>Other names people search for<input class="aln" value="${esc(r.al)}" placeholder="Uzbek or Russian names, e.g. dekanat, kutubxona"></label>
      <div class="det2"><label>Exact length along the corridor (m)<input class="mt" type="number" min="1" max="80" step="0.1" inputmode="decimal" value="${esc(r.m || '')}" placeholder="From the official plan"></label>
      <label>Note for visitors<input class="nt" value="${esc(r.nt)}" placeholder="e.g. Bring your passport; ring the bell"></label></div>
      ${hrs ? `<div class="hlab">Opening hours</div>${hoursHTML(r.h, 'room', inh || null)}` : ''}
    </div>
  </div>`;
}
function toolPanel(q) {
  if (panel.k === 'paste') {
    const { segs } = q.blk.open ? { segs: [{ a0: 0, a1: 1 }] } : GEO.segments(q.blk, q.f, q.side, D);
    const live = segs.map((s, i) => [s, i]).filter(([s]) => s.a1 - s.a0 > .5);
    return `<div class="tpanel"><b>Paste a list of rooms</b><p class="help">One room per line, in order. A number at the start is used as the room number, e.g. <code>214 Lecture room</code> or <code>Dekanat</code>. The kind of room is guessed from the name (toilets, dean's office, lab, library, canteen…). You can paste straight from Excel or Word.</p>
      <textarea id="pasteTxt" rows="7" placeholder="201 Dekanat&#10;202 Kafedra&#10;Hojatxona&#10;203 Ma'ruza xonasi"></textarea>
      <div class="copybar">${live.length > 1 ? `<label class="sel">Add to <select id="pasteSeg">${live.map(([, i], k) => `<option value="${i}">stretch ${k + 1}</option>`).join('')}</select></label>` : `<input type="hidden" id="pasteSeg" value="${live[0] ? live[0][1] : 0}">`}
      <label class="chk"><input type="checkbox" id="pasteRep"> Replace the rooms already there</label>
      <button class="btn pri" type="button" data-a="pasteGo">Add rooms</button><button class="btn ghost" type="button" data-a="panelClose">Cancel</button></div></div>`;
  }
  if (panel.k === 'number') {
    return `<div class="tpanel"><b>Number the rooms on this side</b><p class="help">Numbers go up in the order of the list, through every stretch.</p>
      <div class="copybar"><label class="sel">First number <input id="numStart" value="${esc(guessFirst(q))}" size="8"></label>
      <label class="sel">Count by <select id="numStep"><option value="1">1 (201, 202, 203)</option><option value="2">2 (201, 203, 205)</option></select></label>
      <label class="chk"><input type="checkbox" id="numSkip" checked> Skip toilets, entrance halls and storage</label>
      <button class="btn pri" type="button" data-a="numGo">Number them</button><button class="btn ghost" type="button" data-a="panelClose">Cancel</button></div></div>`;
  }
  return '';
}
function renderSide(q) {
  const { blk, f, side } = q, lists = listsOf(blk, f, side), { segs, anchors } = blk.open ? { segs: [{ a0: blk.a0, a1: blk.a1 }], anchors: [] } : GEO.segments(blk, f, side, D);
  const sideTxt = blk.open ? 'the rooms of the building' : `the rooms on the <em>${esc(sideShort(blk, side))}</em>`;
  const liveN = segs.filter(s => s.a1 - s.a0 > .5).length;
  let h = `<div class="qnum">Question ${qi + 1} of ${Q.length} · ${esc(blkTitle(blk))}</div>
    <h2>Floor ${f}: list ${sideTxt}</h2>
    <p class="help">Go along the ${esc(blk.sides[side])}, starting from ${esc(blk.start)}. Add every room in order, including toilets, offices and storage.${blk.open ? '' : ' Staircases' + (blk.id === 'eS' ? ' and the places where the wings join' : '') + ' stay where they are; they are shown in grey between the lists.'} Pick a rough size, or open … to type the exact length from the official plan.</p>
    <div id="planBox">${plan(blk, f, side)}</div>
    <div class="copybar tools2"><button class="btn" type="button" data-a="paste" aria-expanded="${panel.k === 'paste'}">Paste a list</button><button class="btn" type="button" data-a="number" aria-expanded="${panel.k === 'number'}">Number the rooms</button>${[...Array(D.blocks[blk.id].floors).keys()].map(i => i + 1).filter(g => g !== f && roomCount(blk, g, side)).map(g => `<button class="btn ghost" type="button" data-a="copy" data-f="${g}" title="Room numbers are moved to floor ${f}">Copy floor ${g}</button>`).join('')}<button class="btn ghost danger" type="button" data-a="clear">Clear this side</button></div>
    ${toolPanel(q)}`;
  let k = 0;
  segs.forEach((sg, si) => {
    const list = lists[si] || (lists[si] = []);
    if (sg.a1 - sg.a0 > .5) {
      k++;
      const prevA = anchors[si - 1], nextA = anchors[si];
      const between = liveN > 1 ? `<small>${prevA ? 'after the ' + esc(prevA.name.replace(' joins here', '').toLowerCase()) : 'from the start'} → ${nextA ? 'up to the ' + esc(nextA.name.replace(' joins here', '').toLowerCase()) : 'to the end'}</small>` : '';
      h += `<div class="seg" data-s="${si}"><h3><span>${liveN > 1 ? 'Stretch ' + k : 'Rooms'}</span>${between}</h3>
        <div class="rows">${list.length ? list.map((r, ri) => rowHTML(blk, r, si, ri, list.length)).join('') : '<div class="empty">No rooms here yet. An empty stretch is shown as open corridor space.</div>'}</div>
        <div class="addrow"><button class="btn" type="button" data-a="add" data-s="${si}">+ Add room</button><button class="btn ghost" type="button" data-a="addwc" data-s="${si}">+ Toilets</button>${f === 1 && !blk.open && !blk.wing ? `<button class="btn ghost" type="button" data-a="addent" data-s="${si}">+ Entrance hall</button>` : ''}</div></div>`;
    }
    const x = anchors[si];
    if (x) h += `<div class="anchor">${ICON[x.k]}${esc(x.name)}${x.k === 'stairs' ? ' (fixed)' : ''}</div>`;
  });
  h += `<p class="help tip">Tips: press Enter in a name to add the next room. Ctrl+Z undoes, Ctrl+Y redoes.</p>` + navHTML();
  card.innerHTML = h;
}
function navHTML() { return `<div class="nav2"><button class="btn" type="button" data-a="back" ${qi === 0 ? 'disabled' : ''}>← Back</button><button class="btn pri" type="button" data-a="next">${qi === Q.length - 2 ? 'Review' : 'Next'} →</button></div>`; }
function renderFloors() {
  let h = `<div class="qnum">Question 1 of ${Q.length}</div><h2>How many floors does each building have?</h2>
    <p class="help">Count the floors above ground, including the ground floor. When you add a floor, it starts as a copy of the floor below, with the room numbers moved up (E-214 becomes E-314).</p><div class="floors">`;
  for (const blk of EDIT) {
    const n = D.blocks[blk.id].floors, max = blk.wing ? D.blocks.eS.floors : 12;
    h += `<div class="fl"><div><b>${esc(blkTitle(blk))}</b><small>${blk.wing ? 'joins the main block' : esc(BLD[blk.b].uz)}</small></div><div class="step"><button type="button" data-a="dec" data-b="${blk.id}" aria-label="One floor fewer" ${n <= 1 ? 'disabled' : ''}>−</button><output>${n}</output><button type="button" data-a="inc" data-b="${blk.id}" aria-label="One more floor" ${n >= max ? 'disabled' : ''}>+</button></div></div>`;
  }
  card.innerHTML = h + `</div><p class="help">The dormitory has no questions: it is shown from the outside only.</p>` + navHTML();
}
function renderHours() {
  let h = `<div class="qnum">Question 2 of ${Q.length}</div><h2>When is each building open?</h2>
    <p class="help">These hours apply to every office, library, canteen and service room in the building, unless you give a room its own hours later (open … next to the room). Visitors see “Open now” or “Closed · opens Mon at 08:30” when they pick a room, in Tashkent time.</p>`;
  for (const b of HB) h += `<div class="hcard"><div class="hhead"><b>${esc(BLD[b].name)}</b><small>${esc(BLD[b].uz)}</small></div>${hoursHTML(D.hours[b], 'b:' + b)}</div>`;
  h += `<div class="copybar"><button class="btn ghost" type="button" data-a="hoursAll">Use the first building's hours for all</button></div>` + navHTML();
  card.innerHTML = h;
}

/* ---------- review, export, publish ---------- */
function issues() {
  const out = [], nums = {};
  for (const x of allRooms()) { if (!x.r.n) continue; const k = (x.r.num || '').trim().toLowerCase(); if (k) (nums[k] = nums[k] || []).push(x); }
  const qOf = x => Q.findIndex(q => q.key === `${x.blk.id}:${x.f}:${x.side}`);
  for (const k in nums) if (nums[k].length > 1) out.push({ t: `Room number “${k.toUpperCase()}” is used ${nums[k].length} times.`, q: qOf(nums[k][1]), at: nums[k][1] });
  for (const id of ['ib', 'ir', 'bx']) { const blk = EDIT.find(b => b.id === id); const has = ['lo', 'hi'].some(s => listsOf(blk, 1, s).some(l => l.some(r => r.t === 'entrance')));
    if (!has) out.push({ t: `The ${BLD[blk.b].short} building has no entrance hall on floor 1, so routes can't enter it from outside.`, q: Q.findIndex(q => q.key === `${id}:1:lo`) }); }
  for (const b of HB) { const h = D.hours[b]; if (!h || !h.days.length || !h.o || !h.c) out.push({ t: `${BLD[b].name} has no opening hours, so its offices show no hours.`, q: 1 }); }
  const unnum = [...allRooms()].filter(x => x.r.n && !x.r.num && !['wc', 'entrance', 'service'].includes(x.r.t));
  if (unnum.length) out.push({ t: `${unnum.length} rooms have no number yet. They still work, but people can't search for them by number.`, q: qOf(unnum[0]), at: unnum[0] });
  const noname = [...allRooms()].filter(x => !x.r.n && (x.r.num || x.r.al));
  if (noname.length) out.push({ t: `${noname.length} rooms have a number but no name, so they are left out of the map.`, q: qOf(noname[0]), at: noname[0] });
  return out;
}
const rkey = x => (x.r.num || '').trim().toLowerCase() || `${x.blk.id}:${x.f}:${x.side}:${x.r.n}`;
function changes() {
  if (!PUB) return null;
  const a = new Map(), b = new Map();
  for (const x of allRooms(PUB)) if (x.r.n) a.set(rkey(x), x);
  for (const x of allRooms()) if (x.r.n) b.set(rkey(x), x);
  const added = [], removed = [], changed = [];
  for (const [k, x] of b) { const y = a.get(k); if (!y) added.push(x); else if (JSON.stringify(x.r) !== JSON.stringify(y.r) || x.f !== y.f || x.blk !== y.blk) changed.push(x); }
  for (const [k, y] of a) if (!b.has(k)) removed.push(y);
  const floors = EDIT.filter(blk => (PUB.blocks[blk.id] || {}).floors !== D.blocks[blk.id].floors).length;
  const hours = JSON.stringify(PUB.hours || {}) !== JSON.stringify(D.hours);
  return { added, removed, changed, floors, hours, any: added.length + removed.length + changed.length + floors + (hours ? 1 : 0) };
}
const names = l => l.slice(0, 4).map(x => (x.r.num ? x.r.num + ' ' : '') + x.r.n).join(', ') + (l.length > 4 ? ` and ${l.length - 4} more` : '');
function renderReview() {
  const per = {}; let total = 0, hrs = 0;
  for (const x of allRooms()) if (x.r.n) { per[x.blk.b] = (per[x.blk.b] || 0) + 1; total++; if (hasHours(x.r.t) && x.r.h) hrs++; }
  const iss = issues(), ch = changes(), tok = store.get(TOKEN_KEY) || '';
  card.innerHTML = `<div class="qnum">Last step</div><h2>Review, export and publish</h2>
    <div class="stats"><div class="stat"><b>${total}</b><span>rooms in total</span></div>${Object.keys(per).map(b => `<div class="stat"><b>${per[b]}</b><span>${esc(BLD[b].short)}</span></div>`).join('')}<div class="stat"><b>${hrs}</b><span>rooms with their own hours</span></div><div class="stat"><b>${[...done].filter(k => k !== 'review').length}/${Q.length - 1}</b><span>questions answered</span></div></div>
    <h3>Things to check</h3>
    <ul class="issues">${iss.length ? iss.map((i, n) => `<li class="w">${esc(i.t)} ${i.q >= 0 ? `<button type="button" data-a="goto" data-i="${n}">Go there</button>` : ''}</li>`).join('') : '<li class="ok">Nothing to fix. Every building has a way in and hours, and no room number is repeated.</li>'}</ul>
    ${ch ? `<h3>Changes since the published version</h3><ul class="issues">${!ch.any ? '<li class="ok">No changes: this is the same as the live site.</li>' : [
      ch.added.length ? `<li>Added ${ch.added.length}: ${esc(names(ch.added))}</li>` : '', ch.changed.length ? `<li>Changed ${ch.changed.length}: ${esc(names(ch.changed))}</li>` : '',
      ch.removed.length ? `<li class="w">Removed ${ch.removed.length}: ${esc(names(ch.removed))}</li>` : '', ch.floors ? `<li>Floor counts changed in ${ch.floors} building parts</li>` : '', ch.hours ? '<li>Building opening hours changed</li>' : ''].join('')}</ul>` : ''}
    ${CFG.repo ? `<h3>Publish to the website</h3>
    <p class="help">Puts your rooms on the live site in about a minute, by saving <code>${esc(CFG.path)}</code> in the GitHub repository <b>${esc(CFG.repo)}</b>. It needs a GitHub access token that can change that repository.</p>
    <details class="how2"><summary>How to make a token (once)</summary><ol class="how"><li>On GitHub, open <b>Settings → Developer settings → Personal access tokens → Fine-grained tokens</b> and choose <b>Generate new token</b>.</li><li>Under <b>Repository access</b>, pick <b>Only select repositories</b> and choose <b>${esc(CFG.repo.split('/')[1] || CFG.repo)}</b>.</li><li>Under <b>Permissions → Contents</b>, choose <b>Read and write</b>. Generate it and paste it below.</li></ol><p class="help">Only tick “Remember” on your own device. The token is sent only to GitHub.</p></details>
    <div class="pub"><input id="tok" type="password" autocomplete="off" placeholder="GitHub token (github_pat_…)" value="${esc(tok)}" aria-label="GitHub access token"><label class="chk"><input type="checkbox" id="tokRem" ${tok ? 'checked' : ''}> Remember on this device</label><button class="btn pri" type="button" data-a="publish">Publish now</button></div>
    <p id="pubMsg" class="help" aria-live="polite"></p>` : ''}
    <h3>Files</h3>
    <div class="copybar"><button class="btn" type="button" data-a="download">Download campus.json</button><button class="btn" type="button" data-a="csv">Download as spreadsheet (.csv)</button><label class="btn ghost">Load a file (.json or .csv)<input type="file" accept=".json,.csv,application/json,text/csv" data-a="import" hidden></label><button class="btn ghost" type="button" data-a="copyjson">Copy JSON</button><button class="btn ghost danger" type="button" data-a="reset">Start again from the live site</button></div>
    <p class="help">The spreadsheet opens in Excel or Google Sheets. Fill it in there (or give it to the institute office), save it as CSV, and load it back here. Without a token, download campus.json and upload it into the <b>data</b> folder of the repository instead.</p>
    <p id="fileMsg" class="help" aria-live="polite"></p>` + navHTML();
  card._issues = iss;
}
function render() {
  const q = Q[qi];
  if (q.k === 'floors') renderFloors(); else if (q.k === 'hours') renderHours(); else if (q.k === 'review') renderReview(); else renderSide(q);
  renderOutline();
}
const refreshPlan = () => { const q = Q[qi]; if (q.k === 'side') { const box = $('#planBox'); if (box) box.innerHTML = plan(q.blk, q.f, q.side); } };
const rerender = () => { const y = window.scrollY; renderSide(Q[qi]); renderOutline(); window.scrollTo(0, y); };

/* ---------- helpers for the tools ---------- */
const GUESS = [
  ['wc', /hojat|tualet|toilet|\bwc\b|sanuzel|туалет|restroom/i, 'S'], ['entrance', /kirish|entrance|foye|vestib|вход|фойе/i, 'S'],
  ['food', /oshxona|bufet|canteen|cafe|kafe|stolov|столов|буфет|dining/i, 'L'], ['library', /kutubxona|library|o.qish zal|reading|библиот|читал/i, 'L'],
  ['lab', /lab|kompyuter|computer|kompyut|лаб|компьют/i, 'M'], ['hall', /\bzal\b|zali|hall|aktov|актов|majlis/i, 'L'],
  ['service', /ombor|storage|sklad|qorovul|security|server|texnik|склад|охран/i, 'S'],
  ['office', /dekan|dean|kafedra|department|rektor|rector|buxgalter|account|bo.lim|kadr|ofis|office|prorektor|metodist|kotib|devonxona|кафедр|декан|ректор|бухгал|отдел|кабинет директ/i, 'S']
];
function guessType(name) { for (const [t, re, s] of GUESS) if (re.test(name)) return { t, s }; return { t: 'class', s: 'S' }; }
function parseLines(txt) {
  return txt.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => {
    let num = '', n = l;
    const cells = l.split('\t').map(s => s.trim()).filter(Boolean);
    if (cells.length > 1 && /\d/.test(cells[0]) && cells[0].length <= 8) { num = cells[0]; n = cells.slice(1).join(' '); }
    else { const m = /^((?:[A-Za-zА-Яа-я]{1,3}-?)?\d{1,4}[A-Za-zА-Яа-я]?)(?:\s*[-–.:)]\s*|\s+)(.+)$/.exec(l); if (m) { num = m[1]; n = m[2]; } else if (/^\d{1,4}[A-Za-z]?$/.test(l)) { num = l; n = 'Lecture room'; } }
    n = n.replace(/^["']|["']$/g, '').trim();
    const g = guessType(n);
    return { num, n, t: g.t, s: g.s, al: '' };
  });
}
function incNum(s, k) { const m = /^(.*?)(\d+)([^\d]*)$/.exec(s); if (!m) return s; const v = String(+m[2] + k).padStart(m[2].length, '0'); return m[1] + v + m[3]; }
function guessFirst(q) {
  const first = listsOf(q.blk, q.f, q.side).flat().find(r => r.num);
  if (first) return first.num;
  let best = null;
  for (const x of allRooms()) if (x.blk === q.blk && x.f === q.f && x.r.num) { const m = /(\d+)[^\d]*$/.exec(x.r.num); if (m && (!best || +m[1] > best.v)) best = { v: +m[1], s: x.r.num }; }
  return best ? incNum(best.s, 1) : (PREF[q.blk.id] || '') + q.f + '01';
}
const newRoom = t => ({ num: '', n: t === 'wc' ? 'Toilets' : t === 'entrance' ? 'Entrance hall' : '', t: t || 'class', s: 'S', al: '' });

/* ---------- editing ---------- */
const rowRoom = row => { const q = Q[qi]; return listsOf(q.blk, q.f, q.side)[+row.dataset.s][+row.dataset.r]; };
card.addEventListener('focusin', e => { if (e.target.matches('input:not([type=checkbox]):not([type=file]):not(#tok)')) pendingSnap = true; });
card.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'tok' || t.id === 'pasteTxt' || t.id === 'numStart' || t.type === 'checkbox') return;
  const hw = t.closest('.hw');
  if (pendingSnap) { snap(); pendingSnap = false; }
  if (hw) return writeHours(hw);
  const row = t.closest('.row'); if (!row) return;
  const r = rowRoom(row);
  if (t.classList.contains('num')) r.num = t.value;
  else if (t.classList.contains('nm')) r.n = t.value;
  else if (t.classList.contains('aln')) r.al = t.value;
  else if (t.classList.contains('nt')) { if (t.value) r.nt = t.value; else delete r.nt; }
  else if (t.classList.contains('mt')) { const v = parseFloat(t.value); if (v > 0) r.m = Math.round(v * 10) / 10; else delete r.m; row.querySelector('.s').disabled = !!r.m; }
  save(); refreshPlan();
});
function writeHours(hw) {
  const val = readHours(hw), tg = hw.dataset.target;
  const grid = hw.querySelector('.hgrid'), inh = hw.querySelector('.hinh'); if (inh) grid.hidden = inh.checked;
  if (tg.startsWith('b:')) D.hours[tg.slice(2)] = val;
  else { const row = hw.closest('.row'), r = rowRoom(row); if (val) r.h = val; else delete r.h;
    const hs = row.querySelector('.hsum'), b = D.hours[Q[qi].blk.b]; if (hs) hs.textContent = r.h ? GEO.hoursText(r.h) : (b ? GEO.hoursText(b) + ' (building)' : 'No hours'); }
  save();
}
card.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.a === 'import') return importFile(t);
  if (t.id === 'tokRem') { if (!t.checked) store.del(TOKEN_KEY); return; }
  const hw = t.closest('.hw');
  if (hw && t.type === 'checkbox') { snap(); return writeHours(hw); }
  if (hw) return;
  const row = t.closest('.row'); if (!row || t.tagName !== 'SELECT') return;
  snap();
  const r = rowRoom(row);
  if (t.classList.contains('t')) { const was = hasHours(r.t); r.t = t.value; if (r.t === 'wc' && !r.n) r.n = 'Toilets'; if (r.t === 'entrance' && !r.n) r.n = 'Entrance hall'; if (!hasHours(r.t)) delete r.h; if (was !== hasHours(r.t)) { save(); return rerender(); } row.querySelector('.nm').value = r.n; }
  if (t.classList.contains('s')) r.s = t.value;
  save(); refreshPlan();
});
card.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !e.target.classList.contains('nm')) return;
  e.preventDefault(); snap();
  const row = e.target.closest('.row'), q = Q[qi], si = +row.dataset.s, ri = +row.dataset.r, list = listsOf(q.blk, q.f, q.side)[si];
  const prev = list[ri], nr = newRoom('class'); if (prev && prev.num) nr.num = incNum(prev.num, 1);
  list.splice(ri + 1, 0, nr); save(); rerender();
  const nx = card.querySelector(`.row[data-s="${si}"][data-r="${ri + 1}"] .nm`); if (nx) nx.focus();
});
let resetArmed = false;
card.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b || b.tagName === 'INPUT') return;
  const a = b.dataset.a, q = Q[qi];
  if (a === 'next') return next();
  if (a === 'back') return goTo(qi - 1);
  if (a === 'goto') { const it = card._issues[+b.dataset.i]; return goTo(it.q, it.at); }
  if (a === 'inc' || a === 'dec') { snap(); D.blocks[b.dataset.b].floors += a === 'inc' ? 1 : -1; normalize(); buildQ(); save(); renderFloors(); renderOutline(); return; }
  if (a === 'hoursAll') { snap(); const h = D.hours[HB[0]]; for (const k of HB) D.hours[k] = clone(h); save(); renderHours(); return; }
  if (a === 'download') return download('campus.json', JSON.stringify(D, null, 1) + '\n', 'application/json', b, 'Download campus.json');
  if (a === 'csv') return download('adti-rooms.csv', '﻿' + toCSV(), 'text/csv', b, 'Download as spreadsheet (.csv)');
  if (a === 'copyjson') { try { await navigator.clipboard.writeText(JSON.stringify(D, null, 1)); b.textContent = 'Copied'; } catch (err) { b.textContent = 'Copy failed'; } setTimeout(() => b.textContent = 'Copy JSON', 2500); return; }
  if (a === 'publish') return publish(b);
  if (a === 'reset') {
    if (!resetArmed) { resetArmed = true; b.textContent = 'Click again to discard your edits'; setTimeout(() => { resetArmed = false; b.textContent = 'Start again from the live site'; }, 4000); return; }
    try { const d = await fetchPublished(); snap(); D = d; PUB = clone(d); store.del(DONE_KEY); done = new Set(); normalize(); buildQ(); save(true); goTo(0); } catch (err) { msg('#fileMsg', 'Could not reach the live site.', true); }
    return;
  }
  if (q.k !== 'side') return;
  const lists = listsOf(q.blk, q.f, q.side);
  if (a === 'paste' || a === 'number') { panel.k = panel.k === a ? null : a; rerender(); const f = card.querySelector('#pasteTxt,#numStart'); if (f) f.focus(); return; }
  if (a === 'panelClose') { panel.k = null; return rerender(); }
  if (a === 'pasteGo') {
    const rooms = parseLines($('#pasteTxt').value); if (!rooms.length) return;
    snap(); const si = +$('#pasteSeg').value;
    if ($('#pasteRep').checked) lists.forEach(l => l.length = 0);
    lists[si].push(...rooms); panel.k = null; save(); return rerender();
  }
  if (a === 'numGo') {
    const step = +$('#numStep').value, skip = $('#numSkip').checked; let n = $('#numStart').value.trim(); if (!/\d/.test(n)) return;
    snap(); for (const l of lists) for (const r of l) { if (!r.n) continue; if (skip && ['wc', 'entrance', 'service'].includes(r.t)) { r.num = ''; continue; } r.num = n; n = incNum(n, step); }
    panel.k = null; save(); return rerender();
  }
  if (a === 'add' || a === 'addwc' || a === 'addent') {
    snap(); const list = lists[+b.dataset.s], nr = newRoom(a === 'addwc' ? 'wc' : a === 'addent' ? 'entrance' : 'class');
    const last = [...list].reverse().find(r => r.num); if (a === 'add' && last) nr.num = incNum(last.num, 1);
    list.push(nr); save(); rerender();
    const rows = card.querySelectorAll(`.row[data-s="${b.dataset.s}"]`), lr = rows[rows.length - 1]; if (lr) lr.querySelector('.nm').focus(); return;
  }
  if (a === 'copy') {
    snap(); const g = +b.dataset.f, src = clone(listsOf(q.blk, g, q.side)).map(l => l.map(r => Object.assign(r, { num: numFloor(r.num, g, q.f) })));
    if (q.blk.open) D.blocks[q.blk.id].levels[q.f].rooms = src[0]; else { D.blocks[q.blk.id].levels[q.f][q.side] = src; normalize(); }
    save(); return rerender();
  }
  if (a === 'clear') { snap(); if (q.blk.open) D.blocks[q.blk.id].levels[q.f].rooms = []; else D.blocks[q.blk.id].levels[q.f][q.side] = lists.map(() => []); save(); return rerender(); }
  const row = b.closest('.row'); if (!row) return;
  const si = +row.dataset.s, list = lists[si], ri = +row.dataset.r, key = si + ':' + ri;
  if (a === 'more') { if (openDet.has(key)) openDet.delete(key); else openDet.add(key); const d = row.querySelector('.det'); d.hidden = !openDet.has(key); row.classList.toggle('open', !d.hidden); b.setAttribute('aria-expanded', !d.hidden); if (!d.hidden) d.querySelector('input').focus(); return; }
  snap(); openDet.clear();
  if (a === 'del') list.splice(ri, 1);
  if (a === 'dup') { const c = clone(list[ri]); if (c.num) c.num = incNum(c.num, 1); list.splice(ri + 1, 0, c); }
  if (a === 'up' && ri > 0) [list[ri - 1], list[ri]] = [list[ri], list[ri - 1]];
  if (a === 'down' && ri < list.length - 1) [list[ri + 1], list[ri]] = [list[ri], list[ri + 1]];
  save(); rerender();
});
function msg(sel, text, bad) { const p = $(sel); if (!p) return; p.textContent = text; p.style.color = bad ? 'var(--bad)' : ''; }
function download(name, text, type, b, label) {
  const u = URL.createObjectURL(new Blob([text], { type })), l = document.createElement('a');
  l.href = u; l.download = name; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000);
  b.textContent = 'Downloading…'; setTimeout(() => b.textContent = label, 2500);
}

/* ---------- spreadsheet (CSV) ---------- */
const COLS = ['part', 'floor', 'side', 'stretch', 'number', 'name', 'kind', 'size', 'metres', 'search_words', 'note', 'days', 'opens', 'closes', 'lunch', 'where'];
function toCSV() {
  const cell = v => { v = v == null ? '' : String(v); return /[",;\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const lines = [COLS.join(',')];
  for (const x of allRooms()) {
    const r = x.r, h = r.h, live = GEO.segments(x.blk, x.f, x.side === 'all' ? 'lo' : x.side, D).segs.slice(0, x.si + 1).filter(s => s.a1 - s.a0 > .5).length;
    lines.push([x.blk.id, x.f, x.side, x.blk.open ? 1 : live, r.num, r.n, r.t, r.s, r.m || '', r.al, r.nt || '', h ? GEO.dayRange(h.days) : '', h ? h.o : '', h ? h.c : '', h ? h.b : '', where(x)].map(cell).join(','));
  }
  return lines.join('\r\n') + '\r\n';
}
function parseCSV(txt) {
  txt = txt.replace(/^﻿/, '');
  const first = txt.split(/\r?\n/)[0], dl = [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < txt.length; i++) {
    const c = txt[i];
    if (q) { if (c === '"') { if (txt[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === dl) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && txt[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.filter(r => r.some(v => v.trim()));
}
function parseDays(s) {
  s = String(s || '').trim(); if (!s) return null;
  const idx = w => { w = w.toLowerCase().slice(0, 2); const en = ['mo', 'tu', 'we', 'th', 'fr', 'sa', 'su'], uz = ['du', 'se', 'ch', 'pa', 'ju', 'sh', 'ya']; let i = en.indexOf(w); if (i < 0) i = uz.indexOf(w); if (i < 0 && /^[1-7]$/.test(w)) i = +w - 1; return i < 0 ? null : i + 1; };
  const out = new Set();
  for (const part of s.split(/[,\s/]+/).filter(Boolean)) {
    const m = part.split(/[–-]/);
    if (m.length === 2) { const a = idx(m[0]), b = idx(m[1]); if (a && b) for (let d = a; d !== b % 7 + 1; d = d % 7 + 1) out.add(d); }
    else { const d = idx(part); if (d) out.add(d); }
  }
  return [...out].sort();
}
function fromCSV(txt) {
  const rows = parseCSV(txt); if (rows.length < 2) throw new Error('empty');
  const hd = rows[0].map(h => h.trim().toLowerCase()), col = n => hd.indexOf(n);
  if (col('part') < 0 || col('name') < 0) throw new Error('columns');
  const groups = new Map(); let n = 0;
  for (const r of rows.slice(1)) {
    const g = k => (col(k) >= 0 ? (r[col(k)] || '') : '').trim();
    const blk = EDIT.find(b => b.id === g('part')); if (!blk || !g('name')) continue;
    const f = Math.max(1, parseInt(g('floor'), 10) || 1), side = blk.open ? 'all' : (g('side') === 'hi' ? 'hi' : 'lo'), st = Math.max(1, parseInt(g('stretch'), 10) || 1);
    const t = TYPES[g('kind')] ? g('kind') : guessType(g('name')).t, s = SIZE_NAMES[g('size').toUpperCase()] ? g('size').toUpperCase() : 'S';
    const room = { num: g('number'), n: g('name'), t, s, al: g('search_words') };
    const m = parseFloat(g('metres').replace(',', '.')); if (m > 0) room.m = m;
    if (g('note')) room.nt = g('note');
    const days = parseDays(g('days')); if (hasHours(t) && days && g('opens') && g('closes')) room.h = { days, o: g('opens').padStart(5, '0'), c: g('closes').padStart(5, '0'), b: g('lunch').replace('-', '–') };
    const key = `${blk.id}|${f}|${side}`; if (!groups.has(key)) groups.set(key, { blk, f, side, st: new Map() });
    const gr = groups.get(key); if (!gr.st.has(st)) gr.st.set(st, []); gr.st.get(st).push(room); n++;
  }
  if (!n) throw new Error('norooms');
  for (const { blk, f } of groups.values()) { const B = D.blocks[blk.id]; if (f > B.floors) B.floors = blk.wing ? Math.min(f, D.blocks.eS.floors) : f; }
  normalize();
  for (const { blk, f, side, st } of groups.values()) {
    if (!D.blocks[blk.id].levels[f]) continue;
    if (blk.open) { D.blocks[blk.id].levels[f].rooms = [...st.values()].flat(); continue; }
    const { segs } = GEO.segments(blk, f, side, D), live = segs.map((s, i) => s.a1 - s.a0 > .5 ? i : -1).filter(i => i >= 0), lists = segs.map(() => []);
    for (const [k, rooms] of st) lists[live[Math.min(live.length - 1, k - 1)]].push(...rooms);
    D.blocks[blk.id].levels[f][side] = lists;
  }
  return { n, sides: groups.size };
}
function importFile(input) {
  const file = input.files[0]; if (!file) return;
  file.text().then(t => {
    try {
      if (/\.csv$/i.test(file.name) || !/^\s*\{/.test(t)) { snap(); const r = fromCSV(t); buildQ(); save(true); render(); msg('#fileMsg', `Loaded ${r.n} rooms on ${r.sides} sides from the spreadsheet. Sides not in the file were kept. Undo with Ctrl+Z.`); }
      else { const d = JSON.parse(t); if (!d.blocks) throw new Error('no blocks'); snap(); D = d; normalize(); buildQ(); save(true); render(); msg('#fileMsg', 'Loaded ' + file.name + '. Undo with Ctrl+Z.'); }
    } catch (err) { msg('#fileMsg', 'That file could not be read. Use a campus.json or a spreadsheet downloaded from this editor (saved as CSV).', true); }
  });
}

/* ---------- publish to GitHub ---------- */
async function publish(b) {
  const token = $('#tok').value.trim();
  if (!token) return msg('#pubMsg', 'Paste your GitHub token first.', true);
  if ($('#tokRem').checked) store.set(TOKEN_KEY, token); else store.del(TOKEN_KEY);
  const total = [...allRooms()].filter(x => x.r.n).length;
  b.disabled = true; msg('#pubMsg', 'Publishing…');
  const api = `https://api.github.com/repos/${CFG.repo}/contents/${CFG.path}`, h = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  const why = async r => { let m = ''; try { m = (await r.json()).message || ''; } catch (e) { } return r.status === 401 ? 'GitHub did not accept the token. Check that it is pasted in full and not expired.' : r.status === 403 || r.status === 404 ? `The token can't change ${CFG.repo}. Give it Contents: Read and write for that repository.` : r.status === 409 ? 'The file changed on GitHub at the same moment. Press Publish again.' : 'GitHub said: ' + (m || r.status); };
  try {
    let sha;
    const g = await fetch(api + '?ref=' + encodeURIComponent(CFG.branch), { headers: h, cache: 'no-store' });
    if (g.ok) sha = (await g.json()).sha; else if (g.status !== 404) throw new Error(await why(g));
    const body = JSON.stringify(D, null, 1) + '\n', bytes = new TextEncoder().encode(body);
    let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    const p = await fetch(api, { method: 'PUT', headers: h, body: JSON.stringify({ message: `Update rooms from the editor (${total} rooms)`, content: btoa(bin), sha, branch: CFG.branch }) });
    if (!p.ok) throw new Error(await why(p));
    const j = await p.json();
    PUB = clone(D);
    const site = SAME ? new URL('./', location.href).href : MAIN + '/';
    $('#pubMsg').innerHTML = `Published. The live site updates in about a minute: <a href="${esc(site)}" target="_blank" rel="noopener">open the site</a>${j.commit && j.commit.html_url ? ` · <a href="${esc(j.commit.html_url)}" target="_blank" rel="noopener">see the change on GitHub</a>` : ''}.`;
    $('#pubMsg').style.color = '';
  } catch (err) { msg('#pubMsg', err.message === 'Failed to fetch' ? 'Could not reach GitHub. Check your connection.' : err.message, true); }
  b.disabled = false;
}

/* ---------- find any room ---------- */
const find = $('#find'), findRes = $('#findres');
find.addEventListener('input', () => {
  const t = find.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!t.length) { findRes.hidden = true; return; }
  const hits = [...allRooms()].filter(x => x.r.n && t.every(k => `${x.r.num} ${x.r.n} ${x.r.al} ${TYPES[x.r.t]}`.toLowerCase().includes(k))).slice(0, 10);
  findRes.innerHTML = hits.length ? hits.map((x, i) => `<button type="button" role="option" data-i="${i}"><b>${esc((x.r.num ? x.r.num + ' · ' : '') + x.r.n)}</b><small>${esc(where(x))}</small></button>`).join('') : '<p>No room matches.</p>';
  findRes._hits = hits; findRes.hidden = false;
});
findRes.addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (!b) return; const x = findRes._hits[+b.dataset.i]; findRes.hidden = true; find.value = ''; goTo(Q.findIndex(q => q.key === `${x.blk.id}:${x.f}:${x.side}`), x); });
find.addEventListener('keydown', e => { if (e.key === 'Enter') { const b = findRes.querySelector('button'); if (b) b.click(); } if (e.key === 'Escape') { findRes.hidden = true; find.blur(); } });
document.addEventListener('click', e => { if (!e.target.closest('.findbox')) findRes.hidden = true; });

/* ---------- preview in the navigator ---------- */
$('#preview').href = SAME ? 'index.html?preview=1' : MAIN + '/?preview=1';
$('#preview').addEventListener('click', e => {
  save(true);
  if (SAME) { store.set('adti-preview', '1'); return; }
  e.preventDefault();
  const w = window.open(MAIN + '/?preview=1', '_blank');
  if (!w) { savedEl.textContent = 'Allow pop-ups for this site to preview'; return; }
  const origin = new URL(MAIN).origin;
  const on = ev => { if (ev.source !== w || ev.origin !== origin || !ev.data || ev.data.type !== 'adti-ready') return; w.postMessage({ type: 'adti-draft', data: D }, origin); removeEventListener('message', on); };
  addEventListener('message', on); setTimeout(() => removeEventListener('message', on), 30000);
});
$('#toReview').addEventListener('click', () => goTo(Q.length - 1));
const liveLink = $('#liveLink'); if (liveLink) liveLink.href = SAME ? 'index.html' : MAIN + '/';

async function fetchPublished() { const r = await fetch(mainUrl('data/campus.json') + '?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); return r.json(); }
(async function start() {
  try { const d = store.get(KEY); if (d) D = JSON.parse(d); } catch (e) { D = null; }
  try { PUB = await fetchPublished(); } catch (e) { PUB = null; }
  /* drafts made for the old campus layout (before version 3) are set aside, not mixed into the new buildings */
  if (D && (D.version || 0) < 3 && PUB) { store.set(KEY + '-old', JSON.stringify(D)); D = null; store.del(DONE_KEY); store.del(POS_KEY); }
  if (!D) { if (!PUB) { card.innerHTML = `<h2>The room data could not load</h2><p class="help">The editor reads the rooms from ${esc(SAME ? 'this site' : MAIN)}. Check your connection and reload.</p>`; return; } D = clone(PUB); }
  try { done = new Set(JSON.parse(store.get(DONE_KEY) || '[]')); } catch (e) { done = new Set(); }
  normalize(); buildQ(); undoBtns();
  qi = Math.min(Q.length - 1, +(store.get(POS_KEY) || 0) || 0);
  savedEl.textContent = store.get(KEY) ? 'Draft saved on this device' : 'Starting from the live site';
  render();
})();
}
}
