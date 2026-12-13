/* ADTI Navigator: the 3D view of one building at a time (three.js r128).
   Loaded after vendor/three.min.js (and optionally vendor/RoomEnvironment.js).
   window.ADTI_init3D(app) returns the view interface; setBuilding(id) builds just that building. */
window.ADTI_init3D = function (A) {
  'use strict';
  const { S, R, N, byId, BLD, BLOCKS, SLOTS, DOORS, EX, toXZ, stage, walkBtn, go, markStep, syncFloorButtons, esc } = A;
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
  scene.fog = new THREE.Fog(lin(0xe9f0f8), 300, 1100);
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
  const sm = mobile ? 1024 : 2048; sun.shadow.mapSize.set(sm, sm);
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
    metal: canvasTex(256, 256, (x, n) => {
      x.fillStyle = '#8c949d'; x.fillRect(0, 0, n, n);
      for (let c = 0; c < n; c += 16) { x.fillStyle = 'rgba(255,255,255,.16)'; x.fillRect(c, 0, 3, n); x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(c + 12, 0, 3, n); }
      noise(x, n, 900, 'rgba(0,0,0,.06)', 'rgba(255,255,255,.06)');
    }),
    solar: canvasTex(256, 256, (x, n) => {
      x.fillStyle = '#c9ced6'; x.fillRect(0, 0, n, n);
      for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) {
        const X = c * 128 + 4, Y = r * 64 + 4; x.fillStyle = '#1d2b45'; x.fillRect(X, Y, 120, 56);
        x.strokeStyle = 'rgba(140,170,220,.35)'; x.lineWidth = 1;
        for (let k = 1; k < 6; k++) { x.beginPath(); x.moveTo(X + k * 20, Y); x.lineTo(X + k * 20, Y + 56); x.stroke(); }
        for (let k = 1; k < 3; k++) { x.beginPath(); x.moveTo(X, Y + k * 19); x.lineTo(X + 120, Y + k * 19); x.stroke(); }
      }
    }),
    shell: canvasTex(256, 256, (x, n) => {
      x.fillStyle = '#d7b67e'; x.fillRect(0, 0, n, n); noise(x, n, 1400, 'rgba(0,0,0,.05)', 'rgba(255,255,255,.06)');
      x.fillStyle = '#efe4cb'; x.fillRect(56, 60, 144, 136); x.fillStyle = '#4c6075'; x.fillRect(64, 68, 128, 120);
      x.fillStyle = 'rgba(255,255,255,.2)'; x.fillRect(64, 68, 128, 38); x.fillStyle = '#efe4cb'; x.fillRect(126, 68, 4, 120);
      x.fillStyle = 'rgba(0,0,0,.1)'; x.fillRect(0, n - 8, n, 8);
    }),
    shellW: canvasTex(256, 256, (x, n) => {
      x.fillStyle = '#f2f3f5'; x.fillRect(0, 0, n, n); x.fillStyle = '#a5acb5'; x.fillRect(0, 0, 30, n); x.fillRect(n - 30, 0, 30, n);
      x.fillStyle = '#3d4a5a'; x.fillRect(58, 56, 140, 144); x.fillStyle = 'rgba(255,255,255,.22)'; x.fillRect(58, 56, 140, 48);
      x.fillStyle = '#c8cdd4'; x.fillRect(0, n - 14, n, 14);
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
    facade: std(0xd9b880, { r: .9, e: .5 }), cornice: std(0xf6f1e8, { r: .7 }), roof: std(0xffffff, { r: .8, map: TEX.roof }), skylight: std(0x2a3442, { r: .15, m: .4, e: 1.2 }),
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
    shell: std(0xffffff, { r: .85, map: TEX.shell, e: .5 }), shellW: std(0xffffff, { r: .7, map: TEX.shellW, e: .6 }),
    roofTile: std(0xffffff, { r: .78, map: TEX.roof }), roofMetal: std(0xffffff, { r: .5, m: .35, map: TEX.metal, e: .9 }),
    roofFlat: std(0x9aa0a8, { r: .95 }), gable: std(0xd9b880, { r: .9, e: .5 }), solar: std(0xffffff, { r: .2, m: .45, map: TEX.solar, e: 1.2 }), gutter: std(0x6f767f, { r: .4, m: .6 }),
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

  /* ---------- one building at a time ---------- */
  const FLOORMAT = { class: 'floorWood', library: 'floorWood', hall: 'floorWood', office: 'floorCarpet', lab: 'floorVinyl', wc: 'floorTile', food: 'floorTile', service: 'floorTile' };
  const FLOORSCALE = { floorWood: 3, floorTile: 2.4, floorCarpet: 2, floorVinyl: 2 };
  let CUR = null;   // { bid, root, fl: {f: group}, box, pick: [] }

  function gapsFor(blk, f, key) {
    const g = [];
    for (const x of blk.anchors || []) if (x.k === 'wing' && (x.side === 'lo' ? 'c0' : 'c1') === key) { const w = BLOCKS.find(b => b.id === x.w); if (w && f <= w.floors) g.push([x.a0, x.a1, 'open']); }
    if (f === 1) {
      for (const d of DOORS) if (d.blk === blk && d.side !== 'end' && (d.side === 'lo' ? 'c0' : 'c1') === key) g.push([d.a - 1.3, d.a + 1.3, 'door']);
      if (blk.id === 'eS' && key === 'a1') { const cm = window.ADTI_GEO.corr(blk).mid; g.push([cm - 1.3, cm + 1.3, 'door']); }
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


  function disposeTree(o) { o.traverse(n => { if (n.geometry && !Object.values(GEO).includes(n.geometry)) n.geometry.dispose(); }); }
  function buildBuilding(bid) {
    const root = new THREE.Group(), fl = {}, pick = [], box = new THREE.Box3();
    const blocks = BLOCKS.filter(b => b.b === bid);
    const group = f => { if (!fl[f]) { const g = new THREE.Group(); g.userData.batch = batch(); g.userData.rects = {}; root.add(g); fl[f] = g; } return fl[f]; };
    for (const blk of blocks) {
      const r0 = AC(blk, blk.a0, blk.a1, blk.c0, blk.c1);
      box.union(new THREE.Box3(new THREE.Vector3(r0[0], GY, r0[2]), new THREE.Vector3(r0[1], blk.floors * EX, r0[3])));
      for (let f = 1; f <= blk.floors; f++) {
        const g = group(f), b = g.userData.batch, rects = g.userData.rects, y0 = (f - 1) * EX;
        const sb = f === 1 ? GY : y0 - .3, slabMat = f === 1 ? 'plinth' : 'slab';
        const slabAC = (a0, a1, c0, c1) => { const r = AC(blk, a0, a1, c0, c1); b.box(slabMat, r[0], r[1], sb, y0, r[2], r[3]); };
        const add = (k, r) => (rects[k] || (rects[k] = [])).push(r);
        for (const key of ['c0', 'c1', 'a0', 'a1']) { if ((blk.joins || []).includes(key)) continue; outerWall(blk, f, key, b); }
        if (blk.open) {
          slabAC(blk.a0, blk.a1, blk.c0, blk.c1);
          SLOTS.filter(s => s.blk === blk && s.f === f).forEach((s, i) => {
            add(FLOORMAT[s.r.type] || 'floorTile', AC(blk, s.a0 + .05, s.a1 - .05, blk.c0 + .05, blk.c1 - .05));
            if (i) { const cm = (blk.c0 + blk.c1) / 2; for (const [c0, c1] of [[blk.c0, cm - .8], [cm + .8, blk.c1]]) { const w = AC(blk, s.a0 - WT / 2, s.a0 + WT / 2, c0, c1); b.box('wall', w[0], w[1], y0, y0 + IW, w[2], w[3]); } }
            furnish(s, y0, b);
          });
          continue;
        }
        const CR = window.ADTI_GEO.corr(blk), cLo = CR.c0, cHi = CR.c1;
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
              add(s.k === 'room' ? (FLOORMAT[s.r.type] || 'floorTile') : 'floorTile', AC(blk, s.a0 + pad, s.a1 - pad, s.c0 + pad, s.c1 - pad));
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
    for (const f in fl) {
      const g = fl[f]; g.userData.batch.build(g);
      for (const k in g.userData.rects) { const m = flat(g, g.userData.rects[k], (f - 1) * EX + .012, k, FLOORSCALE[k]); m.userData.floor = +f; pick.push(m); }
      delete g.userData.batch; delete g.userData.rects;
    }
    /* a simple setting: paving round the building, a lawn and a few trees */
    const env = new THREE.Group(); root.add(env);
    const bx0 = box.min.x - 7, bx1 = box.max.x + 7, bz0 = box.min.z - 7, bz1 = box.max.z + 7;
    flat(env, [[bx0, bx1, bz0, bz1]], GY - .004, 'paving', 3.2);
    const e = batch();
    e.build(env);
    const roof = buildRoof(bid, blocks); root.add(roof);
    const top = blocks.reduce((m, b) => Math.max(m, b.floors * EX + .35 + roofH(bid, b)), 0);
    box.max.y = Math.max(box.max.y, top);
    const frost = buildFrost(bid, fl);
    return { bid, root, fl, box, pick, roof, top, frost };
  }

  /* ---------- other buildings: simple outside shells (real colours on the campus view, frosted around a building) ---------- */
  const blurM = new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: .42, depthWrite: false }); blurM.color.copy(lin(0xffffff));
  const blurRoofM = new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: .5, depthWrite: false, side: THREE.DoubleSide }); blurRoofM.color.copy(lin(0xe6e9ee));
  function shellGeo(blocks) {
    const pos = [], uv = [];
    for (const blk of blocks) {
      const h = blk.floors * EX + .35, [x0, x1, z0, z1] = AC(blk, blk.a0, blk.a1, blk.c0, blk.c1), y0 = GY;
      const quad = (ax, az, bx, bz) => { const L = Math.hypot(bx - ax, bz - az) / 4, V0 = y0 / EX, V1 = h / EX; pos.push(ax, y0, az, bx, y0, bz, bx, h, bz, ax, y0, az, bx, h, bz, ax, h, az); uv.push(0, V0, L, V0, L, V1, 0, V0, L, V1, 0, V1); };
      quad(x0, z1, x1, z1); quad(x1, z1, x1, z0); quad(x1, z0, x0, z0); quad(x0, z0, x0, z1);
    }
    return triGeo(pos, uv);
  }
  const bldTop = bid => BLOCKS.filter(b => b.b === bid).reduce((m, b) => Math.max(m, b.floors * EX + .35 + roofH(bid, b)), 0);
  function bldCenter(bid) { const bb = BLOCKS.filter(b => b.b === bid); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const b of bb) { const r = AC(b, b.a0, b.a1, b.c0, b.c1); x0 = Math.min(x0, r[0]); x1 = Math.max(x1, r[1]); z0 = Math.min(z0, r[2]); z1 = Math.max(z1, r[3]); } return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, x0, x1, z0, z1 }; }
  function buildShell(bid, blur) {
    const blocks = BLOCKS.filter(b => b.b === bid), g = new THREE.Group();
    const wall = new THREE.Mesh(shellGeo(blocks), blur ? blurM : (bid === 'ndorm' ? MAT.shellW : MAT.shell));
    wall.castShadow = wall.receiveShadow = !blur; wall.userData.bid = bid; wall.renderOrder = blur ? 5 : 0; g.add(wall);
    const roof = buildRoof(bid, blocks);
    roof.traverse(o => { if (o.isMesh) { o.userData.bid = bid; if (blur) { o.material = blurRoofM; o.castShadow = false; o.renderOrder = 5; } } });
    g.add(roof);
    return { g, pick: [wall, ...roof.children.filter(o => o.isMesh)] };
  }
  const blabEl = () => $('#blabs');
  function makeLabels(bids) {
    blabEl().innerHTML = '';
    return bids.map(bid => {
      const B = BLD[bid], el = document.createElement(B.closed ? 'div' : 'button'), c = bldCenter(bid);
      el.className = 'bl' + (B.closed ? '' : ' tapbl'); el.textContent = bid === 'ndorm' ? 'New dormitory · not open yet' : (bid === 'eco' ? 'Economics' : B.short);
      if (!B.closed) { el.type = 'button'; el.title = 'Open ' + B.name; el.addEventListener('click', () => A.openTab(bid)); }
      blabEl().appendChild(el);
      return { el, p: new THREE.Vector3(c.x, bldTop(bid) + 2.5, c.z) };
    });
  }
  /* the whole campus ground: grass, roads, car park, stadium and trees */
  function buildCampusGround() {
    const g = new THREE.Group(), e = batch(), tr = rng(99), greens = [0x4f9d43, 0x5aae4c, 0x468f3c, 0x63b552, 0x3f8a39];
    flat(g, [[-30, 215, -118, 104]], GY - .03, 'grass', 4);
    const ROADS = [[-80, 300, 106, 132], [105, 115, -38, 106], [-8, 128, -38, -32], [121, 127, -104, -38], [115, 198, 70, 78], [-8, 105, 52, 59], [-8, -1, -38, 52], [115, 174, 13, 18], [168, 173, -12, 13]];
    flat(g, ROADS, GY - .02, 'asphalt', 6);
    flat(g, [[118, 194, 63, 70], [118, 194, 78, 82], [97, 105, 96, 106], [115, 122, 96, 106]], GY - .018, 'paving', 3.2);
    const ST = A.GEO_STADIUM, rot = ST.rot * Math.PI / 180, sg = new THREE.Group(); sg.position.set(ST.x, GY - .01, ST.z); sg.rotation.y = -rot;
    const ell = (rx, rz, mat, y) => { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 72).rotateX(-Math.PI / 2), MAT[mat]); m.scale.set(rx, 1, rz); m.position.y = y; m.receiveShadow = true; sg.add(m); };
    ell(ST.rx + 3, ST.rz + 3, 'track', 0); ell(ST.rx - 3, ST.rz - 3, 'field', .01);
    const pl = (x, z, w, d, mat) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), MAT[mat]); m.position.set(x, .02, z); m.receiveShadow = true; sg.add(m); };
    pl(-21, 0, 30, 34, 'pitch'); pl(12, 0, 30, 34, 'pitch'); pl(36, 0, 10, 16, 'court');
    g.add(sg);
    const roadHit = (x, z) => ROADS.concat([[116, 196, 61, 84]]).some(([a, b, c, d]) => x > a - 2 && x < b + 2 && z > c - 2 && z < d + 2);
    const bldHit = (x, z) => BLOCKS.some(b => { const r = AC(b, b.a0, b.a1, b.c0, b.c1); return x > r[0] - 6 && x < r[1] + 6 && z > r[2] - 6 && z < r[3] + 6; });
    const stHit = (x, z) => { const dx = x - ST.x, dz = z - ST.z, c = Math.cos(rot), s2 = Math.sin(rot), u = dx * c + dz * s2, v = -dx * s2 + dz * c; return (u / (ST.rx + 6)) ** 2 + (v / (ST.rz + 6)) ** 2 < 1; };
    for (let x = -26; x < 212; x += 8) for (let z = -114; z < 100; z += 8) {
      const X = x + (tr() - .5) * 5, Z = z + (tr() - .5) * 5;
      if (roadHit(X, Z) || bldHit(X, Z) || stHit(X, Z) || tr() < .35) continue;
      const k = .8 + tr() * .4, i = Math.abs((X * 13 + Z * 7) | 0);
      e.add('cyl', 'trunk', X, GY + 1.1 * k, Z, .4 * k, 2.2 * k, .4 * k);
      e.add('crown', 'crown', X, GY + 3.4 * k, Z, 3.8 * k, 3.3 * k, 3.8 * k, greens[i % 5], i);
      e.add('crown', 'crown', X + .8 * k, GY + 4.3 * k, Z - .5 * k, 2.6 * k, 2.4 * k, 2.6 * k, greens[(i + 2) % 5], i * 2);
    }
    e.build(g);
    return g;
  }
  function buildCampus() {
    const root = new THREE.Group(), pick = [];
    for (const bid in BLD) { const sh = buildShell(bid, false); root.add(sh.g); pick.push(...sh.pick); }
    const box = new THREE.Box3(new THREE.Vector3(-15, 0, -110), new THREE.Vector3(205, 36, 100));
    return { bid: 'campus', root, fl: {}, box, pick: [], ctxPick: pick, roof: new THREE.Group(), top: 36, frost: {}, labels: makeLabels(Object.keys(BLD)) };
  }

  /* ---------- outside: real roofs (red tiles on Economics, metal sheets elsewhere, solar panels where the satellite shows them) ---------- */
  const ROOF = { eco: { mat: 'roofTile', solar: ['eS'] }, ibkt: { mat: 'roofMetal', solar: ['ib'] }, irc: { mat: 'roofMetal' }, acc: { mat: 'roofMetal' }, cafe: { flat: true }, dorm: { mat: 'roofMetal', solar: ['dm'] }, ndorm: { flat: true } };
  const ROOFM = ['roofTile', 'roofMetal', 'roofFlat', 'solar', 'gable', 'gutter'];
  const roofH = (bid, b) => (ROOF[bid] || {}).flat ? .3 : Math.min(4.2, (b.c1 - b.c0 + 1.2) * .28);
  function triGeo(pos, uv) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g; }
  function buildRoof(bid, blocks) {
    const g = new THREE.Group(), st = ROOF[bid] || { mat: 'roofMetal' }, b = batch();
    const slopes = [], sUV = [], gab = [], gUV = [], sol = [], solUV = [];
    for (const blk of blocks) {
      const y = blk.floors * EX + .35, o = .6;
      if (st.flat) {
        const r = AC(blk, blk.a0 - .2, blk.a1 + .2, blk.c0 - .2, blk.c1 + .2);
        b.box('roofFlat', r[0], r[1], y - .1, y + .15, r[2], r[3]);
        for (const [a0, a1, c0, c1] of [[blk.a0 - .2, blk.a1 + .2, blk.c0 - .2, blk.c0 + .15], [blk.a0 - .2, blk.a1 + .2, blk.c1 - .15, blk.c1 + .2], [blk.a0 - .2, blk.a0 + .15, blk.c0, blk.c1], [blk.a1 - .15, blk.a1 + .2, blk.c0, blk.c1]]) { const q = AC(blk, a0, a1, c0, c1); b.box('gutter', q[0], q[1], y, y + .7, q[2], q[3]); }
        continue;
      }
      const h = roofH(bid, blk), a0 = blk.a0 - o, a1 = blk.a1 + o, c0 = blk.c0 - o, c1 = blk.c1 + o, cm = (blk.c0 + blk.c1) / 2;
      const P = (a, c, yy) => { const p = toXZ(blk, a, c); return [p.x, yy, p.z]; };
      const E00 = P(a0, c0, y), E10 = P(a1, c0, y), E01 = P(a0, c1, y), E11 = P(a1, c1, y), R0 = P(a0, cm, y + h), R1 = P(a1, cm, y + h);
      const sl = Math.hypot(h, (c1 - c0) / 2), T = 3.5;
      const tri = (arr, uvs, A, B, C, ua, ub, uc) => { arr.push(...A, ...B, ...C); uvs.push(...ua, ...ub, ...uc); };
      tri(slopes, sUV, E00, E10, R1, [a0 / T, 0], [a1 / T, 0], [a1 / T, sl / T]); tri(slopes, sUV, E00, R1, R0, [a0 / T, 0], [a1 / T, sl / T], [a0 / T, sl / T]);
      tri(slopes, sUV, E01, R0, R1, [a0 / T, 0], [a0 / T, sl / T], [a1 / T, sl / T]); tri(slopes, sUV, E01, R1, E11, [a0 / T, 0], [a1 / T, sl / T], [a1 / T, 0]);
      const G00 = P(blk.a0, blk.c0, y), G01 = P(blk.a0, blk.c1, y), G10 = P(blk.a1, blk.c0, y), G11 = P(blk.a1, blk.c1, y), Q0 = P(blk.a0, cm, y + h - .25), Q1 = P(blk.a1, cm, y + h - .25);
      if (!(blk.joins || []).includes('a0')) tri(gab, gUV, G00, Q0, G01, [0, 0], [.5, .5], [1, 0]);
      if (!(blk.joins || []).includes('a1')) tri(gab, gUV, G10, G11, Q1, [0, 0], [1, 0], [.5, .5]);
      for (const [ca, cb] of [[c0, c0 + .15], [c1 - .15, c1]]) { const q = AC(blk, a0, a1, ca, cb); b.box('gutter', q[0], q[1], y - .16, y, q[2], q[3]); }
      if ((st.solar || []).includes(blk.id)) {
        const yy = c => y + h * (1 - (c - cm) / (c1 - cm)) + .09, s0 = cm + (c1 - cm) * .18, s1 = cm + (c1 - cm) * .82, A0 = blk.a0 + 2, A1 = blk.a1 - 2, W = 4;
        const S0 = P(A0, s0, yy(s0)), S1 = P(A1, s0, yy(s0)), S2 = P(A1, s1, yy(s1)), S3 = P(A0, s1, yy(s1)), L = (A1 - A0) / W, D = Math.hypot(s1 - s0, yy(s0) - yy(s1)) / W;
        tri(sol, solUV, S0, S1, S2, [0, 0], [L, 0], [L, D]); tri(sol, solUV, S0, S2, S3, [0, 0], [L, D], [0, D]);
      }
    }
    const mk = (pos, uv, mat) => { if (!pos.length) return; const m = new THREE.Mesh(triGeo(pos, uv), MAT[mat]); m.castShadow = true; m.receiveShadow = true; g.add(m); };
    mk(slopes, sUV, st.mat); mk(gab, gUV, 'gable'); mk(sol, solUV, 'solar');
    b.build(g);
    return g;
  }
  for (const k of ROOFM) MAT[k].side = THREE.DoubleSide;

  /* ---------- inside: frosted boxes over the rooms that don't matter for this route ---------- */
  const frostM = new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: .74, depthWrite: false }); frostM.color.copy(lin(0xf3f5f8));
  function buildFrost(bid, fl) {
    const out = {}, mx = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc3 = new THREE.Vector3();
    for (const f in fl) {
      const rooms = R.filter(r => r.b === bid && r.f === +f && r.kind === 'room' && r.x1 != null);
      if (!rooms.length) continue;
      const im = new THREE.InstancedMesh(GEO.box, frostM, rooms.length); im.renderOrder = 6; im.visible = false;
      const base = rooms.map((r, i) => { p.set((r.x0 + r.x1) / 2, (f - 1) * EX + IW / 2 + .03, (r.z0 + r.z1) / 2); sc3.set(Math.max(.2, r.x1 - r.x0 - .08), IW + .1, Math.max(.2, r.z1 - r.z0 - .08)); const m = new THREE.Matrix4().compose(p, q, sc3); im.setMatrixAt(i, m); return m; });
      fl[f].add(im); out[f] = { im, ids: rooms.map(r => r.id), base };
    }
    return out;
  }
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  function applyFrost() {
    if (!CUR) return;
    const on = MODE.inside && !!S.path && S.path.some(id => N[id].b === CUR.bid), keep = new Set([S.to]);
    const s0 = S.path && N[S.path[0]]; if (s0 && s0.r) keep.add(s0.r.id);
    for (const f in CUR.frost) { const F = CUR.frost[f]; F.im.visible = on; if (!on) continue; F.ids.forEach((id, i) => F.im.setMatrixAt(i, keep.has(id) ? ZERO : F.base[i])); F.im.instanceMatrix.needsUpdate = true; }
  }

  /* ---------- step 1 outside, step 2 inside ---------- */
  const MODE = { inside: false, anim: null, enterT: null };
  const inout = $('#inout');
  function updateInOut() { if (!inout) return; inout.textContent = MODE.inside ? 'See outside' : 'Go inside'; inout.classList.toggle('pulse', !MODE.inside && !!S.path && !!CUR && S.path.some(id => N[id].b === CUR.bid)); }
  function setInside(v, frame) {
    clearTimeout(MODE.enterT);
    if (!CUR) { MODE.inside = v; return; }
    if (v !== MODE.inside) {
      MODE.inside = v;
      CUR.roof.visible = true;
      MODE.anim = { dir: v ? 1 : -1, s: performance.now() };
      for (const k of ROOFM) { MAT[k].transparent = true; MAT[k].needsUpdate = true; }
      if (reduce.matches) MODE.anim.s -= 10000;
    }
    applyVisibility(); refreshChips(); applyFrost(); placeDest(); updateInOut();
    if (frame) frameBox(S.view === 'all' ? CUR.box : floorBox(S.view));
  }
  function animRoof(now) {
    const a = MODE.anim; if (!a || !CUR) return;
    const k = Math.min(1, (now - a.s) / 750), e = k * k * (3 - 2 * k), t = a.dir > 0 ? e : 1 - e;
    CUR.roof.position.y = t * 9;
    for (const m of ROOFM) MAT[m].opacity = 1 - t;
    if (k >= 1) {
      MODE.anim = null; CUR.roof.visible = !MODE.inside;
      for (const m of ROOFM) { MAT[m].opacity = 1; MAT[m].transparent = false; MAT[m].needsUpdate = true; }
    }
  }
  function placeDest() {
    if (!CUR || !destPin.parent) return;
    const d = byId[S.to]; if (!d || d.b !== CUR.bid) return;
    if (MODE.inside) { const fg = CUR.fl[d.f]; fg.add(destPin); destPin.position.set(d.cx, (d.f - 1) * EX + IW + 1.4, d.cz); if (glow.userData.f) CUR.fl[glow.userData.f].add(glow); }
    else { CUR.root.add(destPin); destPin.position.set(d.cx, CUR.top + 2.2, d.cz); if (glow.parent) glow.parent.remove(glow); }
    destPin.userData.y = destPin.position.y;
  }
  function enterSoon() {
    clearTimeout(MODE.enterT);
    if (!CUR || MODE.inside) return;
    MODE.enterT = setTimeout(() => {
      if (!CUR || WK.on) return;
      const d = byId[S.to];
      if (d && d.b === CUR.bid) { S.view = d.f; A.syncFloorButtons(); }
      setInside(true, true);
    }, reduce.matches ? 400 : 1900);
  }
  function setBuilding(bid) {
    if (CUR && CUR.bid === bid) return;
    if (CUR) { scene.remove(CUR.root); disposeTree(CUR.root); CUR = null; }
    blabEl().innerHTML = '';
    if (bid !== 'campus' && (!BLD[bid] || BLD[bid].closed)) return;
    if (bid === 'campus') CUR = buildCampus();
    else {
      CUR = buildBuilding(bid); CUR.ctxPick = [];
      for (const k in BLD) if (k !== bid) { const sh = buildShell(k, true); CUR.root.add(sh.g); CUR.ctxPick.push(...sh.pick); }
      CUR.labels = makeLabels(Object.keys(BLD).filter(k => k !== bid));
    }
    scene.add(CUR.root); if (inout) inout.hidden = bid === 'campus';
    clearTimeout(MODE.enterT); MODE.inside = false; MODE.anim = null; for (const m of ROOFM) { MAT[m].opacity = 1; MAT[m].transparent = false; } updateInOut();
    const c = CUR.box.getCenter(new THREE.Vector3()), sz = CUR.box.getSize(new THREE.Vector3()), r = Math.max(sz.x, sz.z) * .5 + (bid === 'campus' ? 20 : 40);
    sun.target.position.copy(c); sun.position.set(c.x - 60, 140, c.z + 90);
    sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.far = 400; sc.updateProjectionMatrix();
    O.t.copy(c); O.r = bid === 'campus' ? 330 : Math.max(sz.x, sz.z) * 2.6 + 40;
  }
  const roomAt = (f, x, z) => R.find(r => r.b === (CUR && CUR.bid) && r.f === f && x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1);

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
  const walker = new THREE.Group();
  {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, .16, 48), basic(0xffffff)); disc.position.y = .1;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1, .1, 10, 56).rotateX(Math.PI / 2), basic(0x121a2b)); rim.position.y = .18;
    const sh = new THREE.Shape(); sh.moveTo(0, .78); sh.lineTo(.56, -.52); sh.lineTo(0, -.25); sh.lineTo(-.56, -.52); sh.closePath();
    const ag = new THREE.ExtrudeGeometry(sh, { depth: .12, bevelEnabled: false }).rotateX(Math.PI / 2);
    const arrow = new THREE.Mesh(ag, basic(0xc9a24a)); arrow.position.y = .32;
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.6, 48).rotateX(-Math.PI / 2), basic(0xc9a24a, { transparent: true, opacity: .35, depthWrite: false })); ring.position.y = .04; ring.renderOrder = 7;
    disc.castShadow = true; walker.add(disc, rim, arrow, ring); walker.userData.ring = ring; walker.scale.setScalar(1.15);
  }
  walker.visible = false; scene.add(walker);
  /* the visitor's own position from GPS */
  const me = new THREE.Group();
  {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(.7, 24, 16), basic(0x2b7bff)); dot.position.y = .9;
    const rim = new THREE.Mesh(new THREE.SphereGeometry(.88, 24, 16), basic(0xffffff, { side: THREE.BackSide })); rim.position.y = .9;
    const acc = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), basic(0x2b7bff, { transparent: true, opacity: .16, depthWrite: false })); acc.position.y = .08; acc.renderOrder = 7;
    me.add(dot, rim, acc); me.userData.acc = acc; me.visible = false; scene.add(me);
  }



  ov.innerHTML = '<div id="blabs"></div><div class="dc" id="dc"></div><div class="sc" id="sc"></div><div id="rcs"></div>';
  const dc = $('#dc'), scd = $('#sc'), rcs = $('#rcs'); let chips = [];
  const proj = new THREE.Vector3();
  function place(el, p) {
    proj.copy(p).project(cam);
    if (proj.z > 1 || proj.z < -1) { el.style.display = 'none'; return; }
    el.style.display = ''; el.style.left = Math.round((proj.x + 1) / 2 * cv.clientWidth) + 'px'; el.style.top = Math.round((1 - proj.y) / 2 * cv.clientHeight) + 'px';
  }

  /* ---------- route: only the part inside (and just outside) the building on screen ---------- */
  let RT = null;
  ren.localClippingEnabled = true;
  const clipP = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e4);
  const blueM = basic(0x3e67d6, { transparent: true, opacity: .9, clippingPlanes: [clipP] }), haloM = basic(0x9fb4ee, { transparent: true, opacity: .18, depthWrite: false, clippingPlanes: [clipP] });
  const ghostM = basic(0x3e67d6, { transparent: true, opacity: .12, depthTest: false, depthWrite: false, clippingPlanes: [clipP] });
  const dashM = basic(0xffffff, { clippingPlanes: [clipP] });
  const isOut = n => n.t === 'out' || n.t === 'gate' || n.t === 'place';
  const yNode = n => isOut(n) ? GY + .45 : (n.f - 1) * EX + .35;
  function pointsFor(p, idx) {
    const pts = [], ni = [];
    const push = (x, y, z, i) => { const v = new THREE.Vector3(x, y, z); const l = pts[pts.length - 1]; if (l && l.distanceTo(v) < .01) return; pts.push(v); ni.push(i); };
    idx.forEach((i, k) => {
      const n = N[p[i]];
      if (k > 0) {
        const a = N[p[idx[k - 1]]];
        if (a.f !== n.f && n.slot) {
          const s = n.slot, lo = Math.min(a.f, n.f), bw = (2.4 + s.depth) / 2;
          const flp = [[2, 1.15, lo], [7, 1.15, lo + 1], [8, bw, lo + 1], [1, bw, lo + 1]];
          (n.f > a.f ? flp : flp.slice().reverse()).forEach(([aa, bb, f]) => { const q = toXZ(s.blk, s.a0 + aa, s.edge + s.dir * bb); push(q.x, (f - 1) * EX + .35, q.z, idx[k - 1]); });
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
    for (const run of RT.runs) { const c = Math.floor(t * run.seg) * 48; run.tube.geometry.setDrawRange(0, c); run.ghost.geometry.setDrawRange(0, c); run.halo.geometry.setDrawRange(0, c); run.dash.visible = t >= 1; }
    if (RT.arrow) RT.arrow.visible = t >= 1;
  }
  function drawRoute() {
    clearRoute();
    if (!S.path || !CUR) return;
    const p = S.path, bid = CUR.bid, inB = p.map(id => bid === 'campus' ? (isOut(N[id]) || N[id].t === 'edoor') : N[id].b === bid), keep = p.map((_, i) => inB[i] || (i > 0 && inB[i - 1]) || (i < p.length - 1 && inB[i + 1]));
    const runsIdx = []; let curRun = null;
    keep.forEach((k, i) => { if (k) { if (!curRun) { curRun = []; runsIdx.push(curRun); } curRun.push(i); } else curRun = null; });
    const objs = [], runs = [];
    for (const idx of runsIdx) {
      if (idx.length < 2) continue;
      const { pts, ni } = pointsFor(p, idx);
      if (pts.length < 2) continue;
      const cp = new THREE.CurvePath();
      for (let i = 1; i < pts.length; i++) cp.add(new THREE.LineCurve3(pts[i - 1], pts[i]));
      const L = cp.getLength(), seg = Math.max(40, Math.ceil(L * 3));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(cp, seg, .15, 8, false), blueM); tube.renderOrder = 4;
      const halo = new THREE.Mesh(new THREE.TubeGeometry(cp, seg, .34, 8, false), haloM); halo.renderOrder = 4;
      const ghost = new THREE.Mesh(new THREE.TubeGeometry(cp, seg, .12, 8, false), ghostM); ghost.renderOrder = 9;
      const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
      const nd = Math.max(1, Math.floor(L / .9));
      const dash = new THREE.InstancedMesh(GEO.box, dashM, nd); dash.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(tube, halo, ghost, dash); objs.push(tube, halo, ghost, dash);
      runs.push({ pts, ni, cum, L, seg, tube, halo, ghost, dash, nd });
    }
    if (!runs.length) return;
    let arrow = null;
    const lastRun = runs[runs.length - 1], a = lastRun.pts[lastRun.pts.length - 1], b = lastRun.pts[lastRun.pts.length - 2], dir = a.clone().sub(b).normalize();
    if (N[p[p.length - 1]].b === bid) { arrow = new THREE.Mesh(new THREE.ConeGeometry(.38, .9, 20), blueM); arrow.position.copy(a).addScaledVector(dir, -1); arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); scene.add(arrow); objs.push(arrow); }
    const total = runs.reduce((s, r) => s + r.L, 0);
    RT = { runs, objs, arrow, total, t: 0, born: performance.now() };
    setReveal(0);
  }
  const at = (run, s, out) => { const c = run.cum; let i = 1; while (i < c.length - 1 && c[i] < s) i++; const t = (s - c[i - 1]) / ((c[i] - c[i - 1]) || 1); out.lerpVectors(run.pts[i - 1], run.pts[i], Math.min(1, Math.max(0, t))); return i; };
  const dmx = new THREE.Matrix4(), dq = new THREE.Quaternion(), dp = new THREE.Vector3(), dsc = new THREE.Vector3(.07, .05, .26), Z = new THREE.Vector3(0, 0, 1), dd = new THREE.Vector3();
  function updateDashes(now) {
    if (!RT || RT.t < 1) return;
    const off = (now / 1000 * 1.2) % .9;
    for (const run of RT.runs) {
      for (let k = 0; k < run.nd; k++) {
        const s = (k * .9 + off) % run.L, i = at(run, s, dp);
        dd.copy(run.pts[i]).sub(run.pts[i - 1]).normalize(); dq.setFromUnitVectors(Z, dd); dp.y += .13;
        dmx.compose(dp, dq, dsc); run.dash.setMatrixAt(k, dmx);
      }
      run.dash.instanceMatrix.needsUpdate = true;
    }
  }

  /* ---------- camera: orbit around a target ---------- */
  const O = { t: new THREE.Vector3(75, 0, 20), th: TH0, ph: PH0, r: 400 };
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
    const rad = Math.max(sz.x, sz.z * 1.2, sz.y * 1.5) * .5 + 4;
    fly(c, rad / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) / Math.min(1.35, cam.aspect) * 1.02, TH0, PH0);
  }
  const floorBox = f => { const b = CUR.box.clone(); b.min.y = (f - 1) * EX; b.max.y = (f - 1) * EX + IW; return b; };
  const pan = (dx, dy) => { const k = O.r * .0015; O.t.x += (-dx * Math.cos(O.th) - dy * Math.sin(O.th)) * k; O.t.z += (dx * Math.sin(O.th) - dy * Math.cos(O.th)) * k; };

  const WK = { on: false, paused: false, s: 0, follow: true, me: false };

  /* ---------- input ---------- */
  const ptrs = new Map(); let pinch = null, down = null;
  const pinchInfo = () => { const [a, b] = [...ptrs.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  const interrupt = () => { TW = null; WK.me = false; if (WK.on) { WK.on = false; WK.paused = true; walkBtn.textContent = 'Resume walk'; } };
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
    else if (ptrs.size === 2 && pinch) { const n = pinchInfo(); O.r = clamp(O.r * pinch.d / n.d, 8, 700); pan(n.x - pinch.x, n.y - pinch.y); pinch = n; }
  });
  const ray = new THREE.Raycaster();
  const shown = o => { let v = o; while (v) { if (!v.visible) return false; v = v.parent; } return true; };
  cv.addEventListener('pointerup', e => {
    if (CUR && down && ptrs.size === 1 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) {
      const rc = cv.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2((e.clientX - rc.left) / rc.width * 2 - 1, -(e.clientY - rc.top) / rc.height * 2 + 1), cam);
      const hit = ray.intersectObjects(CUR.pick.filter(shown), false)[0], room = hit && roomAt(hit.object.userData.floor, hit.point.x, hit.point.z);
      if (room) { if (room.id !== S.to) { S.to = room.id; setTimeout(go); } }
      else { const h2 = ray.intersectObjects((CUR.ctxPick || []).filter(shown), false)[0], b = h2 && h2.object.userData.bid; if (b && BLD[b] && !BLD[b].closed && b !== CUR.bid) setTimeout(() => A.openTab(b)); }
    }
    ptrs.delete(e.pointerId); down = null; if (ptrs.size < 2) pinch = null;
  });
  cv.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); down = null; pinch = null; });
  cv.addEventListener('wheel', e => { e.preventDefault(); TW = null; O.r = clamp(O.r * Math.exp(e.deltaY * .0012), 8, 700); }, { passive: false });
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
    animRoof(now);
    if (me.visible) { const k = 1 + .08 * Math.sin(now / 300); me.children[0].scale.setScalar(k); if (WK.me && !WK.on && !TW) O.t.lerp(me.position, 1 - Math.exp(-dt * 8)); }
    updateDashes(now);
    if (WK.on && RT) {
      WK.s += dt * (MODE.inside ? 2.2 : 3.4); let s = WK.s, run = null;
      for (const r of RT.runs) { if (s <= r.L) { run = r; break; } s -= r.L; }
      if (!run) { run = RT.runs[RT.runs.length - 1]; s = run.L; WK.on = false; walkBtn.textContent = 'Walk again'; }
      const i = at(run, s, walker.position);
      const nd = N[S.path[run.ni[i - 1]]], indoor = nd && !isOut(nd) && nd.b === CUR.bid;
      if (indoor !== MODE.inside) setInside(indoor);
      if (indoor) { const fNow = Math.max(1, Math.min(BLD[CUR.bid].floors, Math.floor(walker.position.y / EX + .45) + 1)); if (S.view !== fNow) { S.view = fNow; syncFloorButtons(); applyVisibility(); refreshChips(); } }
      const hx = run.pts[i].x - run.pts[i - 1].x, hz = run.pts[i].z - run.pts[i - 1].z, segL = Math.hypot(hx, hz);
      if (segL > .05) { let ty = Math.atan2(hx, hz); while (ty - walker.rotation.y > Math.PI) ty -= 2 * Math.PI; while (walker.rotation.y - ty > Math.PI) ty += 2 * Math.PI; walker.rotation.y += (ty - walker.rotation.y) * (1 - Math.exp(-dt * 10)); }
      if (segL > 1.5) WK.head = Math.atan2(-hx, -hz);
      if (WK.follow) {
        if (WK.head != null) { let th = WK.head; while (th - O.th > Math.PI) th -= 2 * Math.PI; while (O.th - th > Math.PI) th += 2 * Math.PI; O.th += (th - O.th) * (1 - Math.exp(-dt * 2.2)); }
        O.t.lerp(walker.position, 1 - Math.exp(-dt * 12));
        O.r += ((indoor ? 26 : 40) - O.r) * (1 - Math.exp(-dt * 2)); O.ph += ((indoor ? .55 : .8) - O.ph) * (1 - Math.exp(-dt * 2));
      }
      for (const r2 of RT.runs) { if (r2 === run) { r2.tube.geometry.setDrawRange(Math.floor(s / r2.L * r2.seg) * 48, Infinity); r2.halo.geometry.setDrawRange(Math.floor(s / r2.L * r2.seg) * 48, Infinity); break; } r2.tube.visible = r2.halo.visible = r2.dash.visible = r2.ghost.visible = false; }
      walker.userData.ring.scale.setScalar(1 + .15 * Math.sin(now / 200));
      markStep(run.ni[i - 1]);
    }
    destPin.position.y = destPin.userData.y + Math.sin(now / 400) * .3;
    glowMat.opacity = .18 + .08 * Math.sin(now / 350);
    applyCam(); cam.updateMatrixWorld();
    for (const t of faceRings) {
      if (!t.parent || !t.parent.parent) continue;
      t.parent.getWorldPosition(wp); tmp.copy(cam.position).sub(wp).normalize();
      t.position.copy(t.userData.c).addScaledVector(tmp, .8); t.quaternion.copy(cam.quaternion);
    }
    if (destPin.parent && shown(destPin)) { destPin.getWorldPosition(wp); wp.y += 3.6; place(dc, wp); } else dc.style.display = 'none';
    if (startPin.parent && shown(startPin)) { startPin.getWorldPosition(wp); wp.y += 3.6; place(scd, wp); } else scd.style.display = 'none';
    for (const c of chips) place(c.el, c.p);
    if (CUR && CUR.labels) for (const c of CUR.labels) place(c.el, c.p);
    ren.render(scene, cam);
  }
  requestAnimationFrame(tick);

  function refreshChips() {
    rcs.innerHTML = ''; chips = [];
    if (!CUR || S.view === 'all' || !MODE.inside) return;
    const near = S.path ? S.path.map(id => N[id]).filter(n => n.f === S.view && n.b === CUR.bid) : null;
    for (const r of R.filter(r => r.b === CUR.bid && r.f === S.view && r.id !== S.to && r.num && (!near || !near.length || near.some(n => Math.hypot(n.x - r.cx, n.z - r.cz) < 9)))) {
      const el = document.createElement('div'); el.className = 'rc'; el.textContent = r.num; rcs.appendChild(el);
      chips.push({ el, p: new THREE.Vector3(r.cx, (r.f - 1) * EX + IW + .4, r.cz) });
    }
  }
  function applyVisibility() { clipP.constant = MODE.inside && S.view !== 'all' ? (S.view - 1) * EX + IW + .4 : 1e4; if (!CUR) return; for (const f in CUR.fl) CUR.fl[f].visible = !MODE.inside || S.view === 'all' || +f <= S.view; }

  /* ---------- day / night (follows the page's light or dark theme) ---------- */
  for (const k in MAT) { const m = MAT[k]; m.userData.c = m.color.clone(); m.userData.e = m.envMapIntensity; }
  const EXT = ['paving', 'grass', 'hedge', 'crown', 'trunk', 'curb', 'line', 'lamp'];
  const BLDM = ['wall', 'white', 'slab', 'plinth', 'frame', 'stair', 'facade', 'cornice', 'shell', 'shellW'];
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
    ground.material.color.copy(lin(dk ? 0x111726 : 0xb9c3cc));
    for (const k in MAT) { const m = MAT[k]; m.envMapIntensity = m.userData.e * (dk ? .3 : 1); }
    for (const k of EXT) MAT[k].color.copy(MAT[k].userData.c).multiplyScalar(dk ? .32 : 1);
    for (const k of BLDM) { const m = MAT[k]; m.color.copy(m.userData.c).multiplyScalar(dk ? .55 : 1); m.emissive.copy(dk ? warm : black); m.emissiveIntensity = dk ? .04 : 0; }
    for (const k of FLOORS_M) { const m = MAT[k]; m.emissiveMap = dk ? m.map : null; m.emissive.copy(dk ? warm : black); m.emissiveIntensity = dk ? .28 : 0; m.needsUpdate = true; }
    for (const k of INTERIOR) { const m = MAT[k]; m.emissive.copy(dk ? m.userData.c : black); m.emissiveIntensity = dk ? .22 : 0; }
    MAT.pane.emissive.copy(dk ? lin(0xffc46e) : black); MAT.pane.emissiveIntensity = dk ? .8 : 0;
    MAT.screen.emissiveIntensity = dk ? 1.1 : .35;
    frostM.color.copy(lin(dk ? 0x111a2b : 0xf3f5f8)); frostM.opacity = dk ? .8 : .74;
    blurM.color.copy(lin(dk ? 0x334058 : 0xffffff)); blurRoofM.color.copy(lin(dk ? 0x3a475f : 0xe6e9ee)); blurM.opacity = dk ? .5 : .42;
    for (const k of ['roofTile', 'roofMetal', 'roofFlat', 'solar', 'gable']) MAT[k].color.copy(MAT[k].userData.c).multiplyScalar(dk ? .5 : 1);
    blueM.color.copy(lin(dk ? 0x6d95ff : 0x2b54d4)); ghostM.color.copy(blueM.color); haloM.color.copy(lin(dk ? 0x9db5ff : 0x7f9be6));
  }
  scene.add(buildCampusGround());
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2), std(0xb9c3cc, { r: 1 })); ground.position.y = GY - .08; ground.receiveShadow = true; scene.add(ground);
  applyTheme3D();
  new MutationObserver(applyTheme3D).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme3D);

  /* ---------- view interface used by app.js ---------- */
  return {
    setBuilding,
    on(b) { cv.hidden = ov.hidden = !b; if (inout) inout.hidden = !b; if (b) { size(); last = performance.now(); updateInOut(); } else { this.stop(); me.visible = false; } },
    route() {
      this.stop();
      [destPin, startPin, glow].forEach(o => { if (o.parent) o.parent.remove(o); });
      dc.style.display = scd.style.display = 'none';
      clearRoute();
      if (!S.path || !CUR) return;
      const d = byId[S.to];
      if (d.kind === 'room' && d.b === CUR.bid) {
        const fg = CUR.fl[d.f], y0 = (d.f - 1) * EX;
        glow.scale.set(d.x1 - d.x0 - .3, IW, d.z1 - d.z0 - .3); glow.position.set(d.cx, y0 + IW / 2, d.cz); glow.userData.f = d.f; fg.add(glow);
        destPin.position.set(d.cx, y0 + IW + 1.4, d.cz); destPin.userData.y = destPin.position.y; fg.add(destPin); placeDest();
        dc.innerHTML = `${esc(d.num ? d.num + (d.name !== 'Lecture room' ? ' · ' + d.name : '') : d.name)}<small>${esc(BLD[d.b].short + ' · floor ' + d.f)}</small>`;
      }
      if (CUR.bid === 'campus' && d) {
        const y = d.kind === 'room' ? bldTop(d.b) + 2.2 : GY + 1.2;
        destPin.position.set(d.cx, y, d.cz); destPin.userData.y = y; CUR.root.add(destPin);
        dc.innerHTML = `${esc(d.kind === 'room' ? (d.num ? d.num + (d.name !== 'Lecture room' ? ' · ' + d.name : '') : d.name) : d.name)}<small>${esc(d.kind === 'room' ? BLD[d.b].short + ' · floor ' + d.f : 'On the campus')}</small>`;
      }
      drawRoute();
      if (RT) {
        const s = N[S.path[0]], first = RT.runs[0].pts[0];
        startPin.position.set(first.x, first.y - .35, first.z); startPin.userData.y = startPin.position.y;
        if (s.b === CUR.bid) { CUR.fl[s.f].add(startPin); scd.textContent = s.r ? (s.r.num || s.r.name) : 'Start'; }
        else { CUR.root.add(startPin); scd.textContent = CUR.bid === 'campus' ? (s.t === 'gate' ? 'Main gate' : s.r ? (s.r.num || s.r.name) : 'Start') : 'Enter here'; }
      }
      applyFrost(); updateInOut();
    },
    enterSoon, setInside(v) { setInside(v, true); }, isInside: () => MODE.inside,
    me(p) {
      if (!p) { me.visible = false; return; }
      me.visible = true; me.position.set(p.x, GY, p.z); me.userData.acc.scale.setScalar(Math.max(1.5, Math.min(60, p.acc || 10)));
    },
    followMe(v) { WK.me = !!v; if (v && me.visible) fly(me.position.clone(), 60, O.th, .9, 900); },
    view(frame) {
      if (S.view !== 'all' && !MODE.inside && CUR) { setInside(true, frame); return; }
      applyVisibility(); refreshChips(); applyFrost();
      if (!frame || !CUR) return;
      frameBox(S.view === 'all' ? CUR.box : floorBox(S.view));
    },
    stop() { WK.on = false; WK.paused = false; walker.visible = false; clearTimeout(MODE.enterT); },
    walk() {
      if (!RT) return;
      if (RT.t < 1) { RT.t = 1; setReveal(1); }
      TW = null;
      if (!WK.paused) WK.s = 0;
      if (!WK.paused) { for (const r2 of RT.runs) { r2.tube.visible = r2.halo.visible = r2.dash.visible = r2.ghost.visible = true; r2.tube.geometry.setDrawRange(0, Infinity); r2.halo.geometry.setDrawRange(0, Infinity); } const p0 = RT.runs[0].pts; WK.head = null; walker.rotation.y = Math.atan2(p0[1].x - p0[0].x, p0[1].z - p0[0].z); }
      WK.on = true; WK.paused = false; WK.follow = true; walker.visible = true; walkBtn.textContent = 'Walking…'; clearTimeout(MODE.enterT);
      const n0 = N[S.path[RT.runs[0].ni[0]]], in0 = n0 && !isOut(n0) && n0.b === CUR.bid;
      if (in0) { S.view = n0.f; syncFloorButtons(); } else { S.view = 'all'; syncFloorButtons(); }
      setInside(!!in0);
    },
    focus(idx) {
      if (!RT) return;
      for (const run of RT.runs) { const k = run.ni.indexOf(idx); if (k >= 0) { fly(run.pts[k].clone(), 34, O.th, O.ph, 900); return; } }
    }
  };
};
