/* Syntetiserade ljudeffekter via WebAudio – inga ljudfiler behövs */
'use strict';

const Sound = (() => {
  let ctx = null, master = null, enabled = true, noiseBuf = null, lastBell = -999;
  // Spårvagnsljudet spelas med ett <audio>-element så att det fungerar även när spelet öppnas direkt som fil
  const BELL_SRC = 'assets/sounds/sparvagn-pling.mp3';
  let bellAudio = null, bellFailed = false;
  function loadBell() {
    if (bellAudio || bellFailed) return;
    try {
      bellAudio = new Audio(BELL_SRC);
      bellAudio.preload = 'auto';
      bellAudio.addEventListener('error', () => { bellFailed = true; });
      bellAudio.load();
    } catch (e) { bellFailed = true; }
  }
  function playBellFile() {
    loadBell();
    if (bellFailed || !bellAudio) return false;
    try {
      const a = bellAudio.cloneNode();
      a.volume = 0.35;
      const p = a.play();
      if (p && p.catch) p.catch(() => {});
      return true;
    } catch (e) { return false; }
  }
  function synthBell() { tone(1760, 0.9, 'sine', 0.045); tone(2637, 0.6, 'sine', 0.018); tone(880, 0.7, 'triangle', 0.015); }

  function init() {
    loadBell();
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.45;
      master.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ctx = null; }
  }

  function tone(freq, dur, type = 'sine', vol = 0.25, when = 0, slideTo = null) {
    if (!ctx || !enabled) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function noise(dur, vol = 0.3, when = 0, freq = 2000, q = 1, type = 'bandpass') {
    if (!ctx || !enabled) return;
    const t = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
  }

  return {
    init,
    get enabled() { return enabled; },
    setEnabled(v) { enabled = v; },
    diceHit(s = 1) { s = Math.max(0.15, s); noise(0.03, 0.6 * s, 0, 2800 + Math.random() * 2200, 5); tone(1500 + Math.random() * 700, 0.022, 'square', 0.05 * s); tone(170 + Math.random() * 40, 0.07, 'sine', 0.3 * s, 0, 80); noise(0.05, 0.25 * s, 0, 420, 1.2); },
    shake() { for (let i = 0; i < 5; i++) noise(0.04, 0.12, i * 0.045, 3500, 4); },
    step(i = 0) { tone(520 + (i % 2) * 140, 0.07, 'triangle', 0.12); },
    land() { tone(330, 0.12, 'sine', 0.2); noise(0.05, 0.1, 0, 800, 1); },
    cash() { tone(1318, 0.12, 'triangle', 0.22); tone(1760, 0.3, 'triangle', 0.22, 0.09); noise(0.07, 0.12, 0, 7000, 2); },
    pay() { tone(587, 0.12, 'square', 0.06); tone(440, 0.22, 'square', 0.06, 0.1); },
    buy() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.18, i * 0.075)); },
    card() { noise(0.35, 0.18, 0, 1200, 0.6); tone(700, 0.25, 'sine', 0.06, 0.05, 1400); },
    jail() { tone(330, 0.35, 'sawtooth', 0.09, 0, 140); tone(220, 0.5, 'sawtooth', 0.09, 0.3, 90); noise(0.2, 0.15, 0.55, 400, 1); },
    build() { noise(0.05, 0.25, 0, 900, 2); tone(260, 0.07, 'square', 0.08); tone(390, 0.09, 'square', 0.08, 0.08); },
    // spårvagnsklockan (mp3) – högst en gång per 45 sekunder
    tramBell() {
      if (!enabled) return;
      const now = performance.now() / 1000;
      if (now - lastBell < 45) return;
      lastBell = now;
      playBellFile() || synthBell();
    },
    click() { tone(1000, 0.035, 'sine', 0.08); },
    bad() { tone(200, 0.3, 'sawtooth', 0.08, 0, 120); },
    go() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.16, 'triangle', 0.15, i * 0.06)); },
    win() {
      const seq = [523, 659, 784, 1047, 784, 1047, 1319];
      seq.forEach((f, i) => tone(f, 0.35, 'triangle', 0.2, i * 0.14));
      seq.forEach((f, i) => tone(f / 2, 0.35, 'sine', 0.12, i * 0.14));
    }
  };
})();
