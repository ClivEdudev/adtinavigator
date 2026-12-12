/* ADTI Navigator: realistic 3D building view (three.js r128).
   Loaded after vendor/three.min.js (and optionally vendor/RoomEnvironment.js).
   window.ADTI_init3D(app) builds the scene and returns the view interface used by js/app.js. */
window.ADTI_init3D = function (A) {
  'use strict';
  const { S, R, N, byId, FLOORS, W, D, stage, walkBtn, go, markStep, syncFloorButtons, esc } = A;
  const $ = s => document.querySelector(s);
  const THREE = window.THREE;
  const EX = 4.6, IW = 2.7, WT = .14, TOPH = EX - .3, TH0 = -.62, PH0 = .96;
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
  scene.fog = new THREE.Fog(lin(0xe9f0f8), 170, 440);
  let hasEnv = false;
  try {
    if (THREE.RoomEnvironment) {
      const pm = new THREE.PMREMGenerator(ren);
      scene.environment = pm.fromScene(new THREE.RoomEnvironment(), .04).texture;
      pm.dispose(); hasEnv = true;
    }
  } catch (e) { hasEnv = false; }
  const cam = new THREE.PerspectiveCamera(32, 1, .5, 1500);
  const hemi = new THREE.HemisphereLight(lin(0xe4eeff), lin(0x8f9a86), hasEnv ? .22 : .8); scene.add(hemi);
  const sun = new THREE.DirectionalLight(lin(0xffecd2), hasEnv ? 1.55 : 1.3);
  sun.position.set(-25, 95, 70); sun.target.position.set(30, 0, 14);
  sun.castShadow = true;
  const sc = sun.shadow.camera; sc.left = -75; sc.right = 75; sc.top = 62; sc.bottom = -62; sc.near = 10; sc.far = 280;
  const sm = mobile ? 1024 : 2048; sun.shadow.mapSize.set(sm, sm);
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .03; sun.shadow.radius = 3;
  scene.add(sun, sun.target);

  /* ---------- procedural textures ---------- */
  const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const rnd = rng(7);
  const hsl = (h, s, l) => `hsl(${h},${s}%,${l}%)`;
  function canvasTex(size, draw) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    draw(c.getContext('2d'), size);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = maxAniso;
    return t;
  }
  const TEX = {
    wood: canvasTex(512, (x, n) => {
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
    tile: canvasTex(512, (x, n) => {
      const k = 4, s = n / k;
      for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) { x.fillStyle = hsl(215, 12, 89 + rnd() * 4); x.fillRect(i * s, j * s, s, s); }
      x.fillStyle = '#c9cfd7';
      for (let i = 0; i <= k; i++) { x.fillRect(i * s - 1.5, 0, 3, n); x.fillRect(0, i * s - 1.5, n, 3); }
    }),
    carpet: canvasTex(256, (x, n) => {
      x.fillStyle = '#7f8da6'; x.fillRect(0, 0, n, n);
      for (let i = 0; i < 5000; i++) { x.fillStyle = rnd() < .5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.07)'; x.fillRect(rnd() * n, rnd() * n, 2, 2); }
    }),
    vinyl: canvasTex(256, (x, n) => {
      x.fillStyle = '#e6eaee'; x.fillRect(0, 0, n, n);
      for (let i = 0; i < 2500; i++) { x.fillStyle = rnd() < .5 ? 'rgba(120,130,145,.12)' : 'rgba(255,255,255,.5)'; x.fillRect(rnd() * n, rnd() * n, 1.5, 1.5); }
    }),
    paving: canvasTex(512, (x, n) => {
      x.fillStyle = '#9ea7b1'; x.fillRect(0, 0, n, n);
      const pw = 64, ph = 32;
      for (let r = 0; r < n / ph; r++) {
        const off = (r % 2) * pw / 2;
        for (let c = -1; c < n / pw + 1; c++) { x.fillStyle = hsl(214, 9, 72 + rnd() * 9); x.fillRect(c * pw + off + 1, r * ph + 1, pw - 2, ph - 2); }
      }
    }),
    grass: canvasTex(256, (x, n) => {
      x.fillStyle = '#6fa64a'; x.fillRect(0, 0, n, n);
      for (let i = 0; i < 9000; i++) { x.fillStyle = hsl(85 + rnd() * 25, 40 + rnd() * 25, 30 + rnd() * 25); x.fillRect(rnd() * n, rnd() * n, 1, 2 + rnd() * 3); }
    }),
    asphalt: canvasTex(256, (x, n) => {
      x.fillStyle = '#5c6168'; x.fillRect(0, 0, n, n);
      for (let i = 0; i < 7000; i++) { x.fillStyle = rnd() < .5 ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.12)'; x.fillRect(rnd() * n, rnd() * n, 1.5, 1.5); }
    })
  };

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
    wall: std(0xeceef1, { r: .92, e: .5 }), white: std(0xffffff, { r: .6, e: .6 }), slab: std(0xf1f3f5, { r: .8, e: .5 }), plinth: std(0xd5dae0, { r: .9 }),
    frame: std(0x8e99a8, { r: .35, m: .6, e: 1 }), glass: std(0x9fc4ea, { r: .04, m: .1, t: .14, e: .7 }), pane: std(0x6f97c4, { r: .05, m: .3, t: .7, e: 1 }),
    stair: std(0xeceef1, { r: .7 }), rail: std(0xbcd6ef, { r: .05, t: .22, e: .7 }), steel: std(0xb9c1cb, { r: .3, m: .8, e: 1 }),
    wood: std(0xc69a6a, { r: .55 }), woodDark: std(0x7b5638, { r: .6 }), top: std(0xf2f3f5, { r: .45 }),
    fabric: std(0x2b3f7a, { r: .95 }), fabric2: std(0x5d6b85, { r: .95 }), dark: std(0x1c222b, { r: .35, m: .2 }),
    screen: std(0x1f3554, { r: .2, em: 0x2c5aa0, ei: .35 }), whiteboard: std(0xfbfbfb, { r: .3 }), cab: std(0xe3e7ec, { r: .6 }),
    pot: std(0xd8c6a8, { r: .8 }), leaf: std(0xffffff, { r: .8 }), book: std(0xffffff, { r: .8 }), door: std(0xd6b083, { r: .5 }),
    mirror: std(0xdfe8f2, { r: .02, m: .9, e: 1.5 }), part: std(0xdfe4ea, { r: .5 }), rug: std(0x9aa7bd, { r: 1 }),
    hedge: std(0x467f36, { r: 1 }), trunk: std(0x6b4e35, { r: .95 }), crown: std(0xffffff, { r: .9 }), curb: std(0xd3d8de, { r: .9 }),
    lamp: std(0x3a414d, { r: .4, m: .6 }), lampHead: std(0xe9edf2, { r: .3, em: 0xfff2cc, ei: .25 }), line: std(0xf4f4f4, { r: .7 }),
    flagB: std(0x0099b5, { r: .8 }), flagW: std(0xffffff, { r: .8 }), flagG: std(0x1eb53a, { r: .8 }), flagR: std(0xce1126, { r: .8 }),
    floorWood: std(0xffffff, { r: .6, map: TEX.wood, e: .5 }), floorTile: std(0xffffff, { r: .35, map: TEX.tile, e: .6 }),
    floorCarpet: std(0xffffff, { r: 1, map: TEX.carpet }), floorVinyl: std(0xffffff, { r: .5, map: TEX.vinyl }),
    paving: std(0xffffff, { r: .95, map: TEX.paving }), grass: std(0xffffff, { r: 1, map: TEX.grass }),
    asphalt: std(0xffffff, { r: .95, map: TEX.asphalt }), ground: std(0xb9c3cc, { r: 1 })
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
  const GEO = { box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(.5, .5, 1, 20), crown: crownGeo, leafG: new THREE.IcosahedronGeometry(.5, 1) };

  function batch() {
    const L = {};
    return {
      add(g, mat, x, y, z, sx, sy, sz, col, ry, rx) { const k = g + '|' + mat; (L[k] || (L[k] = [])).push([x, y, z, sx, sy, sz, col, ry || 0, rx || 0]); },
      box(mat, x0, x1, y0, y1, z0, z1, col) { this.add('box', mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, col); },
      build(parent) {
        const out = [], mx = new THREE.Matrix4(), qn = new THREE.Quaternion(), eu = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
        for (const k in L) {
          const [g, mat] = k.split('|'), arr = L[k];
          const im = new THREE.InstancedMesh(GEO[g], MAT[mat], arr.length);
          arr.forEach((a, i) => {
            p.set(a[0], a[1], a[2]); s.set(a[3], a[4], a[5]); qn.setFromEuler(eu.set(a[8], a[7], 0));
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
  /* flat rectangles with world-space UVs, so textures tile at real size */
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

  /* ---------- furniture (room-local coords: u across, v from outer wall to corridor) ---------- */
  const BOOKC = [0x2f5bff, 0xc0392b, 0x2fc2a3, 0xf2b134, 0x34495e, 0x8e44ad, 0xe67e22, 0x16a085, 0xd35400, 0x7f8c8d];
  function furnish(r, y0, b) {
    const w = r.x1 - r.x0;
    const P = (u, v) => [r.x0 + u, r.side === 'n' ? r.z0 + v : r.z1 - v];
    const bx = (m, u, v, su, sh, sv, yb, col) => { const [x, z] = P(u, v); b.add('box', m, x, y0 + (yb || 0) + sh / 2, z, su, sh, sv, col); };
    const cy = (m, u, v, rad, h, yb, col) => { const [x, z] = P(u, v); b.add('cyl', m, x, y0 + (yb || 0) + h / 2, z, rad * 2, h, rad * 2, col); };
    const blob = (m, u, v, rad, yb, col) => { const [x, z] = P(u, v); b.add('leafG', m, x, y0 + yb, z, rad * 2, rad * 1.8, rad * 2, col, u * 1.7 + v); };
    const BACK = { 'v+': [0, .21, .46, .05], 'v-': [0, -.21, .46, .05], 'u+': [.21, 0, .05, .46], 'u-': [-.21, 0, .05, .46] };
    const chair = (u, v, back, m) => {
      m = m || 'fabric';
      bx(m, u, v, .46, .07, .46, .42); cy('steel', u, v, .03, .42, 0); cy('steel', u, v, .2, .03, 0);
      const o = BACK[back]; bx(m, u + o[0], v + o[1], o[2], .45, o[3], .49);
    };
    const desk = (u, v, su, sv, m) => { bx(m || 'top', u, v, su, .04, sv, .72); bx('steel', u - su / 2 + .04, v, .04, .72, sv - .06, 0); bx('steel', u + su / 2 - .04, v, .04, .72, sv - .06, 0); };
    const monitor = (u, v) => { bx('dark', u, v, .56, .34, .03, .92); bx('screen', u, v + .02, .5, .28, .01, .95); cy('steel', u, v + .06, .02, .18, .76); bx('dark', u, v + .25, .4, .015, .14, .76); };
    const plant = (u, v, s) => { s = s || 1; cy('pot', u, v, .22 * s, .4 * s, 0); blob('leaf', u, v, .38 * s, .75 * s, 0x4f9a42); blob('leaf', u + .12 * s, v - .08 * s, .28 * s, 1.05 * s, 0x5eab4c); blob('leaf', u - .1 * s, v + .1 * s, .25 * s, .95 * s, 0x468c3b); };
    const sofa = (u, v, len, backSide) => { bx('fabric2', u, v, .8, .42, len, 0); bx('fabric2', u + backSide * .33, v, .15, .8, len, 0); };
    const shelf = (u, v, len) => {
      bx('woodDark', u, v, .06, 2, len, 0);
      for (const s of [-1, 1]) { bx('woodDark', u, v + s * len / 2, .5, 2, .04, 0); }
      for (const y of [.02, .5, .98, 1.46, 1.94]) bx('woodDark', u, v, .5, .03, len, y);
      for (const y of [.05, .53, 1.01, 1.49]) {
        let p = v - len / 2 + .06;
        while (p < v + len / 2 - .14) {
          const t = .05 + rnd() * .05, h = .3 + rnd() * .12, col = BOOKC[Math.floor(rnd() * BOOKC.length)];
          for (const side of [-1, 1]) bx('book', u + side * .13, p + t / 2, .19, h, t, y, col);
          p += t + .012;
        }
      }
    };
    const meeting = /Dept|Teachers|council/i.test(r.name);
    switch (r.type) {
      case 'class':
        bx('frame', w / 2, .16, 3.3, 1.3, .03, .95); bx('whiteboard', w / 2, .19, 3.2, 1.2, .03, 1);
        desk(w / 2, 1.5, 1.4, .7, 'wood'); chair(w / 2, 1.1, 'v-');
        for (const v of [3, 4.3, 5.6]) for (const u of [1.55, w - 1.55]) { desk(u, v, 1.5, .55); chair(u - .38, v + .48, 'v+'); chair(u + .38, v + .48, 'v+'); }
        plant(w - .5, 7.4, .8);
        break;
      case 'lab':
        for (const v of [2.4, 4.8]) { desk(w / 2, v, w - 1.2, .7); for (let u = 1.1; u < w - .8; u += 1.2) { monitor(u, v - .15); chair(u, v + .62, 'v+'); } }
        plant(.5, 7.4, .8);
        break;
      case 'office':
        desk(w / 2 - .6, 2.2, 1.6, .75, 'wood'); monitor(w / 2 - .6, 2.05); chair(w / 2 - .6, 2.85, 'v+');
        bx('cab', w - .6, .35, 1, 1.9, .5, 0); plant(.5, .5);
        if (meeting) { desk(w / 2, 5.3, 1.2, 2.6, 'wood'); for (const v of [4.5, 5.3, 6.1]) { chair(w / 2 - .85, v, 'u-'); chair(w / 2 + .85, v, 'u+'); } }
        else { bx('rug', 2, 5.8, 2.2, .01, 2.6, 0); sofa(1.05, 5.8, 2, -1); bx('wood', 2.2, 5.8, .6, .4, 1, 0); }
        break;
      case 'library':
        for (let u = 1.2; u < w - .6; u += 2.2) shelf(u, 2.1, 3);
        for (const u of [3, 9]) { desk(u, 5.6, 2.6, 1.1, 'wood'); for (const du of [-.7, .7]) { chair(u + du, 4.8, 'v-'); chair(u + du, 6.4, 'v+'); } }
        plant(.5, 7.4); plant(w - .5, 7.4);
        break;
      case 'food':
        bx('top', w / 2, .5, w - 2, 1, .7, 0); bx('glass', w / 2, .7, w - 2.4, .4, .3, 1);
        for (const u of [2, 4.6, 7.4, 10]) for (const v of [3.1, 5.5]) {
          cy('top', u, v, .55, .04, .72); cy('steel', u, v, .05, .72, 0); cy('steel', u, v, .28, .03, 0);
          chair(u + .85, v, 'u+', 'fabric2'); chair(u - .85, v, 'u-', 'fabric2'); chair(u, v + .85, 'v+', 'fabric2'); chair(u, v - .85, 'v-', 'fabric2');
        }
        break;
      case 'hall':
        bx('wood', w / 2, 1, w - 1, .45, 1.8, 0); bx('whiteboard', w / 2, .12, w * .5, 2, .05, .8); bx('woodDark', w / 2 + w * .3, 1.2, .6, 1.1, .5, .45);
        for (let v = 3; v <= 7.3; v += .85) for (let u = .8; u <= w - .8; u += .7) if (Math.abs(u - w / 2) > .5) chair(u, v, 'v+');
        break;
      case 'wc':
        for (let u = .3; u + 1.3 < w; u += 1.3) { bx('part', u, .8, .04, 1.9, 1.6, .1); bx('part', u + .65, 1.6, 1.2, 1.8, .04, .15); }
        bx('top', w / 2, 7.4, w - 1.6, .85, .55, 0); bx('mirror', w / 2, 7.88, w - 1.8, .9, .02, 1.1);
        break;
      case 'service':
        bx('top', w / 2, 3, w - 1.6, 1, .6, 0); bx('cab', 1, .35, 1.2, 1.9, .5, 0); bx('cab', w - 1, .35, 1.2, 1.9, .5, 0); bx('dark', 1.5, 3, .5, .35, .4, 1);
        break;
      case 'entrance':
        bx('top', w - 2.5, 3.8, 2.8, 1.05, .75, 0); bx('wood', w - 2.5, 3.8, 2.9, .05, .85, 1.05);
        bx('rug', 2.6, 4.7, 2.6, .01, 4, 0); sofa(1.3, 3.4, 2.4, -1); sofa(1.3, 6, 2.4, -1);
        plant(.6, .7); plant(w - .6, .7); plant(.6, 7.3); plant(w - .6, 7.3);
        break;
    }
  }

  /* ---------- the building ---------- */
  const FL = {}, yOf = f => (f - 1) * EX;
  const FLOORMAT = { class: 'floorWood', library: 'floorWood', hall: 'floorWood', office: 'floorCarpet', lab: 'floorVinyl', wc: 'floorTile', food: 'floorTile', service: 'floorTile', entrance: 'floorTile' };
  const FLOORSCALE = { floorWood: 3, floorTile: 2.4, floorCarpet: 2, floorVinyl: 2 };
  const bays = len => { const n = Math.floor(len / 3), o = (len - n * 3) / 2; return Array.from({ length: n }, (_, k) => o + 1.5 + 3 * k); };
  for (const f of FLOORS) {
    const g = new THREE.Group(); scene.add(g);
    const y0 = yOf(f), b = batch(), top = y0 + TOPH;
    const ex = (v, lo, hi) => v <= lo ? lo - .3 : v >= hi ? hi + .3 : v;
    const sb = f === 1 ? -.45 : y0 - .3, slabMat = f === 1 ? 'plinth' : 'slab';
    const slab = (x0, x1, z0, z1) => b.box(slabMat, ex(x0, 0, W), ex(x1, 0, W), sb, y0, ex(z0, 0, D), ex(z1, 0, D));
    slab(6, 54, 0, 20); slab(0, 6, 8, 20); slab(54, 60, 8, 20);
    if (f === 1) b.box('slab', -.3, W + .3, -.02, y0, -.3, D + .3);

    /* stairs: a flight from each floor to the next, landings and glass rails */
    const ang = Math.atan2(EX, 5), Ls = Math.hypot(EX, 5);
    for (const cx of [3, 57]) {
      const x0 = cx - 3, x1 = cx + 3;
      if (f === 1) slab(x0, x1, 0, 8);
      else {
        slab(x0, x1, 6.6, 8); slab(x0, x1, 0, 1.6); slab(cx - .5, x1, 1.6, 6.6);
        b.box('rail', cx - .53, cx - .47, y0, y0 + 1.05, 1.6, 6.6); b.box('steel', cx - .56, cx - .44, y0 + 1.02, y0 + 1.08, 1.6, 6.6);
      }
      if (f < 4) {
        const n = 16, rise = EX / n, run = 5 / n;
        for (let i = 0; i < n; i++) b.add('box', 'stair', cx - 1.3, y0 + (i + .5) * rise, 6.6 - (i + .5) * run, 1.6, rise, run);
        b.add('box', 'stair', cx - 1.3, y0 + EX / 2 - .17, 4.1, 1.6, .2, Ls, null, 0, ang);
        b.add('box', 'rail', cx - .5, y0 + EX / 2 + .55, 4.1, .04, 1, Ls, null, 0, ang);
        b.add('box', 'steel', cx - .5, y0 + EX / 2 + 1.06, 4.1, .06, .06, Ls, null, 0, ang);
      }
    }

    /* floor finishes, interior walls, doors, furniture */
    const rooms = R.filter(r => r.f === f), fr = {};
    const wallX = (x0, x1, z, ya, yb) => { if (x1 - x0 > .05) b.box('wall', x0, x1, ya == null ? y0 : ya, yb == null ? y0 + IW : yb, z - WT / 2, z + WT / 2); };
    const wallZ = (x, z0, z1) => b.box('wall', x - WT / 2, x + WT / 2, y0, y0 + IW, z0, z1);
    (fr.floorTile = [[0, W, 8, 12]]);
    for (const r of rooms) {
      if (r.x0 > 0) wallZ(r.x0, r.z0, r.z1);
      const gw = r.type === 'entrance' ? 2 : .8, dz = r.dz;
      wallX(r.x0, r.cx - gw, dz); wallX(r.cx + gw, r.x1, dz);
      wallX(r.cx - gw, r.cx + gw, dz, y0 + 2.24, y0 + IW);
      b.box('white', r.cx - gw - .06, r.cx - gw, y0, y0 + 2.24, dz - .09, dz + .09);
      b.box('white', r.cx + gw, r.cx + gw + .06, y0, y0 + 2.24, dz - .09, dz + .09);
      b.box('white', r.cx - gw - .06, r.cx + gw + .06, y0 + 2.18, y0 + 2.26, dz - .09, dz + .09);
      if (r.type === 'stairs') continue;
      if (r.type !== 'entrance') { const zc = r.side === 'n' ? dz - .47 : dz + .47; b.box('door', r.cx + .72, r.cx + .78, y0, y0 + 2.1, zc - .45, zc + .45); }
      const k = FLOORMAT[r.type];
      (fr[k] || (fr[k] = [])).push([r.x0 + .07, r.x1 - .07, r.z0 + .07, r.z1 - .07]);
      furnish(r, y0, b);
    }
    const floorMeshes = [];
    for (const k in fr) {
      const mesh = new THREE.Mesh(rectGeo(fr[k], y0 + .012, FLOORSCALE[k]), MAT[k]);
      mesh.receiveShadow = true; mesh.userData.floor = f; g.add(mesh); floorMeshes.push(mesh);
    }

    /* back walls (north, west) with punched windows */
    b.box('wall', 0, W, y0, y0 + .9, -.25, 0); b.box('wall', 0, W, y0 + 2.7, top, -.25, 0);
    { let x = 0; for (const c of bays(W)) { b.box('wall', x, c - .9, y0 + .9, y0 + 2.7, -.25, 0); x = c + .9;
        b.box('pane', c - .9, c + .9, y0 + .9, y0 + 2.7, -.15, -.11); b.box('frame', c - .03, c + .03, y0 + .9, y0 + 2.7, -.2, -.06); b.box('white', c - .95, c + .95, y0 + .86, y0 + .92, -.34, .05); }
      b.box('wall', x, W, y0 + .9, y0 + 2.7, -.25, 0); }
    b.box('wall', -.25, 0, y0, y0 + .9, 0, D); b.box('wall', -.25, 0, y0 + 2.7, top, 0, D);
    { let z = 0; for (const c of bays(D)) { b.box('wall', -.25, 0, y0 + .9, y0 + 2.7, z, c - .9); z = c + .9;
        b.box('pane', -.15, -.11, y0 + .9, y0 + 2.7, c - .9, c + .9); b.box('frame', -.2, -.06, y0 + .9, y0 + 2.7, c - .03, c + .03); b.box('white', -.34, .05, y0 + .86, y0 + .92, c - .95, c + .95); }
      b.box('wall', -.25, 0, y0 + .9, y0 + 2.7, z, D); }

    /* curtain-wall facades (south, east) */
    if (f > 1) { b.box('white', -.3, W + .3, y0 - .3, y0 + .12, D + .3, D + .42); b.box('white', W + .3, W + .42, y0 - .3, y0 + .12, -.3, D + .42); }
    const segs = f === 1 ? [[0, 27], [33, W]] : [[0, W]];
    for (const [xa, xb] of segs) {
      b.box('glass', xa, xb, y0 + .12, top, D + .14, D + .18);
      for (let x = xa; x <= xb + .01; x += 1.5) b.box('frame', x - .035, x + .035, y0 + .12, top, D + .1, D + .24);
      for (const ty of [y0 + .12, y0 + 1.05, top - .05]) b.box('frame', xa, xb, ty - .03, ty + .03, D + .1, D + .24);
    }
    if (f === 1) {
      b.box('glass', 27, 33, 0, 2.9, D + .14, D + .18);
      for (const x of [27, 28.5, 30, 31.5, 33]) b.box('frame', x - .05, x + .05, 0, 2.9, D + .08, D + .26);
      b.box('frame', 27, 33, 2.85, 2.95, D + .08, D + .26); b.box('white', 27, 33, 2.95, top, D + .02, D + .28);
    }
    b.box('glass', W + .14, W + .18, y0 + .12, top, 0, D);
    for (let z = 0; z <= D + .01; z += 1.5) b.box('frame', W + .1, W + .24, y0 + .12, top, z - .035, z + .035);
    for (const ty of [y0 + .12, y0 + 1.05, top - .05]) b.box('frame', W + .1, W + .24, ty - .03, ty + .03, 0, D);
    for (const [x, z] of [[0, 0], [W, 0], [0, D], [W, D]]) b.box('white', x - .32, x + .32, y0, top, z - .32, z + .32);
    if (f === 4) {
      b.box('white', -.3, W + .42, top, top + .45, D + .1, D + .42); b.box('white', W + .1, W + .42, top, top + .45, -.3, D + .42);
      b.box('white', -.3, W + .42, top, top + .45, -.3, 0); b.box('white', -.3, 0, top, top + .45, -.3, D + .42);
    }
    const meshes = b.build(g);
    FL[f] = { g, floors: floorMeshes, blockers: meshes.filter(o => o.userData.key === 'slab' || o.userData.key === 'plinth') };
  }
  const roomAt = (f, x, z) => R.find(r => r.f === f && r.type !== 'stairs' && x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1);

  /* ---------- surroundings ---------- */
  {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), MAT.ground);
    ground.position.set(30, -.48, 10); ground.receiveShadow = true; scene.add(ground);
    const flat = (rects, y, mat, scale) => { const m = new THREE.Mesh(rectGeo(rects, y, scale), MAT[mat]); m.receiveShadow = true; scene.add(m); };
    flat([[-18, 78, -16, 46.2]], -.455, 'paving', 3.2);
    const lawns = [[-18, 23.6, 25.5, 44], [36.4, 78, 25.5, 44], [-18, -4, -16, 22.5], [64, 78, -16, 22.5], [-4, 64, -16, -4.5]];
    flat(lawns, -.33, 'grass', 4);
    flat([[-140, 200, 46.5, 56]], -.47, 'asphalt', 4);
    const e = batch();
    for (const [x0, x1, z0, z1] of lawns) {
      e.box('curb', x0 - .15, x1 + .15, -.46, -.29, z0 - .15, z0); e.box('curb', x0 - .15, x1 + .15, -.46, -.29, z1, z1 + .15);
      e.box('curb', x0 - .15, x0, -.46, -.29, z0, z1); e.box('curb', x1, x1 + .15, -.46, -.29, z0, z1);
    }
    e.box('curb', -140, 200, -.47, -.3, 46.2, 46.5);
    for (let x = -138; x < 200; x += 6) e.box('line', x, x + 3, -.47, -.462, 51.15, 51.35);
    e.box('hedge', -1, 25.3, -.45, .4, 22.6, 23.4); e.box('hedge', 34.7, 61, -.45, .4, 22.6, 23.4);
    e.box('hedge', 22.9, 23.6, -.33, .45, 25.5, 44); e.box('hedge', 36.4, 37.1, -.33, .45, 25.5, 44);
    const greens = [0x4f9d43, 0x5aae4c, 0x468f3c, 0x63b552, 0x3f8a39, 0x6bb85a];
    [[-6, 30], [4, 36], [14, 29], [-12, 39], [18, 40], [44, 29], [53, 36], [63, 30], [72, 39], [45, 41], [-9, 4], [-10, 16], [69, 3], [70, 16], [8, -9], [24, -10], [40, -9], [56, -10], [-14, -8], [74, -8]].forEach(([tx, tz], i) => {
      const s = .9 + ((i * 37) % 10) / 22;
      e.add('cyl', 'trunk', tx, -.33 + 1.1 * s, tz, .4 * s, 2.2 * s, .4 * s);
      e.add('crown', 'crown', tx, -.33 + 3.4 * s, tz, 3.8 * s, 3.3 * s, 3.8 * s, greens[i % 6], i);
      e.add('crown', 'crown', tx + .8 * s, -.33 + 4.3 * s, tz - .5 * s, 2.7 * s, 2.5 * s, 2.7 * s, greens[(i + 2) % 6], i * 2);
      e.add('crown', 'crown', tx - .7 * s, -.33 + 4.0 * s, tz + .6 * s, 2.4 * s, 2.2 * s, 2.4 * s, greens[(i + 4) % 6], i * 3);
    });
    for (const lx of [24.9, 35.1]) for (const z of [27, 33, 39, 45]) {
      e.add('cyl', 'lamp', lx, -.45 + 2, z, .14, 4, .14);
      e.box('lamp', lx - (lx < 30 ? 0 : .7), lx + (lx < 30 ? .7 : 0), 3.45, 3.53, z - .05, z + .05);
      const hx = lx + (lx < 30 ? .7 : -.7); e.box('lampHead', hx - .25, hx + .25, 3.3, 3.45, z - .15, z + .15);
    }
    for (const bxp of [25.9, 34.1]) for (const z of [30, 36, 42]) {
      e.box('wood', bxp - .25, bxp + .25, -.03, .03, z - 1, z + 1);
      const s = bxp < 30 ? -1 : 1; e.box('wood', bxp + s * .25, bxp + s * .3, .03, .45, z - 1, z + 1);
      e.box('lamp', bxp - .25, bxp + .25, -.45, -.03, z - .85, z - .78); e.box('lamp', bxp - .25, bxp + .25, -.45, -.03, z + .78, z + .85);
    }
    e.box('plinth', 26.5, 33.5, -.45, -.3, 20.3, 21.9); e.box('plinth', 26.5, 33.5, -.3, -.15, 20.3, 21.4); e.box('plinth', 26.5, 33.5, -.15, 0, 20.3, 20.9);
    e.box('white', 25, 35, 3.3, 3.62, 20.4, 24.4);
    e.add('cyl', 'steel', 25.5, -.45 + 1.875, 24, .2, 3.75, .2); e.add('cyl', 'steel', 34.5, -.45 + 1.875, 24, .2, 3.75, .2);
    for (const px of [20, 21.6, 38.4, 40]) e.add('cyl', 'steel', px, -.33 + 4, 27, .1, 8, .1);
    for (const px of [20, 38.4]) {
      const fy = 6.2, fx = px + .05;
      e.box('flagB', fx, fx + 2.4, fy + .8, fy + 1.2, 26.99, 27.01); e.box('flagR', fx, fx + 2.4, fy + .77, fy + .8, 26.99, 27.01);
      e.box('flagW', fx, fx + 2.4, fy + .43, fy + .77, 26.99, 27.01); e.box('flagR', fx, fx + 2.4, fy + .4, fy + .43, 26.99, 27.01);
      e.box('flagG', fx, fx + 2.4, fy, fy + .4, 26.99, 27.01);
    }
    e.build(scene);
    /* sign on the entrance canopy */
    const c = document.createElement('canvas'); c.width = 2048; c.height = 64;
    const x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, 2048, 64);
    x.fillStyle = '#121a2b'; x.font = '700 40px "Source Serif 4", Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('ANDIJAN STATE TECHNICAL INSTITUTE', 1024, 34);
    const st = new THREE.CanvasTexture(c); st.encoding = THREE.sRGBEncoding; st.anisotropy = maxAniso;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(10, .31), new THREE.MeshStandardMaterial({ map: st, roughness: .6 }));
    sign.position.set(30, 3.46, 24.41); scene.add(sign);
  }

  /* ---------- markers ---------- */
  const basic = (hex, o) => { const m = new THREE.MeshBasicMaterial(Object.assign({ toneMapped: false }, o || {})); m.color.copy(lin(hex)); return m; };
  const faceRings = [];
  function makePin(color) {
    const g = new THREE.Group(), mt = std(color, { em: color, ei: .3, r: .35 });
    const s = new THREE.Mesh(new THREE.SphereGeometry(.85, 28, 18), mt); s.position.y = 1.75;
    const c = new THREE.Mesh(new THREE.ConeGeometry(.76, 1.7, 28), mt); c.rotation.x = Math.PI; c.position.y = .85;
    const t = new THREE.Mesh(new THREE.TorusGeometry(.36, .12, 10, 28), basic(0xffffff)); t.userData.c = new THREE.Vector3(0, 1.75, 0);
    s.castShadow = c.castShadow = true; g.add(s, c, t); faceRings.push(t); return g;
  }
  const destPin = makePin(0x14b8a6), startPin = makePin(0x1e2a44);
  const glowMat = basic(0x2dd4bf, { transparent: true, opacity: .22, depthWrite: false });
  const glow = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), glowMat); glow.renderOrder = 3;
  const edgeM = new THREE.LineBasicMaterial({ toneMapped: false }); edgeM.color.copy(lin(0x0fb5a0));
  glow.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), edgeM));
  const walker = new THREE.Mesh(new THREE.SphereGeometry(.5, 24, 16), basic(0xc9a24a));
  walker.add(new THREE.Mesh(new THREE.SphereGeometry(.64, 24, 16), basic(0xffffff, { side: THREE.BackSide })));
  walker.visible = false; scene.add(walker);

  /* HTML labels */
  ov.innerHTML = '<div class="dc" id="dc"></div><div class="sc" id="sc"></div><div id="rcs"></div>';
  const dc = $('#dc'), scd = $('#sc'), rcs = $('#rcs'); let chips = [];
  const proj = new THREE.Vector3();
  function place(el, p) {
    proj.copy(p).project(cam);
    if (proj.z > 1 || proj.z < -1) { el.style.display = 'none'; return; }
    el.style.display = ''; el.style.left = ((proj.x + 1) / 2 * cv.clientWidth) + 'px'; el.style.top = ((1 - proj.y) / 2 * cv.clientHeight) + 'px';
  }

  /* ---------- route ---------- */
  let RT = null;
  const blueM = basic(0x2b54d4), haloM = basic(0x7f9be6, { transparent: true, opacity: .25, depthWrite: false });
  const ghostM = basic(0x2b54d4, { transparent: true, opacity: .85, depthTest: false, depthWrite: false });
  const dashM = basic(0xffffff);
  const yF = f => yOf(f) + .35;
  function routePts(p) {
    const pts = [], ni = [];
    const push = (x, f, z, i) => { const v = new THREE.Vector3(x, yF(f), z); const l = pts[pts.length - 1]; if (l && l.distanceTo(v) < .01) return; pts.push(v); ni.push(i); };
    p.forEach((id, i) => {
      const n = N[id];
      if (i > 0) {
        const a = N[p[i - 1]];
        if (a.f !== n.f) {
          const lo = Math.min(a.f, n.f), cx = n.x;
          const fl = [[cx - 1.3, lo, 6.6], [cx - 1.3, lo + 1, 1], [cx + 1.1, lo + 1, 1], [cx + 1.1, lo + 1, 6.6]];
          (n.f > a.f ? fl : fl.slice().reverse()).forEach(([x, f, z]) => push(x, f, z, i - 1));
        }
      }
      push(n.x, n.f, n.z, i);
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
    const L = cp.getLength(), seg = Math.max(40, Math.ceil(L * 4));
    const tube = new THREE.Mesh(new THREE.TubeGeometry(cp, seg, .22, 8, false), blueM);
    const halo = new THREE.Mesh(new THREE.TubeGeometry(cp, seg, .5, 8, false), haloM); halo.renderOrder = 4;
    const ghost = new THREE.Mesh(new THREE.TubeGeometry(cp, seg, .2, 8, false), ghostM); ghost.renderOrder = 9;
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
    const nd = Math.max(1, Math.floor(L / .8));
    const dash = new THREE.InstancedMesh(GEO.box, dashM, nd); dash.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const a = pts[pts.length - 1], b = pts[pts.length - 2], dir = a.clone().sub(b).normalize();
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(.45, 1, 20), blueM);
    arrow.position.copy(a).addScaledVector(dir, -.9); arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    scene.add(tube, halo, ghost, dash, arrow);
    RT = { pts, ni, L, seg, tube, halo, ghost, dash, arrow, nd, cum, t: 0, born: performance.now(), objs: [tube, halo, ghost, dash, arrow] };
    setReveal(0);
  }
  const at = (s, out) => { const c = RT.cum; let i = 1; while (i < c.length - 1 && c[i] < s) i++; const t = (s - c[i - 1]) / ((c[i] - c[i - 1]) || 1); out.lerpVectors(RT.pts[i - 1], RT.pts[i], Math.min(1, Math.max(0, t))); return i; };
  const dmx = new THREE.Matrix4(), dq = new THREE.Quaternion(), dp = new THREE.Vector3(), dsc = new THREE.Vector3(.1, .07, .32), Z = new THREE.Vector3(0, 0, 1), dd = new THREE.Vector3();
  function updateDashes(now) {
    if (!RT || !RT.dash.visible) return;
    const off = (now / 1000 * 1.6) % .8;
    for (let k = 0; k < RT.nd; k++) {
      const s = (k * .8 + off) % RT.L, i = at(s, dp);
      dd.copy(RT.pts[i]).sub(RT.pts[i - 1]).normalize(); dq.setFromUnitVectors(Z, dd); dp.y += .16;
      dmx.compose(dp, dq, dsc); RT.dash.setMatrixAt(k, dmx);
    }
    RT.dash.instanceMatrix.needsUpdate = true;
  }

  /* ---------- camera: orbit around a target ---------- */
  const O = { t: new THREE.Vector3(W / 2, 6, D / 2), th: TH0, ph: PH0, r: 200 };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function applyCam() { const s = Math.sin(O.ph); cam.position.set(O.t.x + O.r * s * Math.sin(O.th), O.t.y + O.r * Math.cos(O.ph), O.t.z + O.r * s * Math.cos(O.th)); cam.lookAt(O.t); }
  let TW = null; const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  function fly(t, r, th, ph, dur) {
    th = th == null ? O.th : th; ph = ph == null ? O.ph : ph;
    while (th - O.th > Math.PI) th -= 2 * Math.PI; while (O.th - th > Math.PI) th += 2 * Math.PI;
    TW = { t0: O.t.clone(), t1: t, r0: O.r, r1: r, a0: O.th, a1: th, b0: O.ph, b1: ph, s: performance.now(), d: reduce.matches ? 1 : (dur || 1100) };
  }
  function frameBox(b) {
    const c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
    const rad = Math.max(sz.x, sz.z * 1.5, sz.y * 1.5) * .5 + 4;
    fly(c, rad / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) / Math.min(1.35, cam.aspect) * 1.12, TH0, PH0);
  }
  const allBox = new THREE.Box3(new THREE.Vector3(-2, -.5, -1), new THREE.Vector3(W + 2, 3 * EX + IW, D + 5));
  const floorBox = f => new THREE.Box3(new THREE.Vector3(-1, yOf(f) - .5, -1), new THREE.Vector3(W + 1, yOf(f) + IW, D + 3));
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
    if (ptrs.size === 1) { if (e.buttons & 2 || e.shiftKey) pan(dx, dy); else { O.th -= dx * .006; O.ph = clamp(O.ph - dy * .005, .15, 1.42); } }
    else if (ptrs.size === 2 && pinch) { const n = pinchInfo(); O.r = clamp(O.r * pinch.d / n.d, 8, 260); pan(n.x - pinch.x, n.y - pinch.y); pinch = n; }
  });
  const ray = new THREE.Raycaster();
  cv.addEventListener('pointerup', e => {
    if (down && ptrs.size === 1 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) {
      const rc = cv.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2((e.clientX - rc.left) / rc.width * 2 - 1, -(e.clientY - rc.top) / rc.height * 2 + 1), cam);
      const objs = FLOORS.filter(f => FL[f].g.visible).flatMap(f => [...FL[f].floors, ...FL[f].blockers]);
      const hit = ray.intersectObjects(objs, false)[0];
      if (hit && hit.object.userData.floor) {
        const r = roomAt(hit.object.userData.floor, hit.point.x, hit.point.z);
        if (r && r.id !== S.to) { S.to = r.id; setTimeout(go); }
      }
    }
    ptrs.delete(e.pointerId); down = null; if (ptrs.size < 2) pinch = null;
  });
  cv.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); down = null; pinch = null; });
  cv.addEventListener('wheel', e => { e.preventDefault(); TW = null; O.r = clamp(O.r * Math.exp(e.deltaY * .0012), 8, 260); }, { passive: false });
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
    if (RT && RT.t < 1) { RT.t = Math.min(1, (now - RT.born) / 1600); setReveal(RT.t); }
    updateDashes(now);
    if (WK.on && RT) {
      WK.s += dt * 7; const s = Math.min(WK.s, RT.L), i = at(s, walker.position);
      O.t.lerp(walker.position, .1); O.r += (Math.min(O.r, 30) - O.r) * .05;
      markStep(RT.ni[i - 1]);
      if (s >= RT.L) { WK.on = false; walkBtn.textContent = 'Walk again'; }
    }
    destPin.position.y = destPin.userData.y + Math.sin(now / 400) * .25;
    glowMat.opacity = .18 + .08 * Math.sin(now / 350);
    applyCam();
    for (const t of faceRings) {
      if (!t.parent || !t.parent.parent || !t.parent.parent.visible) continue;
      t.parent.getWorldPosition(wp); tmp.copy(cam.position).sub(wp).sub(t.userData.c).normalize();
      t.position.copy(t.userData.c).addScaledVector(tmp, .8); t.quaternion.copy(cam.quaternion);
    }
    if (S.path && destPin.parent && destPin.parent.visible) { destPin.getWorldPosition(wp); wp.y += 2.9; place(dc, wp); } else dc.style.display = 'none';
    if (S.path && startPin.parent && startPin.parent.visible) { startPin.getWorldPosition(wp); wp.y += 2.9; place(scd, wp); } else scd.style.display = 'none';
    for (const c of chips) place(c.el, c.p);
    ren.render(scene, cam);
  }
  requestAnimationFrame(tick);

  function refreshChips() {
    rcs.innerHTML = ''; chips = [];
    if (S.view === 'all') return;
    for (const r of R.filter(r => r.f === S.view && r.type !== 'stairs' && r.id !== S.to)) {
      const el = document.createElement('div'); el.className = 'rc'; el.textContent = r.num || r.name; rcs.appendChild(el);
      chips.push({ el, p: new THREE.Vector3(r.cx, yOf(r.f) + IW + .5, r.cz) });
    }
  }


  /* ---------- day / night (follows the page's light or dark theme) ---------- */
  for (const k in MAT) { const m = MAT[k]; m.userData.c = m.color.clone(); m.userData.e = m.envMapIntensity; }
  const EXT = ['paving', 'grass', 'asphalt', 'hedge', 'crown', 'trunk', 'curb', 'line', 'lamp', 'flagB', 'flagW', 'flagG', 'flagR'];
  const BLD = ['wall', 'white', 'slab', 'plinth', 'frame', 'stair'];
  const FLOORS_M = ['floorWood', 'floorTile', 'floorCarpet', 'floorVinyl'];
  const INTERIOR = ['wood', 'woodDark', 'top', 'fabric', 'fabric2', 'cab', 'book', 'leaf', 'pot', 'door', 'whiteboard', 'part', 'rug', 'dark'];
  const warm = lin(0xffd9a6), nightGlass = lin(0x1b2b52);
  let night = null;
  function applyTheme3D() {
    const dk = A.isDark();
    if (dk === night) return; night = dk;
    ren.toneMappingExposure = dk ? 1.05 : .82;
    hemi.color.copy(lin(dk ? 0x4a5f9e : 0xe4eeff)); hemi.groundColor.copy(lin(dk ? 0x0b1124 : 0x8f9a86)); hemi.intensity = dk ? .55 : (hasEnv ? .22 : .8);
    sun.color.copy(lin(dk ? 0x9fb3ff : 0xffecd2)); sun.intensity = dk ? .5 : (hasEnv ? 1.55 : 1.3);
    scene.fog.color.copy(lin(dk ? 0x0e1838 : 0xe9f0f8));
    MAT.ground.color.copy(lin(dk ? 0x141b33 : 0xb9c3cc));
    for (const k in MAT) { const m = MAT[k]; m.envMapIntensity = m.userData.e * (dk ? .3 : 1); }
    for (const k of EXT) MAT[k].color.copy(MAT[k].userData.c).multiplyScalar(dk ? .32 : 1);
    for (const k of BLD) { const m = MAT[k]; m.color.copy(m.userData.c).multiplyScalar(dk ? .62 : 1); m.emissive.copy(dk ? warm : new THREE.Color(0)); m.emissiveIntensity = dk ? .05 : 0; }
    for (const k of FLOORS_M) { const m = MAT[k]; m.emissiveMap = dk ? m.map : null; m.emissive.copy(dk ? warm : new THREE.Color(0)); m.emissiveIntensity = dk ? .28 : 0; m.needsUpdate = true; }
    for (const k of INTERIOR) { const m = MAT[k]; m.emissive.copy(dk ? m.userData.c : new THREE.Color(0)); m.emissiveIntensity = dk ? .22 : 0; }
    MAT.pane.emissive.copy(dk ? lin(0xffc46e) : new THREE.Color(0)); MAT.pane.emissiveIntensity = dk ? .75 : 0;
    MAT.glass.color.copy(dk ? nightGlass : MAT.glass.userData.c);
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
      const d = byId[S.to], fg = FL[d.f].g, y0 = yOf(d.f);
      glow.scale.set(d.x1 - d.x0 - .35, IW, 7.65); glow.position.set(d.cx, y0 + IW / 2, d.cz); fg.add(glow);
      destPin.position.set(d.cx, y0 + IW + 1.6, d.cz); destPin.userData.y = destPin.position.y; fg.add(destPin);
      const s = N[S.path[0]]; startPin.position.set(s.x, yOf(s.f), s.z); FL[s.f].g.add(startPin);
      dc.innerHTML = `${esc(d.num ? 'Room ' + d.num : d.name)}<small>Floor ${d.f}</small>`;
      scd.textContent = s.t === 'ext' ? 'Main entrance' : (s.r.num ? 'Room ' + s.r.num : s.r.name);
      drawRoute();
    },
    view(frame) {
      const v = S.view;
      for (const f of FLOORS) FL[f].g.visible = v === 'all' || f <= v;
      refreshChips();
      if (frame) frameBox(v === 'all' ? allBox : floorBox(v));
    },
    stop() { WK.on = false; WK.paused = false; walker.visible = false; },
    walk() {
      if (!RT) return;
      if (RT.t < 1) { RT.t = 1; setReveal(1); }
      TW = null;
      if (!WK.paused) WK.s = 0;
      WK.on = true; WK.paused = false; walker.visible = true; walkBtn.textContent = 'Walking…';
      if (S.view !== 'all') { S.view = 'all'; syncFloorButtons(); this.view(false); }
    },
    focus(idx) {
      if (!RT) return;
      const k = RT.ni.indexOf(idx), p = (k < 0 ? RT.pts[RT.pts.length - 1] : RT.pts[k]).clone();
      const f = N[S.path[idx]].f;
      if (S.view !== 'all' && f > S.view) { S.view = 'all'; syncFloorButtons(); this.view(false); }
      fly(p, 32, O.th, O.ph, 900);
    }
  };
};
