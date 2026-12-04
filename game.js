// game.js — Sumi Dohyō: a portrait sumo bout painted in sumi-e (Japanese ink painting).
'use strict';
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
const W = 540;
let H = 960, S = 1, DPR = 1, K = 1.5;
const OPP_S = .92, PL_S = .5, BOX = 640, BOXX = 320, BOXY = 605;
const CAL = "'Yuji Syuku', 'Yu Mincho', 'Hiragino Mincho ProN', serif", SERIF = "'Cormorant Garamond', Georgia, serif", SC = "'Cormorant SC', 'Cormorant Garamond', Georgia, serif";
const LAY = {};
let BG = null, SPR = { opp: null, pl: null }, ST = {};

const OPPS = [
  { name: 'Iwayama', kanji: '岩山', line: 'the rock that does not move', look: { seed: 3, w: 1.05, belly: 1.1, head: 1, tone: 1, brow: 1 }, tell: .95, idle: [1.1, 1.9], open: 1.7, dmg: .13, attacks: ['slapL', 'slapR', 'charge', 'slapL', 'slapR'], feint: 0, combo: 0, weight: 1, swing: 1.5, thrustSpd: 1.1, grip: { hits: 2, zone: .16, spd: 1 }, tip: ['Swipe away from', 'the raised hand.'] },
  { name: 'Kurokumo', kanji: '黒雲', line: 'a black cloud that swallows the sun', look: { seed: 7, w: .98, belly: 1, head: .95, tone: 1.35, brow: 1.35, beard: true }, tell: .72, idle: [.8, 1.5], open: 1.35, dmg: .15, attacks: ['slapL', 'slapR', 'charge', 'grab', 'grab'], feint: .2, combo: .15, weight: 1.15, swing: 1.15, thrustSpd: 1.35, grip: { hits: 3, zone: .13, spd: 1.25 }, tip: ['Arms spread for your', 'belt? Swipe ↓.'] },
  { name: 'Ōarashi', kanji: '大嵐', line: 'the great storm off the northern sea', look: { seed: 11, w: 1.12, belly: 1.15, head: 1.08, tone: 1.15, brow: 1.6, scar: true, wild: true, beard: true }, tell: .56, idle: [.5, 1.1], open: 1.05, dmg: .17, attacks: ['slapL', 'slapR', 'charge', 'grab', 'slapL', 'slapR'], feint: .33, combo: .45, weight: 1.3, swing: .92, thrustSpd: 1.6, grip: { hits: 3, zone: .11, spd: 1.5 }, tip: ['He feints. Move as', 'the last dot fades.'] },
];
const PLAYER_LOOK = { seed: 21, w: .92, belly: .95, head: .95, tone: .85, brow: 1 };

const G = { scene: 'loading', now: 0, oi: 0, pos: 0, spirit: 0, shake: 0, fx: [], pops: [], hint: null, seen: new Set(), trans: null, total: { perfect: 0, hits: 0, wins: 0 }, loadDone: 0, loadTotal: 1 };
let O = { st: 'idle', t: 0, hitT: -9, shoveT: -9, guardT: -9 }, P = { st: 'idle', stUntil: 0, thrustT: -9, side: 1 }, TA = {}, TH = {}, RS = {};
const OPPd = () => OPPS[G.oi];
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];

// ───────────────────────────────── audio (synthesised: taiko, slaps, hyoshigi, guqin-like plucks)
const AU = { c: null };
const SOUND = false; // sound effects off
function auInit() {
  if (!SOUND) return;
  if (AU.c) { if (AU.c.state === 'suspended') AU.c.resume(); return; }
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
  AU.c = new C(); AU.m = AU.c.createGain(); AU.m.gain.value = .75; AU.m.connect(AU.c.destination);
  const n = AU.c.sampleRate, b = AU.c.createBuffer(1, n, n), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  AU.nb = b; AU.ks = {};
}
function osc(type, f0, f1, dur, vol, delay = 0) {
  if (!AU.c) return; const t = AU.c.currentTime + delay, o = AU.c.createOscillator(), g = AU.c.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g); g.connect(AU.m); o.start(t); o.stop(t + dur + .05);
}
function nz(dur, vol, ft, f, q, delay = 0, f1) {
  if (!AU.c) return; const t = AU.c.currentTime + delay, s = AU.c.createBufferSource(), fl = AU.c.createBiquadFilter(), g = AU.c.createGain();
  s.buffer = AU.nb; s.loop = true; fl.type = ft; fl.frequency.setValueAtTime(f, t); if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + dur); fl.Q.value = q;
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  s.connect(fl); fl.connect(g); g.connect(AU.m); s.start(t, Math.random() * .5); s.stop(t + dur + .05);
}
const PENTA = [174.6, 196, 220, 261.6, 293.7, 349.2, 392, 440, 523.3, 587.3, 698.5];
function pluck(i, vol = .5, delay = 0) { // Karplus–Strong string, guqin-ish
  if (!AU.c) return; const f = PENTA[Math.max(0, Math.min(PENTA.length - 1, i))];
  let b = AU.ks[f];
  if (!b) {
    const sr = AU.c.sampleRate, n = Math.floor(sr * 2.2), N = Math.round(sr / f); b = AU.c.createBuffer(1, n, sr); const y = b.getChannelData(0);
    let last = 0; for (let k = 0; k < N; k++) { last = last * .5 + (Math.random() * 2 - 1) * .5; y[k] = last; }
    for (let k = N; k < n; k++) y[k] = .9965 * .5 * (y[k - N] + y[k - N - 1]);
    AU.ks[f] = b;
  }
  const t = AU.c.currentTime + delay, s = AU.c.createBufferSource(), g = AU.c.createGain(); s.buffer = b; g.gain.value = vol;
  s.connect(g); g.connect(AU.m); s.start(t);
}
const SFX = {
  drum: (v = 1, d = 0) => { osc('sine', 120, 44, .55, .9 * v, d); nz(.12, .3 * v, 'lowpass', 380, 1, d); },
  slap: () => { nz(.07, .55, 'highpass', 1700, .7); osc('triangle', 240, 90, .09, .22); },
  whoosh: () => nz(.24, .2, 'bandpass', 700, 1.4, 0, 2400),
  clack: () => { nz(.04, .8, 'bandpass', 2300, 10); nz(.04, .7, 'bandpass', 2050, 10, .13); },
  thud: () => { osc('sine', 95, 48, .2, .5); nz(.06, .18, 'lowpass', 300, 1); },
  seal: () => { osc('sine', 150, 70, .22, .7); nz(.2, .2, 'bandpass', 3200, 1.5, .03); },
  gong: () => { [1, 2.76, 5.4, 8.9].forEach((r, i) => osc('sine', 196 * r, 196 * r * .992, 2.6 - i * .5, .22 / (i + 1))); },
  roll: (dur) => { for (let t = 0; t < dur; t += .085) osc('sine', 90, 50, .14, .18 + .4 * t / dur, t); },
};
const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { } };

// ───────────────────────────────── layout & static art
function layout() {
  const vw = window.innerWidth, vh = window.innerHeight;
  H = Math.round(Math.max(860, Math.min(1200, W * vh / vw)));
  S = Math.min(vw / W, vh / H); DPR = Math.min(3, window.devicePixelRatio || 1);
  cv.style.width = Math.round(W * S) + 'px'; cv.style.height = Math.round(H * S) + 'px';
  cv.width = Math.round(W * S * DPR); cv.height = Math.round(H * S * DPR);
  Object.assign(LAY, { oppX: W / 2, oppFoot: Math.round(H * .72), plX: W / 2, plFoot: H - 18, mx0: 72, mx1: W - 72, my: 54, hintY: 128 });
  LAY.seal = { x: W - 66, y: H - 78, r: 46 };
  LAY.arcY = LAY.oppFoot - 120; LAY.barY = LAY.oppFoot - 210;
  return Math.min(1.6, S * DPR);
}

function buildStatic() {
  const kpx = S * DPR;
  BG = makePaper(cv.width, cv.height, kpx);
  const land = bake(W, H, K, L => landscape(L));
  BG.getContext('2d').drawImage(land.c, 0, 0, cv.width, cv.height);
  ST.farRim = bake(W + 240, 130, K, L => rim(L, (W + 240) / 2, 110, W * .74, 64, true));
  ST.nearRim = bake(W + 320, 200, K, L => rim(L, (W + 320) / 2, 20, W * .86, 120, false));
  ST.meter = bake(W, 40, K, L => { st(L, [[LAY.mx0, 22], [W / 2, 20], [LAY.mx1, 22]], { w: 7, tone: TONE.dan, dry: .55, prof: 'even' }); for (const x of [LAY.mx0, LAY.mx1]) st(L, [[x, 8], [x + 1, 36]], { w: 9, tone: TONE.nong, dry: .35, prof: 'brush' }); st(L, [[W / 2, 14], [W / 2, 30]], { w: 3, tone: TONE.zhong, dry: .3, prof: 'tip' }); });
  ST.streaks = [0, 1, 2].map(i => bake(460, 120, K, L => { reseed(50 + i); st(L, [[20, 70 + i * 6], [200, 50 - i * 4], [440, 58 + i * 5]], { w: 46 - i * 6, tone: TONE.jiao, dry: .72, prof: i === 1 ? 'nail' : 'brush' }); }));
  ST.slash = bake(560, 200, K, L => { reseed(77); st(L, [[10, 150], [260, 95], [550, 60]], { w: 70, tone: TONE.jiao, dry: .62, prof: 'nail' }); });
  ST.shadow = bake(320, 60, K, L => mass(L.wet, ellipsePts(160, 30, 140, 16, 20), TONE.qing * 1.3, 4, 2));
  ST.arc = bake(W, 260, K, L => swingArc(L));
  ST.bar = bake(W, 80, K, L => throwBar(L));
  ST.tbar = bake(W, 80, K, L => thrustBar(L));
  ST.sbar = bake(W, 80, K, L => shoveBar(L));
  ST.gbar = bake(W, 80, K, L => gripBar(L));
  ST.seals = { 投: sealSprite('投', 88), 勝: sealSprite('勝', 150), 負: sealSprite('負', 150), 墨: sealSprite('墨', 70) };
}

function landscape(L) {
  const base = LAY.oppFoot;
  const range = (y0, h, tone, seed, peaks, jit) => {
    const R = mulberry(seed), pk = []; for (let i = 0; i < peaks; i++) pk.push([R() * (W + 200) - 100, h * (.45 + R() * .55), 50 + R() * 90]);
    const pts = []; for (let x = -30; x <= W + 30; x += 8) {
      let y = 0; for (const [c, ph, s] of pk) y = Math.max(y, ph * Math.exp(-Math.abs(x - c) / s));
      y += (vnoise(x * .05 + seed) - .5) * 10 + (vnoise(x * .17 + seed * 2) - .5) * 4;
      pts.push([x, y0 - y]);
    }
    const top = y0 - h;
    mass(L.wet, [...pts, [W + 30, y0 + 50], [-30, y0 + 50]], tone, jit, seed, [0, top, 0, y0 + 40, 1, 0]);
    return pts;
  };
  range(base - 250, 150, TONE.qing * 1.1, 4, 7, 1.5);
  const mid = range(base - 175, 110, TONE.dan * .55, 9, 6, 2);
  for (let i = 0; i < mid.length - 6; i += 7) { const p = mid[i]; st(L, [[p[0], p[1] + 6], [p[0] - 6, p[1] + 30]], { w: 3, tone: TONE.dan, dry: .6, prof: 'tip' }); if (i % 3 === 0) blot(L.dry, p[0] + 3, p[1] + 3, 2.4, .6, 0, 1, i); }
  // mist band
  // pine leaning in from the left
  const py = Math.max(150, base - 520);
  st(L, [[-20, py + 150], [40, py + 110], [90, py + 95], [150, py + 60], [190, py + 52]], { w: 22, tone: TONE.nong, dry: .45, prof: 'robe', darkDir: [0, 1], side: .8 });
  st(L, [[70, py + 100], [95, py + 140], [130, py + 150]], { w: 8, tone: TONE.nong, dry: .5, prof: 'tip' });
  const cluster = (cx, cy, r, n, seed) => { const R = mulberry(seed); for (let i = 0; i < n; i++) { const a = -Math.PI * .95 + Math.PI * .9 * i / (n - 1) + (R() - .5) * .1; st(L, [[cx, cy], [cx + Math.cos(a) * r * (.8 + R() * .3), cy + Math.sin(a) * r * .55]], { w: 2.4, tone: TONE.jiao, dry: .25, prof: 'tip' }); } mass(L.wet, ellipsePts(cx, cy - r * .22, r * .95, r * .32, 14), TONE.dan * .7, 3, seed); };
  cluster(40, py + 100, 44, 13, 1); cluster(120, py + 70, 50, 15, 2); cluster(180, py + 48, 38, 11, 3); cluster(130, py + 145, 30, 9, 4);
  // spectators — a row of pale heads beyond the far rim
  const R = mulberry(13);
  for (let row = 0; row < 2; row++) for (let x = 8; x < W; x += 15 + R() * 9) {
    const y = base - 205 + row * 20 + R() * 5;
    if (Math.abs(x - W / 2) < 70 && row === 1) continue;
    blot(L.wet, x, y, 4.5 + R() * 1.5, TONE.qing * (.75 + row * .25), 0, 1.1, x);
    mass(L.wet, ellipsePts(x, y + 13, 8, 8, 10), TONE.qing * (.45 + row * .2), 1, x);
  }
  // clay of the ring: a few faint dry strokes
  for (let i = 0; i < 4; i++) { const y = base + 30 + i * 52; st(L, [[30 + i * 40, y], [W / 2, y + 4], [W - 40 - i * 30, y]], { w: 6, tone: TONE.qing, dry: .8, prof: 'even' }); }
}

function rim(L, cx, cy, rx, ry, far) {
  const a0 = far ? Math.PI + .3 : .3, a1 = far ? Math.PI * 2 - .3 : Math.PI - .3;
  const off = far ? 1 : -1, w = far ? 9 : 16;
  mass(L.wet, [...arcPts(cx, cy, rx, ry, a0, a1, 30).map(p => [p[0], p[1]]), ...arcPts(cx, cy + off * w * 1.6, rx, ry, a1, a0, 30).map(p => [p[0], p[1]])], TONE.dan * .55, 2, far ? 1 : 2);
  st(L, arcPts(cx, cy, rx, ry, a0, a1, 30), { w, tone: TONE.nong, dry: .32, prof: 'even' });
  st(L, arcPts(cx, cy + off * w * 1.5, rx, ry, a0, a1, 30), { w: w * .55, tone: TONE.zhong, dry: .5, prof: 'even' });
  const n = far ? 34 : 26;
  for (let i = 1; i < n; i++) { const a = lerp(a0, a1, i / n), x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry; st(L, [[x, y - w * .5], [x + 1, y + off * w * 1.9]], { w: far ? 2.5 : 4, tone: TONE.zhong, dry: .45, prof: 'tip' }); }
}

function swingArc(L) {
  const cx = W / 2, cy = 230, r = 170, a0 = Math.PI + .35, a1 = Math.PI * 2 - .35, A = u => lerp(a0, a1, u);
  st(L, arcPts(cx, cy, r, r, a0, a1, 24), { w: 12, tone: TONE.dan, dry: .5, prof: 'even' });
  st(L, arcPts(cx, cy, r, r, A(.37), A(.63), 10), { w: 18, tone: TONE.zhong, dry: .35, prof: 'even' });
  st(L, arcPts(cx, cy, r, r, A(.455), A(.545), 6), { w: 24, tone: TONE.jiao, dry: .15, prof: 'even', wet: .3 });
  for (const u of [0, 1]) { const a = A(u); st(L, [[cx + Math.cos(a) * (r - 16), cy + Math.sin(a) * (r - 16)], [cx + Math.cos(a) * (r + 16), cy + Math.sin(a) * (r + 16)]], { w: 5, tone: TONE.nong, dry: .3, prof: 'tip' }); }
}
const BX0 = 70, BX1 = 470, bx = u => BX0 + u * (BX1 - BX0);
function throwBar(L) {
  st(L, [[bx(-.1), 40], [bx(1), 40]], { w: 8, tone: TONE.dan, dry: .5, prof: 'even' });
  for (let i = 0; i < 5; i++) { const x = bx(1) + i * 7; st(L, [[x, 30], [x + 5, 50]], { w: 3, tone: TONE.jiao, dry: .4, prof: 'tip' }); }
  st(L, [[bx(-.01), 40], [bx(.13), 40]], { w: 12, tone: TONE.zhong, dry: .3, prof: 'even' });
  st(L, [[bx(.035), 40], [bx(.085), 40]], { w: 16, tone: TONE.jiao, dry: .15, prof: 'even', wet: .3 });
  st(L, [[bx(.6), 30], [bx(.6), 50]], { w: 3, tone: TONE.zhong, dry: .3, prof: 'tip' });
}
// meter zones — shared by the strike meters and their sprites
const TZ = { black: .05, grey: .16 }, SZ = { b0: .78, b1: .9, g0: .6, g1: 1 };
function barEnds(L, u0, u1) { for (const u of [u0, u1]) st(L, [[bx(u), 28], [bx(u) + 1, 52]], { w: 4, tone: TONE.nong, dry: .3, prof: 'tip' }); }
function thrustBar(L) { // centred black: tap as the needle crosses it
  st(L, [[bx(0), 40], [bx(1), 40]], { w: 8, tone: TONE.dan, dry: .5, prof: 'even' });
  st(L, [[bx(.5 - TZ.grey), 40], [bx(.5 + TZ.grey), 40]], { w: 12, tone: TONE.zhong, dry: .3, prof: 'even' });
  st(L, [[bx(.5 - TZ.black), 40], [bx(.5 + TZ.black), 40]], { w: 16, tone: TONE.jiao, dry: .15, prof: 'even', wet: .3 });
  barEnds(L, 0, 1);
}
function shoveBar(L) { // power fill: release in the black, past the end is overreach
  st(L, [[bx(0), 40], [bx(1), 40]], { w: 8, tone: TONE.dan, dry: .5, prof: 'even' });
  for (let i = 0; i < 5; i++) { const x = bx(1) + i * 7; st(L, [[x, 30], [x + 5, 50]], { w: 3, tone: TONE.jiao, dry: .4, prof: 'tip' }); }
  st(L, [[bx(SZ.g0), 40], [bx(SZ.g1), 40]], { w: 12, tone: TONE.zhong, dry: .3, prof: 'even' });
  st(L, [[bx(SZ.b0), 40], [bx(SZ.b1), 40]], { w: 16, tone: TONE.jiao, dry: .15, prof: 'even', wet: .3 });
  st(L, [[bx(0), 28], [bx(0) + 1, 52]], { w: 4, tone: TONE.nong, dry: .3, prof: 'tip' });
}
function gripBar(L) { // plain track: the black is painted live because it moves
  st(L, [[bx(0), 40], [bx(1), 40]], { w: 8, tone: TONE.dan, dry: .5, prof: 'even' });
  barEnds(L, 0, 1);
}

// vermilion seal, 白文: characters knocked out of an irregular red square, with paste speckles
function sealSprite(ch, size) {
  const k = S * DPR, c = mkCanvas(size * k, size * k), x = c.getContext('2d'); x.scale(k, k);
  const R = mulberry(ch.charCodeAt(0));
  x.fillStyle = `rgb(${VERMILION.join(',')})`; x.beginPath();
  const m = size * .06, pts = [[m, m], [size - m, m], [size - m, size - m], [m, size - m]];
  for (let i = 0; i < 4; i++) { const p = pts[i], q = pts[(i + 1) % 4]; for (let j = 0; j < 6; j++) { const u = j / 6; const xx = lerp(p[0], q[0], u) + (R() - .5) * size * .025, yy = lerp(p[1], q[1], u) + (R() - .5) * size * .025; i || j ? x.lineTo(xx, yy) : x.moveTo(xx, yy); } }
  x.closePath(); x.fill();
  x.globalCompositeOperation = 'destination-out';
  x.font = `${size * .74}px ${CAL}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(ch, size / 2, size * .53);
  x.lineWidth = size * .035; x.strokeRect(size * .13, size * .13, size * .74, size * .74);
  for (let i = 0; i < 40; i++) { x.globalAlpha = .3 + R() * .7; x.beginPath(); x.arc(R() * size, R() * size, R() * size * .014, 0, 7); x.fill(); }
  x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  return { c, w: size, h: size };
}

function bakeFig(pose, look, back) {
  const us = back ? PL_S : OPP_S;
  return bake(BOX * us, BOX * us, K, L => { for (const c of [L.wet, L.dry, L.col]) c.translate(BOXX, BOXY); rikishi(L, pose, look, back); }, us, true);
}
function figTasks(which) {
  const out = [];
  if (which === 'pl') { SPR.pl = {}; for (const [n, p] of Object.entries(PL_POSES)) out.push(() => SPR.pl[n] = bakeFig(p, PLAYER_LOOK, true)); }
  else { SPR.opp = {}; const look = OPPS[which].look; for (const [n, p] of Object.entries(OPP_POSES)) out.push(() => SPR.opp[n] = bakeFig(p, look, false)); }
  return out;
}
function runQueue(tasks, done) {
  G.loadTotal = tasks.length; G.loadDone = 0; G.loading = true;
  const step = () => { const t0 = performance.now(); while (tasks.length && performance.now() - t0 < 28) { tasks.shift()(); G.loadDone++; } if (tasks.length) setTimeout(step, 0); else { G.loading = false; done && done(); } };
  setTimeout(step, 30);
}

// ───────────────────────────────── input
const inp = { down: false, swiped: false, t0: 0, x0: 0, y0: 0, key: false };
function toL(e) { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; }
function holding() { return inp.down && !inp.swiped; }
cv.addEventListener('pointerdown', e => { e.preventDefault(); auInit(); try { cv.setPointerCapture(e.pointerId); } catch (_) { } const p = toL(e); Object.assign(inp, { down: true, swiped: false, t0: G.now, x0: p.x, y0: p.y }); onDown(p); });
cv.addEventListener('pointermove', e => {
  if (!inp.down || inp.swiped) return; const p = toL(e), dx = p.x - inp.x0, dy = p.y - inp.y0;
  if (Math.hypot(dx, dy) > 30) { inp.swiped = true; onSwipe(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'D' : 'U')); }
});
const up = e => { if (!inp.down) return; inp.down = false; const p = e ? toL(e) : { x: W / 2, y: H / 2 }; if (!inp.swiped && G.now - inp.t0 < .25) onTap(p); onUp(p); };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', () => { inp.down = false; onUp({}); });
cv.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('keydown', e => {
  if (e.repeat) return; auInit();
  const m = { ArrowLeft: 'L', ArrowRight: 'R', ArrowUp: 'U', ArrowDown: 'D', a: 'L', d: 'R', w: 'U', s: 'D' }[e.key];
  if (m) { e.preventDefault(); onSwipe(m); return; }
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); Object.assign(inp, { down: true, swiped: false, t0: G.now, key: true }); onDown({ x: W / 2, y: H / 2, key: true }); }
  if (e.key === 't' || e.key === 'T') onDown({ x: LAY.seal.x, y: LAY.seal.y });
});
window.addEventListener('keyup', e => { if ((e.key === ' ' || e.key === 'Enter') && inp.down) { e.preventDefault(); up(null); } });

function inSeal(p) { return p && Math.hypot(p.x - LAY.seal.x, p.y - LAY.seal.y) < LAY.seal.r + 8; }

function onDown(p) {
  const sc = G.scene;
  if (G.trans) return;
  if (sc === 'tachiai' && TA.phase === 'wait' && TA.t > .6) { TA.phase = 'swing'; TA.st = G.now; SFX.thud(); }
  else if (sc === 'bout') {
    if (P.stUntil > G.now && P.st === 'stagger') return;
    if (cueing()) return; // the needle has not gone yet
    if (O.st === 'grabbing') { gripTap(); return; }
    if (G.spirit >= 100 && inSeal(p)) { if (O.st === 'open') startThrow(); else return; }
    // open: read the needle now; a quick release thrusts, holding on turns into a shove
    if (O.st === 'open' && O.str && O.sh == null) { O.str.pending = true; O.str.pressU = O.str.u; }
  } else if (sc === 'throw' && !cueing()) throwTap();
}
function onUp() {
  if (G.scene === 'tachiai' && TA.phase === 'swing') tachiaiRelease();
  if (G.scene === 'bout' && O.st === 'open') {
    if (O.sh != null) fireShove();
    else if (O.str && O.str.pending) { O.str.pending = false; thrust(gradeThrust(O.str.pressU)); }
  }
}
function onTap(p) {
  const sc = G.scene;
  if (G.trans) return;
  if (sc === 'title') { SFX.clack(); go(() => { G.scene = 'howto'; G.st = G.now; }); }
  else if (sc === 'howto' && G.now - G.st > .4) { pluck(4); go(() => startIntro()); }
  else if (sc === 'intro' && G.now - G.st > .5) toTachiai();
  else if (sc === 'result' && G.now - RS.t0 > 1.4) nextAfterResult();
  else if (sc === 'final' && G.now - G.st > 1.5) go(() => { G.scene = 'title'; G.total = { perfect: 0, hits: 0, wins: 0 }; G.oi = 0; runQueue(figTasks(0)); });
  else if (sc === 'bout' && O.st !== 'open' && O.st !== 'grabbing' && !inSeal(p)) thrust(false);
}
function onSwipe(d) {
  if (G.scene !== 'bout' || G.trans) return;
  if (P.st === 'stagger' && P.stUntil > G.now) return;
  if (O.st === 'grabbing' || cueing()) return;
  if (O.str) O.str.pending = false;
  if (O.st === 'open' && d === 'U') return; // the shove is a hold-and-release meter now
  if (d === 'L' || d === 'R') { P.dodge = { dir: d, t: G.now }; setP('dodge', .42); SFX.whoosh(); }
  else if (d === 'D') { P.duck = { t: G.now }; setP('duck', .45); SFX.whoosh(); }
  else if (d === 'U') { setP('shove', .25); O.guardT = G.now; SFX.thud(); }
}

// ───────────────────────────────── scenes
function go(fn) { G.trans = { t0: G.now, dur: .55, fn, done: false }; }
function startIntro() {
  G.scene = 'intro'; G.st = G.now; G.pos = 0; G.spirit = Math.min(G.spirit, 0); G.fx = []; G.pops = []; G.hint = null; G.cue = null;
  G.bout = { perfect: 0, hits: 0, atkCount: 0 };
  O = { st: 'idle', t: 0, dur: 1, hitT: -9, shoveT: -9, guardT: -9, chain: 0 }; P = { st: 'idle', stUntil: 0, thrustT: -9, side: 1, dodge: null, duck: null };
  pluck(0, .5); pluck(4, .4, .25); pluck(7, .35, .5);
}
function toTachiai() { G.scene = 'tachiai'; TA = { phase: 'wait', t: 0, st: 0, u: 0 }; G.hint = null; SFX.clack(); }
function tachiaiRelease() {
  const d = Math.abs(TA.u - .5), q = d < .045 ? 'perfect' : d < .13 ? 'good' : 'miss';
  TA.phase = 'clash'; TA.t = 0; TA.q = q; G.seen.add('tachiai');
  SFX.drum(1.2); SFX.slap(); buzz(40); G.shake = q === 'miss' ? 10 : 14;
  addFx({ type: 'slash', x: W / 2, y: LAY.oppFoot - 230, rot: -.12, sc: 1, dur: .9 });
  if (q === 'perfect') { G.pos = .12; G.spirit = Math.min(100, G.spirit + 30); pop('perfect', 'opp', true); pluck(7); pluck(9, .4, .12); G.bout.perfect++; }
  else if (q === 'good') { G.pos = .05; G.spirit = Math.min(100, G.spirit + 10); pop('clean'); }
  else { G.pos = -.12; pop(TA.u < .5 ? 'early' : 'late', 'pl'); }
}
function startBout() {
  G.scene = 'bout';
  if (TA.q === 'perfect') toOpen(); else if (TA.q === 'miss') { P.st = 'stagger'; P.stUntil = G.now + .5; toIdle(.6); } else toIdle(.9);
}

function setP(st, dur) { P.st = st; P.stUntil = G.now + dur; }
function toIdle(d) { O.st = 'idle'; O.t = 0; O.dur = d ?? rnd(...OPPd().idle); O.atk = null; }
function toOpen() {
  O.st = 'open'; O.t = 0; O.dur = OPPd().open; O.chain = 0; O.sh = null;
  O.str = { left: 3, u: 0, dir: 1, spd: OPPd().thrustSpd, pending: false, pressU: 0, flash: null };
  cue('open');
  if (G.spirit >= 100) teach('seal', 'tap the red seal — throw him'); else teach('open', 'tap in the black · hold for a shove');
}
function toRecover(d = .5) { O.st = 'recover'; O.t = 0; O.dur = d; O.sh = null; if (O.str) O.str.pending = false; }
const pingPong = (m, dt) => { m.u += m.dir * m.spd * dt; if (m.u > 1) { m.u = 2 - m.u; m.dir = -1; } else if (m.u < 0) { m.u = -m.u; m.dir = 1; } };
function gradeThrust(u) { const d = Math.abs(u - .5); return d < TZ.black ? 'perfect' : d < TZ.grey ? 'good' : 'glance'; }
// meter cue: a short beat before a meter runs. The bar paints on, the needle waits and quivers,
// the world slows and the view leans in on him; then the needle goes. Counted in real time.
const CUE_T = .8;
function cue(kind) { G.cue = { kind, t0: G.real || 0 }; }
function cueP() { return G.cue ? Math.min(1, ((G.real || 0) - G.cue.t0) / CUE_T) : 1; }
function cueEnv() { const p = cueP(); return G.cue ? (p < .25 ? Math.sin(p / .25 * Math.PI / 2) : p > .82 ? 1 - (p - .82) / .18 : 1) : 0; } // ease in, hold, ease out
function cueing(kind) { return !!G.cue && (!kind || G.cue.kind === kind); }
function teach(key, text) { if (G.seen.has(key)) return; G.seen.add(key); G.hint = { t: G.now, text }; } // each instruction shows once

function startAttack(fast) {
  const op = OPPd(), a = pick(op.attacks);
  O.atk = a.startsWith('slap') ? 'slap' : a; O.side = a === 'slapR' ? 'R' : 'L';
  O.feint = O.atk === 'slap' && Math.random() < op.feint; O.swapped = false;
  const td = op.tell * (fast ? .72 : 1) * (O.atk === 'charge' ? 1.25 : O.atk === 'grab' ? 1.1 : 1);
  O.st = 'tell'; O.t = 0; O.dur = td; O.impactAt = G.now + td; O.braced = false; O.whiff = false;
  if (O.atk === 'slap') pluck(O.side === 'L' ? 2 : 3, .35); else if (O.atk === 'charge') SFX.roll(td * .9); else pluck(0, .45);
  teach(O.atk, O.atk === 'slap' ? 'his hand rises — swipe away from it' : O.atk === 'charge' ? 'he crouches — hold, and keep holding' : 'arms spread — swipe ↓ to drop your hips');
  G.bout.atkCount++;
}
function resolveImpact() {
  const op = OPPd(); O.st = 'active'; O.t = 0;
  if (O.atk === 'slap') {
    const safe = O.side === 'L' ? 'R' : 'L', d = P.dodge, dt = d ? G.now - d.t : 9;
    O.dur = .26;
    if (d && d.dir === safe && dt < .5) { O.whiff = true; O.q = dt < .22 ? 'perfect' : 'good'; SFX.whoosh(); }
    else { playerHit(op.dmg, 'slap'); pop('struck', 'pl'); }
  } else if (O.atk === 'charge') {
    if (holding()) { O.braced = true; O.q = G.now - inp.t0 < .5 ? 'perfect' : 'good'; O.dur = .8; SFX.drum(1); G.shake = 6; buzz(25); }
    else { O.dur = .45; playerHit(op.dmg * 1.25, 'charge'); pop('bowled', 'pl'); }
  } else if (O.atk === 'grab') {
    const d = P.duck, dt = d ? G.now - d.t : 9;
    if (d && dt < .5) { O.whiff = true; O.dur = .3; O.q = dt < .24 ? 'perfect' : 'good'; SFX.whoosh(); }
    else {
      const g = op.grip;
      O.st = 'grabbing'; O.t = 0; O.grip = { u: 0, dir: 1, spd: g.spd, zone: g.zone, c: rnd(.25, .75), hits: 0, lastT: -9, flash: null }; cue('grip');
      P.st = 'locked'; P.stUntil = G.now + GRIP_T + .5; SFX.thud(); teach('grip', 'he has your belt — tap in the black'); pop('caught', 'pl');
    }
  }
}
function defended(q) {
  const op = OPPd();
  G.spirit = Math.min(100, G.spirit + (q === 'perfect' ? 15 : 8));
  if (q === 'perfect') { G.bout.perfect++; G.combo = (G.combo || 0) + 1; pluck(Math.min(10, 4 + G.combo)); pluck(Math.min(10, 6 + G.combo), .3, .1); }
  else { G.combo = 0; pluck(3, .4); }
  pop(q === 'perfect' ? 'perfect' : { slap: 'slipped', charge: 'held', grab: 'under' }[O.atk], 'pl', q === 'perfect');
  if (O.chain < 2 && Math.random() < op.combo) { O.chain++; startAttack(true); }
  else toOpen();
}
function breakGrip() { pop('free', 'pl'); G.spirit = Math.min(100, G.spirit + 6); P.st = 'idle'; P.stUntil = 0; toOpen(); G.hint = null; O.dur = OPPd().open * .7; }
// grip break: a needle sweeps; tap while it is inside the moving black to loosen his hold
const GRIP_T = 3.2;
function gripTap() {
  const g = O.grip; if (!g || G.now - g.lastT < .15) return; g.lastT = G.now;
  P.thrustT = G.now; P.side = -P.side;
  if (Math.abs(g.u - g.c) < g.zone / 2) {
    g.hits++; g.flash = { ok: true, t: G.now }; SFX.slap(); pluck(Math.min(10, 4 + g.hits), .4);
    splat(LAY.oppX + rnd(-60, 60), LAY.oppFoot - 260, 6, .7);
    if (g.hits >= OPPd().grip.hits) { breakGrip(); return; }
    let c; do c = rnd(.12, .88); while (Math.abs(c - g.c) < .25); g.c = c; g.zone *= .8; g.spd *= 1.15;
  } else {
    g.flash = { ok: false, t: G.now }; G.pos -= .04; G.shake = 8; buzz(30); SFX.thud(); pop('tighter', 'pl'); checkEnd();
  }
}
function playerHit(d, by) {
  G.pos -= d; G.spirit = Math.max(0, G.spirit - 8); G.combo = 0;
  P.st = 'stagger'; P.stUntil = G.now + .55; G.shake = 12; buzz(60); G.bout.hits++; G.lastBy = by;
  SFX.slap(); SFX.drum(.7);
  splat(LAY.plX + rnd(-50, 50), LAY.plFoot - 200, 10, 1);
  addFx({ type: 'streak', x: LAY.plX, y: LAY.plFoot - 190, rot: rnd(-.5, .5), sc: .7, dur: .45, i: Math.floor(Math.random() * 3) });
  O.chain = 0; checkEnd();
}
// thrust: g is the needle grade ('perfect' | 'good' | 'glance'); falsy = a tap into his guard
function thrust(g) {
  if (G.now - P.thrustT < .1) return;
  P.thrustT = G.now; P.side = -P.side; setP('thrust', .14);
  if (!g) { O.guardT = G.now; SFX.thud(); return; }
  const op = OPPd(), ts = O.str;
  ts.left--; ts.spd *= 1.15; ts.flash = { g, t: G.now };
  if (g === 'glance') { G.pos += .015; O.guardT = G.now; SFX.thud(); pop('glance'); }
  else {
    const perfect = g === 'perfect';
    G.pos += (perfect ? .11 : .06) / op.weight; G.spirit = Math.min(100, G.spirit + (perfect ? 7 : 4)); O.hitT = G.now; O.hitSide = P.side; G.lastMove = 'thrust';
    SFX.slap(); G.shake = perfect ? 9 : 5; buzz(perfect ? 30 : 15); splat(LAY.oppX + P.side * rnd(10, 70), LAY.oppFoot - rnd(230, 330), perfect ? 9 : 5, perfect ? 1 : .8);
    addFx({ type: 'streak', x: LAY.oppX + P.side * 40, y: LAY.oppFoot - 280, rot: rnd(-.9, -.3) * P.side, sc: perfect ? .7 : .45, dur: .35, i: Math.floor(Math.random() * 3) });
    if (perfect) { G.bout.perfect++; pop('perfect', 'opp', true); pluck(Math.min(10, 7 - ts.left)); } else pop('hit');
    if (G.spirit >= 100) teach('seal', 'spirit full — tap the red seal');
  }
  checkEnd();
  if (G.scene === 'bout' && O.st === 'open' && ts.left <= 0) toRecover(.4);
}
// shove: hold to fill the gauge, release in the black; past the end you overreach
function fireShove() {
  const v = O.sh, op = OPPd(); O.sh = null;
  if (v > 1.09) {
    G.pos -= .05; G.lastBy = 'slip'; P.st = 'stagger'; P.stUntil = G.now + .6; G.shake = 8; SFX.thud(); pop('overreach', 'pl');
    toRecover(.6); checkEnd(); return;
  }
  const q = v >= SZ.b0 && v <= SZ.b1 ? 'perfect' : v >= SZ.g0 && v <= SZ.g1 ? 'good' : 'weak';
  G.pos += { perfect: .14, good: .1, weak: .04 }[q] / op.weight; G.spirit = Math.min(100, G.spirit + { perfect: 10, good: 6, weak: 2 }[q]);
  O.shoveT = G.now; G.lastMove = 'shove';
  if (q === 'perfect') { G.bout.perfect++; pop('perfect', 'opp', true); pluck(8); pluck(10, .3, .1); } else pop(q === 'good' ? 'shoved' : 'weak');
  setP('shove', .35); SFX.drum(q === 'weak' ? .7 : 1.1); SFX.whoosh(); G.shake = q === 'perfect' ? 14 : q === 'good' ? 10 : 4; buzz(30);
  addFx({ type: 'streak', x: W / 2, y: LAY.oppFoot - 300, rot: -Math.PI / 2 + rnd(-.2, .2), sc: q === 'perfect' ? 1 : .8, dur: .5, i: 1 });
  splat(LAY.oppX, LAY.oppFoot - 280, q === 'perfect' ? 12 : 9, 1);
  toRecover(.65); checkEnd();
}
function checkEnd() {
  if (G.scene !== 'bout' && G.scene !== 'throw') return;
  if (G.pos >= 1) endBout(true); else if (G.pos <= -1) endBout(false);
}
const KIMARITE = { thrust: ['Tsukidashi', 'thrust out'], shove: ['Oshidashi', 'pushed out'], throw: ['Uwatenage', 'overarm throw'], tachiai: ['Yorikiri', 'forced out'], slap: ['Tsukidashi', 'thrust out'], charge: ['Oshidashi', 'pushed out'], grab: ['Yorikiri', 'forced out'], slip: ['Utchari', 'thrown at the edge'] };
function endBout(win) {
  G.pos = Math.max(-1, Math.min(1, G.pos));
  G.scene = 'result'; RS = { win, t0: G.now, km: KIMARITE[win ? G.lastMove || 'tachiai' : G.lastBy || 'charge'], stamped: false };
  G.hint = null; G.pops = []; G.cue = null;
  if (win) { G.total.wins++; G.total.perfect += G.bout.perfect; } G.total.hits += G.bout.hits;
  SFX.drum(1.3); if (win) { SFX.gong(); } else { SFX.drum(.8, .3); }
}
function nextAfterResult() {
  if (RS.win) {
    if (G.oi >= OPPS.length - 1) { go(() => { G.scene = 'final'; G.st = G.now; SFX.gong(); }); return; }
    G.oi++; G.spirit = 0;
    go(() => { G.scene = 'loading'; runQueue(figTasks(G.oi), () => go(startIntro)); });
  } else { G.spirit = 0; go(startIntro); }
}

// throw: two-tap swing meter (power, then accuracy)
function startThrow() {
  G.scene = 'throw'; TH = { phase: 'power', u: -.1, power: null, t: 0 }; cue('throw'); teach('throw', 'tap for power · tap again in the black');
  SFX.seal(); pluck(5); buzz(20);
}
function throwTap() {
  if (TH.phase === 'power') { TH.power = TH.u; TH.phase = 'acc'; SFX.thud(); if (TH.u > 1) finishThrow(0, 'overreached'); }
  else if (TH.phase === 'acc') { const d = Math.abs(TH.u - .06); finishThrow(d < .025 ? 1 : d < .07 ? .7 : .2, d < .025 ? 'perfect' : d < .07 ? 'clean' : 'off balance'); }
}
function finishThrow(acc, word) {
  TH.phase = 'done'; TH.t = 0;
  const q = Math.max(0, Math.min(1, TH.power ?? 0)) * acc; TH.q = q; G.spirit = 0; G.hint = null;
  if (q >= .5) {
    G.pos += .3 + q * .85; G.lastMove = 'throw'; O.shoveT = G.now; if (acc === 1) G.bout.perfect++;
    pop(word === 'perfect' ? 'uwatenage' : 'thrown', 'opp', true); SFX.drum(1.4); SFX.whoosh(); G.shake = 16; buzz(80);
    addFx({ type: 'slash', x: W / 2, y: LAY.oppFoot - 300, rot: .5, sc: 1.1, dur: 1 });
  } else { G.pos -= .1; G.lastBy = 'slip'; pop(word === 'overreached' ? 'overreach' : 'slipped', 'pl'); SFX.thud(); P.st = 'stagger'; P.stUntil = G.now + .6; }
}

// ───────────────────────────────── effects
function addFx(f) { f.t0 = G.now; G.fx.push(f); }
function splat(x, y, n, sz) { const b = []; for (let i = 0; i < n; i++) { const a = Math.random() * 7, r = Math.random() * 46 * sz; b.push([x + Math.cos(a) * r, y + Math.sin(a) * r * .7, (1.5 + Math.random() * 5) * sz, Math.random() * 3, Math.random()]); } addFx({ type: 'splat', b, dur: 1.4 }); }
function pop(text, at = 'opp', big = false) { G.pops = [{ text, at, big, t0: G.now }]; } // one word at a time, on whoever it happened to

// ───────────────────────────────── update
function update(dt) {
  G.real = (G.real || 0) + dt;
  if (G.cue && cueP() >= 1) { G.cue = null; pluck(6, .35); buzz(12); }
  if (G.cue) dt *= 1 - .7 * cueEnv(); // slow-motion, easing in and out
  G.now += dt;
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 40);
  if (G.trans && !G.trans.done && G.now - G.trans.t0 > G.trans.dur / 2) { G.trans.done = true; G.trans.fn(); }
  if (G.trans && G.now - G.trans.t0 > G.trans.dur) G.trans = null;
  G.fx = G.fx.filter(f => G.now - f.t0 < f.dur);
  G.pops = G.pops.filter(p => G.now - p.t0 < 1.1);
  const sc = G.scene;
  if (sc === 'intro' && G.now - G.st > 3.2 && !G.trans) toTachiai();
  if (sc === 'tachiai') {
    TA.t += dt;
    if (TA.phase === 'swing') { const per = OPPd().swing, x = ((G.now - TA.st) / per) % 2; TA.u = x < 1 ? x : 2 - x; }
    if (TA.phase === 'clash' && TA.t > .75) startBout();
  }
  if (sc === 'bout') updBout(dt);
  if (sc === 'throw' && !cueing('throw')) {
    TH.t += dt;
    if (TH.phase === 'power') { TH.u += dt * 1.25; if (TH.u > 1.09) { TH.power = TH.u; finishThrow(0, 'overreached'); } }
    else if (TH.phase === 'acc') { TH.u -= dt * 1.5; if (TH.u < -.1) finishThrow(.2, 'off balance'); }
    else if (TH.phase === 'done' && TH.t > .7) { G.scene = 'bout'; if (G.pos >= 1 || G.pos <= -1) checkEnd(); else toRecover(.7); }
  }
  // danger heartbeat
  if ((sc === 'bout' || sc === 'throw') && G.pos < -.55) { G.hb = (G.hb || 0) + dt; if (G.hb > .9) { G.hb = 0; SFX.drum(.35); } }
}
function updBout(dt) {
  O.t += dt;
  switch (O.st) {
    case 'idle': if (O.t >= O.dur) startAttack(); break;
    case 'tell':
      if (O.feint && !O.swapped && O.t > O.dur * .55) { O.swapped = true; O.side = O.side === 'L' ? 'R' : 'L'; SFX.whoosh(); teach('feint', 'a feint — the other hand!'); }
      if (G.now >= O.impactAt) resolveImpact();
      break;
    case 'active':
      if (O.atk === 'charge' && O.braced && !holding()) { O.braced = false; playerHit(OPPd().dmg * .6, 'charge'); pop('too soon', 'pl'); O.dur = O.t + .3; break; }
      if (O.atk === 'charge' && O.braced) P.st = 'brace', P.stUntil = G.now + .1;
      if (O.t >= O.dur) { if (O.whiff || O.braced) defended(O.q); else toIdle(); }
      break;
    case 'grabbing':
      if (cueing('grip')) { O.t -= dt; break; } // he holds still while the meter appears
      G.pos -= dt * .05;
      if (O.grip) pingPong(O.grip, dt);
      if (O.t > GRIP_T) { P.st = 'stagger'; P.stUntil = G.now + .5; playerHit(OPPd().dmg * 1.1, 'grab'); pop('forced', 'pl'); if (G.scene === 'bout') toIdle(); G.hint = null; }
      else if (G.pos <= -1) checkEnd();
      break;
    case 'open': {
      if (cueing('open')) { O.t -= dt; break; } // the window does not start until the needle goes
      const ts = O.str;
      if (ts && ts.pending && holding() && G.now - inp.t0 > .2) { ts.pending = false; O.sh = 0; } // held: switch to the shove gauge
      if (O.sh != null) { O.t -= dt; O.sh += dt * 1.3; if (O.sh > 1.09) fireShove(); break; } // window waits while you gather
      if (ts) pingPong(ts, dt);
      if (O.t >= O.dur && !(ts && ts.pending)) toRecover(.4);
      break;
    }
    case 'recover': if (O.t >= O.dur) toIdle(); break;
  }
}

// ───────────────────────────────── render
function txt(s, x, y, size, o = {}) {
  ctx.save(); ctx.globalAlpha = o.a ?? 1;
  ctx.font = `${o.italic === false ? '' : 'italic '}${o.weight || 500} ${size}px ${o.font || SERIF}`;
  ctx.textAlign = o.align || 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = o.color || `rgb(${INK})`;
  ctx.fillText(s, x, y);
  if (o.mark) { const w = ctx.measureText(s).width, mx = (o.align === 'left' ? x : o.align === 'right' ? x - w : x - w / 2) - size * .45; ctx.fillStyle = `rgb(${VERMILION.join(',')})`; ctx.fillRect(mx - size * .12, y - size * .12, size * .24, size * .24); }
  ctx.restore();
}
function vtxt(s, x, y, size, a = 1) { ctx.save(); ctx.globalAlpha = a; ctx.font = `${size}px ${CAL}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = `rgb(${INK})`; [...s].forEach((c, i) => ctx.fillText(c, x, y + i * size * 1.02)); ctx.restore(); }
function spr(s, x, y, a = 1) { if (!s) return; ctx.globalAlpha = a; ctx.drawImage(s.c, x, y, s.w, s.h); ctx.globalAlpha = 1; }
function fig(s, x, y, sc = 1, rot = 0, mir = false, a = 1, sy = 1) {
  if (!s) return; ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sc * (mir ? -1 : 1), sc * sy); ctx.globalAlpha = a;
  const us = s.w / BOX; ctx.drawImage(s.c, -BOXX * us, -BOXY * us, s.w, s.h); ctx.restore();
}
function paperWash(x, y, rx, ry, a) { ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx); const g = ctx.createRadialGradient(0, 0, rx * .2, 0, 0, rx); g.addColorStop(0, `rgba(243,237,223,${a})`); g.addColorStop(.7, `rgba(243,237,223,${a * .8})`); g.addColorStop(1, 'rgba(243,237,223,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, 7); ctx.fill(); ctx.restore(); }

const q12 = t => Math.floor(t * 12) / 12; // figures step on twos

function oppPose() {
  const sc = G.scene, n = G.now;
  if (sc === 'tachiai') return TA.phase === 'clash' ? (TA.q === 'perfect' ? ['hit', false] : ['charge', false]) : ['squat', false];
  if (sc === 'throw') return TH.phase === 'done' && TH.q >= .5 ? ['hit', false] : ['locked', false];
  if (sc === 'result') return RS.win ? ['hit', false] : ['win', false];
  if (sc !== 'bout') return ['idle', false];
  const mir = O.side === 'R';
  switch (O.st) {
    case 'tell': return O.atk === 'slap' ? ['tell', mir] : O.atk === 'charge' ? ['tellCharge', false] : ['tellGrab', false];
    case 'active': return O.atk === 'slap' ? ['slap', mir] : O.atk === 'charge' ? ['charge', false] : ['grab', false];
    case 'grabbing': return ['locked', false];
    case 'open': return n - O.hitT < .16 ? ['hit', O.hitSide < 0] : ['open', false];
    case 'recover': return n - O.shoveT < .5 ? ['hit', false] : ['guard', false];
    default: return n - O.guardT < .3 ? ['guard', false] : n - O.hitT < .16 ? ['hit', false] : ['idle', false];
  }
}
function plPose() {
  const sc = G.scene, n = G.now;
  if (sc === 'tachiai') return TA.phase === 'clash' ? (TA.q === 'miss' ? ['stagger', false] : ['shove', false]) : ['squat', false];
  if (sc === 'throw') return ['locked', false];
  if (sc === 'result') return RS.win ? ['idle', false] : ['stagger', false];
  if (sc !== 'bout') return ['idle', false];
  if (P.st === 'locked' && O.st === 'grabbing') return [n - P.thrustT < .1 ? 'shove' : 'locked', false];
  if (P.stUntil > n) {
    if (P.st === 'dodge') return ['dodge', P.dodge && P.dodge.dir === 'R'];
    if (P.st === 'thrust') return ['thrust', P.side < 0];
    if (['duck', 'shove', 'stagger', 'brace'].includes(P.st)) return [P.st, false];
  }
  if (holding() && n - inp.t0 > .12) return ['brace', false];
  return ['idle', false];
}

function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (BG) ctx.drawImage(BG, 0, 0); else { ctx.fillStyle = '#f2ecde'; ctx.fillRect(0, 0, cv.width, cv.height); }
  const k = S * DPR; ctx.setTransform(k, 0, 0, k, 0, 0);
  const sc = G.scene, n = G.now, tq = q12(n);
  if (sc === 'loading' || !SPR.pl || !SPR.opp || G.loading) { drawLoading(); drawTrans(); return; }
  const sh = G.shake, sx = sh ? (Math.sin(tq * 91) * sh * .6) : 0, sy = sh ? Math.cos(tq * 77) * sh * .4 : 0;
  ctx.save(); ctx.translate(sx, sy);
  const zc = cueEnv();
  if (zc) { const z = 1 + .07 * zc, fx = LAY.oppX, fy = LAY.oppFoot - 330; ctx.translate(fx, fy); ctx.scale(z, z); ctx.translate(-fx, -fy); }

  const inRing = sc === 'intro' || sc === 'tachiai' || sc === 'bout' || sc === 'throw' || sc === 'result';
  const shift = G.pos * 95;
  if (inRing || sc === 'title' || sc === 'howto') spr(ST.farRim, -120, LAY.oppFoot - 125 + (inRing ? shift : 0) - 46);

  // ── opponent
  const [op, om] = oppPose(); let ox = 0, oy = 0, os = 1, orot = 0, oa = 1, osy = 1 + .008 * Math.sin(tq * 2.2);
  if (sc === 'title' || sc === 'howto') { oa = .3; }
  if (sc === 'bout') {
    const p = O.dur ? Math.min(1, O.t / O.dur) : 0;
    if (O.st === 'idle') ox = 4 * Math.sin(tq * 1.3);
    if (O.st === 'tell' && O.atk === 'slap') ox = (O.side === 'L' ? -1 : 1) * 10 * p;
    if (O.st === 'tell' && O.atk === 'charge') { ox = Math.sin(tq * 97) * (2 + 6 * p); oy = 10 * p; }
    if (O.st === 'tell' && O.atk === 'grab') os = 1 + .03 * p;
    if (O.st === 'active' && O.atk === 'slap') { ox = (O.side === 'L' ? 1 : -1) * 22; oy = 10; os = 1.05; }
    if (O.st === 'active' && O.atk === 'charge') { os = 1.13; oy = 44; ox = Math.sin(tq * 61) * 3; }
    if (O.st === 'active' && O.atk === 'grab') { os = 1.08; oy = 28; }
    if (O.st === 'grabbing') { os = 1.1; oy = 34; ox = Math.sin(tq * 40) * 4; }
    if (O.st === 'open') orot = .035 * Math.sin(tq * 5);
  }
  const hd = Math.max(0, 1 - (n - O.hitT) / .18), sd = Math.max(0, 1 - (n - O.shoveT) / .6);
  oy -= 14 * hd + 50 * sd; os -= .03 * hd + .06 * sd;
  if (sc === 'result' && RS.win) { const p = Math.min(1, (n - RS.t0) / 1.2); oy -= 110 * p; os *= 1 - .22 * p; orot = .45 * p * p; oa = 1 - p * .85; }
  if (sc === 'throw' && TH.phase === 'done' && TH.q >= .5) { const p = Math.min(1, TH.t / .5); orot = -.3 * Math.sin(p * Math.PI); }
  spr(ST.shadow, LAY.oppX - 160, LAY.oppFoot - 30 + oy * .2, oa * .9);
  fig(SPR.opp[op], LAY.oppX + ox, LAY.oppFoot + oy, os, orot, om, oa, osy);

  // tell countdown: three ink dots vanish one by one — act as the last one goes
  if (sc === 'bout' && O.st === 'tell') {
    const left = Math.ceil(3 * (1 - O.t / O.dur));
    let dx = LAY.oppX, dy = LAY.oppFoot - 590;
    if (O.atk === 'slap') { dx = LAY.oppX + (O.side === 'L' ? -1 : 1) * 168; dy = LAY.oppFoot - 560; }
    paperWash(dx, dy, 52, 24, .7);
    for (let i = 0; i < 3; i++) blot(ctx, dx + (i - 1) * 22, dy, i < left ? 7 : 2.5, i < left ? .92 : .25, 0, 1, i + 3);
  }

  // ── player
  const [pp, pm] = plPose(); let px = 0, py = 0, prot = 0, pa = 1;
  if (P.dodge && sc === 'bout') { const t = (n - P.dodge.t) / .45; if (t < 1) px = (P.dodge.dir === 'R' ? 1 : -1) * 100 * Math.sin(Math.min(1, t * 1.6) * Math.PI / 2) * (t < .6 ? 1 : 1 - (t - .6) / .4); }
  if (pp === 'stagger') { py = 8; px += Math.sin(tq * 53) * 5; }
  if (pp === 'thrust') py = -6;
  if (sc === 'result' && !RS.win) { const p = Math.min(1, (n - RS.t0) / 1.2); py += 160 * p; prot = -.35 * p; pa = 1 - .8 * p; }
  spr(ST.shadow, LAY.plX + px * .8 - 80, LAY.plFoot - 15, .7 * pa);
  fig(SPR.pl[pp], LAY.plX + px, LAY.plFoot + py, 1, prot, pm, pa, 1 + .01 * Math.sin(tq * 2.6));

  if (inRing) spr(ST.nearRim, -160, LAY.plFoot + 100 + shift - 130);

  // ── effects
  for (const f of G.fx) {
    const age = n - f.t0, p = age / f.dur;
    if (f.type === 'splat') { for (const b of f.b) blot(ctx, b[0], b[1] + age * 6 * b[4], b[2], .85 * (1 - p * p), b[3], .8, b[4] * 10); }
    else {
      const s = f.type === 'slash' ? ST.slash : ST.streaks[f.i || 0], reveal = Math.min(1, age / .07);
      ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot); ctx.scale(f.sc, f.sc); ctx.globalAlpha = (1 - p) * (1 - p);
      ctx.drawImage(s.c, 0, 0, s.c.width * reveal, s.c.height, -s.w / 2, -s.h / 2, s.w * reveal, s.h); ctx.restore();
    }
  }
  ctx.restore();

  // ── meters
  if (sc === 'tachiai') drawTachiai();
  if (sc === 'throw') drawThrow();
  if (sc === 'bout') drawStrike();
  if (inRing && sc !== 'intro') drawHUD();
  if (sc === 'intro') drawIntro();
  if (sc === 'result') drawResult();
  if (sc === 'title') drawTitle();
  if (sc === 'howto') drawHowto();
  if (sc === 'final') drawFinal();
  drawTrans();
}

function drawHUD() {
  const n = G.now, op = OPPd();
  // top strip: ring position (you left, him right, his kanji at his end) and spirit as three pips
  spr(ST.meter, 0, LAY.my - 22);
  const mx = lerp(LAY.mx0, LAY.mx1, (G.pos + 1) / 2);
  blot(ctx, mx, LAY.my, 11, .95, 0, 1, 1); blot(ctx, mx, LAY.my, 17, .18, 0, 1, 2);
  txt(op.kanji, LAY.mx1 + 38, LAY.my + 1, 20, { font: CAL, italic: false, a: .6 });
  for (let i = 0; i < 3; i++) { const f = Math.max(0, Math.min(1, G.spirit / (100 / 3) - i)); blot(ctx, W / 2 + (i - 1) * 22, LAY.my + 30, 2.5 + 4.5 * f, .25 + .67 * f, 0, 1, i + 30); }
  // seal: appears when spirit is full, pulses when he is open
  if (G.spirit >= 100 && G.scene === 'bout') {
    const ready = O.st === 'open', pulse = ready ? 1 + .06 * Math.sin(n * 10) : 1, s = ST.seals['投'], z = 88 * pulse;
    ctx.globalAlpha = ready ? 1 : .45; ctx.drawImage(s.c, LAY.seal.x - z / 2, LAY.seal.y - z / 2, z, z); ctx.globalAlpha = 1;
  }
  // first-time instruction
  if (G.hint && n - G.hint.t < 2.4) { const a = Math.min(1, (n - G.hint.t) * 6) * Math.min(1, (2.4 - (n - G.hint.t)) * 3); paperWash(W / 2, LAY.hintY, 230, 18, .75 * a); txt(G.hint.text, W / 2, LAY.hintY, 21, { a, mark: true }); }
  // one word, rising off whoever it happened to
  for (const p of G.pops) {
    const age = n - p.t0; if (age > .6) continue;
    const a = Math.min(1, age * 14) * Math.min(1, (.6 - age) / .2), pl = p.at === 'pl';
    const x = pl ? LAY.plX : LAY.oppX, y = (pl ? LAY.plFoot - 300 : LAY.oppFoot - 340) - age * 24;
    paperWash(x, y, p.big ? 120 : 90, 24, .7 * a); txt(p.text, x, y, p.big ? 40 : 32, { a, weight: 600 });
  }
}

// strike meters during the bout: thrust needle / shove gauge in the opening, grip break when held
function sprIn(s, x, y) { const r = Math.min(1, cueP() / .4); if (r >= 1) return spr(s, x, y); ctx.drawImage(s.c, 0, 0, s.c.width * r, s.c.height, x, y, s.w * r, s.h); }
function needle(u, y) {
  const p = cueP(), a = G.cue ? Math.max(0, Math.min(1, (p - .3) / .2)) : 1; if (!a) return;
  const q = G.cue ? Math.max(0, (p - .55) / .45) : 0, x = bx(u) + (q ? Math.sin(G.real * 70) * 1.6 * q : 0);
  if (q) blot(ctx, x, y + 40, 5 + 9 * q, .22 * q, 0, 1, 41); // ink gathering at the needle: it is about to go
  ctx.globalAlpha = a; needleAt(x, y); ctx.globalAlpha = 1;
}
function needleAt(x, y) { ctx.strokeStyle = `rgba(${INK},.95)`; ctx.lineCap = 'round'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x, y + 24); ctx.lineTo(x, y + 56); ctx.stroke(); }
const stripWash = y => { paperWash(W / 2, y + 40, 270, 38, .98); paperWash(W / 2, y + 40, 230, 26, .95); }; // a slim band, just enough to lift the bar off the figure
function drawStrike() {
  if (G.scene !== 'bout') return;
  const y = LAY.barY;
  if (O.st === 'open' && O.str) {
    stripWash(y);
    if (O.sh != null) { sprIn(ST.sbar, 0, y); needle(Math.min(1.09, O.sh), y); }
    else { sprIn(ST.tbar, 0, y); needle(O.str.u, y); }
  } else if (O.st === 'grabbing' && O.grip) {
    const g = O.grip, left = Math.max(0, GRIP_T - O.t);
    stripWash(y);
    sprIn(ST.gbar, 0, y);
    const x0 = bx(g.c - g.zone / 2), x1 = bx(g.c + g.zone / 2);
    ctx.lineCap = 'butt'; ctx.globalAlpha = Math.min(1, cueP() / .4);
    ctx.strokeStyle = `rgba(${INK},.3)`; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(x0 - 10, y + 40); ctx.lineTo(x1 + 10, y + 40); ctx.stroke();
    ctx.strokeStyle = `rgba(${INK},.92)`; ctx.lineWidth = 16; ctx.beginPath(); ctx.moveTo(x0, y + 40); ctx.lineTo(x1, y + 40); ctx.stroke(); ctx.globalAlpha = 1;
    needle(g.u, y);
    // time left: one hairline under the bar that shortens
    ctx.strokeStyle = `rgba(${INK},.35)`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bx(.5 - .5 * left / GRIP_T), y + 64); ctx.lineTo(bx(.5 + .5 * left / GRIP_T), y + 64); ctx.stroke();
    if (g.flash && !g.flash.ok && G.now - g.flash.t < .3) { ctx.strokeStyle = `rgba(${VERMILION.join(',')},${.8 * (1 - (G.now - g.flash.t) / .3)})`; ctx.lineWidth = 3; ctx.strokeRect(bx(0) - 8, y + 22, bx(1) - bx(0) + 16, 36); }
  }
}

function drawTachiai() {
  const n = G.now;
  if (TA.phase === 'clash') return;
  paperWash(W / 2, LAY.arcY - 100, 260, 160, .92);
  spr(ST.arc, 0, LAY.arcY - 230);
  const a = lerp(Math.PI + .35, Math.PI * 2 - .35, TA.u), cx = W / 2, cy = LAY.arcY, r = 186;
  ctx.strokeStyle = `rgba(${INK},.92)`; ctx.lineCap = 'round'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 40, cy + Math.sin(a) * 40); ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); ctx.stroke();
  blot(ctx, cx, cy, 9, .9, 0, 1, 4);
  if (!G.seen.has('tachiai') && (TA.phase === 'swing' || TA.t >= .6)) {
    const msg = TA.phase === 'wait' ? 'tachiai — hold to lower your hips' : 'release when the needle is in the black';
    paperWash(W / 2, LAY.hintY, 240, 18, .8); txt(msg, W / 2, LAY.hintY, 22, { mark: true });
  }
}
function drawThrow() {
  stripWash(LAY.barY);
  sprIn(ST.bar, 0, LAY.barY);
  if (TH.power != null) blot(ctx, bx(Math.min(1.09, TH.power)), LAY.barY + 40, 6, .7, 0, 1, 9);
  if (TH.phase !== 'done') needle(Math.max(-.1, Math.min(1.09, TH.u)), LAY.barY);
}

function drawLoading() {
  const p = G.loadDone / Math.max(1, G.loadTotal);
  vtxt('墨を磨る', W / 2, H * .3, 52, .8);
  ctx.strokeStyle = `rgba(${INK},.85)`; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(W / 2 - 110, H * .58); ctx.lineTo(W / 2 - 110 + 220 * p, H * .58 - 3 * Math.sin(p * 3)); ctx.stroke();
  txt('grinding the ink…', W / 2, H * .63, 22, { a: .75 });
}
function drawIntro() {
  const n = G.now - G.st, op = OPPd(), a = Math.min(1, n * 2.5);
  paperWash(W - 70, 280, 70, 190, .6 * a);
  vtxt(op.kanji, W - 64, 170, 74, a);
  txt(['first bout', 'second bout', 'final bout'][G.oi], 28, 92, 20, { align: 'left', a: a * .8, mark: true });
  paperWash(130, 160, 180, 60, .7 * a);
  txt(op.name, 30, 140, 46, { align: 'left', a, italic: false, font: SC, weight: 600 });
  txt(op.line, 30, 182, 22, { align: 'left', a: a * .85 });
  if (n > .5) { const ta = Math.min(1, (n - .5) * 2.5); paperWash(120, 244, 125, 36, .75 * ta); op.tip.forEach((l, i) => txt(l, 30, 232 + i * 23, 19, { align: 'left', a: ta * .85, mark: !i })); }
  if (n > .8) paperWash(W / 2, LAY.oppFoot + 50, 120, 20, .8), txt('tap to step in', W / 2, LAY.oppFoot + 50, 21, { a: .5 + .3 * Math.sin(G.now * 3) });
}
function drawResult() {
  const n = G.now - RS.t0;
  if (n > .5) {
    if (!RS.stamped) { RS.stamped = true; SFX.seal(); }
    const s = ST.seals[RS.win ? '勝' : '負'], z = 150 * (1 + Math.max(0, .5 - (n - .5)) * .6);
    paperWash(W / 2, H * .36, 230, 160, .75);
    ctx.drawImage(s.c, W / 2 - z / 2, H * .3 - z / 2, z, z);
    txt(RS.win ? 'victory' : 'defeat', W / 2, H * .3 + 110, 34, { weight: 600 });
    txt(`${RS.km[0]} — ${RS.km[1]}`, W / 2, H * .3 + 150, 22, { a: .85, mark: true });
    if (n > 1.4) txt(RS.win ? (G.oi >= OPPS.length - 1 ? 'tap to unroll the scroll' : 'tap for the next bout') : 'tap to try again', W / 2, H * .3 + 190, 20, { a: .5 + .3 * Math.sin(G.now * 3) });
  }
}
function drawTitle() {
  const n = G.now;
  vtxt('墨土俵', W - 84, 150, 92, .95);
  ctx.drawImage(ST.seals['墨'].c, W - 120, 150 + 92 * 3.1, 70, 70);
  paperWash(160, H * .26, 200, 120, .7);
  txt('Sumi Dohyō', 30, H * .2, 50, { align: 'left', italic: false, font: SC, weight: 600 });
  txt('the ring of ink', 32, H * .2 + 44, 26, { align: 'left' });
  txt('three bouts, painted in five tones', 32, H * .2 + 78, 20, { align: 'left', a: .75 });
  paperWash(W / 2, H * .5, 200, 30, .8);
  txt('tap to begin', W / 2, H * .5, 26, { a: .55 + .35 * Math.sin(n * 2.5), mark: true });
}
function drawHowto() {
  ctx.fillStyle = 'rgba(243,237,223,.86)'; ctx.fillRect(0, 0, W, H);
  vtxt('心得', W - 56, 70, 50, .9);
  const L = [
    ['Dodge', 'Swipe away from a raised hand. Swipe ↓ when he reaches for your belt.'],
    ['Brace', 'Hold when he crouches to charge, until he spends it.'],
    ['Strike', 'When he reels, tap as the needle crosses the black. Or hold, and release in the black to shove.'],
  ];
  let y = 150;
  for (const [h, d] of L) { txt(h, 36, y, 27, { align: 'left', italic: false, weight: 600, mark: true }); y += 32; y = wrap(d, 36, y, W - 90, 21) + 38; }
  txt('Push him past his edge of the ring.', W / 2, y + 10, 24, { weight: 600 });
  txt('tap to begin', W / 2, H - 60, 24, { a: .55 + .35 * Math.sin(G.now * 2.5) });
}
function wrap(s, x, y, maxW, size) {
  ctx.save(); ctx.font = `italic 500 ${size}px ${SERIF}`; const words = s.split(' '); let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { txt(line, x, y, size, { align: 'left', a: .85 }); y += size * 1.15; line = w; } else line = t; }
  if (line) txt(line, x, y, size, { align: 'left', a: .85 }); ctx.restore(); return y;
}
function drawFinal() {
  const n = G.now - G.st, a = Math.min(1, n * 1.5), t = G.total;
  ctx.fillStyle = `rgba(243,237,223,${.9 * a})`; ctx.fillRect(0, 0, W, H);
  const rank = t.hits <= 3 ? ['Yokozuna', '横綱'] : t.hits <= 8 ? ['Ōzeki', '大関'] : ['Sekiwake', '関脇'];
  vtxt(rank[1], W / 2, H * .14, 84, a);
  txt(rank[0], W / 2, H * .5, 46, { a, italic: false, font: SC, weight: 600 });
  txt('of the mountain shrine', W / 2, H * .5 + 40, 24, { a });
  txt(`${t.perfect} perfect strokes · struck ${t.hits} times`, W / 2, H * .5 + 90, 21, { a: a * .8, mark: true });
  if (n > .6) ctx.drawImage(ST.seals['墨'].c, W / 2 - 40, H * .5 + 130, 80, 80);
  if (n > 1.5) txt('tap to paint it again', W / 2, H - 70, 22, { a: .5 + .3 * Math.sin(G.now * 3) });
}
function drawTrans() {
  if (!G.trans) return; const p = (G.now - G.trans.t0) / G.trans.dur, a = Math.sin(Math.min(1, p) * Math.PI);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = `rgba(242,236,222,${a})`; ctx.fillRect(0, 0, cv.width, cv.height);
}

// ───────────────────────────────── boot
let last = performance.now();
function frame(t) { const dt = Math.min(.05, (t - last) / 1000); last = t; if (!window.PAUSE) { update(dt); render(); } requestAnimationFrame(frame); }
function rebuild(full) {
  const nk = layout();
  const changed = Math.abs(nk - K) / K > .2; K = nk;
  buildStatic();
  if (full || changed) {
    const keep = G.scene; G.scene = 'loading';
    runQueue([...figTasks('pl'), ...figTasks(G.oi)], () => { G.scene = keep === 'loading' ? 'title' : keep; });
  }
}
let rz = 0;
window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => rebuild(false), 250); });
(async function boot() {
  K = layout();
  requestAnimationFrame(frame);
  try { await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 2500))]); await Promise.race([Promise.all([document.fonts.load(`40px 'Yuji Syuku'`, '墨土俵投勝負岩山黒雲大嵐を磨る心得横綱大関関脇気'), document.fonts.load(`600 50px 'Cormorant SC'`, 'Sumi Dohyō Ōarashi')]), new Promise(r => setTimeout(r, 1500))]); } catch (e) { }
  rebuild(true);
})();
