/* ADTI Navigator: the 3D campus (three.js r128).
   Loaded after vendor/three.min.js (and optionally vendor/RoomEnvironment.js).
   window.ADTI_init3D(app) builds the campus from the data in js/app.js and returns the view interface. */
window.ADTI_init3D = function (A) {
  'use strict';
  const { S, R, N, byId, BLD, BLOCKS, SLOTS, DOORS, EX, toXZ, stage, walkBtn, go, markStep, syncFloorButtons, setFocus, esc } = A;
  const $ = s => document.querySelector(s);
  const THREE = window.THREE;
  const IW = 2.7, WT = .14, TH0 = .55, PH0 = .92, GY = -.45;
  const cv = $('#c'), ov = $('#ov');
  const mobile = Math.min(innerWidth, innerHeight) < 700;

  /* ---------- renderer, light, environment ---------- */
  const ren = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance' });
  ren.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2));
  ren.setClearColor(0x000000, 0);
  ren.outputEncoding = THREE.sRGBEncoding;
  ren.toneMapping = THREE.ACESFilmicToneMapping;
  ren.toneMappingExposure = .82;
  ren.shadowMap.enabled = true;
  ren.shadowMap.type = THREE.PCFSoftShadowMap;
  const maxAniso = ren.capabilities.getMaxAnisotropy();
  const lin = h => new THREE.Color(h).convertSRGBToLinear();

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(lin(0xe9f0f8), 420, 1300);
  let hasEnv = false;
  try {
    if (THREE.RoomEnvironment) {
      const pm = new THREE.PMREMGenerator(ren);
      scene.environment = pm.fromScene(new THREE.RoomEnvironment(), .04).texture;
      pm.dispose(); hasEnv = true;
    }
  } catch (e) { hasEnv = false; }
  const cam = new THREE.PerspectiveCamera(32, 1, .5, 4000);
  const hemi = new THREE.HemisphereLight(lin(0xe4eeff), lin(0x8f9a86), hasEnv ? .22 : .8); scene.add(hemi);
  const sun = new THREE.DirectionalLight(lin(0xffecd2), hasEnv ? 1.55 : 1.3);
  sun.target.position.set(80, 0, -20); sun.position.set(80 - 70, 190, -20 + 130);
  sun.castShadow = true;
  const sc = sun.shadow.camera; sc.left = -175; sc.right = 175; sc.top = 165; sc.bottom = -165; sc.near = 20; sc.far = 520;
  const sm = mobile ? 2048 : 4096; sun.shadow.mapSize.set(sm, sm);
  sun.shadow.bias = -.0005; sun.shadow.normalBias = .04;
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight(0xdfe8ff, 0.25); fill.position.set(200, 80, -200); scene.add(fill);

  /* ---------- procedural textures ---------- */
  const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const rnd = rng(7);
  const hsl = (h, s, l) => `hsl(${h},${s}%,${l}%)`;
  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = maxAniso;
    return t;
  }
  const noise = (x, n, cnt, a, b) => { for (let i = 0; i < cnt; i++) { x.fillStyle = rnd() < .5 ? a : b; x.fillRect(rnd() * n, rnd() * n, 1.5, 1.5); } };
  const TEX = {
    wood: canvasTex(512, 512, (x, n) => {
      const rows = 16, h = n / rows;
      for (let r = 0; r < rows; r++) {
        let px = -rnd() * 200;
        while (px < n) {
          const len = 140 + rnd() * 200;
          x.fillStyle = hsl(28 + rnd() * 8, 36 + rnd() * 12, 57 + rnd() * 10); x.fillRect(px, r * h, len, h);
          x.globalAlpha = .12;
          for (let g = 0; g < 6; g++) { x.fillStyle = rnd() < .5 ? '#5a3d22' : '#fff3e0'; x.fillRect(px, r * h + rnd() * h, len, 1); }
          x.globalAlpha = 1; x.fillStyle = 'rgba(70,45,25,.45)'; x.fillRect(px, r * h, 2, h);
          px += len;
        }
        x.fillStyle = 'rgba(70,45,25,.35)'; x.fillRect(0, r * h, n, 1.5);
      }
    }),
    tile: canvasTex(512, 512, (x, n) => {
      const k = 4, s = n / k;
      for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) { x.fillStyle = hsl(215, 12, 89 + rnd() * 4); x.fillRect(i * s, j * s, s, s); }
      x.fillStyle = '#c9cfd7';
      for (let i = 0; i <= k; i++) { x.fillRect(i * s - 1.5, 0, 3, n); x.fillRect(0, i * s - 1.5, n, 3); }
    }),
    carpet: canvasTex(256, 256, (x, n) => { x.fillStyle = '#7f8da6'; x.fillRect(0, 0, n, n); noise(x, n, 5000, 'rgba(255,255,255,.07)', 'rgba(0,0,0,.07)'); }),
    vinyl: canvasTex(256, 256, (x, n) => { x.fillStyle = '#e6eaee'; x.fillRect(0, 0, n, n); noise(x, n, 2500, 'rgba(120,130,145,.12)', 'rgba(255,255,255,.5)'); }),
    paving: canvasTex(512, 512, (x, n) => {
      x.fillStyle = '#9ea7b1'; x.fillRect(0, 0, n, n);
      const pw = 64, ph = 32;
      for (let r = 0; r < n / ph; r++) { const off = (r % 2) * pw / 2; for (let c = -1; c < n / pw + 1; c++) { x.fillStyle = hsl(214, 9, 72 + rnd() * 9); x.fillRect(c * pw + off + 1, r * ph + 1, pw - 2, ph - 2); } }
    }),
    yard: canvasTex(256, 256, (x, n) => { x.fillStyle = '#8f969e'; x.fillRect(0, 0, n, n); noise(x, n, 6000, 'rgba(255,255,255,.08)', 'rgba(0,0,0,.1)'); }),
    grass: canvasTex(256, 256, (x, n) => {
      x.fillStyle = '#6fa64a'; x.fillRect(0, 0, n, n);
      for (let i = 0; i < 9000; i++) { x.fillStyle = hsl(85 + rnd() * 25, 40 + rnd() * 25, 30 + rnd() * 25); x.fillRect(rnd() * n, rnd() * n, 1, 2 + rnd() * 3); }
    }),
    asphalt: canvasTex(256, 256, (x, n) => { x.fillStyle = '#5c6168'; x.fillRect(0, 0, n, n); noise(x, n, 7000, 'rgba(255,255,255,.08)', 'rgba(0,0,0,.12)'); }),
    dirt: canvasTex(256, 256, (x, n) => { x.fillStyle = '#9b8063'; x.fillRect(0, 0, n, n); noise(x, n, 8000, 'rgba(255,240,220,.1)', 'rgba(60,40,20,.15)'); }),
    roof: canvasTex(256, 256, (x, n) => {
      x.fillStyle = '#b1543d'; x.fillRect(0, 0, n, n);
      for (let r = 0; r < 16; r++) {
        const off = (r % 2) * 8;
        for (let c = -1; c < 17; c++) { x.fillStyle = hsl(10 + rnd() * 8, 45 + rnd() * 15, 40 + rnd() * 10); x.fillRect(c * 16 + off + 1, r * 16 + 1, 14, 13); }
        x.fillStyle = 'rgba(40,15,10,.35)'; x.fillRect(0, r * 16 + 14, n, 2);
      }
    }),
    pitch: canvasTex(512, 512, (x, n) => {
      for (let i = 0; i < 10; i++) { x.fillStyle = i % 2 ? '#3f8f3a' : '#4a9c43'; x.fillRect(i * n / 10, 0, n / 10, n); }
      x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 5;
      x.strokeRect(20, 20, n - 40, n - 40); x.beginPath(); x.moveTo(n / 2, 20); x.lineTo(n / 2, n - 20); x.stroke();
      x.beginPath(); x.arc(n / 2, n / 2, 60, 0, Math.PI * 2); x.stroke();
      x.strokeRect(20, n / 2 - 100, 70, 200); x.strokeRect(n - 90, n / 2 - 100, 70, 200);
    }),
    court: canvasTex(256, 512, (x, w, h) => {
      x.fillStyle = '#3f7f74'; x.fillRect(0, 0, w, h); x.fillStyle = '#b5583f'; x.fillRect(16, 16, w - 32, h - 32);
      x.strokeStyle = '#fff'; x.lineWidth = 4; x.strokeRect(16, 16, w - 32, h - 32);
      x.beginPath(); x.moveTo(16, h / 2); x.lineTo(w - 16, h / 2); x.stroke(); x.beginPath(); x.arc(w / 2, h / 2, 40, 0, Math.PI * 2); x.stroke();
      x.beginPath(); x.arc(w / 2, 16, 90, 0, Math.PI); x.stroke(); x.beginPath(); x.arc(w / 2, h - 16, 90, Math.PI, 0); x.stroke();
    })
  };
  TEX.pitch.wrapS = TEX.pitch.wrapT = TEX.court.wrapS = TEX.court.wrapT = THREE.ClampToEdgeWrapping;

  /* ---------- materials ---------- */
  function std(hex, o) {
    o = o || {};
    const m = new THREE.MeshStandardMaterial({
      roughness: o.r != null ? o.r : .85, metalness: o.m || 0,
      transparent: !!o.t, opacity: o.t || 1, depthWrite: !o.t,
      envMapIntensity: (o.e != null ? o.e : .7) * (hasEnv ? .55 : 1), map: o.map || null
    });
    m.color.copy(lin(hex));
    if (o.em) { m.emissive.copy(lin(o.em)); m.emissiveIntensity = o.ei != null ? o.ei : 1; }
    return m;
  }
  const MAT = {
    wall: std(0xeceef1, { r: .92, e: .5 }), white: std(0xffffff, { r: .6, e: .6 }), slab: std(0xf1f3f5, { r: .8, e: .5 }), plinth: std(0xc9ccd1, { r: .9 }),
    facade: std(0xe9dcc9, { r: .9, e: .5 }), cornice: std(0xf6f1e8, { r: .7 }), roof: std(0xffffff, { r: .8, map: TEX.roof }), skylight: std(0x2a3442, { r: .15, m: .4, e: 1.2 }),
    frame: std(0x8e99a8, { r: .35, m: .6, e: 1 }), glass: std(0x9fc4ea, { r: .04, m: .1, t: .16, e: .7 }), pane: std(0x5f7f9f, { r: .05, m: .3, t: .72, e: 1 }),
    paneDark: std(0x4f6680, { r: .1, m: .3, e: 1 }),
    stair: std(0xe3e7ec, { r: .7 }), rail: std(0xbcd6ef, { r: .05, t: .22, e: .7 }), steel: std(0xb9c1cb, { r: .3, m: .8, e: 1 }),
    wood: std(0xc69a6a, { r: .55 }), woodDark: std(0x7b5638, { r: .6 }), top: std(0xf2f3f5, { r: .45 }),
    fabric: std(0x23314f, { r: .95 }), fabric2: std(0x5d6b85, { r: .95 }), dark: std(0x1c222b, { r: .35, m: .2 }),
    screen: std(0x1f3554, { r: .2, em: 0x2c5aa0, ei: .35 }), whiteboard: std(0xfbfbfb, { r: .3 }), cab: std(0xe3e7ec, { r: .6 }),
    pot: std(0xd8c6a8, { r: .8 }), leaf: std(0xffffff, { r: .8 }), book: std(0xffffff, { r: .8 }), door: std(0xd6b083, { r: .5 }),
    mirror: std(0xdfe8f2, { r: .02, m: .9, e: 1.5 }), part: std(0xdfe4ea, { r: .5 }), rug: std(0x9aa7bd, { r: 1 }),
    hedge: std(0x467f36, { r: 1 }), trunk: std(0x6b4e35, { r: .95 }), crown: std(0xffffff, { r: .9 }), curb: std(0xd3d8de, { r: .9 }),
    lamp: std(0x3a414d, { r: .4, m: .6 }), lampHead: std(0xe9edf2, { r: .3, em: 0xfff2cc, ei: .25 }), line: std(0xf4f4f4, { r: .7 }),
    car: std(0xffffff, { r: .35, m: .5, e: 1 }), carGlass: std(0x1e2733, { r: .1, m: .5, e: 1 }),
    track: std(0xb5563f, { r: .9 }), field: std(0x5e9c48, { r: 1 }), pitch: std(0xffffff, { r: .95, map: TEX.pitch }), court: std(0xffffff, { r: .9, map: TEX.court }),
    stand: std(0xb9bec6, { r: .8 }), seat: std(0x2b4a8a, { r: .7 }), crane: std(0xf2b630, { r: .6, m: .3 }), concrete: std(0xb8b5ae, { r: .95 }),
    siteFence: std(0x2f6d4f, { r: .8 }), pillar: std(0xd9cbb5, { r: .85 }),
    floorWood: std(0xffffff, { r: .6, map: TEX.wood, e: .5 }), floorTile: std(0xffffff, { r: .35, map: TEX.tile, e: .6 }),
    floorCarpet: std(0xffffff, { r: 1, map: TEX.carpet }), floorVinyl: std(0xffffff, { r: .5, map: TEX.vinyl }),
    paving: std(0xffffff, { r: .95, map: TEX.paving }), yard: std(0xffffff, { r: .95, map: TEX.yard }), grass: std(0xffffff, { r: 1, map: TEX.grass }),
    asphalt: std(0xffffff, { r: .95, map: TEX.asphalt }), dirt: std(0xffffff, { r: 1, map: TEX.dirt }), ground: std(0xb9c3cc, { r: 1 })
  };
  const NOCAST = new Set(['glass', 'pane', 'rail', 'rug', 'line', 'curb', 'mirror']);

  /* ---------- geometry helpers ---------- */
  const crownGeo = new THREE.IcosahedronGeometry(.5, 2);
  {
    const p = crownGeo.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const k = 1 + (Math.sin(v.x * 9.1 + v.y * 4.7) * .5 + Math.sin(v.z * 7.3 - v.y * 3.1) * .5) * .14;
      v.multiplyScalar(k); p.setXYZ(i, v.x, v.y, v.z);
    }
    crownGeo.computeVertexNormals();
  }
  const GEO = { box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(.5, .5, 1, 18), crown: crownGeo, leafG: new THREE.IcosahedronGeometry(.5, 1) };
  function batch() {
    const L = {};
    return {
      add(g, mat, x, y, z, sx, sy, sz, col, ry, rx, rz) { const k = g + '|' + mat; (L[k] || (L[k] = [])).push([x, y, z, sx, sy, sz, col, ry || 0, rx || 0, rz || 0]); },
      box(mat, x0, x1, y0, y1, z0, z1, col) { if (x1 - x0 < .001 || y1 - y0 < .001 || z1 - z0 < .001) return; this.add('box', mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, col); },
      build(parent) {
        const out = [], mx = new THREE.Matrix4(), qn = new THREE.Quaternion(), eu = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
        for (const k in L) {
          const [g, mat] = k.split('|'), arr = L[k];
          const im = new THREE.InstancedMesh(GEO[g], MAT[mat], arr.length);
          arr.forEach((a, i) => {
            p.set(a[0], a[1], a[2]); s.set(a[3], a[4], a[5]); qn.setFromEuler(eu.set(a[8], a[7], a[9]));
            mx.compose(p, qn, s); im.setMatrixAt(i, mx);
            if (a[6] != null) im.setColorAt(i, c.setHex(a[6]).convertSRGBToLinear());
          });
          im.castShadow = !NOCAST.has(mat); im.receiveShadow = !MAT[mat].transparent; im.userData.key = mat;
          if (MAT[mat].transparent) im.renderOrder = 2;
          parent.add(im); out.push(im);
        }
        return out;
      }
    };
  }
  function rectGeo(rects, y, scale) {
    const pos = [], uv = [], nor = [], idx = []; let k = 0;
    for (const [x0, x1, z0, z1] of rects) {
      pos.push(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1);
      uv.push(x0 / scale, -z0 / scale, x1 / scale, -z0 / scale, x1 / scale, -z1 / scale, x0 / scale, -z1 / scale);
      nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
      idx.push(k, k + 3, k + 2, k, k + 2, k + 1); k += 4;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    return g;
  }
  const flat = (parent, rects, y, mat, scale) => { if (!rects.length) return null; const m = new THREE.Mesh(rectGeo(rects, y, scale || 3), MAT[mat]); m.receiveShadow = true; parent.add(m); return m; };
  const AC = (blk, a0, a1, c0, c1) => { const p = toXZ(blk, a0, c0), q = toXZ(blk, a1, c1); return [Math.min(p.x, q.x), Math.max(p.x, q.x), Math.min(p.z, q.z), Math.max(p.z, q.z)]; };

  /* ---------- furniture (slot-local: u along the block, v from the outer wall inward) ---------- */
  const BOOKC = [0x2f5bff, 0xc0392b, 0x2fc2a3, 0xf2b134, 0x34495e, 0x8e44ad, 0xe67e22, 0x16a085, 0xd35400, 0x7f8c8d];
  const BACK = { 'v+': [0, .21, .46, .05], 'v-': [0, -.21, .46, .05], 'u+': [.21, 0, .05, .46], 'u-': [-.21, 0, .05, .46] };
  function furnish(s, y0, b) {
    const blk = s.blk, w = s.a1 - s.a0, all = s.side === 'all';
    const D = all ? blk.c1 - blk.c0 : s.depth, out = all ? blk.c0 : s.out, din = s.side === 'hi' ? -1 : 1;
    const P = (u, v) => toXZ(blk, s.a0 + u, out + din * v);
    const SZ = (su, sv) => blk.axis === 'x' ? [su, sv] : [sv, su];
    const bx = (m, u, v, su, sh, sv, yb, col) => { const p = P(u, v), z = SZ(su, sv); b.add('box', m, p.x, y0 + (yb || 0) + sh / 2, p.z, z[0], sh, z[1], col); };
    const cy = (m, u, v, rad, h, yb) => { const p = P(u, v); b.add('cyl', m, p.x, y0 + (yb || 0) + h / 2, p.z, rad * 2, h, rad * 2); };
    const blob = (m, u, v, rad, yb, col) => { const p = P(u, v); b.add('leafG', m, p.x, y0 + yb, p.z, rad * 2, rad * 1.8, rad * 2, col, u * 1.7 + v); };
    const chair = (u, v, back, m) => { m = m || 'fabric'; bx(m, u, v, .46, .07, .46, .42); cy('steel', u, v, .03, .42, 0); cy('steel', u, v, .2, .03, 0); const o = BACK[back]; bx(m, u + o[0], v + o[1], o[2], .45, o[3], .49); };
    const desk = (u, v, su, sv, m) => { bx(m || 'top', u, v, su, .04, sv, .72); bx('steel', u - su / 2 + .04, v, .04, .72, sv - .06, 0); bx('steel', u + su / 2 - .04, v, .04, .72, sv - .06, 0); };
    const monitor = (u, v) => { bx('dark', u, v, .56, .34, .03, .92); bx('screen', u, v + .02, .5, .28, .01, .95); cy('steel', u, v + .06, .02, .18, .76); };
    const plant = (u, v, k) => { k = k || 1; cy('pot', u, v, .22 * k, .4 * k, 0); blob('leaf', u, v, .38 * k, .75 * k, 0x4f9a42); blob('leaf', u + .12 * k, v - .08 * k, .28 * k, 1.05 * k, 0x5eab4c); blob('leaf', u - .1 * k, v + .1 * k, .25 * k, .95 * k, 0x468c3b); };
    const shelf = (u, vc, len) => {
      bx('woodDark', u, vc, .06, 2, len, 0);
      for (const sg of [-1, 1]) bx('woodDark', u, vc + sg * len / 2, .5, 2, .04, 0);
      for (const y of [.02, .5, .98, 1.46, 1.94]) bx('woodDark', u, vc, .5, .03, len, y);
      for (const y of [.05, .53, 1.01, 1.49]) {
        let p = vc - len / 2 + .06;
        while (p < vc + len / 2 - .14) { const t = .05 + rnd() * .05, h = .3 + rnd() * .12, col = BOOKC[Math.floor(rnd() * BOOKC.length)]; for (const sd of [-1, 1]) bx('book', u + sd * .13, p + t / 2, .19, h, t, y, col); p += t + .012; }
      }
    };
    if (s.k === 'lobby') { plant(.6, .7); plant(w - .6, .7); bx('fabric2', .7, D / 2, .7, .45, Math.min(2.4, D - 1.5), 0); return; }
    const r = s.r; if (!r) return;
    const meeting = /Department|Teachers|council|Director/i.test(r.name);
    switch (r.type) {
      case 'class': {
        const bw = Math.min(3.2, w - 1.2);
        bx('frame', w / 2, .12, bw + .1, 1.25, .03, .95); bx('whiteboard', w / 2, .15, bw, 1.15, .03, 1);
        desk(w / 2, 1.05, 1.3, .6, 'wood'); chair(w / 2, .62, 'v-');
        const cols = w >= 8.5 ? [1.55, w / 2, w - 1.55] : [1.55, w - 1.55];
        for (let v = 2; v + .55 < D - .35; v += 1.25) for (const u of cols) { desk(u, v, 1.5, .55); chair(u - .38, v + .46, 'v+'); chair(u + .38, v + .46, 'v+'); }
        break;
      }
      case 'lab':
        for (let v = 1; v + .6 < D - .4; v += 1.9) { desk(w / 2, v, w - 1, .65); for (let u = 1; u < w - .6; u += 1.15) { monitor(u, v - .12); chair(u, v + .58, 'v+'); } }
        break;
      case 'office': {
        const dv = Math.min(1.5, D * .35);
        desk(w / 2 - .4, dv, 1.5, .7, 'wood'); monitor(w / 2 - .4, dv - .15); chair(w / 2 - .4, dv + .65, 'v+');
        bx('cab', w - .55, .3, .9, 1.9, .42, 0); plant(.45, .45, .85);
        if (D > 4.2) {
          if (meeting) { desk(w / 2 + .3, D - 1.3, 2.2, .9, 'wood'); for (const du of [-.6, .6]) { chair(w / 2 + .3 + du, D - 2.05, 'v-'); chair(w / 2 + .3 + du, D - .55, 'v+'); } }
          else { bx('fabric2', w / 2, D - .85, 2, .42, .75, 0); bx('fabric2', w / 2, D - .38, 2, .8, .14, 0); bx('wood', w / 2, D - 1.9, 1, .4, .55, 0); }
        }
        break;
      }
      case 'library': {
        const len = Math.min(3, D * .5);
        for (let u = 1.1; u < w - .5; u += 2.1) shelf(u, .5 + len / 2, len);
        if (D >= 5) for (let u = 2.4; u < w - 1.5; u += 4) { desk(u, D - 1.5, 2.4, 1, 'wood'); for (const du of [-.6, .6]) { chair(u + du, D - 2.3, 'v-'); chair(u + du, D - .7, 'v+'); } }
        break;
      }
      case 'food':
        bx('top', w - .7, D / 2, .7, 1, D - 3, 0);
        for (let u = 2; u < w - 2.2; u += 2.7) for (let v = 2; v < D - 1.6; v += 2.7) {
          cy('top', u, v, .55, .04, .72); cy('steel', u, v, .05, .72, 0);
          chair(u + .85, v, 'u+', 'fabric2'); chair(u - .85, v, 'u-', 'fabric2'); chair(u, v + .85, 'v+', 'fabric2'); chair(u, v - .85, 'v-', 'fabric2');
        }
        break;
      case 'hall':
        bx('wood', w / 2, .9, w - 1, .45, 1.4, 0); bx('whiteboard', w / 2, .1, w * .55, 1.8, .04, .9); bx('woodDark', w / 2 + w * .3, 1, .6, 1.1, .5, .45);
        for (let v = 2.5; v <= D - .5; v += .85) for (let u = .8; u <= w - .8; u += .7) if (Math.abs(u - w / 2) > .5) chair(u, v, 'v+');
        break;
      case 'wc':
        for (let u = .3; u + 1.3 < w; u += 1.3) { bx('part', u, .8, .04, 1.9, 1.6, .1); bx('part', u + .65, 1.6, 1.2, 1.8, .04, .15); }
        bx('top', w / 2, D - .45, w - 1.4, .85, .5, 0); bx('mirror', w / 2, D - .12, w - 1.6, .9, .02, 1.1);
        break;
      case 'service':
        bx('top', w / 2, D / 2, w - 1.4, 1, .6, 0); bx('cab', 1, .3, 1.2, 1.9, .45, 0); bx('cab', w - 1, .3, 1.2, 1.9, .45, 0);
        break;
    }
  }

  /* ---------- buildings ---------- */
  const FLOORMAT = { class: 'floorWood', library: 'floorWood', hall: 'floorWood', office: 'floorCarpet', lab: 'floorVinyl', wc: 'floorTile', food: 'floorTile', service: 'floorTile' };
  const FLOORSCALE = { floorWood: 3, floorTile: 2.4, floorCarpet: 2, floorVinyl: 2 };
  const BG = {}, PICK = [];
  for (const k in BLD) { BG[k] = { fl: {}, roof: new THREE.Group(), floorMeshes: {}, box: new THREE.Box3() }; BG[k].roof.userData.b = k; scene.add(BG[k].roof); }
  const floorGroup = (bid, f) => { const G = BG[bid]; if (!G.fl[f]) { const g = new THREE.Group(); g.userData.b = bid; g.userData.batch = batch(); g.userData.rects = {}; scene.add(g); G.fl[f] = g; } return G.fl[f]; };
  const wingSpans = BLOCKS.filter(b => b.wing).map(b => [b.c0, b.c1]);

  function gapsFor(blk, f, key) {
    const g = [];
    if (blk.id === 'eS' && key === 'c1' && f <= 2) wingSpans.forEach(([s0, s1]) => g.push([s0, s1, 'open']));
    if (f === 1) {
      for (const d of DOORS) if (d.blk === blk && (d.side === 'lo' ? 'c0' : 'c1') === key) g.push([d.a - 1.3, d.a + 1.3, 'door']);
      if (blk.id === 'eS' && key === 'a1') g.push([5.2, 7.8, 'door']);
      if (blk.id === 'cf' && key === 'c1') g.push([12.7, 15.3, 'door']);
      if (blk.id === 'dm' && key === 'c1') g.push([102.7, 105.3, 'door']);
    }
    return g.sort((p, q) => p[0] - q[0]);
  }
  /* one outer wall of one floor, with punched windows and doors */
  function outerWall(blk, f, key, b) {
    const y0 = (f - 1) * EX, yb = f === 1 ? GY : y0, top = y0 + EX, T = .3;
    const alongA = key === 'c0' || key === 'c1';
    const fixed = { c0: blk.c0, c1: blk.c1, a0: blk.a0, a1: blk.a1 }[key], outw = key === 'c0' || key === 'a0' ? -1 : 1;
    const from = alongA ? blk.a0 - T : blk.c0, to = alongA ? blk.a1 + T : blk.c1;
    const piece = (mat, t0, t1, ya, yb2, d0, d1) => {
      const f0 = fixed + outw * d0, f1 = fixed + outw * d1;
      const r = alongA ? AC(blk, t0, t1, Math.min(f0, f1), Math.max(f0, f1)) : AC(blk, Math.min(f0, f1), Math.max(f0, f1), t0, t1);
      b.box(mat, r[0], r[1], ya, yb2, r[2], r[3]);
    };
    const winMat = blk.closed ? 'paneDark' : 'pane';
    const segs = []; let cur = from;
    for (const [g0, g1, kind] of gapsFor(blk, f, key)) {
      if (g0 > cur) segs.push([cur, g0]);
      if (kind === 'door') {
        piece('glass', g0, g1, y0, y0 + 2.4, T * .4, T * .6); piece('frame', g0, g1, y0 + 2.4, y0 + 2.5, 0, T);
        for (const t of [g0, (g0 + g1) / 2, g1]) piece('frame', t - .05, t + .05, y0, y0 + 2.4, T * .3, T * .7);
        piece('facade', g0, g1, y0 + 2.5, top, 0, T);
        piece('cornice', g0 - .6, g1 + .6, y0 + 2.75, y0 + 2.95, 0, 1.6);
        if (f === 1) piece('plinth', g0, g1, GY, y0, 0, 1.4);
      }
      cur = Math.max(cur, g1);
    }
    if (cur < to) segs.push([cur, to]);
    for (const [s0, s1] of segs) {
      const len = s1 - s0;
      piece('facade', s0, s1, yb, y0 + .9, 0, T); piece('facade', s0, s1, y0 + 2.45, top, 0, T);
      if (f === 1) piece('plinth', s0, s1, GY, y0 + .35, -.04, T + .04);
      if (f === blk.floors) piece('cornice', s0, s1, top, top + .35, -.12, T);
      const n = Math.floor((len - .6) / 3);
      if (n < 1) { piece('facade', s0, s1, y0 + .9, y0 + 2.45, 0, T); continue; }
      const o = (len - n * 3) / 2;
      let p = s0;
      for (let k = 0; k < n; k++) {
        const c = s0 + o + 1.5 + 3 * k;
        piece('facade', p, c - .75, y0 + .9, y0 + 2.45, 0, T); p = c + .75;
        piece(winMat, c - .75, c + .75, y0 + .9, y0 + 2.45, T * .45, T * .55);
        piece('cornice', c - .04, c + .04, y0 + .9, y0 + 2.45, T * .35, T * .65);
        piece('cornice', c - .82, c + .82, y0 + .84, y0 + .92, -.06, T * .6);
      }
      piece('facade', p, s1, y0 + .9, y0 + 2.45, 0, T);
    }
  }
  /* hipped roof; the long main building gets the dark skylight strip seen on the satellite view */
  function roof(blk) {
    const o = .6, y = blk.floors * EX + .35, A0 = blk.a0 - o, A1 = blk.a1 + o, C0 = blk.c0 - o, C1 = blk.c1 + o, cm = (C0 + C1) / 2, hw = (C1 - C0) / 2, H = Math.min(hw * .62, 4.2);
    const P3 = (a, c, h) => { const p = toXZ(blk, a, c); return new THREE.Vector3(p.x, y + h, p.z); };
    const p1 = P3(A0, C0, 0), p2 = P3(A1, C0, 0), p3 = P3(A1, C1, 0), p4 = P3(A0, C1, 0), r1 = P3(A0 + hw, cm, H), r2 = P3(A1 - hw, cm, H);
    const pos = [], uv = [];
    const tri = (a, b, c) => {
      const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
      for (const v of (n.y < 0 ? [a, c, b] : [a, b, c])) { pos.push(v.x, v.y, v.z); uv.push(v.x / 2.2, (v.z + v.y) / 2.2); }
    };
    tri(p1, p2, r2); tri(p1, r2, r1); tri(p3, p4, r1); tri(p3, r1, r2); tri(p4, p1, r1); tri(p2, p3, r2);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, MAT.roof); m.castShadow = true; m.receiveShadow = true; m.userData.b = blk.b;
    BG[blk.b].roof.add(m); PICK.push(m);
    if (blk.id === 'eS') {
      const sk = new THREE.Mesh(GEO.box, MAT.skylight), q = toXZ(blk, (A0 + A1) / 2, cm);
      sk.scale.set(A1 - A0 - 2 * hw + 4, .5, 2.4); sk.position.set(q.x, y + H - .05, q.z); sk.castShadow = true; sk.userData.b = 'eco';
      BG.eco.roof.add(sk);
    }
  }

  for (const blk of BLOCKS) {
    const bid = blk.b, G = BG[bid];
    const r0 = AC(blk, blk.a0, blk.a1, blk.c0, blk.c1);
    G.box.union(new THREE.Box3(new THREE.Vector3(r0[0], 0, r0[2]), new THREE.Vector3(r0[1], blk.floors * EX, r0[3])));
    roof(blk);
    for (let f = 1; f <= blk.floors; f++) {
      const g = floorGroup(bid, f), b = g.userData.batch, rects = g.userData.rects, y0 = (f - 1) * EX;
      const sb = f === 1 ? GY : y0 - .3, slabMat = f === 1 ? 'plinth' : 'slab';
      const slabAC = (a0, a1, c0, c1) => { const r = AC(blk, a0, a1, c0, c1); b.box(slabMat, r[0], r[1], sb, y0, r[2], r[3]); };
      const add = (k, r) => (rects[k] || (rects[k] = [])).push(r);
      for (const key of ['c0', 'c1', 'a0', 'a1']) { if (blk.wing && key === 'a0') continue; outerWall(blk, f, key, b); }
      if (blk.closed) { slabAC(blk.a0, blk.a1, blk.c0, blk.c1); continue; }
      if (blk.open) {
        slabAC(blk.a0, blk.a1, blk.c0, blk.c1);
        SLOTS.filter(s => s.blk === blk && s.f === f).forEach((s, i) => {
          add(FLOORMAT[s.r.type], AC(blk, s.a0 + .05, s.a1 - .05, blk.c0 + .05, blk.c1 - .05));
          if (i) { const cm = (blk.c0 + blk.c1) / 2; for (const [c0, c1] of [[blk.c0, cm - .8], [cm + .8, blk.c1]]) { const w = AC(blk, s.a0 - WT / 2, s.a0 + WT / 2, c0, c1); b.box('wall', w[0], w[1], y0, y0 + IW, w[2], w[3]); } }
          furnish(s, y0, b);
        });
        continue;
      }
      const mid = (blk.c0 + blk.c1) / 2, cLo = mid - A.CW / 2, cHi = mid + A.CW / 2;
      slabAC(blk.a0, blk.a1, cLo, cHi); add('floorTile', AC(blk, blk.a0, blk.a1, cLo, cHi));
      const slots = SLOTS.filter(s => s.blk === blk && s.f === f);
      for (const side of ['lo', 'hi']) {
        const list = slots.filter(s => s.side === side);
        list.forEach((s, i) => {
          const wallAC = (a0, a1, c0, c1, ya, yb2, mat) => { const r = AC(blk, a0, a1, Math.min(c0, c1), Math.max(c0, c1)); b.box(mat || 'wall', r[0], r[1], ya, yb2, r[2], r[3]); };
          const isOpen = s.k === 'open' || s.k === 'lobby';
          if (s.k === 'stairs') {
            const D = s.depth, pt = (a, bb) => toXZ(blk, s.a0 + a, s.edge + s.dir * bb);
            const sAC = (a0, a1, b0, b1) => { const p = pt(a0, b0), q = pt(a1, b1); b.box(slabMat, Math.min(p.x, q.x), Math.max(p.x, q.x), sb, y0, Math.min(p.z, q.z), Math.max(p.z, q.z)); };
            if (f === 1) sAC(0, 9, 0, D);
            else {
              sAC(0, 2, 0, D); sAC(7, 9, 0, D); sAC(2, 7, 2.4, D);
              const p = pt(2, 2.4), q = pt(7, 2.45); b.box('rail', Math.min(p.x, q.x), Math.max(p.x, q.x), y0, y0 + 1, Math.min(p.z, q.z), Math.max(p.z, q.z));
            }
            add('floorTile', AC(blk, s.a0, s.a0 + 2, Math.min(s.c0, s.c1), Math.max(s.c0, s.c1)));
            if (f < blk.floors) {
              const n = 14, rise = EX / n, run = 5 / n, ang = Math.atan2(EX, 5), Ls = Math.hypot(EX, 5);
              for (let k = 0; k < n; k++) { const p = pt(2 + (k + .5) * run, 1.15), sz = blk.axis === 'x' ? [run, 1.5] : [1.5, run]; b.add('box', 'stair', p.x, y0 + (k + .5) * rise, p.z, sz[0], rise, sz[1]); }
              const c = pt(4.5, 1.15);
              if (blk.axis === 'x') b.add('box', 'stair', c.x, y0 + EX / 2 - .17, c.z, Ls, .2, 1.5, null, 0, 0, ang);
              else b.add('box', 'stair', c.x, y0 + EX / 2 - .17, c.z, 1.5, .2, Ls, null, 0, -ang, 0);
            }
          } else {
            slabAC(s.a0, s.a1, s.c0, s.c1);
            const pad = isOpen ? 0 : .07;
            add(s.k === 'room' ? FLOORMAT[s.r.type] : 'floorTile', AC(blk, s.a0 + pad, s.a1 - pad, s.c0 + pad, s.c1 - pad));
          }
          const nx = list[i + 1];
          if (nx && !(isOpen && (nx.k === 'open' || nx.k === 'lobby'))) wallAC(s.a1 - WT / 2, s.a1 + WT / 2, s.c0, s.c1, y0, y0 + IW);
          if (!isOpen) {
            const da = s.k === 'stairs' ? s.a0 + 1 : (s.a0 + s.a1) / 2, e = s.edge;
            wallAC(s.a0, da - .8, e - WT / 2, e + WT / 2, y0, y0 + IW); wallAC(da + .8, s.a1, e - WT / 2, e + WT / 2, y0, y0 + IW);
            wallAC(da - .8, da + .8, e - WT / 2, e + WT / 2, y0 + 2.24, y0 + IW);
            wallAC(da - .86, da - .8, e - .09, e + .09, y0, y0 + 2.24, 'white'); wallAC(da + .8, da + .86, e - .09, e + .09, y0, y0 + 2.24, 'white');
            if (s.k === 'room') wallAC(da + .72, da + .78, e + s.dir * .05, e + s.dir * .95, y0, y0 + 2.1, 'door');
          }
          if (s.k === 'room' || s.k === 'lobby') furnish(s, y0, b);
        });
      }
    }
  }
  for (const bid in BG) for (const f in BG[bid].fl) {
    const g = BG[bid].fl[f], meshes = g.userData.batch.build(g);
    meshes.forEach(m => { m.userData.b = bid; if (m.userData.key === 'facade' || m.userData.key === 'slab' || m.userData.key === 'plinth') PICK.push(m); });
    for (const k in g.userData.rects) { const m = flat(g, g.userData.rects[k], (f - 1) * EX + .012, k, FLOORSCALE[k]); m.userData.floor = +f; m.userData.b = bid; PICK.push(m); }
  }
  const roomAt = (bid, f, x, z) => R.find(r => r.b === bid && r.f === f && x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1);

  /* ---------- the campus grounds ---------- */
  const GROUND = new THREE.Group(); scene.add(GROUND);
  {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), MAT.ground); ground.position.set(80, -.5, -20); ground.receiveShadow = true; GROUND.add(ground);
    flat(GROUND, [[-8, 163, -152, 112]], GY - .005, 'yard', 4);
    flat(GROUND, [[0, 168, -16, -12], [73, 77, -12, 0], [141, 145, -26, -16], [102, 106, -36, -16], [58, 62, -30, -16], [12, 16, -36, -16], [80, 84, -76, -16], [154, 158, -12, 8.5], [150, 154, 4.5, 8.5], [163, 166, -18, -10]], GY + .003, 'paving', 3.2);
    const lawns = [[13, 41, 15, 65.5], [55, 77, 15, 65.5], [91, 113, 15, 65.5], [-6, 106, 70, 110], [-6, -1.5, -150, 68], [0, 160, -150, -134], [126, 161, -60, -44], [34, 46, -50, -20], [124, 161, 60, 72]];
    flat(GROUND, lawns, GY + .06, 'grass', 4);
    flat(GROUND, [[128, 160, 16, 56]], GY + .004, 'asphalt', 4);
    flat(GROUND, [[166, 180, -300, 300], [-34, -18, -300, 300]], GY - .02, 'asphalt', 4);
    flat(GROUND, [[163, 166, -300, 300], [-18, -9, -300, 300]], GY + .002, 'paving', 3.2);
    flat(GROUND, [[108, 160, 74, 110]], GY + .008, 'dirt', 5);
    const e = batch();
    for (const [x0, x1, z0, z1] of lawns) { e.box('curb', x0 - .15, x1 + .15, GY, GY + .14, z0 - .15, z0); e.box('curb', x0 - .15, x1 + .15, GY, GY + .14, z1, z1 + .15); e.box('curb', x0 - .15, x0, GY, GY + .14, z0, z1); e.box('curb', x1, x1 + .15, GY, GY + .14, z0, z1); }
    for (let z = -296; z < 300; z += 6) { e.box('line', 172.9, 173.1, GY - .015, GY - .01, z, z + 3); e.box('line', -26.1, -25.9, GY - .015, GY - .01, z, z + 3); }
    for (let k = 0; k < 6; k++) e.box('line', 167 + k * 2.2, 168.2 + k * 2.2, GY - .015, GY - .01, -17, -11);
    e.box('curb', 165.9, 166.1, GY - .02, GY + .12, -300, 300);
    const fenceRun = (x0, z0, x1, z1) => {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 3));
      for (let k = 0; k <= n; k++) { const t = k / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; e.box('lamp', x - .07, x + .07, GY, GY + 2, z - .07, z + .07); }
      for (const y of [GY + .5, GY + 1.8]) e.box('lamp', Math.min(x0, x1) - .03, Math.max(x0, x1) + .03, y, y + .06, Math.min(z0, z1) - .03, Math.max(z0, z1) + .03);
    };
    [[163, -10, 163, 112], [163, 112, -8, 112], [-8, 112, -8, -152], [-8, -152, 163, -152], [163, -152, 163, -18]].forEach(p => fenceRun(...p));
    for (const z of [-18.6, -9.4]) e.box('pillar', 162.4, 163.6, GY, GY + 4.2, z - .6, z + .6);
    e.box('pillar', 162.5, 163.5, 3.2, 3.9, -19, -9);
    const carCols = [0xf3f4f6, 0x1f2937, 0x9aa3ad, 0xb91c1c, 0x1d4ed8, 0xe5e7eb, 0x374151, 0xd1d5db, 0x0f766e];
    let ci = 0;
    for (const zr of [20.5, 30.5, 41.5, 51.5]) for (let x = 130; x < 158.5; x += 2.8) {
      e.box('line', x - 1.42, x - 1.36, GY + .005, GY + .01, zr - 2.4, zr + 2.4);
      if (((x * 7 + zr * 3) | 0) % 5 === 0) continue;
      e.add('box', 'car', x, GY + .55, zr, 1.8, .75, 4.3, carCols[ci++ % carCols.length]); e.add('box', 'carGlass', x, GY + 1.12, zr - .2, 1.6, .5, 2.2);
    }
    for (let x = 6; x < 162; x += 16) { e.add('cyl', 'lamp', x, GY + 2.2, -17.4, .14, 4.4, .14); e.box('lampHead', x - .3, x + .3, GY + 4.3, GY + 4.5, -17.7, -17.1); }
    for (const x of [30, 66, 96, 122]) { e.box('wood', x - 1, x + 1, GY + .42, GY + .48, -11.4, -10.9); e.box('wood', x - 1, x + 1, GY + .48, GY + .9, -10.95, -10.85); }
    for (const [x0, z0, x1, z1] of [[108, 74, 160, 74], [160, 74, 160, 110], [160, 110, 108, 110], [108, 110, 108, 74]]) e.box('siteFence', Math.min(x0, x1) - .05, Math.max(x0, x1) + .05, GY, GY + 2.2, Math.min(z0, z1) - .05, Math.max(z0, z1) + .05);
    e.box('concrete', 118, 150, GY, GY + .6, 84, 100);
    for (let x = 120; x <= 148; x += 6) for (let z = 86; z <= 98; z += 6) e.box('concrete', x - .3, x + .3, GY + .6, GY + 4.6, z - .3, z + .3);
    e.box('crane', 152.4, 153.6, GY, GY + 30, 103.4, 104.6); e.box('crane', 128, 160, GY + 29.5, GY + 30.5, 103.6, 104.4); e.box('concrete', 156, 160, GY + 27.5, GY + 29.5, 103.2, 104.8);
    const greens = [0x4f9d43, 0x5aae4c, 0x468f3c, 0x63b552, 0x3f8a39, 0x6bb85a], tr = rng(21);
    const inStadium = (x, z) => { const dx = x - 82, dz = z + 112, c = Math.cos(.4), s = Math.sin(.4), u = dx * c - dz * s, v = dx * s + dz * c; return u * u / (76 * 76) + v * v / (42 * 42) < 1; };
    const blocked = (x, z) => BLOCKS.some(b => { const r = AC(b, b.a0, b.a1, b.c0, b.c1); return x > r[0] - 2.5 && x < r[1] + 2.5 && z > r[2] - 2.5 && z < r[3] + 2.5; }) ||
      (x > 125 && x < 162 && z > 13 && z < 58) || (x > 106 && z > 72 && z < 112) || (z > -18 && z < -10) || x > 161 || x < -7 || z > 111 || z < -151 || inStadium(x, z);
    const tree = (x, z, s) => {
      if (blocked(x, z)) return;
      const i = Math.abs((x * 13 + z * 7) | 0);
      e.add('cyl', 'trunk', x, GY + 1.1 * s, z, .4 * s, 2.2 * s, .4 * s);
      e.add('crown', 'crown', x, GY + 3.4 * s, z, 3.8 * s, 3.3 * s, 3.8 * s, greens[i % 6], i);
      e.add('crown', 'crown', x + .8 * s, GY + 4.3 * s, z - .5 * s, 2.7 * s, 2.5 * s, 2.7 * s, greens[(i + 2) % 6], i * 2);
      e.add('crown', 'crown', x - .7 * s, GY + 4 * s, z + .6 * s, 2.4 * s, 2.2 * s, 2.4 * s, greens[(i + 4) % 6], i * 3);
    };
    for (const [x0, x1, z0, z1] of [[13, 41, 16, 65], [55, 77, 16, 65], [91, 113, 16, 65]]) for (let x = x0 + 2.5; x < x1 - 1; x += 5.5) for (let z = z0 + 2.5; z < z1 - 1; z += 5.5) if (Math.abs(x - (x0 + x1) / 2) > 2.2) tree(x + (tr() - .5) * 2.4, z + (tr() - .5) * 2.4, .85 + tr() * .45);
    for (let k = 0; k < 70; k++) tree(-4 + tr() * 108, 72 + tr() * 36, .9 + tr() * .5);
    for (let z = -146; z < 108; z += 9) tree(-4.5, z + tr() * 3, .9 + tr() * .4);
    for (let x = 0; x < 158; x += 9) tree(x + tr() * 3, -146, .9 + tr() * .4);
    for (let k = 0; k < 24; k++) tree(126 + tr() * 34, -58 + tr() * 12, .85 + tr() * .4);
    for (let x = 4; x < 160; x += 11) tree(x + tr() * 2, -21.5 + tr() * 1.5, .8 + tr() * .3);
    for (let a = 0; a < Math.PI * 2; a += .22) { const lx = Math.cos(a) * 80, lz = Math.sin(a) * 46; tree(82 + lx * Math.cos(.4) + lz * Math.sin(.4), -112 - lx * Math.sin(.4) + lz * Math.cos(.4), .9 + tr() * .4); }
    e.build(GROUND);
    const st = new THREE.Group(); st.position.set(82, 0, -112); st.rotation.y = 23 * Math.PI / 180; GROUND.add(st);
    const disc = (rx, rz, y, mat) => { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 96).rotateX(-Math.PI / 2), MAT[mat]); m.scale.set(rx, 1, rz); m.position.y = y; m.receiveShadow = true; st.add(m); };
    disc(68, 34, GY + .01, 'track'); disc(61, 27, GY + .02, 'field');
    const plane = (w, d, x, z, mat) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), MAT[mat]); m.position.set(x, GY + .03, z); m.receiveShadow = true; st.add(m); };
    plane(40, 38, -26, 0, 'pitch'); plane(40, 38, 18, 0, 'pitch'); plane(14, 24, 47, 0, 'court');
    const sb2 = batch();
    for (const sz of [-1, 1]) { sb2.box('stand', -45, 45, GY, GY + 1.2, sz * 36 - 2, sz * 36 + 2); sb2.box('seat', -44, 44, GY + 1.2, GY + 1.9, sz * 37 - .9, sz * 37 + .9); sb2.box('stand', -44, 44, GY + 1.9, GY + 2.6, sz * 38.2 - .6, sz * 38.2 + .6); }
    for (const [x, z] of [[-50, -30], [50, -30], [-50, 30], [50, 30]]) { sb2.add('cyl', 'lamp', x, GY + 7, z, .3, 14, .3); sb2.box('lampHead', x - 1, x + 1, GY + 13.6, GY + 14.4, z - .3, z + .3); }
    for (const gx of [-45.5, -6.5, -2.5, 37.5]) for (const gz of [-3.6, 3.6]) sb2.box('white', gx - .06, gx + .06, GY, GY + 2, gz - .06, gz + .06);
    sb2.build(st);
    const c = document.createElement('canvas'); c.width = 2048; c.height = 128;
    const x = c.getContext('2d'); x.fillStyle = '#121a2b'; x.fillRect(0, 0, 2048, 128);
    x.fillStyle = '#d9b56a'; x.font = '700 64px "Source Serif 4", Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('ANDIJON DAVLAT TEXNIKA INSTITUTI', 1024, 68);
    const tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = maxAniso;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(9.6, .6), new THREE.MeshStandardMaterial({ map: tex, roughness: .6 }));
    sign.rotation.y = Math.PI / 2; sign.position.set(163.52, 3.55, -14); GROUND.add(sign);
  }

  /* ---------- markers ---------- */
  const basic = (hex, o) => { const m = new THREE.MeshBasicMaterial(Object.assign({ toneMapped: false }, o || {})); m.color.copy(lin(hex)); return m; };
  const faceRings = [];
  function makePin(color) {
    const g = new THREE.Group(), mt = std(color, { em: color, ei: .3, r: .35 });
    const s = new THREE.Mesh(new THREE.SphereGeometry(.85, 28, 18), mt); s.position.y = 1.75;
    const c = new THREE.Mesh(new THREE.ConeGeometry(.76, 1.7, 28), mt); c.rotation.x = Math.PI; c.position.y = .85;
    const t = new THREE.Mesh(new THREE.TorusGeometry(.36, .12, 10, 28), basic(0xffffff)); t.userData.c = new THREE.Vector3(0, 1.75, 0);
    s.castShadow = c.castShadow = true; g.add(s, c, t); faceRings.push(t); g.scale.setScalar(1.3); return g;
  }
  const destPin = makePin(0x14b8a6), startPin = makePin(0x1e2a44);
  const glowMat = basic(0x2dd4bf, { transparent: true, opacity: .22, depthWrite: false });
  const glow = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), glowMat); glow.renderOrder = 3;
  const edgeM = new THREE.LineBasicMaterial({ toneMapped: false }); edgeM.color.copy(lin(0x0fb5a0));
  glow.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), edgeM));
  const walker = new THREE.Mesh(new THREE.SphereGeometry(.6, 24, 16), basic(0xc9a24a));
  walker.add(new THREE.Mesh(new THREE.SphereGeometry(.76, 24, 16), basic(0xffffff, { side: THREE.BackSide })));
  walker.visible = false; scene.add(walker);

  ov.innerHTML = '<div id="bls"></div><div class="dc" id="dc"></div><div class="sc" id="sc"></div><div id="rcs"></div>';
  const dc = $('#dc'), scd = $('#sc'), rcs = $('#rcs'), bls = $('#bls'); let chips = [];
  const proj = new THREE.Vector3();
  function place(el, p) {
    proj.copy(p).project(cam);
    if (proj.z > 1 || proj.z < -1) { el.style.display = 'none'; return; }
    el.style.display = ''; el.style.left = ((proj.x + 1) / 2 * cv.clientWidth) + 'px'; el.style.top = ((1 - proj.y) / 2 * cv.clientHeight) + 'px';
  }
  const BL = [];
  {
    const lbl = (txt, x, y, z, bid) => { const el = document.createElement('div'); el.className = 'bl'; el.textContent = txt; bls.appendChild(el); BL.push({ el, p: new THREE.Vector3(x, y, z), bid }); };
    lbl('Faculty of Economics and Management', 75, 3 * EX + 5.5, 6.5, 'eco');
    lbl('IBKT faculty', 143, 3 * EX + 5.5, -33, 'ibkt');
    lbl('Student dormitory', 104, 5 * EX + 5.5, -45, 'dorm');
    lbl('Information Resource Centre', 63, 2 * EX + 5.5, -38, 'irc');
    lbl('Cafeteria', 19, EX + 5, -44, 'cafe');
    lbl('Stadium', 82, 6, -112, null);
    lbl('Dormitory (under construction)', 134, 6, 92, null);
    lbl('Main gate', 166, 6.5, -14, null);
  }

  /* ---------- route ---------- */
  let RT = null;
  const blueM = basic(0x2b54d4), haloM = basic(0x7f9be6, { transparent: true, opacity: .25, depthWrite: false });
  const ghostM = basic(0x2b54d4, { transparent: true, opacity: .85, depthTest: false, depthWrite: false });
  const dashM = basic(0xffffff);
  const isOut = n => n.t === 'out' || n.t === 'gate' || n.t === 'place';
  const yNode = n => isOut(n) ? GY + .45 : (n.f - 1) * EX + .35;
  function routePts(p) {
    const pts = [], ni = [];
    const push = (x, y, z, i) => { const v = new THREE.Vector3(x, y, z); const l = pts[pts.length - 1]; if (l && l.distanceTo(v) < .01) return; pts.push(v); ni.push(i); };
    p.forEach((id, i) => {
      const n = N[id];
      if (i > 0) {
        const a = N[p[i - 1]];
        if (a.f !== n.f && n.slot) {
          const s = n.slot, lo = Math.min(a.f, n.f), bw = (2.4 + s.depth) / 2;
          const fl = [[2, 1.15, lo], [7, 1.15, lo + 1], [8, bw, lo + 1], [1, bw, lo + 1]];
          (n.f > a.f ? fl : fl.slice().reverse()).forEach(([aa, bb, f]) => { const q = toXZ(s.blk, s.a0 + aa, s.edge + s.dir * bb); push(q.x, (f - 1) * EX + .35, q.z, i - 1); });
        }
      }
      push(n.x, yNode(n), n.z, i);
    });
    return { pts, ni };
  }
  function clearRoute() {
    if (!RT) return;
    RT.objs.forEach(o => { if (o.parent) o.parent.remove(o); if (o.geometry && o.geometry !== GEO.box) o.geometry.dispose(); });
    RT = null;
  }
  function setReveal(t) {
    const c = Math.floor(t * RT.seg) * 48;
    RT.tube.geometry.setDrawRange(0, c); RT.ghost.geometry.setDrawRange(0, c); RT.halo.geometry.setDrawRange(0, c);
    RT.dash.visible = RT.arrow.visible = t >= 1;
  }
  function drawRoute() {
    clearRoute();
    const { pts, ni } = routePts(S.path);
    const cp = new THREE.CurvePath();
    for (let i = 1; i < pts.length; i++) cp.add(new THREE.LineCurve3(pts[i - 1], pts[i]));
    const L = cp.getLength(), seg = Math.max(60, Math.ceil(L * 3));
    const tube = new THREE.Mesh(new THREE.TubeGeometry(cp, seg, .28, 8, false), blueM);
    const halo = new THREE.Mesh(new THREE.TubeGeometry(cp, seg, .6, 8, false), haloM); halo.renderOrder = 4;
    const ghost = new THREE.Mesh(new THREE.TubeGeometry(cp, seg, .26, 8, false), ghostM); ghost.renderOrder = 9;
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
    const nd = Math.max(1, Math.floor(L / 1.1));
    const dash = new THREE.InstancedMesh(GEO.box, dashM, nd); dash.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const a = pts[pts.length - 1], b = pts[pts.length - 2], dir = a.clone().sub(b).normalize();
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(.6, 1.3, 20), blueM);
    arrow.position.copy(a).addScaledVector(dir, -1.1); arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    scene.add(tube, halo, ghost, dash, arrow);
    RT = { pts, ni, L, seg, tube, halo, ghost, dash, arrow, nd, cum, t: 0, born: performance.now(), objs: [tube, halo, ghost, dash, arrow] };
    setReveal(0);
  }
  const at = (s, out) => { const c = RT.cum; let i = 1; while (i < c.length - 1 && c[i] < s) i++; const t = (s - c[i - 1]) / ((c[i] - c[i - 1]) || 1); out.lerpVectors(RT.pts[i - 1], RT.pts[i], Math.min(1, Math.max(0, t))); return i; };
  const dmx = new THREE.Matrix4(), dq = new THREE.Quaternion(), dp = new THREE.Vector3(), dsc = new THREE.Vector3(.13, .09, .42), Z = new THREE.Vector3(0, 0, 1), dd = new THREE.Vector3();
  function updateDashes(now) {
    if (!RT || !RT.dash.visible) return;
    const off = (now / 1000 * 2) % 1.1;
    for (let k = 0; k < RT.nd; k++) {
      const s = (k * 1.1 + off) % RT.L, i = at(s, dp);
      dd.copy(RT.pts[i]).sub(RT.pts[i - 1]).normalize(); dq.setFromUnitVectors(Z, dd); dp.y += .22;
      dmx.compose(dp, dq, dsc); RT.dash.setMatrixAt(k, dmx);
    }
    RT.dash.instanceMatrix.needsUpdate = true;
  }

  /* ---------- camera: orbit around a target ---------- */
  const O = { t: new THREE.Vector3(80, 0, -20), th: TH0, ph: PH0, r: 700 };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function applyCam() { const s = Math.sin(O.ph); cam.position.set(O.t.x + O.r * s * Math.sin(O.th), O.t.y + O.r * Math.cos(O.ph), O.t.z + O.r * s * Math.cos(O.th)); cam.lookAt(O.t); }
  let TW = null; const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  function fly(t, r, th, ph, dur) {
    th = th == null ? O.th : th; ph = ph == null ? O.ph : ph;
    while (th - O.th > Math.PI) th -= 2 * Math.PI; while (O.th - th > Math.PI) th += 2 * Math.PI;
    TW = { t0: O.t.clone(), t1: t, r0: O.r, r1: r, a0: O.th, a1: th, b0: O.ph, b1: ph, s: performance.now(), d: reduce.matches ? 1 : (dur || 1200) };
  }
  function frameBox(b, th, ph) {
    const c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
    const rad = Math.max(sz.x, sz.z * 1.2, sz.y * 1.5) * .5 + 6;
    fly(c, rad / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) / Math.min(1.35, cam.aspect) * 1.05, th == null ? TH0 : th, ph == null ? PH0 : ph);
  }
  const CAMPUS = new THREE.Box3(new THREE.Vector3(-8, 0, -152), new THREE.Vector3(170, 12, 112));
  const floorBox = (bid, f) => { const b = BG[bid].box.clone(); b.min.y = (f - 1) * EX; b.max.y = (f - 1) * EX + IW; return b; };
  const pan = (dx, dy) => { const k = O.r * .0015; O.t.x += (-dx * Math.cos(O.th) - dy * Math.sin(O.th)) * k; O.t.z += (dx * Math.sin(O.th) - dy * Math.cos(O.th)) * k; };

  const WK = { on: false, paused: false, s: 0 };

  /* ---------- input ---------- */
  const ptrs = new Map(); let pinch = null, down = null;
  const pinchInfo = () => { const [a, b] = [...ptrs.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  const interrupt = () => { TW = null; if (WK.on) { WK.on = false; WK.paused = true; walkBtn.textContent = 'Resume walk'; } };
  cv.addEventListener('pointerdown', e => {
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); interrupt();
    down = ptrs.size === 1 ? { x: e.clientX, y: e.clientY } : null;
    if (ptrs.size === 2) pinch = pinchInfo();
  });
  cv.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 1) { if (e.buttons & 2 || e.shiftKey) pan(dx, dy); else { O.th -= dx * .006; O.ph = clamp(O.ph - dy * .005, .12, 1.42); } }
    else if (ptrs.size === 2 && pinch) { const n = pinchInfo(); O.r = clamp(O.r * pinch.d / n.d, 8, 900); pan(n.x - pinch.x, n.y - pinch.y); pinch = n; }
  });
  const ray = new THREE.Raycaster();
  const shown = o => { let v = o; while (v) { if (!v.visible) return false; v = v.parent; } return true; };
  cv.addEventListener('pointerup', e => {
    if (down && ptrs.size === 1 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) {
      const rc = cv.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2((e.clientX - rc.left) / rc.width * 2 - 1, -(e.clientY - rc.top) / rc.height * 2 + 1), cam);
      const hit = ray.intersectObjects(PICK.filter(shown), false)[0];
      if (hit) {
        const o = hit.object, bid = o.userData.b;
        if (o.userData.floor && bid === S.fb) {
          const r = roomAt(bid, o.userData.floor, hit.point.x, hit.point.z);
          if (r && r.id !== S.to) { S.to = r.id; setTimeout(go); }
        } else if (bid && bid !== S.fb && !BLD[bid].closed) { setFocus(bid, false); frameBox(BG[bid].box); }
      }
    }
    ptrs.delete(e.pointerId); down = null; if (ptrs.size < 2) pinch = null;
  });
  cv.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); down = null; pinch = null; });
  cv.addEventListener('wheel', e => { e.preventDefault(); TW = null; O.r = clamp(O.r * Math.exp(e.deltaY * .0012), 8, 900); }, { passive: false });
  cv.addEventListener('contextmenu', e => e.preventDefault());

  function size() { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; ren.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  new ResizeObserver(size).observe(stage);

  /* ---------- frame loop ---------- */
  let last = performance.now();
  const tmp = new THREE.Vector3(), wp = new THREE.Vector3();
  function tick(now) {
    requestAnimationFrame(tick);
    if (A.mode() !== '3d') return;
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (TW) { const k = Math.min(1, (now - TW.s) / TW.d), e = k < .5 ? 2 * k * k : 1 - ((-2 * k + 2) ** 2) / 2; O.t.lerpVectors(TW.t0, TW.t1, e); O.r = TW.r0 + (TW.r1 - TW.r0) * e; O.th = TW.a0 + (TW.a1 - TW.a0) * e; O.ph = TW.b0 + (TW.b1 - TW.b0) * e; if (k >= 1) TW = null; }
    if (RT && RT.t < 1) { RT.t = Math.min(1, (now - RT.born) / 1800); setReveal(RT.t); }
    updateDashes(now);
    if (WK.on && RT) {
      WK.s += dt * 11; const s = Math.min(WK.s, RT.L), i = at(s, walker.position);
      O.t.lerp(walker.position, .1); O.r += (Math.min(O.r, 45) - O.r) * .05;
      markStep(RT.ni[i - 1]);
      if (s >= RT.L) { WK.on = false; walkBtn.textContent = 'Walk again'; }
    }
    destPin.position.y = destPin.userData.y + Math.sin(now / 400) * .3;
    glowMat.opacity = .18 + .08 * Math.sin(now / 350);
    applyCam();
    for (const t of faceRings) {
      if (!t.parent || !t.parent.parent || !t.parent.parent.visible) continue;
      t.parent.getWorldPosition(wp); tmp.copy(cam.position).sub(wp).normalize();
      t.position.copy(t.userData.c).addScaledVector(tmp, .8); t.quaternion.copy(cam.quaternion);
    }
    if (S.path && destPin.parent && shown(destPin)) { destPin.getWorldPosition(wp); wp.y += 3.8; place(dc, wp); } else dc.style.display = 'none';
    if (S.path && startPin.parent && shown(startPin)) { startPin.getWorldPosition(wp); wp.y += 3.8; place(scd, wp); } else scd.style.display = 'none';
    const near = O.r < 160;
    for (const l of BL) { if (near && l.bid && l.bid === S.fb) { l.el.style.display = 'none'; continue; } place(l.el, l.p); }
    for (const c of chips) place(c.el, c.p);
    ren.render(scene, cam);
  }
  requestAnimationFrame(tick);

  function refreshChips() {
    rcs.innerHTML = ''; chips = [];
    if (S.view === 'all') return;
    for (const r of R.filter(r => r.b === S.fb && r.f === S.view && r.id !== S.to && r.num)) {
      const el = document.createElement('div'); el.className = 'rc'; el.textContent = r.num; rcs.appendChild(el);
      chips.push({ el, p: new THREE.Vector3(r.cx, (r.f - 1) * EX + IW + .4, r.cz) });
    }
  }
  function applyVisibility() {
    for (const bid in BG) {
      const G = BG[bid], focus = bid === S.fb && !BLD[bid].closed;
      G.roof.visible = !focus;
      for (const f in G.fl) G.fl[f].visible = !focus || S.view === 'all' || +f <= S.view;
    }
  }

  /* ---------- day / night (follows the page's light or dark theme) ---------- */
  for (const k in MAT) { const m = MAT[k]; m.userData.c = m.color.clone(); m.userData.e = m.envMapIntensity; }
  const EXT = ['paving', 'yard', 'grass', 'asphalt', 'hedge', 'crown', 'trunk', 'curb', 'line', 'lamp', 'car', 'track', 'field', 'pitch', 'court', 'stand', 'seat', 'crane', 'concrete', 'siteFence', 'dirt', 'pillar'];
  const BLDM = ['wall', 'white', 'slab', 'plinth', 'frame', 'stair', 'facade', 'cornice', 'roof'];
  const FLOORS_M = ['floorWood', 'floorTile', 'floorCarpet', 'floorVinyl'];
  const INTERIOR = ['wood', 'woodDark', 'top', 'fabric', 'fabric2', 'cab', 'book', 'leaf', 'pot', 'door', 'whiteboard', 'part', 'rug', 'dark'];
  const warm = lin(0xffd9a6), black = new THREE.Color(0);
  let night = null;
  function applyTheme3D() {
    const dk = A.isDark();
    if (dk === night) return; night = dk;
    ren.toneMappingExposure = dk ? 1.05 : .82;
    hemi.color.copy(lin(dk ? 0x4a5f9e : 0xe4eeff)); hemi.groundColor.copy(lin(dk ? 0x0b1124 : 0x8f9a86)); hemi.intensity = dk ? .55 : (hasEnv ? .22 : .8);
    sun.color.copy(lin(dk ? 0x9fb3ff : 0xffecd2)); sun.intensity = dk ? .5 : (hasEnv ? 1.55 : 1.3);
    scene.fog.color.copy(lin(dk ? 0x0c1220 : 0xe9f0f8));
    MAT.ground.color.copy(lin(dk ? 0x111726 : 0xb9c3cc));
    for (const k in MAT) { const m = MAT[k]; m.envMapIntensity = m.userData.e * (dk ? .3 : 1); }
    for (const k of EXT) MAT[k].color.copy(MAT[k].userData.c).multiplyScalar(dk ? .32 : 1);
    for (const k of BLDM) { const m = MAT[k]; m.color.copy(m.userData.c).multiplyScalar(dk ? .55 : 1); m.emissive.copy(dk ? warm : black); m.emissiveIntensity = dk ? .04 : 0; }
    for (const k of FLOORS_M) { const m = MAT[k]; m.emissiveMap = dk ? m.map : null; m.emissive.copy(dk ? warm : black); m.emissiveIntensity = dk ? .28 : 0; m.needsUpdate = true; }
    for (const k of INTERIOR) { const m = MAT[k]; m.emissive.copy(dk ? m.userData.c : black); m.emissiveIntensity = dk ? .22 : 0; }
    for (const k of ['pane', 'paneDark']) { MAT[k].emissive.copy(dk ? lin(0xffc46e) : black); MAT[k].emissiveIntensity = dk ? .8 : 0; }
    MAT.lampHead.emissiveIntensity = dk ? 2.4 : .25;
    MAT.screen.emissiveIntensity = dk ? 1.1 : .35;
    blueM.color.copy(lin(dk ? 0x6d95ff : 0x2b54d4)); ghostM.color.copy(blueM.color); haloM.color.copy(lin(dk ? 0x9db5ff : 0x7f9be6));
  }
  applyTheme3D();
  new MutationObserver(applyTheme3D).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme3D);

  /* ---------- view interface used by app.js ---------- */
  return {
    on(b) { cv.hidden = ov.hidden = !b; if (b) { size(); last = performance.now(); } else this.stop(); },
    route() {
      this.stop();
      [destPin, startPin, glow].forEach(o => { if (o.parent) o.parent.remove(o); });
      if (!S.path) { clearRoute(); return; }
      const d = byId[S.to];
      if (d.kind === 'room') {
        const fg = BG[d.b].fl[d.f], y0 = (d.f - 1) * EX;
        glow.scale.set(d.x1 - d.x0 - .3, IW, d.z1 - d.z0 - .3); glow.position.set(d.cx, y0 + IW / 2, d.cz); fg.add(glow);
        destPin.position.set(d.cx, y0 + IW + 1.4, d.cz); fg.add(destPin);
      } else { destPin.position.set(d.cx, GY, d.cz); GROUND.add(destPin); }
      destPin.userData.y = destPin.position.y;
      const s = N[S.path[0]];
      startPin.position.set(s.x, isOut(s) ? GY : (s.f - 1) * EX, s.z);
      (isOut(s) || !s.r || !s.r.b ? GROUND : BG[s.r.b].fl[s.f]).add(startPin);
      dc.innerHTML = `${esc(d.kind === 'room' ? (d.num ? d.code + '-' + d.num + (d.name !== 'Lecture room' ? ' · ' + d.name : '') : d.name) : d.name)}<small>${esc(d.kind === 'room' ? BLD[d.b].short + ' · floor ' + d.f : 'Campus')}</small>`;
      scd.textContent = s.t === 'gate' ? 'Main gate' : (s.r.num ? s.r.code + '-' + s.r.num : s.r.name);
      drawRoute();
    },
    view(frame) {
      applyVisibility(); refreshChips();
      if (!frame) return;
      if (S.view === 'all') {
        if (RT) { const b = new THREE.Box3().setFromPoints(RT.pts); if (BG[S.fb]) b.union(BG[S.fb].box); b.expandByScalar(4); frameBox(b); }
        else frameBox(CAMPUS);
      } else frameBox(floorBox(S.fb, S.view));
    },
    focusChanged() { applyVisibility(); refreshChips(); },
    stop() { WK.on = false; WK.paused = false; walker.visible = false; },
    walk() {
      if (!RT) return;
      if (RT.t < 1) { RT.t = 1; setReveal(1); }
      TW = null;
      if (!WK.paused) WK.s = 0;
      WK.on = true; WK.paused = false; walker.visible = true; walkBtn.textContent = 'Walking…';
      if (S.view !== 'all') { S.view = 'all'; syncFloorButtons(); applyVisibility(); refreshChips(); }
    },
    focus(idx) {
      if (!RT) return;
      const k = RT.ni.indexOf(idx), p = (k < 0 ? RT.pts[RT.pts.length - 1] : RT.pts[k]).clone();
      fly(p, 45, O.th, O.ph, 900);
    }
  };
};
