/* ADTI Navigator: campus geometry shared by the navigator (index.html) and the room-details editor (editor.html).
   The rooms themselves live in data/campus.json; this file says where the buildings stand and where the
   staircases and wing joints are, which stay fixed while the room lists change. */
window.ADTI_GEO = (function () {
  'use strict';
  /* Coordinates are metres, measured from the satellite view. x runs along the long main corridor of the
     Economics building, from its north-west end (x=0) towards the south-east (the internal road is at x≈110);
     z runs across it: north-east (towards the stadium) is negative, south-west (towards Prospekt Babura) positive.
     Every building on the campus is lined up with these two directions. */
  const BLD = {
    eco: { name: 'Faculty of Economics and Management', short: 'Economics', uz: 'Iqtisodiyot va boshqaruv fakulteti', alias: 'iqtisodiyot boshqaruv economics management bosh bino main' },
    ibkt: { name: 'IBKT faculty', short: 'IBKT', uz: 'IBKT fakulteti', alias: 'ibkt kompyuter texnologiyalari computer it fakultet' },
    irc: { name: 'Information Resource Centre', short: 'ARM', uz: 'Axborot resurs markazi', alias: 'arm axborot resurs markazi kutubxona library irc biblioteka' },
    cafe: { name: 'Cafeteria', short: 'Cafeteria', uz: 'Oshxona', alias: 'oshxona stolovaya cafe canteen ovqat food' },
    acc: { name: 'Accounting building', short: 'Buxgalteriya', uz: 'Buxgalteriya', alias: 'buxgalteriya bugalteriya accounting kassa cashier tolov to\'lov kontrakt stipendiya scholarship' },
    dorm: { name: 'Student dormitory', short: 'Dormitory', uz: 'Talabalar turar joyi', closed: true, alias: 'yotoqxona dorm dormitory turar joy obshejitie ttj' },
    ndorm: { name: 'New dormitory (under construction)', short: 'New dormitory', uz: 'Yangi talabalar turar joyi', closed: true, site: true, alias: 'yangi yotoqxona new dormitory qurilish' }
  };
  const WINGS = [[0, 12], [22, 34], [46, 58], [71, 83]];
  const BLOCKS = [
    { id: 'eS', b: 'eco', label: 'Main block', axis: 'x', a0: 0, a1: 99, c0: 0, c1: 13, single: 'lo',
      sides: { lo: 'north side (towards the stadium; the only side with rooms, the corridor runs along the south side)', hi: 'south side (corridor only, where the four long wings join)' },
      start: 'the north-west end, farthest from the main gate',
      anchors: [
        { side: 'lo', k: 'stairs', a0: 14, a1: 23, name: 'North-west staircase' },
        { side: 'lo', k: 'wing', w: 'n1', at: 'a1', a0: 56, a1: 66, name: 'Courtyard link 1 joins here' },
        { side: 'lo', k: 'stairs', a0: 72, a1: 81, name: 'South-east staircase' },
        { side: 'lo', k: 'wing', w: 'nB', at: 'a1', a0: 88, a1: 99, name: 'Courtyard link 2 joins here' },
        ...WINGS.map(([x0, x1], i) => ({ side: 'hi', k: 'wing', w: 'w' + (i + 1), at: 'a0', a0: x0, a1: x1, name: 'Wing ' + (i + 1) + ' joins here' }))
      ] },
    ...WINGS.map(([x0, x1], i) => ({ id: 'w' + (i + 1), b: 'eco', label: 'Wing ' + (i + 1), wing: i + 1, joins: ['a0'], axis: 'z', a0: 13, a1: 48, c0: x0, c1: x1, single: 'lo',
      sides: { lo: 'west side (on your right as you walk in from the main corridor; the only side with rooms)', hi: 'east side (corridor only)' },
      start: 'where the wing meets the main corridor', anchors: [] })),
    { id: 'n1', b: 'eco', label: 'Courtyard link 1', wing: 5, joins: ['a0', 'a1'], axis: 'z', a0: -20, a1: 0, c0: 56, c1: 66,
      sides: { lo: 'north-west side (outside)', hi: 'south-east side (facing the courtyard)' },
      start: 'the courtyard wing end (away from the main corridor)', anchors: [] },
    { id: 'nA', b: 'eco', label: 'Courtyard wing', wing: 6, joins: [], axis: 'x', a0: 56, a1: 99, c0: -32, c1: -20,
      sides: { lo: 'north-east side (towards the stadium)', hi: 'south-west side (facing the courtyard)' },
      start: 'the north-west end',
      anchors: [
        { side: 'hi', k: 'wing', w: 'n1', at: 'a0', a0: 56, a1: 66, name: 'Courtyard link 1 joins here' },
        { side: 'hi', k: 'wing', w: 'nB', at: 'a0', a0: 88, a1: 99, name: 'Courtyard link 2 joins here' }
      ] },
    { id: 'nB', b: 'eco', label: 'Courtyard link 2', wing: 7, joins: ['a0', 'a1'], axis: 'z', a0: -20, a1: 0, c0: 88, c1: 99,
      sides: { lo: 'north-west side (facing the courtyard)', hi: 'south-east side (towards the road)' },
      start: 'the courtyard wing end (away from the main corridor)', anchors: [] },
    { id: 'ib', b: 'ibkt', label: 'IBKT building', axis: 'x', a0: 107, a1: 198, c0: 87, c1: 99,
      sides: { lo: 'north-east side (facing the dormitory and the car park)', hi: 'south-west side (facing Prospekt Babura)' },
      start: 'the north-west end, next to the main gate',
      anchors: [{ side: 'lo', k: 'stairs', a0: 107, a1: 116, name: 'Staircase by the gate' }, { side: 'lo', k: 'stairs', a0: 180, a1: 189, name: 'South-east staircase' }] },
    { id: 'ir', b: 'irc', label: 'ARM building', axis: 'z', a0: -13, a1: 13, c0: 118, c1: 130,
      sides: { lo: 'west side (facing the road and the main building)', hi: 'east side (facing the garden)' },
      start: 'the north end, nearer the accounting building',
      anchors: [{ side: 'hi', k: 'stairs', a0: -13, a1: -4, name: 'Staircase' }] },
    { id: 'cf', b: 'cafe', label: 'Cafeteria', axis: 'z', a0: -18, a1: 6, c0: 174, c1: 188, open: true,
      sides: { all: 'the whole building (one row of rooms)' }, start: 'the north end', anchors: [] },
    { id: 'bx', b: 'acc', label: 'Accounting building', axis: 'z', a0: -98, a1: -36, c0: 126, c1: 139,
      sides: { lo: 'west side (facing the stadium and the road)', hi: 'east side (away from the campus)' },
      start: 'the far north end, by the stadium',
      anchors: [{ side: 'lo', k: 'stairs', a0: -45, a1: -36, name: 'Staircase by the entrance' }] },
    { id: 'dm', b: 'dorm', label: 'Dormitory 1', axis: 'x', a0: 115, a1: 191, c0: 49, c1: 61, closed: true, floors: 5, anchors: [] },
    { id: 'dm2', b: 'dorm', label: 'Dormitory 2', axis: 'x', a0: 122, a1: 192, c0: 18, c1: 33, closed: true, floors: 3, anchors: [] },
    { id: 'nd', b: 'ndorm', label: 'New dormitory', axis: 'x', a0: 40, a1: 96, c0: 64, c1: 96, closed: true, floors: 10, anchors: [] }
  ];
  /* outdoor paths: [x0, z0, x1, z1]. Doors and places connect to the nearest one. */
  const PATHS = [
    [110, 103, 110, -35],   // the internal road from the main gate past the Economics building, up to the accounting building
    [30, 103, 202, 103],    // pavement along Prospekt Babura
    [110, 74, 196, 74],     // lane between IBKT and the dormitory (car park)
    [110, 56, -4, 56],      // lane between the wings and the new dormitory
    [-4, 56, -4, -35],      // round the north-west end of the Economics building
    [124, -35, -4, -35],    // yard path towards the stadium, behind the Economics building
    [124, -35, 124, -100],  // along the front of the accounting building
    [110, 15.5, 171, 15.5], // garden path between ARM and the dormitory, to the cafeteria
    [171, 15.5, 171, -10]
  ];
  const GATE = { x: 103, z: 103, name: 'Main gate' };
  const PLACES = [
    { id: 'dormitory', name: 'Student dormitory', x: 152, z: 63, alias: 'yotoqxona dorm turar joy obshejitie ttj' },
    { id: 'stadium', name: 'Stadium (Arena Narkhoz)', x: 62, z: -78, alias: 'stadion futbol football sport maydon arena narkhoz', title: 'the stadium' }
  ];
  /* where the campus sits on the earth: the Economics building's map pin (40.7742 N, 72.3379 E) is at x=78, z=5,
     and +x points along compass bearing 136° (south-east). Used to place the GPS dot. */
  const GEOREF = { lat: 40.7742, lng: 72.3379, x: 78, z: 5, bearing: 136 };
  function fromLatLng(lat, lng) {
    const n = (lat - GEOREF.lat) * 111320, e = (lng - GEOREF.lng) * 111320 * Math.cos(GEOREF.lat * Math.PI / 180);
    const b = GEOREF.bearing * Math.PI / 180, bz = b + Math.PI / 2;
    return { x: GEOREF.x + e * Math.sin(b) + n * Math.cos(b), z: GEOREF.z + e * Math.sin(bz) + n * Math.cos(bz) };
  }
  const STADIUM = { x: 62, z: -78, rx: 62, rz: 30, rot: -18 };
  /* the corridor of a block: down the middle, or along one side when rooms are only on the other (single: 'lo') */
  const CW = 3;
  const corr = blk => blk.single === 'lo' ? { c0: blk.c1 - CW, c1: blk.c1, mid: blk.c1 - CW / 2 }
    : blk.single === 'hi' ? { c0: blk.c0, c1: blk.c0 + CW, mid: blk.c0 + CW / 2 }
    : { c0: (blk.c0 + blk.c1) / 2 - CW / 2, c1: (blk.c0 + blk.c1) / 2 + CW / 2, mid: (blk.c0 + blk.c1) / 2 };
  const roomSides = blk => blk.open ? ['all'] : blk.single ? [blk.single] : ['lo', 'hi'];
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
    if (!roomSides(blk).includes(side)) return [];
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
      if (x) out.push({ k: x.k === 'stairs' ? 'stairs' : 'open', a0: x.a0, a1: x.a1, wing: x.w, at: x.at || 'a0' });
    });
    return out;
  }
  return { BLD, BLOCKS, CW, GEOREF, fromLatLng, corr, roomSides, PATHS, GATE, PLACES, STADIUM, SIZES, SIZE_NAMES, TYPES, HOURS_TYPES, DAY_NAMES, DEFAULT_HOURS, dayRange, hoursText, hoursStatus, toXZ, floorsOf, segments, tokens };
})();
