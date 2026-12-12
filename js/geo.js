/* ADTI Navigator: campus geometry shared by the navigator (index.html) and the room-details editor (editor.html).
   The rooms themselves live in data/campus.json; this file says where the buildings stand and where the
   staircases and wing joints are, which stay fixed while the room lists change. */
window.ADTI_GEO = (function () {
  'use strict';
  /* Coordinates are metres. x runs along the long main building from its north-west end (x=0) to the
     south-east end near the main gate (x=150); z runs across it (north-east negative, the wings positive). */
  const BLD = {
    eco: { name: 'Faculty of Economics and Management', short: 'Economics', uz: 'Iqtisodiyot va boshqaruv fakulteti', alias: 'iqtisodiyot boshqaruv economics management bosh bino main' },
    ibkt: { name: 'IBKT faculty', short: 'IBKT', uz: 'IBKT fakulteti', alias: 'ibkt kompyuter texnologiyalari computer it fakultet' },
    irc: { name: 'Information Resource Centre', short: 'ARM', uz: 'Axborot resurs markazi', alias: 'arm axborot resurs markazi kutubxona library irc biblioteka' },
    cafe: { name: 'Cafeteria', short: 'Cafeteria', uz: 'Oshxona', alias: 'oshxona stolovaya cafe canteen ovqat food' },
    dorm: { name: 'Student dormitory', short: 'Dormitory', uz: 'Talabalar turar joyi', closed: true, alias: 'yotoqxona dorm dormitory turar joy obshejitie' }
  };
  const WING_X = [0, 42, 78, 114];
  const BLOCKS = [
    { id: 'eS', b: 'eco', label: 'Main block', axis: 'x', a0: 0, a1: 150, c0: 0, c1: 13,
      sides: { lo: 'north-east side (facing IBKT and the yard)', hi: 'south-west side (where the four wings join)' },
      start: 'the north-west end, farthest from the main gate',
      anchors: [
        { side: 'lo', k: 'stairs', a0: 18, a1: 27, name: 'North-west staircase' },
        { side: 'lo', k: 'stairs', a0: 123, a1: 132, name: 'South-east staircase' },
        ...WING_X.map((x, i) => ({ side: 'hi', k: 'wing', w: 'w' + (i + 1), a0: x, a1: x + 12, name: 'Wing ' + (i + 1) + ' joins here' }))
      ] },
    ...WING_X.map((x, i) => ({ id: 'w' + (i + 1), b: 'eco', label: 'Wing ' + (i + 1), wing: i + 1, axis: 'z', a0: 13, a1: 67, c0: x, c1: x + 12,
      sides: { lo: 'side nearer the north-west end of the campus', hi: 'side nearer the main gate' },
      start: 'where the wing meets the main corridor', anchors: [] })),
    { id: 'ib', b: 'ibkt', label: 'IBKT building', axis: 'x', a0: 126, a1: 160, c0: -40, c1: -26,
      sides: { lo: 'back side (away from the main building)', hi: 'front side (facing the main building)' },
      start: 'the end farther from the main gate',
      anchors: [{ side: 'lo', k: 'stairs', a0: 126, a1: 135, name: 'Staircase' }] },
    { id: 'ir', b: 'irc', label: 'ARM building', axis: 'x', a0: 48, a1: 78, c0: -46, c1: -30,
      sides: { lo: 'back side (towards the stadium)', hi: 'front side (facing the main building)' },
      start: 'the end nearer the cafeteria',
      anchors: [{ side: 'lo', k: 'stairs', a0: 48, a1: 57, name: 'Staircase' }] },
    { id: 'cf', b: 'cafe', label: 'Cafeteria', axis: 'x', a0: 6, a1: 32, c0: -52, c1: -36, open: true,
      sides: { all: 'the whole building (one row of rooms)' }, start: 'the end farther from the main gate', anchors: [] },
    { id: 'dm', b: 'dorm', label: 'Dormitory', axis: 'x', a0: 86, a1: 122, c0: -54, c1: -36, closed: true, floors: 5, anchors: [] }
  ];
  const SIZES = { S: 6, M: 9, L: 12, XL: 15 };
  const SIZE_NAMES = { S: 'Small (about 6 m)', M: 'Medium (about 9 m)', L: 'Large (about 12 m)', XL: 'Very large (15 m or more)' };
  const TYPES = {
    class: 'Classroom / lecture room', hall: 'Lecture hall / large hall', lab: 'Lab / computer room', office: 'Office / department',
    library: 'Library / reading room', food: 'Canteen / dining', wc: 'Toilets', service: 'Service / storage', entrance: 'Entrance hall (outside door)'
  };
  /* kinds of room that get opening hours (offices, library, canteen, services) */
  const HOURS_TYPES = ['office', 'library', 'food', 'service'];
  const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const DEFAULT_HOURS = { days: [1, 2, 3, 4, 5, 6], o: '08:30', c: '17:30', b: '' };
  const dayRange = days => {
    const d = [...(days || [])].sort((a, b) => a - b); if (!d.length) return 'Closed';
    const out = []; let i = 0;
    while (i < d.length) { let j = i; while (j + 1 < d.length && d[j + 1] === d[j] + 1) j++; out.push(j - i >= 2 ? DAY_NAMES[d[i] - 1] + '–' + DAY_NAMES[d[j] - 1] : d.slice(i, j + 1).map(x => DAY_NAMES[x - 1]).join(', ')); i = j + 1; }
    return out.join(', ');
  };
  const hoursText = h => !h ? '' : dayRange(h.days) + (h.days && h.days.length ? ' ' + h.o + '–' + h.c + (h.b ? ', lunch ' + h.b : '') : '');
  /* is it open now, in Tashkent time? → {open, text} */
  function hoursStatus(h, now) {
    if (!h || !h.days || !h.days.length || !h.o || !h.c) return null;
    let wd, mins;
    try {
      const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tashkent', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now || new Date());
      const g = t => (p.find(x => x.type === t) || {}).value;
      wd = DAY_NAMES.indexOf(g('weekday')) + 1; mins = +g('hour') * 60 + +g('minute');
    } catch (e) { const d = now || new Date(); wd = (d.getDay() + 6) % 7 + 1; mins = d.getHours() * 60 + d.getMinutes(); }
    const tm = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : null; };
    const o = tm(h.o), c = tm(h.c), br = (h.b || '').split(/[–-]/).map(x => tm(x.trim()));
    if (o == null || c == null) return null;
    const today = h.days.includes(wd);
    if (today && mins >= o && mins < c) {
      if (br[0] != null && br[1] != null && mins >= br[0] && mins < br[1]) return { open: false, text: 'Lunch break · back at ' + h.b.split(/[–-]/)[1].trim() };
      if (br[0] != null && br[1] != null && mins < br[0]) return { open: true, text: 'Open now · lunch at ' + h.b.split(/[–-]/)[0].trim() + ', closes ' + h.c };
      return { open: true, text: 'Open now · closes ' + h.c };
    }
    if (today && mins < o) return { open: false, text: 'Closed · opens today at ' + h.o };
    for (let k = 1; k <= 7; k++) { const d = (wd - 1 + k) % 7 + 1; if (h.days.includes(d)) return { open: false, text: 'Closed · opens ' + (k === 1 ? 'tomorrow' : DAY_NAMES[d - 1]) + ' at ' + h.o }; }
    return { open: false, text: 'Closed' };
  }
  const toXZ = (blk, a, c) => blk.axis === 'x' ? { x: a, z: c } : { x: c, z: a };
  const floorsOf = (blk, data) => blk.closed ? (blk.floors || 1) : ((data.blocks[blk.id] && data.blocks[blk.id].floors) || 1);

  /* the stretches of a side between its fixed staircases and wing joints, for one floor */
  function segments(blk, f, side, data) {
    if (blk.open) return { segs: [{ a0: blk.a0, a1: blk.a1 }], anchors: [] };
    const an = blk.anchors.filter(x => x.side === side && (x.k !== 'wing' || f <= floorsOf(BLOCKS.find(b => b.id === x.w), data)) && (x.k !== 'stairs' || floorsOf(blk, data) > 1))
      .sort((p, q) => p.a0 - q.a0);
    const segs = []; let a = blk.a0;
    for (const x of an) { segs.push({ a0: a, a1: x.a0 }); a = x.a1; }
    segs.push({ a0: a, a1: blk.a1 });
    return { segs, anchors: an };
  }
  /* room lists → positioned slots (rooms are scaled to fill each stretch; staircases and joints stay put) */
  function tokens(blk, f, side, data) {
    const { segs, anchors } = segments(blk, f, side, data);
    const fl = ((data.blocks[blk.id] || {}).levels || {})[f] || {};
    const lists = blk.open ? [fl.rooms || []] : (fl[side] || []);
    const out = [];
    segs.forEach((sg, i) => {
      const len = sg.a1 - sg.a0, rooms = (lists[i] || []).filter(r => r && r.n);
      if (len > .5) {
        if (!rooms.length) out.push({ k: 'open', a0: sg.a0, a1: sg.a1 });
        else {
          const wt = r => (+r.m > 0 ? +r.m : (SIZES[r.s] || 6)), sum = rooms.reduce((s, r) => s + wt(r), 0), k = len / sum;
          let a = sg.a0;
          for (const r of rooms) {
            const l = wt(r) * k;
            out.push({ k: r.t === 'entrance' ? 'lobby' : 'room', t: r.t === 'entrance' ? 'service' : (r.t || 'class'), n: r.n, num: (r.num || '').trim(), al: r.al || '', h: r.h || null, nt: r.nt || '', a0: a, a1: a + l });
            a += l;
          }
        }
      }
      const x = anchors[i];
      if (x) out.push({ k: x.k === 'stairs' ? 'stairs' : 'open', a0: x.a0, a1: x.a1, wing: x.w });
    });
    return out;
  }
  return { BLD, BLOCKS, SIZES, SIZE_NAMES, TYPES, HOURS_TYPES, DAY_NAMES, DEFAULT_HOURS, dayRange, hoursText, hoursStatus, toXZ, floorsOf, segments, tokens };
})();
