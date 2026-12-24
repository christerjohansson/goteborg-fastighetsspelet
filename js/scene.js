/* 3D-scenen: bräde, pjäser, tärningar, hus, effekter och kamera (Three.js) */
'use strict';

const Scene3D = (() => {
  // ---- Mått ----
  const B = 22.2, C = 3, W = 1.8, HB = B / 2;
  const PLINTH_H = 0.25, BOARD_H = 0.4, TOP = PLINTH_H + BOARD_H; // brädets ovansida
  const FONT = '"Oswald","Arial Narrow","Roboto Condensed",Arial,sans-serif';
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

  let renderer, scene, camera, clock, container;
  let boardTop, highlight, activeRing, envTex;
  const tokens = {};       // id -> {group, color, square, jailed, moving}
  const plaques = {};      // ruta -> mesh
  const buildings = {};    // ruta -> [mesh]
  const decks = {};
  let dice = [];
  let bulbs, bulbData = [], celebrateUntil = 0;
  let tramParts = [];
  const gulls = [];
  let motes;
  const tweens = [];
  const fx = [];
  let speed = 1;
  let autoCam = true, userCamUntil = 0, attract = false;
  const cam = { target: V3(0, 0, 0), theta: 0, phi: 0.82, radius: 31 };
  const goal = { target: V3(0, 0, 0), theta: 0, phi: 0.82, radius: 31 };
  let hoverCb = null, clickCb = null;
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  // ---- Hjälpfunktioner ----
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = {
    linear: t => t,
    outCubic: t => 1 - Math.pow(1 - t, 3),
    inOutCubic: t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
    outBack: t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
    outElastic: t => t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI) / 3) + 1
  };
  const wrapPi = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

  function tween(duration, update, easing = ease.linear) {
    return new Promise(res => {
      tweens.push({ t: 0, d: Math.max(0.001, duration / speed), update, easing, res });
    });
  }
  function wait(sec) { return tween(sec, () => {}); }

  function rr(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
  }

  // ---- Rutornas geometri ----
  function squareInfo(i) {
    const side = Math.floor(i / 10), k = i % 10;
    let x, z;
    const inner = HB - C;
    if (k === 0) {
      [x, z] = [[HB - C / 2, HB - C / 2], [-HB + C / 2, HB - C / 2], [-HB + C / 2, -HB + C / 2], [HB - C / 2, -HB + C / 2]][side];
    } else {
      const off = inner - (k - 0.5) * W;
      if (side === 0) { x = off; z = HB - C / 2; }
      else if (side === 1) { x = -HB + C / 2; z = off; }
      else if (side === 2) { x = -off; z = -HB + C / 2; }
      else { x = HB - C / 2; z = -off; }
    }
    const inward = [[0, -1], [1, 0], [0, 1], [-1, 0]][side];
    const along = [[-1, 0], [0, -1], [1, 0], [0, 1]][side];
    return { x, z, side, k, inward, along, corner: k === 0 };
  }
  const sideTheta = s => [0, -Math.PI / 2, Math.PI, Math.PI / 2][s];

  function indexFromXZ(x, z) {
    if (Math.abs(x) > HB || Math.abs(z) > HB) return -1;
    const e = HB - C;
    if (Math.abs(x) < e && Math.abs(z) < e) return -1;
    if (z > e) { if (x > e) return 0; if (x < -e) return 10; return 1 + Math.floor((e - x) / W); }
    if (z < -e) { if (x < -e) return 20; if (x > e) return 30; return 21 + Math.floor((x + e) / W); }
    if (x < -e) return 11 + Math.floor((e - z) / W);
    return 31 + Math.floor((z + e) / W);
  }

  function slotPos(i, j, n, jailed) {
    if (i === 10) {
      if (jailed) {
        const cx = -HB + C - 1.02, cz = HB - C + 1.02;
        const g = [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42], [0, 0], [0, -0.75]];
        const o = n === 1 ? [0, 0] : g[j % 6];
        return { x: cx + o[0], z: cz + o[1] };
      }
      const v = [[-10.6, 10.6], [-9.75, 10.62], [-8.95, 10.62], [-10.62, 9.75], [-10.62, 8.95], [-8.3, 10.62]];
      return { x: v[j % 6][0], z: v[j % 6][1] };
    }
    const info = squareInfo(i);
    const cols = info.corner ? 3 : 2;
    const r = Math.floor(j / cols), c = j % cols;
    const nRows = Math.ceil(n / cols);
    const inRow = Math.min(cols, n - r * cols);
    const a = (c - (inRow - 1) / 2) * 0.72;
    const b = (r - (nRows - 1) / 2) * 0.74 - (info.corner ? 0 : 0.3);
    return { x: info.x + info.along[0] * a + info.inward[0] * b, z: info.z + info.along[1] * a + info.inward[1] * b };
  }

  // ======================================================================
  //  BRÄDETS TEXTUR
  // ======================================================================
  function drawBoardTexture() {
    const N = 4096, s = N / B;
    const P = v => v * s;
    const cv = document.createElement('canvas');
    cv.width = cv.height = N;
    const g = cv.getContext('2d');
    g.textAlign = 'center'; g.textBaseline = 'middle';

    // grundfärg
    g.fillStyle = '#efe9d8'; g.fillRect(0, 0, N, N);
    // mittfält
    const ip = P(C);
    const grad = g.createRadialGradient(N / 2, N / 2, P(1), N / 2, N / 2, P(11));
    grad.addColorStop(0, '#e6f1ea'); grad.addColorStop(1, '#bcd8cc');
    g.fillStyle = grad; g.fillRect(ip, ip, N - 2 * ip, N - 2 * ip);
    // diskret vågmönster
    g.save();
    g.beginPath(); g.rect(ip, ip, N - 2 * ip, N - 2 * ip); g.clip();
    g.strokeStyle = 'rgba(30,90,110,0.07)'; g.lineWidth = P(0.04);
    for (let y = ip + P(0.3); y < N - ip; y += P(0.55)) {
      g.beginPath();
      for (let x = ip; x <= N - ip; x += P(0.1)) {
        const yy = y + Math.sin((x / s) * 2.2 + y * 0.01) * P(0.08);
        x === ip ? g.moveTo(x, yy) : g.lineTo(x, yy);
      }
      g.stroke();
    }
    g.restore();

    for (let i = 0; i < 40; i++) drawSquare(g, i, P);

    g.lineWidth = P(0.07); g.strokeStyle = '#14202b';
    g.strokeRect(P(0.035), P(0.035), N - P(0.07), N - P(0.07));
    g.strokeRect(ip, ip, N - 2 * ip, N - 2 * ip);

    drawCenter(g, P, N);
    return cv;
  }

  function fitText(g, text, x, y, maxW, size, weight = '700', family = FONT) {
    let sz = size;
    g.font = `${weight} ${sz}px ${family}`;
    while (g.measureText(text).width > maxW && sz > 6) { sz *= 0.95; g.font = `${weight} ${sz}px ${family}`; }
    g.fillText(text, x, y);
  }

  function drawSquare(g, i, P) {
    const sq = SQUARES[i];
    const info = squareInfo(i);
    const cx = P(info.x + HB), cy = P(info.z + HB);
    g.save();
    g.translate(cx, cy);
    if (info.corner) { drawCorner(g, i, P); g.restore(); return; }
    g.rotate([0, Math.PI / 2, Math.PI, -Math.PI / 2][info.side]);
    const w = P(W), h = P(C);
    g.fillStyle = '#f6f1e2'; g.fillRect(-w / 2, -h / 2, w, h);
    g.fillStyle = '#1b2630';
    const maxW = w - P(0.18);
    const nameLines = (y0, size = P(0.27)) => sq.label.split('\n').forEach((l, k) => fitText(g, l, 0, y0 + k * P(0.32), maxW, size));
    const price = (y = P(0.92)) => { g.fillStyle = '#1b2630'; fitText(g, fmtKr(sq.price).toUpperCase(), 0, y, maxW, P(0.24), '600'); };

    if (sq.type === 'street') {
      g.fillStyle = GROUPS[sq.group].color;
      g.fillRect(-w / 2, -h / 2, w, P(0.62));
      g.strokeStyle = '#1b2630'; g.lineWidth = P(0.03);
      g.beginPath(); g.moveTo(-w / 2, -h / 2 + P(0.62)); g.lineTo(w / 2, -h / 2 + P(0.62)); g.stroke();
      // liten glans i färgfältet
      const gl = g.createLinearGradient(0, -h / 2, 0, -h / 2 + P(0.62));
      gl.addColorStop(0, 'rgba(255,255,255,0.28)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gl; g.fillRect(-w / 2, -h / 2, w, P(0.3));
      g.fillStyle = '#1b2630';
      nameLines(-P(0.5));
      g.fillStyle = '#5b6670';
      fitText(g, sq.area, 0, P(0.3), maxW, P(0.17), 'italic 400', 'Georgia,serif');
      price();
    } else if (sq.type === 'station') {
      nameLines(-P(1.12));
      drawTramIcon(g, 0, P(0.12), P(1));
      price();
    } else if (sq.type === 'utility') {
      nameLines(-P(1.12));
      if (i === 12) drawBulbIcon(g, 0, P(0.1), P(1)); else drawDropIcon(g, 0, P(0.1), P(1));
      price();
    } else if (sq.type === 'chance') {
      fitText(g, 'CHANS', 0, -P(1.1), maxW, P(0.3));
      g.save(); g.translate(0, P(0.28)); g.rotate(-0.12);
      g.font = `700 ${P(1.45)}px ${FONT}`;
      g.lineWidth = P(0.07); g.strokeStyle = '#1b2630'; g.strokeText('?', 0, 0);
      g.fillStyle = '#ef7d1a'; g.fillText('?', 0, 0);
      g.restore();
    } else if (sq.type === 'chest') {
      g.fillStyle = '#1b2630';
      nameLines(-P(1.12));
      drawChestIcon(g, 0, P(0.3), P(1));
    } else if (sq.type === 'tax') {
      g.fillStyle = '#1b2630';
      nameLines(-P(1.12));
      if (i === 4) drawCoinsIcon(g, 0, P(0.05), P(1)); else drawRingIcon(g, 0, P(0.05), P(1));
      g.fillStyle = '#1b2630';
      fitText(g, 'BETALA', 0, P(0.72), maxW, P(0.18), '500');
      fitText(g, fmtKr(sq.amount).toUpperCase(), 0, P(1.0), maxW, P(0.24), '600');
    }
    // ram + markering för ägarskylt
    g.strokeStyle = '#1b2630'; g.lineWidth = P(0.035); g.strokeRect(-w / 2, -h / 2, w, h);
    if (sq.price) {
      g.strokeStyle = 'rgba(27,38,48,0.18)'; g.lineWidth = P(0.015);
      g.setLineDash([P(0.06), P(0.05)]);
      g.beginPath(); g.moveTo(-w / 2 + P(0.12), P(1.18)); g.lineTo(w / 2 - P(0.12), P(1.18)); g.stroke();
      g.setLineDash([]);
    }
    g.restore();
  }

  function drawCorner(g, i, P) {
    const h = P(C);
    g.fillStyle = '#f6f1e2'; g.fillRect(-h / 2, -h / 2, h, h);
    const u = P(1);
    if (i === 0) {
      g.save(); g.rotate(-Math.PI / 4);
      g.fillStyle = '#1b2630';
      fitText(g, 'INKASSERA 4 000 KR', 0, -0.72 * u, 3 * u, 0.24 * u, '500');
      fitText(g, 'NÄR DU PASSERAR', 0, -0.45 * u, 3 * u, 0.2 * u, '500');
      g.font = `700 ${0.95 * u}px ${FONT}`;
      g.lineWidth = 0.06 * u; g.strokeStyle = '#7a0f0f'; g.strokeText('START', 0, 0.22 * u);
      g.fillStyle = '#d42020'; g.fillText('START', 0, 0.22 * u);
      g.restore();
      // pil åt vänster (färdriktning)
      g.fillStyle = '#d42020';
      g.beginPath();
      g.moveTo(-1.25 * u, 1.05 * u); g.lineTo(-0.75 * u, 0.72 * u); g.lineTo(-0.75 * u, 0.9 * u);
      g.lineTo(1.15 * u, 0.9 * u); g.lineTo(1.15 * u, 1.2 * u); g.lineTo(-0.75 * u, 1.2 * u); g.lineTo(-0.75 * u, 1.38 * u);
      g.closePath(); g.fill();
    } else if (i === 10) {
      const s0 = -1.5 * u, strip = 0.96 * u;
      g.fillStyle = '#f39c34';
      g.fillRect(s0 + strip, s0, h - strip, h - strip);
      g.strokeStyle = '#1b2630'; g.lineWidth = 0.035 * u;
      g.strokeRect(s0 + strip, s0, h - strip, h - strip);
      // galler
      g.save(); g.translate(0.48 * u, -0.48 * u);
      g.fillStyle = '#fbe3c0'; rr(g, -0.62 * u, -0.62 * u, 1.24 * u, 1.24 * u, 0.06 * u); g.fill();
      g.strokeStyle = '#1b2630'; g.lineWidth = 0.07 * u;
      for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(k * 0.24 * u, -0.6 * u); g.lineTo(k * 0.24 * u, 0.6 * u); g.stroke(); }
      g.lineWidth = 0.04 * u; rr(g, -0.62 * u, -0.62 * u, 1.24 * u, 1.24 * u, 0.06 * u); g.stroke();
      g.rotate(Math.PI / 4);
      g.fillStyle = 'rgba(255,255,255,0.0)';
      g.restore();
      g.save(); g.translate(0.48 * u, -0.48 * u);
      g.fillStyle = '#1b2630';
      fitText(g, 'FÄNGELSE', 0, 0.82 * u, 1.8 * u, 0.27 * u, '700');
      g.restore();
      g.fillStyle = '#1b2630';
      g.save(); g.translate(-1.02 * u, -0.45 * u); g.rotate(Math.PI / 2);
      fitText(g, 'BARA', 0, 0, 1.6 * u, 0.32 * u); g.restore();
      fitText(g, 'PÅ BESÖK', 0.45 * u, 1.02 * u, 1.9 * u, 0.32 * u);
    } else if (i === 20) {
      g.save(); g.rotate(3 * Math.PI / 4);
      g.fillStyle = '#1b2630';
      fitText(g, 'FRI', 0, -0.95 * u, 2 * u, 0.36 * u);
      g.fillStyle = '#1f5fae'; rr(g, -0.48 * u, -0.6 * u, 0.96 * u, 0.96 * u, 0.12 * u); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 0.05 * u; rr(g, -0.42 * u, -0.54 * u, 0.84 * u, 0.84 * u, 0.09 * u); g.stroke();
      g.fillStyle = '#fff'; g.font = `700 ${0.72 * u}px ${FONT}`; g.fillText('P', 0, -0.1 * u);
      g.fillStyle = '#1b2630';
      fitText(g, 'PARKERING', 0, 0.75 * u, 2.4 * u, 0.36 * u);
      g.restore();
    } else if (i === 30) {
      g.save(); g.rotate(-3 * Math.PI / 4);
      g.fillStyle = '#1b2630';
      fitText(g, 'GÅ I', 0, -0.95 * u, 2 * u, 0.36 * u);
      // polisbricka
      g.fillStyle = '#1f3f7a';
      g.beginPath(); g.moveTo(0, -0.62 * u); g.lineTo(0.5 * u, -0.42 * u); g.lineTo(0.42 * u, 0.12 * u);
      g.quadraticCurveTo(0, 0.42 * u, -0.42 * u, 0.12 * u); g.lineTo(-0.5 * u, -0.42 * u); g.closePath(); g.fill();
      g.fillStyle = '#e8c04a';
      star(g, 0, -0.16 * u, 0.25 * u, 0.11 * u, 5); g.fill();
      g.fillStyle = '#1b2630';
      fitText(g, 'FÄNGELSE', 0, 0.75 * u, 2.4 * u, 0.36 * u);
      g.restore();
    }
    g.strokeStyle = '#1b2630'; g.lineWidth = P(0.035); g.strokeRect(-h / 2, -h / 2, h, h);
  }

  function star(g, x, y, R, r, n) {
    g.beginPath();
    for (let k = 0; k < n * 2; k++) {
      const a = -Math.PI / 2 + k * Math.PI / n, rad = k % 2 ? r : R;
      const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
      k ? g.lineTo(px, py) : g.moveTo(px, py);
    }
    g.closePath();
  }

  function drawTramIcon(g, x, y, u) {
    g.save(); g.translate(x, y);
    g.strokeStyle = '#1b2630'; g.lineWidth = 0.035 * u;
    g.beginPath(); g.moveTo(-0.15 * u, -0.32 * u); g.lineTo(0.05 * u, -0.55 * u); g.lineTo(0.25 * u, -0.32 * u); g.stroke();
    g.beginPath(); g.moveTo(-0.1 * u, -0.56 * u); g.lineTo(0.2 * u, -0.56 * u); g.stroke();
    g.fillStyle = '#f4f6f8'; rr(g, -0.62 * u, -0.32 * u, 1.24 * u, 0.55 * u, 0.12 * u); g.fill(); g.stroke();
    g.fillStyle = '#1f5fae'; g.fillRect(-0.6 * u, 0.06 * u, 1.2 * u, 0.12 * u);
    g.fillStyle = '#2b3c4e';
    for (let k = 0; k < 4; k++) g.fillRect((-0.52 + k * 0.27) * u, -0.24 * u, 0.2 * u, 0.2 * u);
    g.fillStyle = '#1b2630';
    [-0.38, -0.18, 0.18, 0.38].forEach(px => { g.beginPath(); g.arc(px * u, 0.26 * u, 0.07 * u, 0, Math.PI * 2); g.fill(); });
    g.fillRect(-0.7 * u, 0.34 * u, 1.4 * u, 0.03 * u);
    g.restore();
  }
  function drawBulbIcon(g, x, y, u) {
    g.save(); g.translate(x, y);
    g.strokeStyle = '#1b2630'; g.lineWidth = 0.035 * u;
    g.fillStyle = '#ffd84d';
    g.beginPath(); g.arc(0, -0.12 * u, 0.32 * u, Math.PI * 0.8, Math.PI * 2.2); g.lineTo(0.12 * u, 0.32 * u); g.lineTo(-0.12 * u, 0.32 * u); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#9aa4ad'; g.fillRect(-0.13 * u, 0.32 * u, 0.26 * u, 0.16 * u); g.strokeRect(-0.13 * u, 0.32 * u, 0.26 * u, 0.16 * u);
    g.strokeStyle = '#e0a400';
    for (let k = 0; k < 7; k++) { const a = Math.PI + k * Math.PI / 6; g.beginPath(); g.moveTo(Math.cos(a) * 0.42 * u, -0.12 * u + Math.sin(a) * 0.42 * u); g.lineTo(Math.cos(a) * 0.56 * u, -0.12 * u + Math.sin(a) * 0.56 * u); g.stroke(); }
    g.restore();
  }
  function drawDropIcon(g, x, y, u) {
    g.save(); g.translate(x, y);
    g.fillStyle = '#3a8fd9'; g.strokeStyle = '#1b2630'; g.lineWidth = 0.035 * u;
    g.beginPath(); g.moveTo(0, -0.55 * u);
    g.bezierCurveTo(0.2 * u, -0.25 * u, 0.42 * u, -0.02 * u, 0.42 * u, 0.18 * u);
    g.arc(0, 0.18 * u, 0.42 * u, 0, Math.PI);
    g.bezierCurveTo(-0.42 * u, -0.02 * u, -0.2 * u, -0.25 * u, 0, -0.55 * u);
    g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.ellipse(-0.16 * u, 0.12 * u, 0.07 * u, 0.15 * u, 0.3, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  function drawChestIcon(g, x, y, u) {
    g.save(); g.translate(x, y);
    g.strokeStyle = '#1b2630'; g.lineWidth = 0.035 * u;
    g.fillStyle = '#9a5b2e';
    g.beginPath(); g.moveTo(-0.6 * u, -0.1 * u); g.quadraticCurveTo(0, -0.62 * u, 0.6 * u, -0.1 * u); g.closePath(); g.fill(); g.stroke();
    g.fillRect(-0.6 * u, -0.1 * u, 1.2 * u, 0.62 * u); g.strokeRect(-0.6 * u, -0.1 * u, 1.2 * u, 0.62 * u);
    g.fillStyle = '#e0b23c';
    g.fillRect(-0.6 * u, 0.02 * u, 1.2 * u, 0.09 * u);
    [-0.4, 0.4].forEach(px => g.fillRect(px * u - 0.05 * u, -0.32 * u, 0.1 * u, 0.84 * u));
    g.fillRect(-0.1 * u, -0.05 * u, 0.2 * u, 0.24 * u);
    g.fillStyle = '#1b2630'; g.beginPath(); g.arc(0, 0.05 * u, 0.035 * u, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  function drawCoinsIcon(g, x, y, u) {
    g.save(); g.translate(x, y);
    g.strokeStyle = '#7a5a12'; g.lineWidth = 0.03 * u;
    for (let k = 0; k < 5; k++) {
      g.fillStyle = k % 2 ? '#f2c94c' : '#e6b632';
      g.beginPath(); g.ellipse(-0.18 * u, (0.3 - k * 0.12) * u, 0.3 * u, 0.1 * u, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    }
    for (let k = 0; k < 3; k++) {
      g.fillStyle = k % 2 ? '#f2c94c' : '#e6b632';
      g.beginPath(); g.ellipse(0.3 * u, (0.3 - k * 0.12) * u, 0.24 * u, 0.08 * u, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    }
    g.restore();
  }
  function drawRingIcon(g, x, y, u) {
    g.save(); g.translate(x, y);
    g.strokeStyle = '#d8a93a'; g.lineWidth = 0.1 * u;
    g.beginPath(); g.arc(0, 0.12 * u, 0.32 * u, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#bfe6ff'; g.strokeStyle = '#1b2630'; g.lineWidth = 0.03 * u;
    g.beginPath(); g.moveTo(0, -0.18 * u); g.lineTo(0.2 * u, -0.38 * u); g.lineTo(0.12 * u, -0.5 * u); g.lineTo(-0.12 * u, -0.5 * u); g.lineTo(-0.2 * u, -0.38 * u); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }

  function drawCenter(g, P, N) {
    const u = P(1);
    g.save(); g.translate(N / 2, N / 2); g.rotate(-Math.PI / 4);
    // stadssiluett
    g.save(); g.translate(0, -1.25 * u);
    g.fillStyle = 'rgba(28,58,84,0.85)'; g.strokeStyle = 'rgba(28,58,84,0.85)';
    // Älvsborgsbron
    g.lineWidth = 0.05 * u;
    g.beginPath(); g.moveTo(-5.4 * u, 0); g.lineTo(-1.6 * u, 0); g.stroke();
    [-4.8, -2.3].forEach(px => g.fillRect(px * u - 0.06 * u, -1.15 * u, 0.12 * u, 1.15 * u));
    g.lineWidth = 0.03 * u;
    g.beginPath(); g.moveTo(-5.4 * u, -0.1 * u); g.quadraticCurveTo(-5.1 * u, -0.6 * u, -4.8 * u, -1.1 * u);
    g.quadraticCurveTo(-3.55 * u, -0.05 * u, -2.3 * u, -1.1 * u); g.quadraticCurveTo(-1.95 * u, -0.6 * u, -1.6 * u, -0.1 * u); g.stroke();
    for (let k = 0; k < 14; k++) { const px = -4.8 + k * 0.18; const yy = -1.1 + 1.05 * (1 - Math.pow((px + 3.55) / 1.25, 2)); g.beginPath(); g.moveTo(px * u, Math.min(-0.05, yy) * u); g.lineTo(px * u, 0); g.stroke(); }
    // hus och Läppstiftet
    const blocks = [[-1.4, 0.55, 0.5], [-0.85, 0.85, 0.45], [-0.35, 0.6, 0.4], [0.1, 0.95, 0.5], [0.7, 0.7, 0.4]];
    blocks.forEach(([bx, bh, bw]) => g.fillRect(bx * u, -bh * u, bw * u, bh * u));
    g.fillRect(1.25 * u, -2.0 * u, 0.42 * u, 2.0 * u);
    g.fillStyle = '#c8322f'; g.fillRect(1.25 * u, -2.3 * u, 0.42 * u, 0.32 * u);
    g.fillStyle = 'rgba(28,58,84,0.85)';
    // hamnkranar
    g.lineWidth = 0.05 * u;
    [[2.2, 1.6], [3.4, 1.9], [4.5, 1.5]].forEach(([kx, kh]) => {
      g.beginPath(); g.moveTo((kx - 0.2) * u, 0); g.lineTo(kx * u, -kh * u); g.lineTo((kx + 0.2) * u, 0); g.stroke();
      g.beginPath(); g.moveTo((kx - 0.5) * u, -kh * u); g.lineTo((kx + 0.9) * u, -(kh - 0.05) * u); g.stroke();
      g.beginPath(); g.moveTo((kx + 0.7) * u, -(kh - 0.05) * u); g.lineTo((kx + 0.7) * u, -(kh - 0.55) * u); g.stroke();
      g.fillRect((kx - 0.15) * u, -(kh + 0.12) * u, 0.3 * u, 0.2 * u);
    });
    g.restore();
    // vågor
    g.strokeStyle = 'rgba(40,110,150,0.45)'; g.lineWidth = 0.05 * u;
    for (let r = 0; r < 3; r++) {
      g.beginPath();
      for (let x = -5.5; x <= 5.5; x += 0.05) { const yy = -1.12 + r * 0.0 + Math.sin(x * 4 + r) * 0.04; x === -5.5 ? g.moveTo(x * u, yy * u) : g.lineTo(x * u, yy * u); }
      if (r === 0) g.stroke();
    }
    // titelbanderoll
    g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 0.25 * u; g.shadowOffsetY = 0.08 * u;
    g.fillStyle = '#13324f'; rr(g, -5.2 * u, -1.0 * u, 10.4 * u, 2.0 * u, 0.3 * u); g.fill();
    g.shadowColor = 'transparent';
    g.strokeStyle = '#d8b05a'; g.lineWidth = 0.09 * u; rr(g, -5.2 * u, -1.0 * u, 10.4 * u, 2.0 * u, 0.3 * u); g.stroke();
    g.lineWidth = 0.025 * u; rr(g, -5.0 * u, -0.82 * u, 10.0 * u, 1.64 * u, 0.22 * u); g.stroke();
    const tg = g.createLinearGradient(0, -0.7 * u, 0, 0.7 * u);
    tg.addColorStop(0, '#fbe7b0'); tg.addColorStop(0.5, '#e2b45a'); tg.addColorStop(1, '#b98a35');
    g.fillStyle = tg;
    try { g.letterSpacing = `${0.12 * u}px`; } catch (e) {}
    fitText(g, 'GÖTEBORG', 0, 0.05 * u, 9.2 * u, 1.45 * u, '700');
    try { g.letterSpacing = '0px'; } catch (e) {}
    // tre kronor
    g.fillStyle = '#d8b05a';
    [-0.5, 0, 0.5].forEach((cx, k) => crown(g, cx * u, (-1.32 + (k === 1 ? -0.08 : 0)) * u, 0.32 * u));
    g.fillStyle = '#13324f';
    fitText(g, 'FASTIGHETSSPELET', 0, 1.45 * u, 8 * u, 0.5 * u, '600');
    g.fillStyle = 'rgba(19,50,79,0.65)';
    fitText(g, 'GRUNDAT 1621  ·  SPÅRVAGNAR, HAMNKRANAR & HAGABULLAR', 0, 2.05 * u, 9 * u, 0.22 * u, '500');
    g.restore();

    // kortplatser
    const deckSpot = (x, z, label, col) => {
      g.save(); g.translate(P(x + HB), P(z + HB)); g.rotate(-Math.PI / 4);
      g.setLineDash([0.12 * u, 0.08 * u]); g.lineWidth = 0.04 * u; g.strokeStyle = col;
      rr(g, -1.35 * u, -0.88 * u, 2.7 * u, 1.76 * u, 0.15 * u); g.stroke(); g.setLineDash([]);
      g.fillStyle = col; fitText(g, label, 0, 1.15 * u, 3 * u, 0.3 * u, '600');
      g.restore();
    };
    deckSpot(DECK_POS.chest[0], DECK_POS.chest[1], 'ALLMÄNNING', '#1f6aa5');
    deckSpot(DECK_POS.chance[0], DECK_POS.chance[1], 'CHANS', '#d4661a');
  }
  function crown(g, x, y, s) {
    g.beginPath();
    g.moveTo(x - s * 0.5, y + s * 0.3); g.lineTo(x - s * 0.55, y - s * 0.15); g.lineTo(x - s * 0.25, y + s * 0.05);
    g.lineTo(x, y - s * 0.3); g.lineTo(x + s * 0.25, y + s * 0.05); g.lineTo(x + s * 0.55, y - s * 0.15); g.lineTo(x + s * 0.5, y + s * 0.3);
    g.closePath(); g.fill();
  }
  const DECK_POS = { chest: [-3.9, -3.9], chance: [3.9, 3.9] };

  // ======================================================================
  //  MILJÖ
  // ======================================================================
  function buildEnv(r) {
    const pm = new THREE.PMREMGenerator(r);
    const es = new THREE.Scene();
    const geo = new THREE.SphereGeometry(50, 32, 16);
    const cols = [];
    const pos = geo.attributes.position;
    const top = new THREE.Color('#fff3e0'), mid = new THREE.Color('#6d7b8a'), bot = new THREE.Color('#1b130c');
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 50;
      const c = y > 0 ? mid.clone().lerp(top, Math.pow(y, 0.7)) : mid.clone().lerp(bot, Math.pow(-y, 0.5));
      cols.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    es.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    [[20, 30, 10, 14], [-25, 20, -10, 10], [5, 25, -30, 8]].forEach(([x, y, z, s]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), lightMat);
      m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m);
    });
    const tex = pm.fromScene(es, 0.03).texture;
    pm.dispose();
    return tex;
  }

  function woodTexture() {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1024;
    const g = cv.getContext('2d');
    g.fillStyle = '#3b2416'; g.fillRect(0, 0, 1024, 1024);
    for (let p = 0; p < 8; p++) {
      const x0 = p * 128;
      const sh = 0.85 + Math.random() * 0.3;
      g.fillStyle = `rgba(${Math.floor(70 * sh)},${Math.floor(44 * sh)},${Math.floor(26 * sh)},1)`;
      g.fillRect(x0, 0, 128, 1024);
      for (let l = 0; l < 40; l++) {
        g.strokeStyle = `rgba(20,10,4,${0.08 + Math.random() * 0.12})`;
        g.lineWidth = 1 + Math.random() * 2;
        g.beginPath();
        const lx = x0 + Math.random() * 128;
        for (let y = 0; y <= 1024; y += 16) {
          const xx = lx + Math.sin(y * 0.01 + l) * 3 + Math.sin(y * 0.003 + p) * 6;
          y ? g.lineTo(xx, y) : g.moveTo(xx, y);
        }
        g.stroke();
      }
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x0, 0, 2, 1024);
    }
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 6);
    t.encoding = THREE.sRGBEncoding;
    return t;
  }

  function glowTexture(kind = 'rect') {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const g = cv.getContext('2d');
    if (kind === 'rect') {
      for (let k = 0; k < 14; k++) {
        g.strokeStyle = `rgba(255,255,255,${0.05 + (k / 14) * 0.35})`;
        g.lineWidth = 16 - k;
        rr(g, 8 + k, 8 + k, 240 - 2 * k, 240 - 2 * k, 26);
        g.stroke();
      }
      g.strokeStyle = 'rgba(255,255,255,1)'; g.lineWidth = 5; rr(g, 22, 22, 212, 212, 18); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.12)'; rr(g, 22, 22, 212, 212, 18); g.fill();
    } else {
      const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    }
    const t = new THREE.CanvasTexture(cv);
    return t;
  }

  // ======================================================================
  //  PJÄSER
  // ======================================================================
  function makeToken(type, color) {
    const g = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color, metalness: 0.78, roughness: 0.26 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x20262e, metalness: 0.6, roughness: 0.35 });
    const white = new THREE.MeshStandardMaterial({ color: 0xf3f3ef, metalness: 0.1, roughness: 0.4 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x1c2b3a, metalness: 0.9, roughness: 0.1 });
    const add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
      m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
    };
    add(new THREE.CylinderGeometry(0.3, 0.34, 0.08, 32), metal, 0, 0.04, 0);
    add(new THREE.TorusGeometry(0.31, 0.016, 8, 32), dark, 0, 0.08, 0, Math.PI / 2);

    const stone = new THREE.MeshStandardMaterial({ color: 0xebe5d6, roughness: 0.6, metalness: 0.05 });
    const red = new THREE.MeshStandardMaterial({ color: 0xc8322f, roughness: 0.35, metalness: 0.25 });
    const glow = new THREE.MeshStandardMaterial({ color: 0xfff1b8, emissive: 0xffc860, emissiveIntensity: 1.1 });
    const prism = (w, h, d) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath(); const geo = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); geo.translate(0, 0, -d / 2); return geo; };

    if (type === 'poseidon') {
      // Carl Milles Poseidon på Götaplatsen – stiliserad
      add(new THREE.CylinderGeometry(0.28, 0.3, 0.1, 28), stone, 0, 0.13, 0);
      add(new THREE.CylinderGeometry(0.24, 0.24, 0.02, 28), new THREE.MeshStandardMaterial({ color: 0x3f8fb8, metalness: 0.6, roughness: 0.1 }), 0, 0.185, 0);
      add(new THREE.CylinderGeometry(0.11, 0.14, 0.34, 12), stone, 0, 0.35, 0);
      add(new THREE.BoxGeometry(0.2, 0.03, 0.16), stone, 0, 0.535, 0);
      add(new THREE.CylinderGeometry(0.03, 0.026, 0.28, 8), metal, -0.04, 0.69, 0);
      add(new THREE.CylinderGeometry(0.03, 0.026, 0.28, 8), metal, 0.04, 0.69, 0);
      add(new THREE.CylinderGeometry(0.085, 0.058, 0.26, 12), metal, 0, 0.95, 0);
      add(new THREE.CylinderGeometry(0.022, 0.026, 0.05, 8), metal, 0, 1.1, 0);
      add(new THREE.SphereGeometry(0.055, 14, 10), metal, 0, 1.16, 0.005);
      add(new THREE.ConeGeometry(0.035, 0.07, 8), metal, 0, 1.11, 0.04, 2.4);   // skägg
      add(new THREE.CylinderGeometry(0.022, 0.02, 0.24, 8), metal, 0.11, 0.94, 0.02, 0, 0, 0.25);  // höger arm
      const fish = add(new THREE.SphereGeometry(0.05, 12, 8), metal, 0.15, 0.8, 0.04); fish.scale.set(0.5, 1.8, 0.7);
      add(new THREE.ConeGeometry(0.035, 0.06, 4), metal, 0.15, 0.7, 0.04, Math.PI);
      add(new THREE.CylinderGeometry(0.022, 0.02, 0.15, 8), metal, -0.11, 0.96, 0.04, -0.6, 0, -0.3); // vänster överarm
      add(new THREE.CylinderGeometry(0.02, 0.018, 0.13, 8), metal, -0.1, 0.96, 0.13, -1.6, 0, 0);       // underarm
      const shell = add(new THREE.SphereGeometry(0.045, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), stone, -0.08, 0.99, 0.2, -0.5);
      shell.scale.set(1, 0.5, 1);
    } else if (type === 'lipstick') {
      // Skanskaskrapan – "Läppstiftet"
      add(new THREE.BoxGeometry(0.3, 0.06, 0.3), stone, 0, 0.11, 0);
      add(new THREE.BoxGeometry(0.25, 0.86, 0.25), stone, 0, 0.57, 0);
      for (let f = 0; f < 4; f++) {
        const a = f * Math.PI / 2;
        [-0.07, 0.07].forEach(o => {
          const m = add(new THREE.BoxGeometry(0.05, 0.86, 0.012), metal, 0, 0.57, 0);
          m.position.set(Math.sin(a) * 0.126 + Math.cos(a) * o, 0.57, Math.cos(a) * 0.126 - Math.sin(a) * o);
          m.rotation.y = a;
        });
      }
      add(new THREE.BoxGeometry(0.262, 0.05, 0.262), new THREE.MeshStandardMaterial({ color: 0x1c2b3a, metalness: 0.9, roughness: 0.1 }), 0, 1.025, 0);
      const top = add(new THREE.BoxGeometry(0.262, 0.2, 0.262), red, 0, 1.15, 0);
      const cap = add(prism(0.262, 0.08, 0.262), red, 0, 1.25, 0); cap.rotation.y = Math.PI / 2;
      add(new THREE.CylinderGeometry(0.006, 0.006, 0.14, 4), dark, 0.05, 1.37, 0);
    } else if (type === 'karla') {
      // Karlatornet – förskjutna glasvolymer
      add(new THREE.BoxGeometry(0.32, 0.06, 0.28), stone, 0, 0.11, 0);
      const glassC = new THREE.MeshStandardMaterial({ color, metalness: 0.92, roughness: 0.08 });
      for (let k = 0; k < 7; k++) {
        const y = 0.2 + k * 0.155;
        const m = add(new THREE.BoxGeometry(0.22 - k * 0.008, 0.15, 0.17 - k * 0.006), glassC, Math.sin(k * 0.9) * 0.025, y, Math.cos(k * 0.7) * 0.012);
        m.rotation.y = k * 0.09;
        const slab = add(new THREE.BoxGeometry(0.235 - k * 0.008, 0.012, 0.185 - k * 0.006), stone, m.position.x, y + 0.078, m.position.z);
        slab.rotation.y = k * 0.09;
      }
      add(new THREE.BoxGeometry(0.1, 0.12, 0.08), stone, 0.01, 1.3, 0.01);
      add(new THREE.CylinderGeometry(0.006, 0.01, 0.2, 6), dark, 0.01, 1.46, 0.01);
    } else if (type === 'draken') {
      // Hotel Draken vid Järntorget – modernistiskt hus med drake på taket
      add(new THREE.BoxGeometry(0.62, 0.4, 0.32), stone, 0, 0.28, 0);
      const win = new THREE.MeshStandardMaterial({ color: 0x1c2b3a, metalness: 0.85, roughness: 0.15, emissive: 0x2a1a05, emissiveIntensity: 0.5 });
      for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) {
        add(new THREE.BoxGeometry(0.07, 0.07, 0.01), win, -0.25 + c * 0.1, 0.2 + r * 0.1, 0.162);
        add(new THREE.BoxGeometry(0.07, 0.07, 0.01), win, -0.25 + c * 0.1, 0.2 + r * 0.1, -0.162);
      }
      add(new THREE.BoxGeometry(0.64, 0.045, 0.34), metal, 0, 0.5, 0);
      add(new THREE.BoxGeometry(0.3, 0.1, 0.18), new THREE.MeshStandardMaterial({ color: 0x1c2b3a, metalness: 0.9, roughness: 0.1 }), -0.1, 0.57, 0);
      // skylt
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
      const cg = cv.getContext('2d'); cg.fillStyle = '#120a06'; cg.fillRect(0, 0, 256, 64);
      cg.fillStyle = '#ffcf6a'; cg.font = `700 44px ${FONT}`; cg.textAlign = 'center'; cg.textBaseline = 'middle'; cg.fillText('DRAKEN', 128, 34);
      const st = new THREE.CanvasTexture(cv); st.encoding = THREE.sRGBEncoding;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.085), new THREE.MeshBasicMaterial({ map: st, toneMapped: false }));
      sign.position.set(0, 0.11, 0.171); g.add(sign);
      // drake
      const body = new THREE.CatmullRomCurve3([V3(0.26, 0.55, -0.04), V3(0.18, 0.63, 0.03), V3(0.1, 0.58, -0.03), V3(0.04, 0.66, 0.02), V3(0.08, 0.78, 0.04)]);
      add(new THREE.TubeGeometry(body, 24, 0.028, 8, false), metal);
      add(new THREE.ConeGeometry(0.035, 0.1, 6), metal, 0.12, 0.8, 0.07, 1.2);
      add(new THREE.SphereGeometry(0.035, 10, 8), metal, 0.08, 0.79, 0.04);
      const wingS = new THREE.Shape(); wingS.moveTo(0, 0); wingS.lineTo(0.12, 0.16); wingS.lineTo(0.08, 0.05); wingS.lineTo(0.16, 0.06); wingS.closePath();
      const wgeo = new THREE.ShapeGeometry(wingS);
      const wmat = metal.clone(); wmat.side = THREE.DoubleSide;
      add(wgeo, wmat, 0.08, 0.62, 0.02, 0, -0.6);
      add(wgeo, wmat, 0.08, 0.62, -0.02, 0, 0.6 + Math.PI);
    } else if (type === 'viking') {
      // Barken Viking – fyrmastad bark
      const sh = new THREE.Shape();
      sh.moveTo(-0.46, 0.3); sh.lineTo(0.5, 0.3); sh.quadraticCurveTo(0.42, 0.14, 0.24, 0.12); sh.lineTo(-0.36, 0.12); sh.quadraticCurveTo(-0.46, 0.18, -0.46, 0.3);
      const hull = new THREE.ExtrudeGeometry(sh, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 3, curveSegments: 10 });
      hull.translate(0, 0, -0.1); hull.rotateY(-Math.PI / 2);
      add(hull, metal);
      add(new THREE.BoxGeometry(0.21, 0.03, 0.88), stone, 0, 0.3, 0.02);
      add(new THREE.BoxGeometry(0.2, 0.015, 0.86), new THREE.MeshStandardMaterial({ color: 0x8a5a35, roughness: 0.7 }), 0, 0.322, 0.02);
      add(new THREE.CylinderGeometry(0.008, 0.012, 0.32, 6), dark, 0, 0.36, 0.6, Math.PI / 2 - 0.25);
      const sail = new THREE.MeshStandardMaterial({ color: 0xfbfaf2, roughness: 0.7, side: THREE.DoubleSide });
      [0.3, 0.1, -0.1, -0.3].forEach((z, k) => {
        const h = k === 3 ? 0.62 : 0.74;
        add(new THREE.CylinderGeometry(0.009, 0.012, h, 6), dark, 0, 0.32 + h / 2, z);
        if (k === 3) { add(new THREE.PlaneGeometry(0.02, 0.01), sail, 0, 0.7, z); const sp = new THREE.Shape(); sp.moveTo(0, 0); sp.lineTo(0, 0.4); sp.lineTo(-0.16, 0); sp.closePath(); const sg = new THREE.ShapeGeometry(sp); sg.rotateY(-Math.PI / 2); add(sg, sail, 0, 0.42, z); return; }
        [0.44, 0.62, 0.8].forEach((y, j) => {
          const w = 0.34 - j * 0.07;
          add(new THREE.BoxGeometry(w + 0.04, 0.008, 0.008), dark, 0, y + 0.12, z);
          const s = add(new THREE.PlaneGeometry(w, 0.14), sail, 0, y + 0.05, z + 0.005);
          s.scale.z = 1;
        });
      });
    } else if (type === 'feskekorka') {
      // Feskekôrka – fiskhallen som ser ut som en kyrka
      add(new THREE.BoxGeometry(0.38, 0.05, 0.66), stone, 0, 0.105, 0);
      const wall = new THREE.MeshStandardMaterial({ color: 0xeadfc4, roughness: 0.55 });
      add(new THREE.BoxGeometry(0.34, 0.24, 0.6), wall, 0, 0.25, 0);
      const roof = add(prism(0.42, 0.46, 0.66), metal, 0, 0.37, 0);
      const winM = new THREE.MeshStandardMaterial({ color: 0x1c2b3a, metalness: 0.8, roughness: 0.15, emissive: 0x3a2508, emissiveIntensity: 0.6 });
      for (let k = 0; k < 5; k++) {
        const z = -0.24 + k * 0.12;
        add(new THREE.BoxGeometry(0.01, 0.13, 0.05), winM, 0.172, 0.26, z);
        add(new THREE.BoxGeometry(0.01, 0.13, 0.05), winM, -0.172, 0.26, z);
      }
      // gavlar med höga fönster
      [0.333, -0.333].forEach(z => {
        add(prism(0.36, 0.4, 0.012), wall, 0, 0.37, z);
        add(new THREE.BoxGeometry(0.06, 0.24, 0.01), winM, 0, 0.42, z + Math.sign(z) * 0.008);
        add(new THREE.BoxGeometry(0.1, 0.16, 0.01), winM, 0, 0.22, z + Math.sign(z) * 0.006);
      });
      add(new THREE.ConeGeometry(0.02, 0.1, 6), dark, 0, 0.88, 0.3);
    } else if (type === 'wheel') {
      // Lisebergshjulet
      add(new THREE.BoxGeometry(0.4, 0.06, 0.24), stone, 0, 0.11, 0);
      [-1, 1].forEach(sx => [-0.06, 0.06].forEach(z => add(new THREE.BoxGeometry(0.03, 0.52, 0.03), stone, sx * 0.1, 0.37, z, 0, 0, sx * 0.36)));
      const wheel = new THREE.Group(); wheel.position.set(0, 0.6, 0); g.add(wheel);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.018, 8, 48), metal); rim.castShadow = true; wheel.add(rim);
      const rim2 = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.008, 6, 40), metal); wheel.add(rim2);
      for (let k = 0; k < 12; k++) {
        const a = k * Math.PI / 6;
        const sp = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.36, 0.006), stone); sp.position.set(Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0); sp.rotation.z = a - Math.PI / 2; wheel.add(sp);
        const gon = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.06), glow); gon.position.set(Math.cos(a) * 0.37, Math.sin(a) * 0.37, 0); gon.castShadow = true; wheel.add(gon);
      }
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.16, 12), dark); hub.rotation.x = Math.PI / 2; wheel.add(hub);
      g.userData.wheel = wheel;
    } else if (type === 'masthugg') {
      // Masthuggskyrkan – tegelkyrkan med det kraftiga tornet
      add(new THREE.BoxGeometry(0.34, 0.05, 0.62), stone, 0, 0.105, 0);
      add(new THREE.BoxGeometry(0.28, 0.26, 0.42), metal, 0, 0.26, -0.08);
      const slate = new THREE.MeshStandardMaterial({ color: 0x2f3a38, roughness: 0.6, metalness: 0.2 });
      add(prism(0.32, 0.2, 0.44), slate, 0, 0.39, -0.08);
      add(new THREE.BoxGeometry(0.19, 0.62, 0.19), metal, 0, 0.44, 0.2);
      const winM = new THREE.MeshStandardMaterial({ color: 0x1c2b3a, metalness: 0.8, roughness: 0.15, emissive: 0x3a2508, emissiveIntensity: 0.6 });
      add(new THREE.BoxGeometry(0.06, 0.12, 0.01), winM, 0, 0.62, 0.297);
      add(new THREE.BoxGeometry(0.01, 0.12, 0.06), winM, 0.097, 0.62, 0.2);
      add(new THREE.BoxGeometry(0.01, 0.12, 0.06), winM, -0.097, 0.62, 0.2);
      const pyr = add(new THREE.ConeGeometry(0.15, 0.26, 4), slate, 0, 0.88, 0.2); pyr.rotation.y = Math.PI / 4;
      add(new THREE.CylinderGeometry(0.006, 0.006, 0.12, 4), dark, 0, 1.06, 0.2);
      add(new THREE.BoxGeometry(0.06, 0.006, 0.006), dark, 0, 1.08, 0.2);
    }
    g.scale.setScalar(1.15);
    return g;
  }

  let thumbR = null, thumbScene = null, thumbCam = null;
  function tokenThumb(type, color) {
    try {
      if (!thumbR) {
        thumbR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
        thumbR.setSize(160, 160);
        thumbR.outputEncoding = THREE.sRGBEncoding;
        thumbR.toneMapping = THREE.ACESFilmicToneMapping;
        thumbScene = new THREE.Scene();
        thumbScene.environment = buildEnv(thumbR);
        thumbScene.add(new THREE.HemisphereLight(0xffffff, 0x333344, 0.6));
        const dl = new THREE.DirectionalLight(0xffffff, 0.9); dl.position.set(2, 3, 2); thumbScene.add(dl);
        thumbCam = new THREE.PerspectiveCamera(30, 1, 0.1, 30);
        thumbCam.position.set(1.45, 1.35, 1.95); thumbCam.lookAt(0, 0.74, 0);
      }
      const t = makeToken(type, color);
      t.rotation.y = 0.5;
      if (type === 'viking') t.rotation.y = 1.2;
      thumbScene.add(t);
      thumbR.render(thumbScene, thumbCam);
      const url = thumbR.domElement.toDataURL('image/png');
      thumbScene.remove(t);
      return url;
    } catch (e) { return ''; }
  }

  // ======================================================================
  //  TÄRNINGAR
  // ======================================================================
  function dieFaceTexture(v) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const g = cv.getContext('2d');
    const gr = g.createRadialGradient(128, 110, 20, 128, 128, 190);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#e9e6dc');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(60,50,30,0.06)'; g.lineWidth = 8; g.strokeRect(0, 0, 256, 256);
    const pips = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] }[v];
    pips.forEach(([x, y]) => {
      const px = 128 + x * 62, py = 128 + y * 62, r = v === 1 ? 30 : 22;
      const pg = g.createRadialGradient(px - 5, py - 5, 2, px, py, r);
      pg.addColorStop(0, v === 1 ? '#e8423c' : '#3a3f47'); pg.addColorStop(1, v === 1 ? '#9e1b17' : '#0e1116');
      g.fillStyle = pg; g.beginPath(); g.arc(px, py, r, 0, Math.PI * 2); g.fill();
    });
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    return t;
  }
  function roundedBox(size, r, seg) {
    const g = new THREE.BoxGeometry(size, size, size, seg, seg, seg);
    const p = g.attributes.position, n = g.attributes.normal;
    const v = V3(0, 0, 0), inner = V3(0, 0, 0), h = size / 2 - r;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      inner.set(clamp(v.x, -h, h), clamp(v.y, -h, h), clamp(v.z, -h, h));
      v.sub(inner).normalize();
      n.setXYZ(i, v.x, v.y, v.z);
      v.multiplyScalar(r).add(inner);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    return g;
  }
  // BoxGeometry-ordning: +x, -x, +y, -y, +z, -z
  const FACE_VALUES = [2, 5, 1, 6, 3, 4];
  const FACE_NORMALS = { 1: V3(0, 1, 0), 6: V3(0, -1, 0), 2: V3(1, 0, 0), 5: V3(-1, 0, 0), 3: V3(0, 0, 1), 4: V3(0, 0, -1) };

  function buildDice() {
    const geo = roundedBox(0.9, 0.065, 4);
    const mats = FACE_VALUES.map(v => new THREE.MeshPhysicalMaterial({ map: dieFaceTexture(v), roughness: 0.2, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.06 }));
    for (let k = 0; k < 2; k++) {
      const d = new THREE.Mesh(geo, mats);
      d.castShadow = true; d.receiveShadow = true;
      d.position.set(-0.8 + k * 1.6, TOP + 0.45, 1.6);
      d.quaternion.setFromUnitVectors(FACE_NORMALS[k ? 4 : 5], V3(0, 1, 0));
      scene.add(d);
      dice.push(d);
    }
  }

  // ---- Fysiksimulering av tärningskastet ----
  const DIE_S = 0.9, DIE_H = DIE_S / 2, DIE_IN = DIE_H - 0.06;
  // kontaktpunkter: fyra hörn per sida (approximerar en lätt rundad kub)
  const DIE_PTS = (() => {
    const pts = [];
    for (const ax of [0, 1, 2]) for (const sg of [-1, 1]) for (const u of [-DIE_IN, DIE_IN]) for (const w of [-DIE_IN, DIE_IN]) {
      const p = [0, 0, 0]; p[ax] = sg * DIE_H; p[(ax + 1) % 3] = u; p[(ax + 2) % 3] = w; pts.push(V3(p[0], p[1], p[2]));
    }
    return pts;
  })();
  const UP = V3(0, 1, 0);
  function topFace(q) {
    let best = 1, bv = -9;
    for (const v in FACE_NORMALS) { const d = FACE_NORMALS[v].clone().applyQuaternion(q).y; if (d > bv) { bv = d; best = Number(v); } }
    return { face: best, dot: bv };
  }

  const DICE_TUNE = { E: 0.51, MU: 0.5, damp: 0.8, wdamp: 1.6, speed: 1.01 };
  function simulateDice(inits) {
    const { E, MU } = DICE_TUNE;
    const G = 52, dt = 1 / 240, I = DIE_S * DIE_S / 6, invI = 1 / I;
    const ground = TOP, lim = 6.9, maxT = 4.5;
    const bodies = inits.map(s => ({ x: s.x.clone(), v: s.v.clone(), q: s.q.clone(), w: s.w.clone(), rest: 0, sleep: false, lastHit: -1 }));
    const frames = [], events = [];
    const p = V3(), r = V3(), vc = V3(), rn = V3(), t = V3(), tmp = V3(), dq = new THREE.Quaternion();
    let time = 0;
    for (let step = 0; step < maxT / dt; step++) {
      bodies.forEach((b, bi) => {
        if (b.sleep) return;
        b.v.y -= G * dt;
        b.x.addScaledVector(b.v, dt);
        const wl = b.w.length();
        if (wl > 1e-6) { dq.setFromAxisAngle(tmp.copy(b.w).divideScalar(wl), wl * dt); b.q.premultiply(dq).normalize(); }
        let maxPen = 0, contact = false, hit = 0;
        for (let pass = 0; pass < 2; pass++) {
          for (const c of DIE_PTS) {
            p.copy(c).applyQuaternion(b.q).add(b.x);
            const pen = ground - p.y;
            if (pen <= 0) continue;
            contact = true; if (pen > maxPen) maxPen = pen;
            r.copy(p).sub(b.x);
            vc.copy(b.w).cross(r).add(b.v);
            const vn = vc.y;
            if (vn >= 0) continue;
            rn.copy(r).cross(UP);
            const j = -(1 + (vn < -1.0 ? E : 0)) * vn / (1 + invI * rn.lengthSq());
            b.v.y += j;
            b.w.addScaledVector(rn, invI * j);
            if (-vn > hit) hit = -vn;
            // friktion
            vc.copy(b.w).cross(r).add(b.v);
            t.set(vc.x, 0, vc.z);
            const vt = t.length();
            if (vt > 1e-5) {
              t.divideScalar(vt);
              rn.copy(r).cross(t);
              const jt = Math.min(MU * j, vt / (1 + invI * rn.lengthSq()));
              b.v.addScaledVector(t, -jt);
              b.w.addScaledVector(rn, -invI * jt);
            }
          }
        }
        if (maxPen > 0) b.x.y += maxPen;
        if (contact) { b.w.multiplyScalar(1 - DICE_TUNE.wdamp * dt); b.v.x *= 1 - DICE_TUNE.damp * dt; b.v.z *= 1 - DICE_TUNE.damp * dt; }
        if (hit > 1.6 && time - b.lastHit > 0.05) { events.push({ time, die: bi, s: hit }); b.lastHit = time; }
        // osynliga sargar runt mittfältet
        ['x', 'z'].forEach(k => { if (Math.abs(b.x[k]) > lim) { b.x[k] = Math.sign(b.x[k]) * lim; if (b.x[k] * b.v[k] > 0) b.v[k] *= -0.35; } });
        const flat = topFace(b.q).dot > 0.995;
        if (contact && flat && b.v.lengthSq() < 0.01 && b.w.lengthSq() < 0.03) { b.rest += dt; if (b.rest > 0.08) { b.sleep = true; b.v.set(0, 0, 0); b.w.set(0, 0, 0); } }
        else b.rest = 0;
      });
      // tärning mot tärning (horisontell knuff)
      const A = bodies[0], Bd = bodies[1];
      tmp.subVectors(Bd.x, A.x); tmp.y = 0;
      const d = tmp.length(), minD = DIE_S * 1.08;
      if (d < minD && d > 1e-4 && Math.abs(A.x.y - Bd.x.y) < DIE_S) {
        tmp.divideScalar(d);
        A.x.addScaledVector(tmp, -(minD - d) / 2); Bd.x.addScaledVector(tmp, (minD - d) / 2);
        const rel = Bd.v.dot(tmp) - A.v.dot(tmp);
        if (rel < 0) {
          const jj = -rel * 0.7;
          A.v.addScaledVector(tmp, -jj); Bd.v.addScaledVector(tmp, jj);
          A.w.y += (Math.random() - 0.5) * 6; Bd.w.y += (Math.random() - 0.5) * 6;
          A.sleep = Bd.sleep = false;
          if (-rel > 1.5) events.push({ time, die: 2, s: -rel });
        }
      }
      time += dt;
      if (step % 2 === 0) frames.push(bodies.map(b => ({ x: b.x.clone(), q: b.q.clone() })));
      if (bodies.every(b => b.sleep)) break;
    }
    // rätta upp om någon tärning inte hunnit lägga sig helt platt
    const last = frames[frames.length - 1];
    const fixes = last.map(f => {
      const tf = topFace(f.q);
      const nWorld = FACE_NORMALS[tf.face].clone().applyQuaternion(f.q);
      const qa = new THREE.Quaternion().setFromUnitVectors(nWorld, UP).multiply(f.q);
      return { q0: f.q.clone(), q1: qa, y0: f.x.y };
    });
    if (fixes.some(fx => fx.q0.angleTo(fx.q1) > 0.01 || Math.abs(fx.y0 - (TOP + DIE_H)) > 0.01)) {
      for (let k = 1; k <= 10; k++) frames.push(last.map((f, i) => ({ x: V3(f.x.x, fixes[i].y0 + (TOP + DIE_H - fixes[i].y0) * k / 10, f.x.z), q: fixes[i].q0.clone().slerp(fixes[i].q1, k / 10) })));
    }
    return { frames, events, duration: frames.length * dt * 2, bodies };
  }


  // Kastet: tärningarna släpps från handhöjd vid spelarens sida och kastas i en båge in mot mitten
  function diceInits(center, dirx, dirz, rnd) {
    const perpX = dirz, perpZ = -dirx;
    const G = 52, D = 6.2;
    const hand = V3(center.x + dirx * D + perpX * (rnd() - 0.5) * 1.2, TOP + 4.6 + rnd() * 1.0, center.z + dirz * D + perpZ * (rnd() - 0.5) * 1.2);
    return [0, 1].map(k => {
      const side = k ? 1 : -1;
      const x = V3(hand.x + perpX * side * 0.55, hand.y + (rnd() - 0.5) * 0.3, hand.z + perpZ * side * 0.55);
      const vy = 1.8 + rnd() * 1.6;
      const h = x.y - (TOP + DIE_H);
      const tLand = (vy + Math.sqrt(vy * vy + 2 * G * h)) / G;
      const land = V3(center.x + dirx * (2.3 + rnd() * 0.8) + perpX * side * (0.5 + rnd() * 0.6), 0, center.z + dirz * (2.3 + rnd() * 0.8) + perpZ * side * (0.5 + rnd() * 0.6));
      const hv = V3(land.x - x.x, 0, land.z - x.z).divideScalar(tLand).multiplyScalar(DICE_TUNE.speed);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28));
      const w = V3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(14 + rnd() * 12);
      return { x, v: V3(hv.x, vy, hv.z), q, w };
    });
  }

  let camShake = 0;
  async function rollDice(a, b) {
    const vals = [a, b];
    const dirx = Math.sin(cam.theta), dirz = Math.cos(cam.theta);
    const perpX = dirz, perpZ = -dirx;
    const center = V3(0, 0, 0);
    focusPoint(center, 19, 0.78);
    Sound.shake();
    let sim = null;
    for (let attempt = 0; attempt < 12; attempt++) {
      const inits = diceInits(center, dirx, dirz, Math.random);
      sim = simulateDice(inits);
      const end = sim.frames[sim.frames.length - 1];
      const ok = end.every(f => Math.abs(f.x.x - center.x) < 4.8 && Math.abs(f.x.z - center.z) < 4.8) && end[0].x.distanceTo(end[1].x) > DIE_S * 1.05;
      if (ok) break;
    }
    const end = sim.frames[sim.frames.length - 1];
    // korrigering i tärningens eget koordinatsystem (en symmetri hos kuben)
    const corr = end.map((f, k) => new THREE.Quaternion().setFromUnitVectors(FACE_NORMALS[vals[k]], FACE_NORMALS[topFace(f.q).face]));
    const n = sim.frames.length;
    let played = 0;
    const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
    await tween(sim.duration, (_, k) => {
      const fi = k * (n - 1), i0 = Math.floor(fi), i1 = Math.min(n - 1, i0 + 1), f = fi - i0;
      dice.forEach((d, j) => {
        const A = sim.frames[i0][j], Bf = sim.frames[i1][j];
        d.position.lerpVectors(A.x, Bf.x, f);
        qa.copy(A.q).slerp(Bf.q, f);
        d.quaternion.copy(qa).multiply(corr[j]);
      });
      const now = k * sim.duration;
      while (played < sim.events.length && sim.events[played].time <= now) {
        const ev = sim.events[played++];
        const s = Math.min(1, ev.s / 9);
        Sound.diceHit(s);
        if (s > 0.55 && ev.die < 2) { const p = dice[ev.die].position; pulseAt(p.x, p.z, 0xffe2a0, 0.5 + s * 0.6); camShake = Math.max(camShake, 0.05 * s); }
      }
    });
    dice.forEach((d, j) => { d.position.copy(end[j].x); d.quaternion.copy(end[j].q).multiply(corr[j]); });
    await wait(0.18);
  }

  function pulseAt(x, z, color, size = 1) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTex2, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, TOP + 0.02, z);
    scene.add(m);
    let t = 0;
    fx.push(dt => { t += dt * speed; const k = t / 0.8; m.scale.setScalar(size * (0.5 + k * 2)); m.material.opacity = 1 - k; if (k >= 1) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); return false; } return true; });
  }

  // ======================================================================
  //  BYGG SCENEN
  // ======================================================================
  let glowTex, glowTex2;

  function init(el) {
    container = el;
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.85;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(renderer.domElement);

    scene = new THREE.Scene();
    scene.background = new THREE.Color('#cfe2ee');
    scene.fog = new THREE.Fog('#cfe2ee', 900, 4200);
    envTex = buildEnv(renderer);
    scene.environment = envTex;

    camera = new THREE.PerspectiveCamera(42, el.clientWidth / el.clientHeight, 0.3, 9000);
    clock = new THREE.Clock();
    glowTex = glowTexture('rect');
    glowTex2 = glowTexture('radial');

    // ljus: dagsljus genom fönstren + varm caféstämning
    scene.add(new THREE.HemisphereLight(0xe4efff, 0x3a2a1a, 0.3));
    const sun = new THREE.DirectionalLight(0xfff0d8, 1.2);
    sun.position.set(-24, 85, -121);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera; sc.left = -48; sc.right = 48; sc.top = 48; sc.bottom = -48; sc.near = 20; sc.far = 320;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
    scene.add(sun);
    const fill = new THREE.DirectionalLight(0xffd8a8, 0.28); fill.position.set(30, 25, 40); scene.add(fill);

    // café: ekbord, stolar, fönster och gatan utanför
    Cafe.build(scene);

    // sockel + bräde
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(B + 1.1, PLINTH_H, B + 1.1), new THREE.MeshStandardMaterial({ color: 0x14283b, metalness: 0.3, roughness: 0.45 }));
    plinth.position.y = PLINTH_H / 2; plinth.castShadow = true; plinth.receiveShadow = true; scene.add(plinth);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(B + 1.16, 0.05, B + 1.16), new THREE.MeshStandardMaterial({ color: 0xd8b05a, metalness: 0.9, roughness: 0.25 }));
    trim.position.y = PLINTH_H - 0.02; scene.add(trim);
    const body = new THREE.Mesh(new THREE.BoxGeometry(B, BOARD_H, B), new THREE.MeshStandardMaterial({ color: 0x0f2232, roughness: 0.5, metalness: 0.2 }));
    body.position.y = PLINTH_H + BOARD_H / 2; body.castShadow = true; body.receiveShadow = true; scene.add(body);

    buildBulbs();
    buildTrack();
    buildGulls();
    buildMotes();
    buildDice();
    buildDecks();

    highlight = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffd27a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    highlight.rotation.x = -Math.PI / 2; highlight.position.y = TOP + 0.015; highlight.renderOrder = 2;
    scene.add(highlight);

    activeRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    activeRing.rotation.x = -Math.PI / 2; activeRing.position.y = TOP + 0.02;
    scene.add(activeRing);

    setupControls();
    window.addEventListener('resize', onResize);
    updateCamera(1);
    renderer.setAnimationLoop(loop);
  }

  function buildBoard() {
    const cv = drawBoardTexture();
    const tex = new THREE.CanvasTexture(cv);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    if (boardTop) { scene.remove(boardTop); boardTop.material.map.dispose(); }
    boardTop = new THREE.Mesh(new THREE.PlaneGeometry(B, B), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.66, metalness: 0.0, envMapIntensity: 0.55 }));
    boardTop.rotation.x = -Math.PI / 2; boardTop.position.y = TOP + 0.001; boardTop.receiveShadow = true;
    scene.add(boardTop);
    // ägarskyltar
    SQUARES.forEach(sq => {
      if (!sq.price || plaques[sq.idx]) return;
      const info = squareInfo(sq.idx);
      const m = new THREE.Mesh(new THREE.BoxGeometry(W * 0.84, 0.05, 0.22), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.4, emissive: 0x000000, transparent: true }));
      const out = C / 2 - 0.17;
      m.position.set(info.x - info.inward[0] * out, TOP + 0.03, info.z - info.inward[1] * out);
      m.rotation.y = info.side % 2 ? Math.PI / 2 : 0;
      m.visible = false; m.castShadow = true;
      scene.add(m);
      plaques[sq.idx] = m;
    });
  }

  function buildDecks() {
    const mk = (kind) => {
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 330;
      const g = cv.getContext('2d');
      const chance = kind === 'chance';
      g.fillStyle = chance ? '#f08a24' : '#2f7fc1'; g.fillRect(0, 0, 512, 330);
      g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 10; rr(g, 18, 18, 476, 294, 22); g.stroke();
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `700 ${chance ? 170 : 120}px ${FONT}`;
      if (chance) g.fillText('?', 256, 150); else { g.font = '120px serif'; g.fillText('⚓', 256, 140); }
      g.font = `600 48px ${FONT}`; g.fillText(chance ? 'CHANS' : 'ALLMÄNNING', 256, 270);
      const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding;
      return t;
    };
    ['chance', 'chest'].forEach(kind => {
      const tex = mk(kind);
      const side = new THREE.MeshStandardMaterial({ color: 0xf2eee2, roughness: 0.8 });
      const top = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 });
      const geo = new THREE.BoxGeometry(2.5, 0.24, 1.62);
      const deck = new THREE.Mesh(geo, [side, side, top, side, side, side]);
      const [x, z] = DECK_POS[kind];
      deck.position.set(x, TOP + 0.12, z);
      deck.rotation.y = Math.PI / 4;
      deck.castShadow = true; deck.receiveShadow = true;
      scene.add(deck);
      decks[kind] = { mesh: deck, top, side };
    });
  }

  async function drawCard(kind) {
    const d = decks[kind];
    const card = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.025, 1.62), [d.side, d.side, d.top, d.side, d.side, d.side]);
    card.position.copy(d.mesh.position); card.position.y = TOP + 0.26;
    card.rotation.y = Math.PI / 4;
    card.castShadow = true;
    scene.add(card);
    const start = card.position.clone();
    const toCam = V3(camera.position.x, 0, camera.position.z).normalize();
    const end = V3(toCam.x * 3, TOP + 4.5, toCam.z * 3);
    Sound.card();
    await tween(0.75, t => {
      card.position.lerpVectors(start, end, ease.inOutCubic(t));
      card.position.y += Math.sin(t * Math.PI) * 1.2;
      card.rotation.x = t * Math.PI * 0.5;
      card.rotation.z = Math.sin(t * Math.PI) * 0.3;
    });
    tween(0.5, t => { card.scale.setScalar(1 - t); }).then(() => { scene.remove(card); card.geometry.dispose(); });
  }

  // --- lampor runt brädet ---
  function buildBulbs() {
    const d = HB + 0.27;
    const per = 38;
    const pts = [];
    for (let s = 0; s < 4; s++) for (let k = 0; k < per; k++) {
      const t = -d + (k / per) * 2 * d;
      const p = [[t, d], [-d, -t], [-t, -d], [d, t]][s];
      pts.push(p);
    }
    bulbData = pts;
    const geo = new THREE.SphereGeometry(0.085, 12, 8);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    bulbs = new THREE.InstancedMesh(geo, mat, pts.length);
    const m4 = new THREE.Matrix4();
    pts.forEach((p, i) => { m4.makeTranslation(p[0], PLINTH_H + 0.06, p[1]); bulbs.setMatrixAt(i, m4); bulbs.setColorAt(i, new THREE.Color(1, 0.8, 0.5)); });
    scene.add(bulbs);
    // sockelhalo
    const halo = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: glowTex2, color: 0xffc070, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }), pts.length);
    pts.forEach((p, i) => {
      m4.makeRotationX(-Math.PI / 2).setPosition(p[0], PLINTH_H + 0.005, p[1]);
      halo.setMatrixAt(i, m4);
    });
    scene.add(halo);
  }
  const _col = new THREE.Color();
  function updateBulbs(t) {
    if (!bulbs) return;
    const n = bulbData.length;
    const party = performance.now() < celebrateUntil;
    for (let i = 0; i < n; i++) {
      if (party) {
        _col.setHSL(((i / n) * 3 + t * 0.8) % 1, 0.9, 0.55 + 0.25 * Math.sin(t * 20 + i));
      } else {
        const w = Math.pow(Math.max(0, Math.sin(t * 2.4 - i * 0.42)), 6);
        const b = 0.28 + 0.9 * w;
        _col.setRGB(1.0 * b, 0.78 * b, 0.45 * b);
      }
      bulbs.setColorAt(i, _col);
    }
    bulbs.instanceColor.needsUpdate = true;
  }
  function celebrate(sec = 2.5) { celebrateUntil = performance.now() + sec * 1000; }

  // --- klassiska göteborgsspårvagnar på två spår runt bordet ---
  const tracks = [];
  const trams = [];
  function makeTrack(R, r) {
    const L = 2 * (R - r), A = Math.PI * r / 2, seg = L + A;
    return { R, r, L, A, seg, P: 4 * seg };
  }
  function trackPoint(tr, s, off = 0) {
    const { R, r, L, seg, P } = tr;
    s = ((s % P) + P) % P;
    const side = Math.floor(s / seg);
    const u = s - side * seg;
    let x, z, tx, tz;
    if (u < L) { x = R - r - u; z = R; tx = -1; tz = 0; }
    else { const a = (u - L) / r; x = -(R - r) - r * Math.sin(a); z = (R - r) + r * Math.cos(a); tx = -Math.cos(a); tz = -Math.sin(a); }
    x += tz * off; z += -tx * off;
    for (let k = 0; k < side; k++) { [x, z] = [-z, x]; [tx, tz] = [-tz, tx]; }
    return { x, z, tx, tz };
  }
  function signTexture(text) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 56;
    const cg = cv.getContext('2d'); cg.fillStyle = '#0d0d0d'; cg.fillRect(0, 0, 256, 56);
    cg.fillStyle = '#ffb21a'; cg.font = `600 36px ${FONT}`; cg.textAlign = 'center'; cg.textBaseline = 'middle'; cg.fillText(text, 128, 30, 240);
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; return t;
  }
  const TM = {};
  function tramMats() {
    if (TM.blue) return TM;
    TM.blue = new THREE.MeshStandardMaterial({ color: 0x2c6fc4, roughness: 0.3, metalness: 0.25 });
    TM.navy = new THREE.MeshStandardMaterial({ color: 0x1b3a6b, roughness: 0.35, metalness: 0.2 });
    TM.cream = new THREE.MeshStandardMaterial({ color: 0xf3eedf, roughness: 0.35, metalness: 0.1 });
    TM.glass = new THREE.MeshStandardMaterial({ color: 0x15222f, roughness: 0.05, metalness: 0.9, emissive: 0x6b4a18, emissiveIntensity: 0.55 });
    TM.dark = new THREE.MeshStandardMaterial({ color: 0x23272d, roughness: 0.55, metalness: 0.5 });
    TM.gold = new THREE.MeshStandardMaterial({ color: 0xd8b05a, roughness: 0.3, metalness: 0.9 });
    TM.lamp = new THREE.MeshStandardMaterial({ color: 0xfff0c0, emissive: 0xffd27a, emissiveIntensity: 2.2 });
    TM.tail = new THREE.MeshStandardMaterial({ color: 0xff4040, emissive: 0xff2020, emissiveIntensity: 1.6 });
    TM.wood = new THREE.MeshStandardMaterial({ color: 0x7a4b2a, roughness: 0.6 });
    return TM;
  }
  // M28/M29-stil: blå underdel, gräddvit överdel, rundade ändar
  function makeClassicCar(front, back, sign) {
    const m = tramMats(), g = new THREE.Group();
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; g.add(o); return o; };
    const Lb = 1.25, Wd = 0.6;
    add(new THREE.BoxGeometry(Wd, 0.34, Lb), m.blue, 0, 0.33, 0);
    add(new THREE.BoxGeometry(Wd, 0.34, Lb), m.cream, 0, 0.67, 0);
    add(new THREE.BoxGeometry(Wd + 0.012, 0.22, Lb - 0.1), m.glass, 0, 0.64, 0);
    for (let k = 0; k < 6; k++) add(new THREE.BoxGeometry(Wd + 0.02, 0.22, 0.03), m.cream, 0, 0.64, -0.55 + k * 0.22);
    add(new THREE.BoxGeometry(Wd + 0.014, 0.025, Lb + 0.01), m.cream, 0, 0.5, 0);
    add(new THREE.BoxGeometry(Wd - 0.06, 0.06, Lb), m.cream, 0, 0.865, 0);
    add(new THREE.BoxGeometry(0.44, 0.12, Lb - 0.3), m.dark, 0, 0.12, 0);
    [-0.4, 0.4].forEach(z => [-0.2, 0.2].forEach(x => add(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 12), m.dark, x, 0.08, z, 0, 0, Math.PI / 2)));
    // rundade ändar
    [1, -1].forEach(dir => {
      const z = dir * Lb / 2;
      const capB = add(new THREE.CylinderGeometry(Wd / 2, Wd / 2, 0.34, 20, 1, false, 0, Math.PI), m.blue, 0, 0.33, z, 0, dir > 0 ? -Math.PI / 2 : Math.PI / 2);
      capB.scale.set(0.45, 1, 1);
      const capC = capB.clone(); capC.material = m.cream; capC.position.y = 0.67; g.add(capC);
      const capG = capB.clone(); capG.material = m.glass; capG.position.y = 0.66; capG.scale.set(0.47, 0.62, 1.01); g.add(capG);
      const isFront = (dir > 0 && front) || (dir < 0 && back);
      if (isFront) {
        add(new THREE.SphereGeometry(0.045, 10, 8), m.lamp, -0.17, 0.3, z + dir * 0.12);
        add(new THREE.SphereGeometry(0.045, 10, 8), m.lamp, 0.17, 0.3, z + dir * 0.12);
        const sm = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.09), new THREE.MeshBasicMaterial({ map: signTexture(sign), toneMapped: false }));
        sm.position.set(0, 0.8, z + dir * 0.115); if (dir < 0) sm.rotation.y = Math.PI; g.add(sm);
      } else {
        add(new THREE.SphereGeometry(0.035, 8, 6), m.tail, -0.17, 0.3, z + dir * 0.12);
        add(new THREE.SphereGeometry(0.035, 8, 6), m.tail, 0.17, 0.3, z + dir * 0.12);
      }
    });
    if (front) {
      add(new THREE.BoxGeometry(0.3, 0.06, 0.3), m.dark, 0, 0.92, 0.1);
      add(new THREE.BoxGeometry(0.02, 0.36, 0.02), m.dark, 0, 1.08, 0.02, 0.65);
      add(new THREE.BoxGeometry(0.02, 0.36, 0.02), m.dark, 0, 1.08, 0.18, -0.65);
      add(new THREE.BoxGeometry(0.44, 0.02, 0.05), m.dark, 0, 1.23, 0.1);
    }
    return g;
  }
  // Veteranvagn som på Ringlinien: mörkblå & gräddvit, öppna plattformar, lanterninatak, strömavtagarstång
  function makeVintageCar(sign) {
    const m = tramMats(), g = new THREE.Group();
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; g.add(o); return o; };
    add(new THREE.BoxGeometry(0.56, 0.3, 0.9), m.navy, 0, 0.32, 0);
    add(new THREE.BoxGeometry(0.565, 0.02, 0.905), m.gold, 0, 0.42, 0);
    add(new THREE.BoxGeometry(0.56, 0.3, 0.9), m.cream, 0, 0.62, 0);
    for (let k = 0; k < 6; k++) add(new THREE.BoxGeometry(0.575, 0.2, 0.1), m.glass, 0, 0.63, -0.36 + k * 0.144);
    add(new THREE.BoxGeometry(0.6, 0.04, 1.36), m.cream, 0, 0.8, 0);
    add(new THREE.BoxGeometry(0.3, 0.08, 0.86), m.cream, 0, 0.86, 0);
    add(new THREE.BoxGeometry(0.305, 0.04, 0.8), m.glass, 0, 0.86, 0);
    add(new THREE.BoxGeometry(0.46, 0.1, 0.8), m.dark, 0, 0.12, 0);
    [-0.25, 0.25].forEach(z => [-0.2, 0.2].forEach(x => add(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 12), m.dark, x, 0.09, z, 0, 0, Math.PI / 2)));
    [1, -1].forEach(dir => {
      const z = dir * 0.56;
      add(new THREE.BoxGeometry(0.5, 0.05, 0.22), m.wood, 0, 0.2, z);
      add(new THREE.BoxGeometry(0.5, 0.26, 0.02), m.navy, 0, 0.34, z + dir * 0.1);
      add(new THREE.BoxGeometry(0.03, 0.56, 0.03), m.gold, 0.23, 0.5, z + dir * 0.1);
      add(new THREE.BoxGeometry(0.03, 0.56, 0.03), m.gold, -0.23, 0.5, z + dir * 0.1);
      add(new THREE.SphereGeometry(0.045, 10, 8), dir > 0 ? m.lamp : m.tail, 0, 0.42, z + dir * 0.115);
    });
    const sm = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.08), new THREE.MeshBasicMaterial({ map: signTexture(sign), toneMapped: false }));
    sm.position.set(0, 0.86, 0.69); g.add(sm);
    add(new THREE.CylinderGeometry(0.008, 0.008, 1.0, 6), m.dark, 0, 1.2, -0.2, -1.1);
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 10), m.dark, 0, 1.4, -0.65, 0, 0, Math.PI / 2);
    return g;
  }
  function buildTrack() {
    tracks.push(makeTrack(HB + 1.7, 1.8), makeTrack(HB + 2.85, 2.6));
    const railMat = new THREE.MeshStandardMaterial({ color: 0xb8c0c8, metalness: 0.95, roughness: 0.25 });
    const sleeperMat = new THREE.MeshStandardMaterial({ color: 0x2a1d14, roughness: 0.9 });
    tracks.forEach(tr => {
      class TrackCurve extends THREE.Curve {
        constructor(off) { super(); this.off = off; }
        getPoint(t, target = new THREE.Vector3()) { const p = trackPoint(tr, t * tr.P, this.off); return target.set(p.x, 0.035, p.z); }
      }
      [-0.24, 0.24].forEach(off => { const rail = new THREE.Mesh(new THREE.TubeGeometry(new TrackCurve(off), 500, 0.035, 6, true), railMat); rail.receiveShadow = true; scene.add(rail); });
      const cnt = Math.floor(tr.P / 0.38);
      const sl = new THREE.InstancedMesh(new THREE.BoxGeometry(0.75, 0.04, 0.13), sleeperMat, cnt);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
      for (let i = 0; i < cnt; i++) {
        const p = trackPoint(tr, i * tr.P / cnt, 0);
        q.setFromAxisAngle(V3(0, 1, 0), Math.atan2(p.tx, p.tz));
        m4.compose(V3(p.x, 0.012, p.z), q, V3(1, 1, 1));
        sl.setMatrixAt(i, m4);
      }
      sl.receiveShadow = true; scene.add(sl);
    });
    const addTram = (parts, track, s, speed, gap) => { parts.forEach(p => scene.add(p)); trams.push({ parts, track, s, speed, gap }); };
    addTram([makeClassicCar(true, false, '2 MÖLNDAL'), makeClassicCar(false, true, '2 MÖLNDAL')], tracks[0], 0, 1.6, 1.62);
    addTram([makeVintageCar('RINGLINIEN')], tracks[0], tracks[0].P * 0.5, 1.6, 0);
    addTram([makeClassicCar(true, false, '6 KORTEDALA'), makeClassicCar(false, true, '6 KORTEDALA')], tracks[1], 20, -1.45, 1.62);
    addTram([makeClassicCar(true, false, '11 SALTHOLMEN'), makeClassicCar(false, true, '11 SALTHOLMEN')], tracks[1], 20 + tracks[1].P * 0.5, -1.45, 1.62);
    tramParts = trams.flatMap(t => t.parts);
  }
  let bellTimer = 60 + Math.random() * 90;
  function updateTram(dt) {
    trams.forEach(t => {
      t.s += dt * t.speed;
      const dir = Math.sign(t.speed);
      t.parts.forEach((g, k) => {
        const p = trackPoint(t.track, t.s - dir * k * t.gap, 0);
        g.position.set(p.x, 0.03, p.z);
        g.rotation.y = Math.atan2(p.tx * dir, p.tz * dir);
      });
    });
    bellTimer -= dt;
    if (bellTimer < 0) { bellTimer = 70 + Math.random() * 110; if (Math.random() < 0.5 && Sound.tramBell) Sound.tramBell(); }
  }

  // --- måsar ---
  function buildGulls() {
    const white = new THREE.MeshStandardMaterial({ color: 0xf6f6f2, roughness: 0.6 });
    const grey = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.6, side: THREE.DoubleSide });
    const beakM = new THREE.MeshStandardMaterial({ color: 0xf2b53a, roughness: 0.5 });
    for (let k = 0; k < 5; k++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 10), white); body.scale.set(0.8, 0.75, 2.0); body.castShadow = true; g.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), white); head.position.set(0, 0.06, 0.36); g.add(head);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.12, 6), beakM); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.04, 0.5); g.add(beak);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.2, 4), grey); tail.rotation.x = -Math.PI / 2; tail.scale.set(1, 1, 0.25); tail.position.set(0, 0, -0.42); g.add(tail);
      const wingShape = new THREE.Shape(); wingShape.moveTo(0, 0.12); wingShape.lineTo(0.55, 0.05); wingShape.lineTo(0.95, -0.12); wingShape.lineTo(0.5, -0.12); wingShape.lineTo(0, -0.12);
      const wg = new THREE.ShapeGeometry(wingShape); wg.rotateX(-Math.PI / 2);
      const wl = new THREE.Group(), wr = new THREE.Group();
      const ml = new THREE.Mesh(wg, grey); ml.castShadow = true; wl.add(ml);
      const mr = new THREE.Mesh(wg, grey); mr.scale.x = -1; mr.castShadow = true; wr.add(mr);
      wl.position.x = 0.1; wr.position.x = -0.1;
      g.add(wl, wr);
      g.scale.setScalar(22);
      g.userData = { wl, wr, cx: 250, cz: -750, r: 300 + Math.random() * 400, h: 380 + Math.random() * 300, w: (0.05 + Math.random() * 0.05) * (k % 2 ? 1 : -1), a: Math.random() * Math.PI * 2, ph: Math.random() * 10 };
      scene.add(g);
      gulls.push(g);
    }
  }
  function updateGulls(dt, t) {
    gulls.forEach(g => {
      const u = g.userData;
      u.a += u.w * dt;
      const x = u.cx + Math.cos(u.a) * u.r, z = u.cz + Math.sin(u.a) * u.r;
      const y = u.h + Math.sin(t * 0.7 + u.ph) * 15;
      g.position.set(x, y, z);
      const dx = -Math.sin(u.a) * Math.sign(u.w), dz = Math.cos(u.a) * Math.sign(u.w);
      g.rotation.set(0, Math.atan2(dx, dz), -Math.sign(u.w) * 0.25);
      const glide = Math.sin(t * 0.45 + u.ph) > 0.3;
      const flap = glide ? 0.08 * Math.sin(t * 2 + u.ph) : Math.sin(t * 9 + u.ph) * 0.65;
      u.wl.rotation.z = flap; u.wr.rotation.z = -flap;
    });
  }

  // --- svävande ljuspartiklar ---
  function buildMotes() {
    const n = 260, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 34; pos[i * 3 + 1] = 0.8 + Math.random() * 10; pos[i * 3 + 2] = (Math.random() - 0.5) * 34; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    motes = new THREE.Points(geo, new THREE.PointsMaterial({ map: glowTex2, color: 0xffd99a, size: 0.13, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }));
    scene.add(motes);
  }
  function updateMotes(dt, t) {
    const p = motes.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let y = p.getY(i) + dt * (0.12 + (i % 7) * 0.02);
      if (y > 11) y = 0.8;
      p.setY(i, y);
      p.setX(i, p.getX(i) + Math.sin(t * 0.3 + i) * dt * 0.08);
    }
    p.needsUpdate = true;
  }

  // ======================================================================
  //  PJÄSHANTERING
  // ======================================================================
  function createTokens(players) {
    Object.values(tokens).forEach(t => scene.remove(t.group));
    for (const k in tokens) delete tokens[k];
    players.forEach(p => {
      const group = makeToken(p.token, p.color);
      scene.add(group);
      tokens[p.id] = { group, color: p.color, square: p.pos, jailed: p.inJail, moving: false, bob: Math.random() * 10, gone: p.bankrupt, baseY: TOP };
      group.visible = !p.bankrupt;
    });
    relayout(players, true);
  }

  function restingFacing(i) { const info = squareInfo(i); return Math.atan2(info.along[0], info.along[1]); }

  function relayout(players, instant = false) {
    const bySquare = {};
    players.forEach(p => {
      const tk = tokens[p.id];
      if (!tk || p.bankrupt) return;
      tk.square = p.pos; tk.jailed = p.inJail;
      const key = p.pos === 10 ? (p.inJail ? 'J' : 'V') : p.pos;
      (bySquare[key] = bySquare[key] || []).push(p.id);
    });
    Object.values(bySquare).forEach(ids => {
      ids.forEach((id, j) => {
        const tk = tokens[id];
        if (tk.moving) return;
        const sp = slotPos(tk.square, j, ids.length, tk.jailed);
        const g = tk.group;
        if (instant) { g.position.set(sp.x, TOP, sp.z); g.rotation.y = restingFacing(tk.square); return; }
        const from = g.position.clone();
        const to = V3(sp.x, TOP, sp.z);
        if (from.distanceTo(to) < 0.01) return;
        tween(0.35, t => g.position.lerpVectors(from, to, ease.outCubic(t)));
      });
    });
  }

  function tokenPos(id) {
    const tk = tokens[id];
    return tk ? tk.group.position.clone().setY(TOP + 0.6) : V3(0, TOP + 0.5, 0);
  }

  async function hop(id, from, to, stepIdx = 0, quick = false) {
    const tk = tokens[id]; if (!tk) return;
    tk.moving = true;
    const g = tk.group;
    const start = g.position.clone();
    const sp = slotPos(to, 0, 1, false);
    const end = V3(sp.x, TOP, sp.z);
    const dir = end.clone().sub(start);
    const targetRot = Math.atan2(dir.x, dir.z);
    const rot0 = g.rotation.y;
    const dRot = wrapPi(targetRot - rot0);
    follow(id, to);
    await tween(quick ? 0.13 : 0.24, t => {
      g.position.lerpVectors(start, end, t);
      g.position.y = TOP + Math.sin(t * Math.PI) * 0.75;
      g.rotation.y = rot0 + dRot * Math.min(1, t * 2.5);
      const sq = 1 + Math.sin(t * Math.PI) * 0.08;
      g.scale.set(1.15 / Math.sqrt(sq), 1.15 * sq, 1.15 / Math.sqrt(sq));
    });
    Sound.step(stepIdx);
    // landning: liten squash
    await tween(quick ? 0.03 : 0.07, t => { const s = 1 - Math.sin(t * Math.PI) * 0.12; g.scale.set(1.15 * (2 - s), 1.15 * s, 1.15 * (2 - s)); });
    g.scale.setScalar(1.15);
    tk.square = to;
    tk.moving = false;
  }

  async function jumpTo(id, to, jailed) {
    const tk = tokens[id]; if (!tk) return;
    tk.moving = true;
    const g = tk.group;
    const start = g.position.clone();
    const sp = slotPos(to, 0, 1, jailed);
    const end = V3(sp.x, TOP, sp.z);
    const rot0 = g.rotation.y;
    follow(id, to);
    await tween(1.1, t => {
      g.position.lerpVectors(start, end, ease.inOutCubic(t));
      g.position.y = TOP + Math.sin(t * Math.PI) * 6;
      g.rotation.y = rot0 + t * Math.PI * 4;
    });
    g.rotation.y = restingFacing(to);
    pulseAt(end.x, end.z, 0xff6040, 1.6);
    tk.square = to; tk.jailed = jailed;
    tk.moving = false;
  }

  async function eliminate(id) {
    const tk = tokens[id]; if (!tk) return;
    const g = tk.group;
    const s0 = g.position.clone();
    burst(tokenPos(id), ['#555', '#888', tk.color], 50);
    await tween(0.9, t => { g.position.y = s0.y + Math.sin(t * Math.PI) * 1.2; g.rotation.z = t * 2; g.scale.setScalar(1.15 * (1 - t)); });
    g.visible = false; tk.gone = true;
  }

  function setActive(id) {
    activeId = id;
    const tk = tokens[id];
    if (tk) activeRing.material.color.set(tk.color);
  }
  let activeId = null;

  function showHighlight(i, color = 0xffd27a) {
    const info = squareInfo(i);
    highlight.position.set(info.x, TOP + 0.015, info.z);
    if (info.corner) highlight.scale.set(C, C, 1);
    else if (info.side % 2) highlight.scale.set(C, W, 1);
    else highlight.scale.set(W, C, 1);
    highlight.material.color.set(color);
    highlightOn = performance.now();
  }
  let highlightOn = 0;
  function hideHighlight() { highlightOn = 0; }

  // ======================================================================
  //  ÄGARSKAP & BYGGNADER
  // ======================================================================
  function setOwner(i, color, mortgaged) {
    const m = plaques[i]; if (!m) return;
    if (color == null) { m.visible = false; return; }
    const wasVisible = m.visible;
    m.visible = true;
    m.material.color.set(mortgaged ? '#6b7178' : color);
    m.material.emissive.set(mortgaged ? '#000000' : color);
    m.material.emissiveIntensity = mortgaged ? 0 : 0.18;
    m.material.opacity = mortgaged ? 0.55 : 1;
    m.material.transparent = !!mortgaged;
    if (!wasVisible) {
      const y0 = m.position.y;
      tween(0.5, t => { m.scale.set(1, 1, ease.outBack(t)); m.position.y = y0 + (1 - t) * 0.6; }).then(() => { m.position.y = y0; m.scale.set(1, 1, 1); });
    }
  }

  const houseMat = new THREE.MeshStandardMaterial({ color: 0x2f9e44, roughness: 0.35, metalness: 0.1 });
  const houseRoof = new THREE.MeshStandardMaterial({ color: 0x1d6e2e, roughness: 0.4 });
  const hotelMat = new THREE.MeshStandardMaterial({ color: 0xd62828, roughness: 0.35, metalness: 0.1 });
  const hotelRoof = new THREE.MeshStandardMaterial({ color: 0x8e1616, roughness: 0.4 });
  function makeBuilding(hotel) {
    const g = new THREE.Group();
    const w = hotel ? 0.8 : 0.3, d = hotel ? 0.36 : 0.3, h = hotel ? 0.34 : 0.24;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hotel ? hotelMat : houseMat); b.position.y = h / 2; b.castShadow = true; g.add(b);
    const roofGeo = new THREE.CylinderGeometry(0.001, d * 0.62, w, 3, 1);
    roofGeo.rotateZ(Math.PI / 2);
    const roof = new THREE.Mesh(roofGeo, hotel ? hotelRoof : houseRoof);
    roof.scale.set(1, 0.55, 1); roof.position.y = h + 0.07; roof.castShadow = true;
    g.add(roof);
    if (hotel) {
      const win = new THREE.MeshStandardMaterial({ color: 0xfff1b0, emissive: 0xffc860, emissiveIntensity: 1 });
      for (let k = -2; k <= 2; k++) { const wm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.01), win); wm.position.set(k * 0.15, 0.2, d / 2 + 0.005); g.add(wm); }
    }
    return g;
  }

  function setBuildings(i, count, animate = true) {
    const old = buildings[i] || [];
    const info = squareInfo(i);
    const bandOff = C / 2 - 0.31;
    const cx = info.x + info.inward[0] * bandOff, cz = info.z + info.inward[1] * bandOff;
    const rotY = info.side % 2 ? Math.PI / 2 : 0;
    // ta bort gamla
    old.forEach(m => {
      if (!animate) { scene.remove(m); return; }
      const s0 = m.scale.x;
      tween(0.3, t => { m.scale.setScalar(s0 * (1 - t)); m.position.y = TOP + t * 0.5; }).then(() => scene.remove(m));
    });
    const list = [];
    if (count === 5) {
      const h = makeBuilding(true);
      h.position.set(cx, TOP, cz); h.rotation.y = rotY;
      list.push(h);
    } else {
      for (let k = 0; k < count; k++) {
        const a = (k - (count - 1) / 2) * 0.4;
        const h = makeBuilding(false);
        h.position.set(cx + info.along[0] * a, TOP, cz + info.along[1] * a); h.rotation.y = rotY;
        list.push(h);
      }
    }
    list.forEach((h, k) => {
      scene.add(h);
      if (!animate) return;
      h.scale.setScalar(0.001);
      const y1 = h.position.y;
      wait(0.06 * k).then(() => tween(0.55, t => { h.scale.setScalar(Math.max(0.001, ease.outBack(t))); h.position.y = y1 + (1 - ease.outCubic(t)) * 1.2; }));
    });
    if (animate && count > old.length) pulseAt(cx, cz, 0x80ff9a, 1.4);
    buildings[i] = list;
  }

  // ======================================================================
  //  EFFEKTER
  // ======================================================================
  const coinGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.04, 24);
  const coinMat = new THREE.MeshStandardMaterial({ color: 0xf2c14e, metalness: 1, roughness: 0.28 });
  function flyCoins(from, to, n = 6) {
    n = Math.min(14, Math.max(3, n));
    for (let i = 0; i < n; i++) {
      const c = new THREE.Mesh(coinGeo, coinMat);
      c.castShadow = true;
      c.position.copy(from); c.visible = false;
      scene.add(c);
      const jitter = V3((Math.random() - 0.5) * 0.5, 0, (Math.random() - 0.5) * 0.5);
      const ax = Math.random() * 6 + 4;
      wait(i * 0.06).then(() => {
        c.visible = true;
        return tween(0.75, t => {
          c.position.lerpVectors(from, to, ease.inOutCubic(t)).add(jitter.clone().multiplyScalar(Math.sin(t * Math.PI)));
          c.position.y += Math.sin(t * Math.PI) * 2.6;
          c.rotation.x = t * ax; c.rotation.z = t * ax * 0.6;
        });
      }).then(() => { scene.remove(c); });
    }
  }
  const bankPos = () => V3(0, TOP + 0.5, 0);

  const confGeo = new THREE.PlaneGeometry(0.14, 0.09);
  function burst(pos, colors, count = 70, power = 1) {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(confGeo, new THREE.MeshBasicMaterial({ color: colors[i % colors.length], side: THREE.DoubleSide, transparent: true }));
      m.position.copy(pos);
      const v = V3((Math.random() - 0.5) * 6, 4 + Math.random() * 5, (Math.random() - 0.5) * 6).multiplyScalar(power);
      const spin = V3(Math.random() * 10, Math.random() * 10, Math.random() * 10);
      let life = 0;
      scene.add(m);
      fx.push(dt => {
        dt *= speed;
        life += dt;
        v.y -= 9 * dt; v.multiplyScalar(1 - 1.2 * dt);
        m.position.addScaledVector(v, dt);
        if (m.position.y < TOP + 0.02) { m.position.y = TOP + 0.02; v.set(0, 0, 0); }
        m.rotation.x += spin.x * dt; m.rotation.y += spin.y * dt;
        if (life > 2.2) m.material.opacity = Math.max(0, 1 - (life - 2.2) / 0.8);
        if (life > 3) { scene.remove(m); m.material.dispose(); return false; }
        return true;
      });
    }
  }
  function fireworks(colors) {
    celebrate(8);
    for (let k = 0; k < 9; k++) {
      setTimeout(() => burst(V3((Math.random() - 0.5) * 14, TOP + 2 + Math.random() * 3, (Math.random() - 0.5) * 14), colors, 90, 1.3), k * 450);
    }
  }

  // ======================================================================
  //  KAMERA
  // ======================================================================
  function setGoal(target, radius, phi, theta) {
    if (target) goal.target.copy(target);
    if (radius != null) goal.radius = radius;
    if (phi != null) goal.phi = phi;
    if (theta != null) goal.theta = cam.theta + wrapPi(theta - cam.theta);
  }
  const camFree = () => autoCam && performance.now() > userCamUntil && !attract;
  function focusPoint(p, radius = 18, phi = 0.8) { if (camFree()) setGoal(p, radius, phi); }
  function follow(id, sqIdx) {
    if (!camFree()) return;
    const tk = tokens[id];
    const info = squareInfo(sqIdx);
    const p = tk ? tk.group.position : V3(info.x, 0, info.z);
    setGoal(V3(p.x * 0.72, 0, p.z * 0.72), 18, 0.74, sideTheta(info.side));
  }
  function focusSquare(i) {
    if (!camFree()) return;
    const info = squareInfo(i);
    setGoal(V3(info.x * 0.7, 0, info.z * 0.7), 18.5, 0.76, sideTheta(info.side));
  }
  function overview() { setGoal(V3(0, 0, 0), 31, 0.8); userCamUntil = 0; }
  function setAuto(v) { autoCam = v; if (v) userCamUntil = 0; }
  function setAttract(v) { attract = v; if (!v) { goal.radius = 31; goal.phi = 0.8; } }

  let attractT = 0;
  function updateCamera(dt) {
    if (attract) { attractT += dt; goal.theta = 0.8 + Math.sin(attractT * 0.08) * 0.22; goal.target.set(-6, 6, -10); goal.radius = 85; goal.phi = 1.18; }
    const k = 1 - Math.exp(-dt * 2.6);
    cam.target.lerp(goal.target, k);
    cam.theta += (goal.theta - cam.theta) * k;
    cam.phi += (goal.phi - cam.phi) * k;
    cam.radius += (goal.radius - cam.radius) * k;
    // håll kameran inne i caféet (inte genom väggarna)
    let phi = cam.phi;
    const bnd = Cafe.bounds, sx = Math.sin(cam.theta), cz = Math.cos(cam.theta);
    let hmax = Infinity;
    if (sx < -1e-3) hmax = Math.min(hmax, (cam.target.x - bnd.minX) / -sx);
    if (cz < -1e-3) hmax = Math.min(hmax, (cam.target.z - bnd.minZ) / -cz);
    if (sx > 1e-3) hmax = Math.min(hmax, (bnd.maxX - cam.target.x) / sx);
    if (cz > 1e-3) hmax = Math.min(hmax, (bnd.maxZ - cam.target.z) / cz);
    if (cam.radius * Math.sin(phi) > hmax) phi = Math.asin(clamp(hmax / cam.radius, 0, 1));
    const sp = Math.sin(phi);
    camera.position.set(cam.target.x + cam.radius * sp * sx, cam.target.y + cam.radius * Math.cos(phi), cam.target.z + cam.radius * sp * cz);
    if (camShake > 0.0005) { camera.position.x += (Math.random() - 0.5) * camShake; camera.position.y += (Math.random() - 0.5) * camShake; camShake *= Math.exp(-dt * 14); }
    camera.lookAt(cam.target);
  }

  function setupControls() {
    const el = renderer.domElement;
    const pts = new Map();
    let downPos = null, moved = 0, pinch0 = 0, rad0 = 0;
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('pointerdown', e => {
      el.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button, shift: e.shiftKey });
      downPos = { x: e.clientX, y: e.clientY }; moved = 0;
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); rad0 = goal.radius; }
    });
    el.addEventListener('pointermove', e => {
      const p = pts.get(e.pointerId);
      if (!p) { hoverTest(e); return; }
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      moved += Math.abs(dx) + Math.abs(dy);
      p.x = e.clientX; p.y = e.clientY;
      if (moved < 4) return;
      userCamUntil = performance.now() + 7000;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch0 > 0) goal.radius = clamp(rad0 * pinch0 / d, 8, 55);
        return;
      }
      if (p.b === 2 || p.b === 1 || p.shift) {
        const s = goal.radius * 0.0016;
        const cx = Math.cos(cam.theta), sx = Math.sin(cam.theta);
        goal.target.x += (-dx * cx - dy * sx) * s;
        goal.target.z += (dx * sx - dy * cx) * s;
        goal.target.x = clamp(goal.target.x, -14, 14); goal.target.z = clamp(goal.target.z, -14, 14);
      } else {
        goal.theta -= dx * 0.0055;
        goal.phi = clamp(goal.phi - dy * 0.004, 0.22, 1.45);
      }
    });
    const up = e => {
      if (pts.has(e.pointerId) && moved < 6 && pts.size === 1 && clickCb) {
        const i = pick(e); if (i >= 0) clickCb(i, e.clientX, e.clientY);
      }
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch0 = 0;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', e => pts.delete(e.pointerId));
    el.addEventListener('pointerleave', () => { if (hoverCb) hoverCb(-1); });
    el.addEventListener('wheel', e => {
      e.preventDefault();
      userCamUntil = performance.now() + 7000;
      goal.radius = clamp(goal.radius * Math.exp(e.deltaY * 0.001), 8, 70);
    }, { passive: false });
  }
  function pick(e) {
    if (!boardTop) return -1;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObject(boardTop)[0];
    if (!hit) return -1;
    return indexFromXZ(hit.point.x, hit.point.z);
  }
  let lastHover = 0;
  function hoverTest(e) {
    const now = performance.now();
    if (now - lastHover < 50 || !hoverCb) return;
    lastHover = now;
    hoverCb(pick(e), e.clientX, e.clientY);
  }

  function onResize() {
    const w = container.clientWidth, h = container.clientHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 58 : 42;
    camera.updateProjectionMatrix();
  }

  // ======================================================================
  //  HUVUDLOOP
  // ======================================================================
  let paused = false;
  function loop() {
    const dt = Math.min(clock.getDelta(), 0.1);
    const t = clock.elapsedTime;
    // tweens
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i];
      tw.t += dt;
      const k = Math.min(1, tw.t / tw.d);
      tw.update(tw.easing(k), k);
      if (k >= 1) { tweens.splice(i, 1); tw.res(); }
    }
    for (let i = fx.length - 1; i >= 0; i--) if (!fx[i](dt)) fx.splice(i, 1);
    // pjäser: lätt guppande, fyren snurrar
    Object.entries(tokens).forEach(([id, tk]) => {
      if (tk.gone) return;
      const g = tk.group;
      if (g.userData.spin) g.userData.spin.rotation.y += dt * 2;
      if (g.userData.wheel) g.userData.wheel.rotation.z -= dt * 0.6;
      if (!tk.moving) {
        const active = Number(id) === activeId;
        const amp = active ? 0.06 : 0.02;
        g.position.y = TOP + (Math.sin(t * (active ? 3 : 1.6) + tk.bob) * 0.5 + 0.5) * amp;
      }
    });
    if (activeId != null && tokens[activeId] && !tokens[activeId].gone) {
      const g = tokens[activeId].group;
      activeRing.position.set(g.position.x, TOP + 0.02, g.position.z);
      activeRing.material.opacity = 0.45 + 0.35 * Math.sin(t * 4);
      activeRing.scale.setScalar(1 + 0.08 * Math.sin(t * 4));
    } else activeRing.material.opacity = 0;
    if (highlightOn) highlight.material.opacity = 0.55 + 0.35 * Math.sin(t * 5);
    else highlight.material.opacity = Math.max(0, highlight.material.opacity - dt * 2);
    updateBulbs(t);
    updateTram(dt);
    updateGulls(dt, t);
    Cafe.update(dt, t, camera);
    updateMotes(dt, t);
    updateCamera(dt);
    if (!paused) renderer.render(scene, camera);
  }

  return {
    init, buildBoard, createTokens, relayout, hop, jumpTo, eliminate, setActive, rollDice, drawCard,
    setOwner, setBuildings, flyCoins, burst, fireworks, celebrate, tokenPos, bankPos, showHighlight, hideHighlight,
    focusSquare, focusPoint, overview, setAuto, setAttract, tokenThumb, wait,
    get autoCam() { return autoCam; },
    setSpeed(v) { speed = v; },
    onHover(cb) { hoverCb = cb; },
    onClick(cb) { clickCb = cb; },
    squareWorld(i) { const s = squareInfo(i); return V3(s.x, TOP + 0.5, s.z); },
    _debug: () => ({ renderer, scene, camera, cam, goal, tokens, dice, simulateDice, DICE_TUNE, diceInits }),
    setPaused(v) { paused = v; }
  };
})();
