/* Café-miljön: ekbord, stolar, hörn med tre stora fönster och en levande gata utanför */
'use strict';

const Cafe = (() => {
  const M = 44.4;                 // världsenheter per meter (brädet ≈ 50 cm)
  const TABLE_H = 0.743;          // bordsskivans ovansida i meter → världens y = 0
  const FLOOR_Y = -TABLE_H * M;   // golvet i världskoordinater
  const WALL_N = -1.15, WALL_W = -0.74, WALL_T = 0.18, WALL_H = 2.9;
  const SILL = 0.4, WIN_TOP = 2.5;
  const FONT = '"Oswald","Arial Narrow",Arial,sans-serif';
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

  let room, lampGroup, lampLight, candleLight, flame;
  const people = [], streetTrams = [];
  const T = THREE;

  // ---------------- texturer ----------------
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
  function tex(c, rx = 1, ry = 1) { const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; return t; }

  function oakTexture() {
    const [c, g] = canvas(1024, 1024);
    g.fillStyle = '#c89559'; g.fillRect(0, 0, 1024, 1024);
    for (let p = 0; p < 5; p++) {
      const x0 = p * 205, tone = 0.92 + Math.random() * 0.16;
      g.fillStyle = `rgba(${200 * tone | 0},${148 * tone | 0},${88 * tone | 0},1)`; g.fillRect(x0, 0, 205, 1024);
      for (let l = 0; l < 70; l++) {
        g.strokeStyle = `rgba(110,62,24,${0.05 + Math.random() * 0.13})`; g.lineWidth = 0.6 + Math.random() * 2.2;
        g.beginPath();
        const lx = x0 + Math.random() * 205, f = Math.random() * 0.01;
        for (let y = 0; y <= 1024; y += 12) { const xx = lx + Math.sin(y * (0.004 + f) + l) * 5 + Math.sin(y * 0.02 + p) * 1.5; y ? g.lineTo(xx, y) : g.moveTo(xx, y); }
        g.stroke();
      }
      // flammor i eken
      for (let k = 0; k < 3; k++) {
        const fx = x0 + 30 + Math.random() * 140, fy = Math.random() * 1024;
        g.strokeStyle = 'rgba(120,70,30,0.18)'; g.lineWidth = 1.2;
        for (let r = 6; r < 60; r += 7) { g.beginPath(); g.ellipse(fx, fy, r * 0.35, r * 1.6, 0, 0, Math.PI * 2); g.stroke(); }
      }
      g.fillStyle = 'rgba(60,30,10,0.35)'; g.fillRect(x0, 0, 2, 1024);
    }
    return c;
  }
  function floorTexture() {
    const [c, g] = canvas(1024, 1024);
    const n = 7, w = 1024 / n;
    for (let i = 0; i < n; i++) {
      let y = -Math.random() * 600;
      while (y < 1024) {
        const len = 380 + Math.random() * 420, t = 0.8 + Math.random() * 0.35;
        g.fillStyle = `rgb(${108 * t | 0},${72 * t | 0},${46 * t | 0})`; g.fillRect(i * w, y, w, len);
        for (let l = 0; l < 14; l++) { g.strokeStyle = `rgba(40,20,8,${0.08 + Math.random() * 0.12})`; g.lineWidth = 1 + Math.random() * 1.5; g.beginPath(); const lx = i * w + Math.random() * w; g.moveTo(lx, y); g.lineTo(lx + (Math.random() - 0.5) * 6, y + len); g.stroke(); }
        g.fillStyle = 'rgba(20,10,4,0.7)'; g.fillRect(i * w, y, w, 3);
        y += len;
      }
      g.fillStyle = 'rgba(20,10,4,0.75)'; g.fillRect(i * w, 0, 3, 1024);
    }
    return c;
  }
  function pavingTexture() {
    const [c, g] = canvas(512, 512);
    g.fillStyle = '#5f6163'; g.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const t = 0.9 + Math.random() * 0.18;
      g.fillStyle = `rgb(${118 * t | 0},${119 * t | 0},${121 * t | 0})`; g.fillRect(x * 128 + 3, y * 128 + 3, 122, 122);
      for (let k = 0; k < 120; k++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`; g.fillRect(x * 128 + Math.random() * 128, y * 128 + Math.random() * 128, 2, 2); }
    }
    return c;
  }
  function asphaltTexture() {
    const [c, g] = canvas(512, 512);
    g.fillStyle = '#3b3d40'; g.fillRect(0, 0, 512, 512);
    for (let k = 0; k < 9000; k++) { const v = 40 + Math.random() * 40; g.fillStyle = `rgba(${v},${v},${v + 3},0.6)`; g.fillRect(Math.random() * 512, Math.random() * 512, 2, 2); }
    return c;
  }
  function cobbleTexture() {
    const [c, g] = canvas(512, 512);
    g.fillStyle = '#4a4a4a'; g.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const t = 0.75 + Math.random() * 0.35, ox = (y % 2) * 16;
      g.fillStyle = `rgb(${120 * t | 0},${116 * t | 0},${110 * t | 0})`;
      g.beginPath(); g.ellipse(x * 32 + ox + 16, y * 32 + 16, 14, 13, 0, 0, Math.PI * 2); g.fill();
    }
    return c;
  }

  const FACADE_COLORS = ['#d9b36c', '#a5543b', '#b9c9a6', '#e3d6b8', '#d6a09a', '#9fb1bf', '#c98f4e'];
  const SHOPS = ['KONDITORI', 'BLOMSTER', 'ANTIKVARIAT', 'BOKHANDEL', 'SKOMAKARE', 'TOBAK & TIDNINGAR', 'GULDSMED', 'SALONG', 'CYKELVERKSTAD', 'DELIKATESSER'];
  function facadeTexture(color, floors, cols, shop) {
    const W = 512, H = 128 * (floors + 1);
    const [c, g] = canvas(W, H);
    g.fillStyle = color; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 3000; k++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.04})`; g.fillRect(Math.random() * W, Math.random() * H, 3, 3); }
    // gesimser
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, 10, W, 10);
    for (let f = 0; f < floors; f++) {
      const y0 = 30 + f * 128;
      g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, y0 + 118, W, 4);
      for (let k = 0; k < cols; k++) {
        const ww = W / cols, x = k * ww + ww * 0.25, wd = ww * 0.5;
        g.fillStyle = '#f4efe4'; g.fillRect(x - 6, y0 + 14, wd + 12, 92);
        const lit = Math.random() < 0.25;
        g.fillStyle = lit ? '#e9c98a' : '#2c3a48'; g.fillRect(x, y0 + 20, wd, 80);
        g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x, y0 + 20, wd * 0.45, 80);
        g.fillStyle = '#f4efe4'; g.fillRect(x + wd / 2 - 3, y0 + 20, 6, 80); g.fillRect(x, y0 + 52, wd, 5);
      }
    }
    // bottenvåning med butik
    const gy = H - 128;
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, gy, W, 128);
    g.fillStyle = '#5a4a3a'; g.fillRect(0, gy, W, 128);
    g.fillStyle = '#1d2832'; g.fillRect(30, gy + 40, W * 0.55, 80); g.fillRect(W * 0.7, gy + 34, 90, 94);
    g.fillStyle = 'rgba(240,200,120,0.35)'; g.fillRect(30, gy + 40, W * 0.55, 80);
    const stripe = ['#7a2b2b', '#2f5a3f', '#24456e', '#8a6a1d'][Math.random() * 4 | 0];
    for (let k = 0; k < 16; k++) { g.fillStyle = k % 2 ? stripe : '#efe8da'; g.fillRect(20 + k * (W * 0.6 / 16), gy + 6, W * 0.6 / 16, 26); }
    g.fillStyle = '#efe8da'; g.font = `600 30px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(shop, W / 2, gy - 18, W * 0.8);
    return c;
  }
  function chalkboardTexture() {
    const [c, g] = canvas(512, 720);
    g.fillStyle = '#5b3a22'; g.fillRect(0, 0, 512, 720);
    g.fillStyle = '#1f2723'; g.fillRect(22, 22, 468, 676);
    for (let k = 0; k < 600; k++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.04})`; g.fillRect(22 + Math.random() * 468, 22 + Math.random() * 676, 4, 2); }
    g.fillStyle = '#f2efe6'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `700 64px ${FONT}`; g.fillText('FIKA', 256, 90);
    g.font = '28px "Segoe Print","Comic Sans MS",cursive';
    const rows = [['Bryggkaffe', '35'], ['Cappuccino', '45'], ['Kanelbulle', '38'], ['Kardemummabulle', '40'], ['Hagabulle', '55'], ['Räksmörgås', '135'], ['Varm choklad', '42']];
    rows.forEach(([a, b], i) => { g.textAlign = 'left'; g.fillText(a, 60, 190 + i * 62); g.textAlign = 'right'; g.fillText(b + ' kr', 452, 190 + i * 62); });
    g.strokeStyle = 'rgba(242,239,230,0.6)'; g.lineWidth = 3; g.beginPath(); g.moveTo(120, 135); g.lineTo(392, 135); g.stroke();
    g.font = '26px "Segoe Print","Comic Sans MS",cursive'; g.textAlign = 'center'; g.fillStyle = '#f2c66a'; g.fillText('Dagens: semla ♥', 256, 650);
    return c;
  }
  function signTex(text) {
    const [c, g] = canvas(512, 96);
    g.fillStyle = '#0d0d0d'; g.fillRect(0, 0, 512, 96);
    g.fillStyle = '#ffb21a'; g.font = `600 64px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 52, 490);
    return tex(c);
  }

  // ---------------- hjälp ----------------
  function box(w, h, d, mat, x, y, z, parent, opts = {}) {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = opts.cast !== false; m.receiveShadow = opts.receive !== false;
    (parent || room).add(m);
    return m;
  }

  // vägg längs x (axis 'x', fast z) eller längs z (axis 'z', fast x) med fönsteröppningar
  function buildWall(axis, fixed, from, to, openings, mats) {
    const segs = [];
    let cur = from;
    openings.slice().sort((a, b) => a[0] - b[0]).forEach(([a, b]) => { segs.push([cur, a, 0, WALL_H]); segs.push([a, b, 0, SILL]); segs.push([a, b, WIN_TOP, WALL_H]); cur = b; });
    segs.push([cur, to, 0, WALL_H]);
    segs.forEach(([a, b, y0, y1]) => {
      if (b - a < 0.001 || y1 - y0 < 0.001) return;
      const len = b - a, mid = (a + b) / 2, h = y1 - y0;
      if (axis === 'x') box(len, h, WALL_T, mats.wall, mid, y0 + h / 2, fixed - WALL_T / 2);
      else box(WALL_T, h, len, mats.wall, fixed - WALL_T / 2, y0 + h / 2, mid);
      // panel (boasering) nedtill på insidan
      const ph = Math.min(y1, 0.9) - y0;
      if (ph > 0.01 && y0 < 0.9) {
        if (axis === 'x') box(len, ph, 0.025, mats.panel, mid, y0 + ph / 2, fixed + 0.012, null, { cast: false });
        else box(0.025, ph, len, mats.panel, fixed + 0.012, y0 + ph / 2, mid, null, { cast: false });
      }
    });
    // list i panelhöjd
    if (axis === 'x') box(to - from, 0.04, 0.05, mats.trim, (from + to) / 2, 0.9, fixed + 0.02, null, { cast: false });
    else box(0.05, 0.04, to - from, mats.trim, fixed + 0.02, 0.9, (from + to) / 2, null, { cast: false });
    // fönster
    openings.forEach(([a, b]) => buildWindow(axis, fixed, a, b, mats));
  }

  function buildWindow(axis, fixed, a, b, mats) {
    const w = b - a, mid = (a + b) / 2, h = WIN_TOP - SILL, ft = 0.07, d = WALL_T + 0.02;
    const c = fixed - WALL_T / 2;
    const place = (along, y, lw, lh, ld, mat, inward = 0, opts) => axis === 'x'
      ? box(lw, lh, ld, mat, along, y, c + inward, null, opts)
      : box(ld, lh, lw, mat, c + inward, y, along, null, opts);
    place(mid, WIN_TOP - ft / 2, w, ft, d, mats.frame);
    place(mid, SILL + ft / 2, w, ft, d, mats.frame);
    place(a + ft / 2, SILL + h / 2, ft, h, d, mats.frame);
    place(b - ft / 2, SILL + h / 2, ft, h, d, mats.frame);
    place(mid, SILL + h / 2, 0.05, h, d * 0.8, mats.frame);
    place(mid, 1.95, w, 0.05, d * 0.8, mats.frame);
    // fönsterbänk inne
    place(mid, SILL + 0.015, w + 0.12, 0.03, 0.26, mats.oak, WALL_T / 2 + 0.12);
    // glas
    const glass = place(mid, SILL + h / 2, w - 0.1, h - 0.1, 0.01, mats.glass, 0, { cast: false, receive: false });
    glass.renderOrder = 5;
  }

  function plant(x, z, y, scale = 1) {
    const g = new T.Group();
    const pot = new T.Mesh(new T.CylinderGeometry(0.09, 0.07, 0.16, 18), new T.MeshStandardMaterial({ color: 0xb4603c, roughness: 0.8 }));
    pot.position.y = 0.08; pot.castShadow = true; g.add(pot);
    const leafM = new T.MeshStandardMaterial({ color: 0x3f7a3a, roughness: 0.7 });
    for (let k = 0; k < 9; k++) {
      const l = new T.Mesh(new T.SphereGeometry(0.06 + Math.random() * 0.04, 10, 8), leafM);
      l.position.set((Math.random() - 0.5) * 0.18, 0.2 + Math.random() * 0.2, (Math.random() - 0.5) * 0.18);
      l.scale.set(1, 0.7, 1); l.castShadow = true; g.add(l);
    }
    g.position.set(x, y, z); g.scale.setScalar(scale);
    room.add(g);
  }

  // Klassisk caféstol i mörk ek: alla delar sitter ihop (bakbenen fortsätter upp i ryggen)
  function makeChair(oak) {
    const g = new T.Group();
    const add = (geo, x, y, z, parent = g, rx = 0) => { const m = new T.Mesh(geo, oak); m.position.set(x, y, z); m.rotation.x = rx; m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
    const SEAT_Y = 0.46, LX = 0.18, FZ = 0.17, RZ = -0.18, L = 0.036;
    // sits: rundad kvadrat med fasad kant
    const s = new T.Shape(), w = 0.21, r = 0.05;
    s.moveTo(-w + r, -w); s.lineTo(w - r, -w); s.quadraticCurveTo(w, -w, w, -w + r); s.lineTo(w, w - r); s.quadraticCurveTo(w, w, w - r, w);
    s.lineTo(-w + r, w); s.quadraticCurveTo(-w, w, -w, w - r); s.lineTo(-w, -w + r); s.quadraticCurveTo(-w, -w, -w + r, -w);
    const seatGeo = new T.ExtrudeGeometry(s, { depth: 0.028, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: 6 });
    seatGeo.rotateX(-Math.PI / 2);
    add(seatGeo, 0, SEAT_Y - 0.036, 0);
    // sarg under sitsen
    add(new T.BoxGeometry(LX * 2, 0.06, 0.022), 0, SEAT_Y - 0.07, FZ);
    add(new T.BoxGeometry(LX * 2, 0.06, 0.022), 0, SEAT_Y - 0.07, RZ);
    add(new T.BoxGeometry(0.022, 0.06, FZ - RZ), LX, SEAT_Y - 0.07, (FZ + RZ) / 2);
    add(new T.BoxGeometry(0.022, 0.06, FZ - RZ), -LX, SEAT_Y - 0.07, (FZ + RZ) / 2);
    // ben (lätt avsmalnande)
    const legGeo = new T.CylinderGeometry(L * 0.62, L * 0.5, SEAT_Y - 0.03, 4, 1); legGeo.rotateY(Math.PI / 4);
    [[LX, FZ], [-LX, FZ], [LX, RZ], [-LX, RZ]].forEach(([x, z]) => add(legGeo, x, (SEAT_Y - 0.03) / 2, z));
    // stag mellan benen
    add(new T.BoxGeometry(0.018, 0.022, FZ - RZ), LX, 0.15, (FZ + RZ) / 2);
    add(new T.BoxGeometry(0.018, 0.022, FZ - RZ), -LX, 0.15, (FZ + RZ) / 2);
    add(new T.BoxGeometry(LX * 2, 0.022, 0.018), 0, 0.2, FZ);
    // rygg: bakbenen fortsätter uppåt, lutad bakåt, med överstycke, mittregel och spjälor
    const back = new T.Group(); back.position.set(0, SEAT_Y - 0.06, RZ); back.rotation.x = -0.13; g.add(back);
    const postGeo = new T.BoxGeometry(L * 0.92, 0.52, L * 0.92);
    add(postGeo, LX, 0.26, 0, back); add(postGeo, -LX, 0.26, 0, back);
    const crest = new T.BoxGeometry(LX * 2 + L, 0.085, 0.026);
    add(crest, 0, 0.47, 0, back);
    add(new T.BoxGeometry(LX * 2, 0.035, 0.022), 0, 0.2, 0, back);
    [-0.09, 0, 0.09].forEach(x => add(new T.BoxGeometry(0.03, 0.235, 0.016), x, 0.32, 0, back));
    return g;
  }

  // ---------------- spårvagnar på gatan (skala 1 = meter) ----------------
  function makeStreetCar(front, back, sign) {
    const g = new T.Group();
    const blue = new T.MeshStandardMaterial({ color: 0x2c6fc4, roughness: 0.35, metalness: 0.25 });
    const cream = new T.MeshStandardMaterial({ color: 0xf2ecdc, roughness: 0.4, metalness: 0.1 });
    const glass = new T.MeshStandardMaterial({ color: 0x18242f, roughness: 0.05, metalness: 0.9, emissive: 0x3b2a12, emissiveIntensity: 0.5 });
    const dark = new T.MeshStandardMaterial({ color: 0x23272d, roughness: 0.6, metalness: 0.5 });
    const lamp = new T.MeshStandardMaterial({ color: 0xfff0c0, emissive: 0xffd27a, emissiveIntensity: 2 });
    const L = 12.2, W = 2.65;
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
    add(new T.BoxGeometry(W, 1.1, L), blue, 0, 0.95, 0);
    add(new T.BoxGeometry(W, 1.75, L), cream, 0, 2.38, 0);
    add(new T.BoxGeometry(W + 0.02, 0.95, L - 0.6), glass, 0, 2.3, 0);
    for (let k = 0; k <= 9; k++) add(new T.BoxGeometry(W + 0.04, 0.95, 0.14), cream, 0, 2.3, -L / 2 + 0.3 + k * (L - 0.6) / 9);
    [-3.2, 3.2].forEach(z => [1, -1].forEach(s => add(new T.BoxGeometry(0.03, 2.25, 1.1), dark, s * (W / 2 + 0.01), 1.6, z)));
    add(new T.BoxGeometry(W - 0.3, 0.2, L), cream, 0, 3.35, 0);
    add(new T.BoxGeometry(1.8, 0.5, L - 3), dark, 0, 0.3, 0);
    [1, -1].forEach(dir => {
      const z = dir * L / 2;
      const capB = add(new T.CylinderGeometry(W / 2, W / 2, 1.1, 24, 1, false, 0, Math.PI), blue, 0, 0.95, z, 0, dir > 0 ? -Math.PI / 2 : Math.PI / 2);
      capB.scale.set(0.5, 1, 1);
      const capC = capB.clone(); capC.material = cream; capC.position.y = 2.38; capC.scale.set(0.5, 1.59, 1); g.add(capC);
      const capG = capB.clone(); capG.material = glass; capG.position.y = 2.32; capG.scale.set(0.51, 0.88, 1.005); g.add(capG);
      const isFront = (dir > 0 && front) || (dir < 0 && back);
      if (isFront) {
        add(new T.SphereGeometry(0.14, 10, 8), lamp, -0.75, 0.95, z + dir * 0.62);
        add(new T.SphereGeometry(0.14, 10, 8), lamp, 0.75, 0.95, z + dir * 0.62);
        const s = new T.Mesh(new T.PlaneGeometry(1.7, 0.32), new T.MeshBasicMaterial({ map: signTex(sign), toneMapped: false }));
        s.position.set(0, 3.0, z + dir * 0.6); if (dir < 0) s.rotation.y = Math.PI; g.add(s);
      }
    });
    if (front) {
      add(new T.BoxGeometry(1.2, 0.2, 1.2), dark, 0, 3.55, 1.5);
      add(new T.BoxGeometry(0.06, 1.3, 0.06), dark, 0, 4.1, 1.15, 0.7);
      add(new T.BoxGeometry(0.06, 1.3, 0.06), dark, 0, 4.1, 1.85, -0.7);
      add(new T.BoxGeometry(1.6, 0.06, 0.15), dark, 0, 4.6, 1.5);
    }
    return g;
  }
  function makeStreetTram(sign) {
    const g = new T.Group();
    const a = makeStreetCar(true, false, sign), b = makeStreetCar(false, true, sign);
    a.position.z = 6.4; b.position.z = -6.4;
    g.add(a, b);
    return g;
  }

  // ---------------- fotgängare ----------------
  const COATS = ['#2d3e50', '#7a2e2e', '#3f5d3a', '#b88a3a', '#5b4a7a', '#1f1f24', '#8c8c86', '#2e6c8a', '#c46a3a', '#e2d6c0'];
  const SKIN = ['#f1c9a5', '#e0ac86', '#c68863', '#8d5a3b', '#5c3a26'];
  const HAIR = ['#2a1d14', '#6b4a2b', '#c9a25e', '#1a1a1a', '#9a9a9a', '#a5432a'];
  function makePerson() {
    const g = new T.Group();
    const coat = new T.MeshStandardMaterial({ color: COATS[Math.random() * COATS.length | 0], roughness: 0.8 });
    const pants = new T.MeshStandardMaterial({ color: ['#1e2430', '#3a3a3a', '#2b3a55', '#4a3b2a'][Math.random() * 4 | 0], roughness: 0.85 });
    const skin = new T.MeshStandardMaterial({ color: SKIN[Math.random() * SKIN.length | 0], roughness: 0.7 });
    const hair = new T.MeshStandardMaterial({ color: HAIR[Math.random() * HAIR.length | 0], roughness: 0.9 });
    const tall = 0.9 + Math.random() * 0.2;
    const legs = [], arms = [];
    [-1, 1].forEach(s => {
      const pv = new T.Group(); pv.position.set(s * 0.1, 0.9, 0);
      const l = new T.Mesh(new T.CapsuleGeometry(0.075, 0.7, 4, 10), pants); l.position.y = -0.43; pv.add(l);
      const shoe = new T.Mesh(new T.BoxGeometry(0.15, 0.07, 0.26), new T.MeshStandardMaterial({ color: 0x1a1a1a })); shoe.position.set(0, -0.86, 0.04); pv.add(shoe);
      g.add(pv); legs.push(pv);
      const av = new T.Group(); av.position.set(s * 0.27, 1.46, 0);
      const ar = new T.Mesh(new T.CapsuleGeometry(0.055, 0.5, 4, 10), coat); ar.position.y = -0.3; av.add(ar);
      const hand = new T.Mesh(new T.SphereGeometry(0.05, 8, 6), skin); hand.position.y = -0.62; av.add(hand);
      g.add(av); arms.push(av);
    });
    const torso = new T.Mesh(new T.CapsuleGeometry(0.2, 0.36, 6, 14), coat); torso.scale.set(1.05, 1, 0.62); torso.position.y = 1.2; g.add(torso);
    if (Math.random() < 0.45) { const skirt = new T.Mesh(new T.CylinderGeometry(0.22, 0.27, 0.3, 12), coat); skirt.position.y = 0.8; g.add(skirt); }
    const head = new T.Mesh(new T.SphereGeometry(0.115, 14, 10), skin); head.position.y = 1.65; g.add(head);
    const hr = new T.Mesh(new T.SphereGeometry(0.122, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hair); hr.position.y = 1.67; hr.rotation.x = -0.25; g.add(hr);
    if (Math.random() < 0.25) {
      const umb = new T.Group(); umb.position.set(0.27, 1.3, 0.1);
      const stick = new T.Mesh(new T.CylinderGeometry(0.01, 0.01, 0.9, 6), new T.MeshStandardMaterial({ color: 0x222222 })); stick.position.y = 0.45; umb.add(stick);
      const can = new T.Mesh(new T.ConeGeometry(0.55, 0.25, 10, 1, true), new T.MeshStandardMaterial({ color: COATS[Math.random() * COATS.length | 0], side: T.DoubleSide, roughness: 0.6 })); can.position.y = 0.95; umb.add(can);
      g.add(umb);
      arms[1].rotation.x = -0.9;
      g.userData.umbrella = true;
    }
    g.scale.setScalar(tall);
    g.userData.legs = legs; g.userData.arms = arms;
    return g;
  }
  const LANES = [
    { axis: 'x', fixed: -2.3, from: -45, to: 60 }, { axis: 'x', fixed: -3.7, from: -45, to: 60 },
    { axis: 'x', fixed: -15.6, from: -45, to: 60 },
    { axis: 'z', fixed: -2.1, from: -4, to: 45 }, { axis: 'z', fixed: -3.5, from: -4, to: 45 }
  ];
  function spawnPerson(p, first) {
    const lane = LANES[Math.random() * LANES.length | 0];
    p.lane = lane; p.dir = Math.random() < 0.5 ? 1 : -1;
    p.speed = 1.1 + Math.random() * 0.6;
    p.s = first ? lane.from + Math.random() * (lane.to - lane.from) : (p.dir > 0 ? lane.from : lane.to);
    p.phase = Math.random() * 6;
    p.mesh.rotation.y = lane.axis === 'x' ? (p.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (p.dir > 0 ? 0 : Math.PI);
  }

  // ---------------- bygg allt ----------------
  function build(scene) {
    room = new T.Group();
    room.position.y = FLOOR_Y;
    room.scale.setScalar(M);
    scene.add(room);

    const oakTex = tex(oakTexture(), 1, 1);
    const mats = {
      oak: new T.MeshStandardMaterial({ map: oakTex, roughness: 0.42, metalness: 0.02 }),
      chairOak: new T.MeshStandardMaterial({ map: tex(oakTexture(), 0.6, 0.6), color: 0x3f3128, roughness: 0.42 }),
      wall: new T.MeshStandardMaterial({ color: 0xe2d6bf, roughness: 0.92 }),
      panel: new T.MeshStandardMaterial({ color: 0x2c4238, roughness: 0.6 }),
      trim: new T.MeshStandardMaterial({ color: 0x2a3b33, roughness: 0.5 }),
      frame: new T.MeshStandardMaterial({ color: 0xf5f2ea, roughness: 0.45 }),
      glass: new T.MeshStandardMaterial({ color: 0xd8eef8, roughness: 0.03, metalness: 0.0, transparent: true, opacity: 0.1, envMapIntensity: 2, depthWrite: false })
    };

    // golv
    const floor = new T.Mesh(new T.PlaneGeometry(14, 14), new T.MeshStandardMaterial({ map: tex(floorTexture(), 9, 9), roughness: 0.55 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(WALL_W + 7, 0.001, WALL_N + 7); floor.receiveShadow = true; room.add(floor);

    // väggar med tre fönster i hörnet
    buildWall('x', WALL_N, WALL_W - WALL_T, 13, [[-0.35, 1.25], [1.6, 3.2]], mats);
    buildWall('z', WALL_W, WALL_N, 13, [[-0.2, 1.4]], mats);
    // golvlist
    box(14, 0.08, 0.02, mats.trim, WALL_W + 7, 0.04, WALL_N + 0.01, null, { cast: false });
    box(0.02, 0.08, 14, mats.trim, WALL_W + 0.01, 0.04, WALL_N + 7, null, { cast: false });

    // svart tavla med meny
    const board = new T.Mesh(new T.PlaneGeometry(0.6, 0.84), new T.MeshStandardMaterial({ map: tex(chalkboardTexture()), roughness: 0.8 }));
    board.position.set(4.1, 1.5, WALL_N + 0.02); room.add(board);
    // tavla på västra väggen
    const posterCv = document.createElement('canvas'); posterCv.width = 400; posterCv.height = 560;
    const pg = posterCv.getContext('2d');
    const grd = pg.createLinearGradient(0, 0, 0, 560); grd.addColorStop(0, '#f1d39a'); grd.addColorStop(1, '#e08e4e'); pg.fillStyle = grd; pg.fillRect(0, 0, 400, 560);
    pg.fillStyle = '#1f5fae'; pg.fillRect(40, 300, 320, 110); pg.fillStyle = '#f2ecdc'; pg.fillRect(40, 250, 320, 60);
    pg.fillStyle = '#1b2630'; for (let k = 0; k < 6; k++) pg.fillRect(56 + k * 52, 262, 36, 36);
    pg.fillRect(40, 410, 320, 8); pg.fillStyle = '#13324f'; pg.font = `700 54px ${FONT}`; pg.textAlign = 'center'; pg.fillText('GÖTEBORG', 200, 110); pg.font = `500 26px ${FONT}`; pg.fillText('SPÅRVÄGAR SEDAN 1879', 200, 160);
    const poster = new T.Mesh(new T.BoxGeometry(0.03, 0.62, 0.45), [new T.MeshStandardMaterial({ map: tex(posterCv) }), new T.MeshStandardMaterial({ color: 0x1b1b1b }), new T.MeshStandardMaterial({ color: 0x1b1b1b }), new T.MeshStandardMaterial({ color: 0x1b1b1b }), new T.MeshStandardMaterial({ color: 0x1b1b1b }), new T.MeshStandardMaterial({ color: 0x1b1b1b })]);
    poster.position.set(WALL_W + 0.02, 1.55, 2.3); poster.castShadow = true; room.add(poster);

    // växter i fönstren
    plant(0.9, WALL_N + 0.12, SILL + 0.03);
    plant(2.85, WALL_N + 0.12, SILL + 0.03, 0.8);
    plant(WALL_W + 0.12, 1.15, SILL + 0.03, 0.9);

    // ekbordet
    box(0.99, 0.045, 0.99, mats.oak, 0, TABLE_H - 0.0225, 0);
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([sx, sz]) => box(sx ? 0.03 : 0.86, 0.09, sz ? 0.03 : 0.86, mats.oak, sx * 0.43, TABLE_H - 0.09, sz * 0.43));
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([sx, sz]) => box(0.06, TABLE_H - 0.045, 0.06, mats.oak, sx * 0.43, (TABLE_H - 0.045) / 2, sz * 0.43));

    // tre stolar
    [[0, 0.72, Math.PI + 0.06], [0.74, 0.05, -Math.PI / 2 - 0.08], [0.08, -0.68, 0.04]].forEach(([x, z, r]) => {
      const ch = makeChair(mats.chairOak); ch.position.set(x, 0, z); ch.rotation.y = r; room.add(ch);
    });

    // fika på bordet (meter)
    const porcelain = new T.MeshStandardMaterial({ color: 0xf7f5f0, roughness: 0.25 });
    const cup = new T.Group(); cup.position.set(0.39, TABLE_H, -0.39);
    const saucer = new T.Mesh(new T.CylinderGeometry(0.07, 0.06, 0.012, 32), porcelain); saucer.position.y = 0.006; saucer.castShadow = true; cup.add(saucer);
    const cupBody = new T.Mesh(new T.CylinderGeometry(0.042, 0.033, 0.07, 32, 1, true), new T.MeshStandardMaterial({ color: 0xf7f5f0, roughness: 0.25, side: T.DoubleSide })); cupBody.position.y = 0.047; cupBody.castShadow = true; cup.add(cupBody);
    const coffee = new T.Mesh(new T.CircleGeometry(0.04, 24), new T.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.15 })); coffee.rotation.x = -Math.PI / 2; coffee.position.y = 0.072; cup.add(coffee);
    const cupBottom = new T.Mesh(new T.CircleGeometry(0.033, 24), porcelain); cupBottom.rotation.x = -Math.PI / 2; cupBottom.position.y = 0.013; cup.add(cupBottom);
    const handle = new T.Mesh(new T.TorusGeometry(0.02, 0.005, 8, 16, Math.PI * 1.3), porcelain); handle.position.set(0.045, 0.048, 0); handle.rotation.z = -Math.PI * 0.65; cup.add(handle);
    room.add(cup);
    // kanelbulle på fat
    const bun = new T.Group(); bun.position.set(-0.39, TABLE_H, 0.39);
    const plate = new T.Mesh(new T.CylinderGeometry(0.085, 0.07, 0.012, 32), porcelain); plate.position.y = 0.006; plate.castShadow = true; bun.add(plate);
    const bunMat = new T.MeshStandardMaterial({ color: 0xb06a2c, roughness: 0.75 });
    const swirl = new T.MeshStandardMaterial({ color: 0x7a3e17, roughness: 0.8 });
    for (let k = 0; k < 3; k++) { const t = new T.Mesh(new T.TorusGeometry(0.018 + k * 0.012, 0.011, 10, 24), k % 2 ? swirl : bunMat); t.rotation.x = -Math.PI / 2; t.position.y = 0.028 + (2 - k) * 0.006; t.castShadow = true; bun.add(t); }
    const top = new T.Mesh(new T.SphereGeometry(0.014, 10, 8), bunMat); top.position.y = 0.04; bun.add(top);
    const sugar = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
    for (let k = 0; k < 18; k++) { const a = Math.random() * 6.28, r = Math.random() * 0.045; const s = new T.Mesh(new T.BoxGeometry(0.004, 0.004, 0.004), sugar); s.position.set(Math.cos(a) * r, 0.044 - r * 0.25, Math.sin(a) * r); bun.add(s); }
    room.add(bun);
    // värmeljus i glas
    const candle = new T.Group(); candle.position.set(0.39, TABLE_H, 0.39);
    const cglass = new T.Mesh(new T.CylinderGeometry(0.035, 0.032, 0.07, 24, 1, true), new T.MeshStandardMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.35, roughness: 0.05, side: T.DoubleSide, depthWrite: false })); cglass.position.y = 0.035; candle.add(cglass);
    const wax = new T.Mesh(new T.CylinderGeometry(0.019, 0.019, 0.018, 20), new T.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.5 })); wax.position.y = 0.01; candle.add(wax);
    flame = new T.Mesh(new T.ConeGeometry(0.006, 0.022, 10), new T.MeshBasicMaterial({ color: 0xffc860, toneMapped: false })); flame.position.y = 0.03; candle.add(flame);
    room.add(candle);
    candleLight = new T.PointLight(0xffa64d, 0.6, 30, 1.5);
    candleLight.position.set(0.39 * M, 1.6, 0.39 * M);
    scene.add(candleLight);

    // taklampa
    lampGroup = new T.Group();
    const cord = new T.Mesh(new T.CylinderGeometry(0.004, 0.004, 1.1, 6), new T.MeshStandardMaterial({ color: 0x111111 })); cord.position.y = WALL_H - 0.55; lampGroup.add(cord);
    const shade = new T.Mesh(new T.ConeGeometry(0.2, 0.18, 32, 1, true), new T.MeshStandardMaterial({ color: 0x2f4a3f, roughness: 0.4, metalness: 0.5, side: T.DoubleSide })); shade.position.y = WALL_H - 1.15; lampGroup.add(shade);
    const bulb = new T.Mesh(new T.SphereGeometry(0.04, 12, 10), new T.MeshBasicMaterial({ color: 0xfff1cc, toneMapped: false })); bulb.position.y = WALL_H - 1.22; lampGroup.add(bulb);
    room.add(lampGroup);
    lampLight = new T.PointLight(0xffcf96, 0.45, 0, 1);
    lampLight.position.set(0, (WALL_H - 1.25 - TABLE_H) * M, 0);
    scene.add(lampLight);

    buildOutside(scene);
    // dämpa miljöreflexer så att rummet inte blir överexponerat
    room.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { if (m.envMapIntensity !== undefined && !m.transparent) m.envMapIntensity = 0.35; }); });
  }

  function buildOutside(scene) {
    const out = new T.Group(); room.add(out);
    const add = (mesh) => { out.add(mesh); return mesh; };
    const plane = (w, d, mat, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); return add(m); };
    const paving = new T.MeshStandardMaterial({ map: tex(pavingTexture(), 80, 8), roughness: 0.85 });
    const pavingW = new T.MeshStandardMaterial({ map: tex(pavingTexture(), 8, 80), roughness: 0.85 });
    const asphalt = new T.MeshStandardMaterial({ map: tex(asphaltTexture(), 40, 40), roughness: 0.9 });
    const cobble = new T.MeshStandardMaterial({ map: tex(cobbleTexture(), 120, 2), roughness: 0.9 });
    plane(400, 400, asphalt, 20, -0.14, -20);
    // trottoarer
    plane(160, 3.7, paving, 20, 0.0, -1.33 - 1.85);           // norra, utanför fönstren
    plane(3.7, 120, pavingW, -0.92 - 1.85, 0.0, 45);           // västra
    plane(160, 3.0, paving, 20, 0.0, -15.5);                   // motsatt sida
    plane(3.0, 120, pavingW, -12.5, 0.0, 45);
    const curb = new T.MeshStandardMaterial({ color: 0x9a9b9c, roughness: 0.8 });
    add(new T.Mesh(new T.BoxGeometry(160, 0.15, 0.2), curb)).position.set(20, -0.07, -5.1);
    add(new T.Mesh(new T.BoxGeometry(160, 0.15, 0.2), curb)).position.set(20, -0.07, -14);
    add(new T.Mesh(new T.BoxGeometry(0.2, 0.15, 120), curb)).position.set(-4.65, -0.07, 55);
    add(new T.Mesh(new T.BoxGeometry(0.2, 0.15, 120), curb)).position.set(-11, -0.07, 55);
    // spårvägsspår i gatsten
    const railM = new T.MeshStandardMaterial({ color: 0xb6bcc2, metalness: 0.95, roughness: 0.3 });
    [-8.2, -11.0].forEach(z => {
      plane(160, 2.4, cobble, 20, -0.13, z);
      [-0.72, 0.72].forEach(o => add(new T.Mesh(new T.BoxGeometry(160, 0.03, 0.07), railM)).position.set(20, -0.115, z + o));
      // kontaktledning
      add(new T.Mesh(new T.BoxGeometry(160, 0.015, 0.015), new T.MeshStandardMaterial({ color: 0x222222 }))).position.set(20, 6.0, z);
    });
    // stolpar för ledningen
    for (let x = -40; x <= 80; x += 25) {
      [-4.8, -14.3].forEach(z => {
        const pole = add(new T.Mesh(new T.CylinderGeometry(0.1, 0.13, 7, 10), new T.MeshStandardMaterial({ color: 0x3a4a44, metalness: 0.6, roughness: 0.5 })));
        pole.position.set(x, 3.5, z);
      });
      add(new T.Mesh(new T.BoxGeometry(0.02, 0.02, 9.5), new T.MeshStandardMaterial({ color: 0x222222 }))).position.set(x, 6.2, -9.55);
      // gatlykta
      const head = add(new T.Mesh(new T.SphereGeometry(0.22, 12, 10), new T.MeshStandardMaterial({ color: 0xfff1cc, emissive: 0xffd88a, emissiveIntensity: 0.6 })));
      head.position.set(x + 0.6, 5.2, -4.8);
      add(new T.Mesh(new T.BoxGeometry(0.7, 0.05, 0.05), new T.MeshStandardMaterial({ color: 0x3a4a44 }))).position.set(x + 0.3, 5.45, -4.8);
    }
    // träd längs västra gatan
    const trunkM = new T.MeshStandardMaterial({ color: 0x4a3626, roughness: 0.9 });
    const leafM = new T.MeshStandardMaterial({ color: 0x4f7d3a, roughness: 0.85 });
    for (let z = 4; z < 60; z += 9) {
      const tr = add(new T.Mesh(new T.CylinderGeometry(0.15, 0.22, 3.2, 8), trunkM)); tr.position.set(-4.1, 1.6, z);
      for (let k = 0; k < 4; k++) { const f = add(new T.Mesh(new T.SphereGeometry(1.2 + Math.random() * 0.5, 12, 10), leafM)); f.position.set(-4.1 + (Math.random() - 0.5) * 1.4, 3.8 + Math.random() * 1.2, z + (Math.random() - 0.5) * 1.4); }
    }
    // hus på andra sidan gatorna
    let x = -40;
    while (x < 90) {
      const w = 9 + Math.random() * 6, floors = 4 + (Math.random() * 2 | 0), h = 3.2 * floors + 3.6;
      const fc = facadeTexture(FACADE_COLORS[Math.random() * FACADE_COLORS.length | 0], floors, Math.max(3, Math.round(w / 2.6)), SHOPS[Math.random() * SHOPS.length | 0]);
      const front = new T.MeshStandardMaterial({ map: tex(fc), roughness: 0.85 });
      const plain = new T.MeshStandardMaterial({ color: 0x8e7f6e, roughness: 0.9 });
      const roof = new T.MeshStandardMaterial({ color: 0x4a3a36, roughness: 0.8 });
      const b = add(new T.Mesh(new T.BoxGeometry(w, h, 12), [plain, plain, roof, plain, front, plain]));
      b.position.set(x + w / 2, h / 2, -17 - 6);
      x += w;
    }
    let z = -17;
    while (z < 90) {
      const w = 9 + Math.random() * 6, floors = 4 + (Math.random() * 2 | 0), h = 3.2 * floors + 3.6;
      const fc = facadeTexture(FACADE_COLORS[Math.random() * FACADE_COLORS.length | 0], floors, Math.max(3, Math.round(w / 2.6)), SHOPS[Math.random() * SHOPS.length | 0]);
      const front = new T.MeshStandardMaterial({ map: tex(fc), roughness: 0.85 });
      const plain = new T.MeshStandardMaterial({ color: 0x8e7f6e, roughness: 0.9 });
      const roof = new T.MeshStandardMaterial({ color: 0x4a3a36, roughness: 0.8 });
      const b = add(new T.Mesh(new T.BoxGeometry(12, h, w), [front, plain, roof, plain, plain, plain]));
      b.position.set(-14 - 6, h / 2, z + w / 2);
      z += w;
    }
    // caféets egen fasad utåt (ovanför fönstren och längs gatan)
    const ownFacade = new T.MeshStandardMaterial({ color: 0xd7c49d, roughness: 0.9 });
    const up = add(new T.Mesh(new T.BoxGeometry(14.5, 12, 0.3), ownFacade)); up.position.set(WALL_W + 7, WALL_H + 6, WALL_N - 0.2);
    const upW = add(new T.Mesh(new T.BoxGeometry(0.3, 12, 14.5), ownFacade)); upW.position.set(WALL_W - 0.2, WALL_H + 6, WALL_N + 7);
    // markis ovanför fönstren
    const aw = new T.MeshStandardMaterial({ color: 0x2f5a3f, roughness: 0.7, side: T.DoubleSide });
    const awn = add(new T.Mesh(new T.BoxGeometry(4.3, 0.02, 1.1), aw)); awn.position.set(1.4, WALL_H + 0.05, WALL_N - 0.7); awn.rotation.x = -0.45;
    const awnW = add(new T.Mesh(new T.BoxGeometry(1.1, 0.02, 2.2), aw)); awnW.position.set(WALL_W - 0.7, WALL_H + 0.05, 0.6); awnW.rotation.z = 0.45;
    // skylt
    const [sc, sg] = canvas(512, 96);
    sg.fillStyle = '#2f5a3f'; sg.fillRect(0, 0, 512, 96); sg.fillStyle = '#f3e6c4'; sg.font = `600 56px ${FONT}`; sg.textAlign = 'center'; sg.textBaseline = 'middle'; sg.fillText('CAFÉ SPÅRVAGNEN', 256, 52);
    const sign = add(new T.Mesh(new T.PlaneGeometry(3.2, 0.6), new T.MeshStandardMaterial({ map: tex(sc) })));
    sign.position.set(1.4, WALL_H + 1.1, WALL_N - 0.36); sign.rotation.y = Math.PI;

    // himmel
    const skyGeo = new T.SphereGeometry(3800, 32, 16);
    const cols = [], pos = skyGeo.attributes.position;
    const top = new T.Color('#6f9fd0'), hor = new T.Color('#dceaf3');
    for (let i = 0; i < pos.count; i++) { const y = Math.max(0, pos.getY(i) / 3800); const c = hor.clone().lerp(top, Math.pow(y, 0.6)); cols.push(c.r, c.g, c.b); }
    skyGeo.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
    const sky = new T.Mesh(skyGeo, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, depthWrite: false }));
    sky.position.set(200, 0, -400);
    scene.add(sky);
    // moln
    const cloudM = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, fog: false });
    for (let k = 0; k < 10; k++) {
      const cl = new T.Group();
      for (let j = 0; j < 5; j++) { const s = new T.Mesh(new T.SphereGeometry(80 + Math.random() * 90, 12, 10), cloudM); s.position.set(j * 110 + Math.random() * 40, Math.random() * 40, Math.random() * 60); s.scale.y = 0.55; cl.add(s); }
      cl.position.set(-1500 + Math.random() * 3500, 1300 + Math.random() * 700, -3000 + Math.random() * 1200);
      cl.userData.v = 4 + Math.random() * 6;
      scene.add(cl); clouds.push(cl);
    }

    // spårvagnar på gatan
    [['2 MÖLNDAL', -8.2, 1], ['6 KORTEDALA', -11.0, -1], ['11 SALTHOLMEN', -8.2, 1], ['5 TORP', -11.0, -1]].forEach(([s, zz, dir], k) => {
      const tm = makeStreetTram(s);
      tm.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      tm.position.set(dir > 0 ? -70 : 100, -0.12, zz);
      out.add(tm);
      streetTrams.push({ mesh: tm, dir, x: dir > 0 ? -70 - k * 40 : 100 + k * 40, wait: 0, speed: 7 + Math.random() * 2, rang: false });
    });
    // fotgängare
    for (let k = 0; k < 18; k++) {
      const mesh = makePerson();
      out.add(mesh);
      const p = { mesh };
      spawnPerson(p, true);
      people.push(p);
    }
  }
  const clouds = [];

  // ---------------- animation ----------------
  function update(dt, t, camera) {
    // fotgängare
    people.forEach(p => {
      p.s += p.dir * p.speed * dt;
      if (p.s > p.lane.to || p.s < p.lane.from) { spawnPerson(p, false); }
      const m = p.mesh;
      if (p.lane.axis === 'x') m.position.set(p.s, 0, p.lane.fixed); else m.position.set(p.lane.fixed, 0, p.s);
      p.phase += dt * p.speed * 3.4;
      const sw = Math.sin(p.phase);
      const u = m.userData;
      u.legs[0].rotation.x = sw * 0.5; u.legs[1].rotation.x = -sw * 0.5;
      u.arms[0].rotation.x = -sw * 0.4; if (!u.umbrella) u.arms[1].rotation.x = sw * 0.4;
      m.position.y = Math.abs(Math.cos(p.phase)) * 0.03;
    });
    // spårvagnar
    streetTrams.forEach(tr => {
      if (tr.wait > 0) { tr.wait -= dt; return; }
      tr.x += tr.dir * tr.speed * dt;
      tr.mesh.position.x = tr.x;
      if (!tr.rang && Math.abs(tr.x - 1.5) < 10) { tr.rang = true; if (Math.random() < 0.15 && Sound.tramBell) Sound.tramBell(); }
      if ((tr.dir > 0 && tr.x > 110) || (tr.dir < 0 && tr.x < -80)) {
        tr.x = tr.dir > 0 ? -80 : 110; tr.wait = 6 + Math.random() * 14; tr.rang = false; tr.speed = 7 + Math.random() * 2;
      }
    });
    // moln
    clouds.forEach(c => { c.position.x += c.userData.v * dt; if (c.position.x > 2200) c.position.x = -1800; });
    // levande ljus
    const fl = 0.85 + Math.sin(t * 17) * 0.06 + Math.sin(t * 29 + 1) * 0.05 + (Math.random() - 0.5) * 0.08;
    if (flame) { flame.scale.set(1, fl, 1); flame.rotation.z = Math.sin(t * 7) * 0.08; }
    if (candleLight) candleLight.intensity = 0.55 * fl;
    // dölj lampan om kameran är ovanför den
    if (lampGroup && camera) lampGroup.visible = camera.position.y < (WALL_H - 1.3 - TABLE_H) * M;
  }

  return {
    build, update,
    floorY: FLOOR_Y,
    bounds: { minX: WALL_W * M + 3, minZ: WALL_N * M + 3, maxX: 12 * M, maxZ: 12 * M, minY: FLOOR_Y + 4 }
  };
})();
