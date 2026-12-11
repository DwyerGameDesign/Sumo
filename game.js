// game.js — Sumi Dohyō: a portrait sumo bout painted in sumi-e (Japanese ink painting).
'use strict';
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
const W = 540;
let H = 960, S = 1, DPR = 1, K = 1.5;
const OPP_S = .92, PL_S = .5, SIDE_S = .41, BOX = 640, BOXX = 320, BOXY = 605;
const CAL = "'Yuji Syuku', 'Yu Mincho', 'Hiragino Mincho ProN', serif", SERIF = "'Cormorant Garamond', Georgia, serif", SC = "'Cormorant SC', 'Cormorant Garamond', Georgia, serif";
// type scale: the canvas is 540 wide, so on a phone every size is ×~.7 — nothing reads below FS.s
const FS = { s: 24, m: 28, l: 34, xl: 48 };
const LAY = {};
let BG = null, SPR = { opp: null, pl: null }, ST = {};

// every opponent is generated (opponents.js); a run lasts until your first loss.
// ?bout=N starts a run at bout N (and turns on the dev checks)
const QS = new URLSearchParams(location.search), DEBUG = QS.has('bout');
const START_BOUT = Math.max(0, (parseInt(QS.get('bout'), 10) || 1) - 1);
// your body follows your mass in tiers (each tier is a rebake); your belt is the mawashi you wear
function playerLook(run = G.run) {
  const t = run ? massTier(run.mass) : 0, mw = MAWASHI_DEFS[run ? run.mawashi : META.equip.mawashi] || MAWASHI_DEFS.kaki;
  return { mawashi: mw.color, seed: 21, w: .84 + .05 * t, belly: .9 + .07 * t, head: .95 + .012 * t, tone: .85, brow: 1 };
}
const plKey = (run = G.run) => run ? massTier(run.mass) + run.mawashi : '';

const G = { scene: 'loading', now: 0, run: null, opp: null, pos: 0, posE: 0, spirit: 0, combo: 0, shake: 0, fx: [], pops: [], notes: [], hint: null, seen: new Set(), trans: null, loadDone: 0, loadTotal: 1, lastHitT: -9, lastMissT: -9 };
let TH = {}, RS = {};
const OPPd = () => G.opp;
function newRun() {
  G.run = Object.assign(newRunState(), { seed: 1 + Math.floor(Math.random() * 1e6), bout: START_BOUT, wins: 0, perfect: 0, miss: 0, used: new Set() });
  G.opp = genOpponent(G.run.seed, G.run.bout, G.run.used);
}
const BANZUKE = [[0, 'Jonokuchi', '序ノ口'], [1, 'Jonidan', '序二段'], [2, 'Sandanme', '三段目'], [3, 'Makushita', '幕下'], [5, 'Jūryō', '十両'], [7, 'Maegashira', '前頭'], [10, 'Komusubi', '小結'], [13, 'Sekiwake', '関脇'], [16, 'Ōzeki', '大関'], [20, 'Yokozuna', '横綱']];
const rankFor = w => BANZUKE.filter(r => w >= r[0]).pop();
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
// top band: the ring side-on, both men locked; bottom band: the field where the marks come
function layout() {
  const vw = window.innerWidth, vh = window.innerHeight;
  H = Math.round(Math.max(860, Math.min(1200, W * vh / vw)));
  S = Math.min(vw / W, vh / H); DPR = Math.min(3, window.devicePixelRatio || 1);
  cv.style.width = Math.round(W * S) + 'px'; cv.style.height = Math.round(H * S) + 'px';
  cv.width = Math.round(W * S * DPR); cv.height = Math.round(H * S * DPR);
  const ringY = Math.round(H * .37);
  Object.assign(LAY, { ringY, ringL: 22, ringR: W - 22, divY: ringY + 100, fieldY0: ringY + 100, fieldY1: H - 14, hintY: ringY + 128 });
  LAY.gap = 228 * SIDE_S; LAY.travel = W / 2 - LAY.ringL - LAY.gap - 120 * SIDE_S;
  LAY.seal = { x: W / 2, y: Math.round((LAY.fieldY0 + 56 + LAY.fieldY1 - 28) / 2), r: 52 }; // the throw's seal: dead centre of the field
  LAY.barY = Math.round((LAY.fieldY0 + LAY.fieldY1) / 2) - 40;
  LAY.expand = Math.round(H * .24); LAY.tallyY = ringY + 76;
  return Math.min(1.6, S * DPR);
}

function buildStatic() {
  const kpx = S * DPR;
  BG = makePaper(cv.width, cv.height, kpx);
  const land = bake(W, H, K, L => landscape(L));
  BG.getContext('2d').drawImage(land.c, 0, 0, cv.width, cv.height);
  ST.dohyo = bake(W, 160, K, L => dohyo(L));
  ST.div = bake(W, 40, K, L => { reseed(91); st(L, [[24, 22], [W / 2, 18], [W - 24, 21]], { w: 5, tone: TONE.zhong, dry: .7, prof: 'brush' }); });
  ST.streaks = [0, 1, 2].map(i => bake(460, 120, K, L => { reseed(50 + i); st(L, [[20, 70 + i * 6], [200, 50 - i * 4], [440, 58 + i * 5]], { w: 46 - i * 6, tone: TONE.jiao, dry: .72, prof: i === 1 ? 'nail' : 'brush' }); }));
  ST.slash = bake(560, 200, K, L => { reseed(77); st(L, [[10, 150], [260, 95], [550, 60]], { w: 70, tone: TONE.jiao, dry: .62, prof: 'nail' }); });
  ST.shadow = bake(320, 60, K, L => mass(L.wet, ellipsePts(160, 30, 140, 16, 20), TONE.qing * 1.3, 4, 2));
  ST.barCache = {}; ST.kseals = {};
  ST.seals = { 投: sealSprite('投', 88), 勝: sealSprite('勝', 150), 負: sealSprite('負', 150), 墨: sealSprite('墨', 70) };
  if (G.opp) printFor();
}
function printFor() { const o = G.opp; G.stage = bakeStage(o.print); G.introPrint = bakeIntroPrint(o.print); o.seal = sealSprite(o.kanji[0], 120); }

function landscape(L) {
  const base = LAY.ringY;
  const range = (y0, h, tone, seed, peaks, jit) => {
    const R = mulberry(seed), pk = []; for (let i = 0; i < peaks; i++) pk.push([R() * (W + 200) - 100, h * (.45 + R() * .55), 50 + R() * 90]);
    const pts = []; for (let x = -30; x <= W + 30; x += 8) {
      let y = 0; for (const [c, ph, s] of pk) y = Math.max(y, ph * Math.exp(-Math.abs(x - c) / s));
      y += (vnoise(x * .05 + seed) - .5) * 10 + (vnoise(x * .17 + seed * 2) - .5) * 4;
      pts.push([x, y0 - y]);
    }
    mass(L.wet, [...pts, [W + 30, y0 + 50], [-30, y0 + 50]], tone, jit, seed, [0, y0 - h, 0, y0 + 40, 1, 0]);
    return pts;
  };
  range(base - 200, 130, TONE.qing * 1.1, 4, 7, 1.5);
  const mid = range(base - 135, 95, TONE.dan * .5, 9, 6, 2);
  for (let i = 0; i < mid.length - 6; i += 7) { const p = mid[i]; st(L, [[p[0], p[1] + 6], [p[0] - 6, p[1] + 28]], { w: 3, tone: TONE.dan, dry: .6, prof: 'tip' }); if (i % 3 === 0) blot(L.dry, p[0] + 3, p[1] + 3, 2.4, .6, 0, 1, i); }
  // pine leaning in from the top left
  const py = Math.max(20, base - 330);
  st(L, [[-20, py + 150], [40, py + 110], [90, py + 95], [150, py + 60], [190, py + 52]], { w: 22, tone: TONE.nong, dry: .45, prof: 'robe', darkDir: [0, 1], side: .8 });
  st(L, [[70, py + 100], [95, py + 140], [130, py + 150]], { w: 8, tone: TONE.nong, dry: .5, prof: 'tip' });
  const cluster = (cx, cy, r, n, seed) => { const R = mulberry(seed); for (let i = 0; i < n; i++) { const a = -Math.PI * .95 + Math.PI * .9 * i / (n - 1) + (R() - .5) * .1; st(L, [[cx, cy], [cx + Math.cos(a) * r * (.8 + R() * .3), cy + Math.sin(a) * r * .55]], { w: 2.4, tone: TONE.jiao, dry: .25, prof: 'tip' }); } mass(L.wet, ellipsePts(cx, cy - r * .22, r * .95, r * .32, 14), TONE.dan * .7, 3, seed); };
  cluster(40, py + 100, 44, 13, 1); cluster(120, py + 70, 50, 15, 2); cluster(180, py + 48, 38, 11, 3); cluster(130, py + 145, 30, 9, 4);
  // spectators: two rows of pale heads on the far side of the ring
  const R = mulberry(13);
  for (let row = 0; row < 2; row++) for (let x = 8; x < W; x += 15 + R() * 9) {
    const y = base - 96 + row * 20 + R() * 5;
    blot(L.wet, x, y, 4.5 + R() * 1.5, TONE.qing * (.75 + row * .25), 0, 1.1, x);
    mass(L.wet, ellipsePts(x, y + 13, 8, 8, 10), TONE.qing * (.45 + row * .2), 1, x);
  }
}

// the dohyō in profile: a raised clay platform, straw bales at each edge. Its surface is at local y=30.
function dohyo(L) {
  const y = 30;
  block(L, [[-10, y - 5], [W + 10, y - 5], [W + 10, y + 15], [-10, y + 15]], PIG.sand, 1.5, 2); // printed: sand on top, clay on the face, straw bales
  block(L, [[-20, y + 15], [W + 20, y + 15], [W + 60, y + 92], [-60, y + 92]], PIG.clay, 2, 3);
  for (const x of [LAY.ringL, LAY.ringR]) block(L, ellipsePts(x, y - 9, 21, 11, 14), PIG.straw, 1, x);
  mass(L.wet, [[-10, y - 5], [W + 10, y - 5], [W + 10, y + 14], [-10, y + 14]], TONE.qing * .9, 2, 3);
  st(L, [[-10, y - 3], [W / 2, y - 5], [W + 10, y - 3]], { w: 6, tone: TONE.zhong, dry: .5, prof: 'even' });
  mass(L.wet, [[-20, y + 14], [W + 20, y + 14], [W + 60, y + 92], [-60, y + 92]], TONE.dan * .3, 3, 5, [0, y + 14, 0, y + 92, 1, .35]);
  st(L, [[-10, y + 16], [W / 2, y + 19], [W + 10, y + 16]], { w: 9, tone: TONE.nong, dry: .35, prof: 'even' });
  for (let i = 0; i < 3; i++) { const yy = y + 36 + i * 18; st(L, [[20 + i * 30, yy], [W / 2, yy + 3], [W - 20 - i * 40, yy]], { w: 4, tone: TONE.zhong, dry: .82, prof: 'even' }); }
  st(L, [[-20, y + 94], [W / 2, y + 96], [W + 20, y + 94]], { w: 5, tone: TONE.zhong, dry: .6, prof: 'even' });
  for (const x of [LAY.ringL, LAY.ringR]) { // tawara
    mass(L.wet, ellipsePts(x, y - 9, 20, 10, 14), TONE.zhong * .85, 2, x);
    st(L, arcPts(x, y - 9, 20, 10, Math.PI * 1.05, Math.PI * 1.95, 8), { w: 5, tone: TONE.nong, dry: .4, prof: 'tip' });
    for (let k = -1; k <= 1; k++) st(L, [[x + k * 9, y - 18], [x + k * 9 + 1, y - 1]], { w: 2.5, tone: TONE.jiao, dry: .4, prof: 'tip' });
  }
}

const BX0 = 70, BX1 = 470, bx = u => BX0 + u * (BX1 - BX0);
// the throw meter: one track, a tight black zone inside a thin grey margin. Tap as the needle crosses the black.
const TZ0 = { c: .72, black: .035, grey: .085 }; // the base zone; boons and drills widen it per throw
function barEnds(L, u0, u1) { for (const u of [u0, u1]) st(L, [[bx(u), 28], [bx(u) + 1, 52]], { w: 4, tone: TONE.nong, dry: .3, prof: 'tip' }); }
function throwBar(L, cs = [TZ0.c], z = TZ0) {
  reseed(17);
  st(L, [[bx(0), 40], [bx(1), 40]], { w: 8, tone: TONE.dan, dry: .5, prof: 'even' });
  for (const c of cs) {
    st(L, [[bx(c - z.grey), 40], [bx(c + z.grey), 40]], { w: 12, tone: TONE.zhong, dry: .3, prof: 'even' });
    st(L, [[bx(c - z.black), 40], [bx(c + z.black), 40]], { w: 18, tone: TONE.jiao, dry: .1, prof: 'even', wet: .3 });
  }
  barEnds(L, 0, 1);
}
// the bar for this throw: baked once per meter and zone width
function barFor(cs, z) {
  const key = cs.join() + '|' + z.black.toFixed(4) + '|' + K;
  ST.barCache = ST.barCache || {};
  return ST.barCache[key] || (ST.barCache[key] = bake(W, 80, K, L => throwBar(L, cs, z)));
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
function bakeSide(pose, look, red) {
  return bake(BOX * SIDE_S, BOX * SIDE_S, K, L => { for (const c of [L.wet, L.dry, L.col]) c.translate(BOXX, BOXY); rikishiSide(L, pose, look, red); }, SIDE_S, true);
}
function figTasks(which) {
  const out = [];
  if (which === 'pl') { const look = playerLook(), pl = {}; G.plKey = plKey(); for (const [n, p] of Object.entries(SIDE_POSES)) out.push(() => pl[n] = bakeSide(p, look, true)); out.push(() => SPR.pl = pl); }
  else {
    SPR.opp = {}; const look = G.opp.look;
    out.push(() => SPR.opp.front = bakeFig(OPP_POSES.idle, look, false)); // his portrait for the intro card
    out.push(() => printFor()); // his print's colour blocks, his seal: the intro sheet and the stage
    for (const [n, p] of Object.entries(SIDE_POSES)) out.push(() => SPR.opp[n] = bakeSide(p, look, false));
  }
  return out;
}
function runQueue(tasks, done) {
  G.loadTotal = tasks.length; G.loadDone = 0; G.loading = true;
  const step = () => { const t0 = performance.now(); while (tasks.length && performance.now() - t0 < 28) { tasks.shift()(); G.loadDone++; } if (tasks.length) setTimeout(step, 0); else { G.loading = false; done && done(); } };
  setTimeout(step, 30);
}

// ───────────────────────────────── input
// In the bout every press goes to the marks (notes.js); a quick tap also drives the menus.
const inp = { down: false, t0: 0, key: false };
function toL(e) { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; }
cv.addEventListener('pointerdown', e => { e.preventDefault(); auInit(); try { cv.setPointerCapture(e.pointerId); } catch (_) { } const p = toL(e); Object.assign(inp, { down: true, t0: G.now, key: false }); onDown(p, e.pointerId); });
cv.addEventListener('pointermove', e => { if (G.scene === 'bout' || gateOn()) notesMove(toL(e), e.pointerId); });
const up = (e, id) => { const p = e ? toL(e) : { x: W / 2, y: H / 2, key: true }, was = inp.down; inp.down = false; onUp(p, id); if (was && G.now - inp.t0 < .3) onTap(p); };
cv.addEventListener('pointerup', e => up(e, e.pointerId)); cv.addEventListener('pointercancel', e => { inp.down = false; onUp({}, e.pointerId); });
cv.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('keydown', e => {
  if (e.repeat) return; auInit();
  const m = { ArrowLeft: 'L', ArrowRight: 'R', ArrowUp: 'U', ArrowDown: 'D', a: 'L', d: 'R', w: 'U', s: 'D' }[e.key];
  if (m) { e.preventDefault(); if (G.scene === 'bout' || gateOn()) notesKeySwipe(m); return; }
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); Object.assign(inp, { down: true, t0: G.now, key: true }); onDown({ x: W / 2, y: H / 2, key: true }, 'key'); }
});
window.addEventListener('keyup', e => { if ((e.key === ' ' || e.key === 'Enter') && inp.down) { e.preventDefault(); up(null, 'key'); } });

function onDown(p, id) {
  if (G.trans || G.wipe) return;
  if (G.scene === 'bout' || gateOn()) { if (p.key) notesKeyDown(); else notesDown(p, id); }
  else if (G.scene === 'throw' && !cueing()) throwTap();
}
function onUp(p, id) { if (G.scene === 'bout' || gateOn()) notesUp(p, id); else if (G.scene === 'throw') throwRelease(); }
// buttons drawn this frame on the menu scenes: [x0, y0, x1, y1, fn]
let UI = [];
const uiHit = p => { if (p.key) return null; for (let i = UI.length - 1; i >= 0; i--) { const b = UI[i]; if (p.x >= b[0] && p.x <= b[2] && p.y >= b[1] && p.y <= b[3]) return b[4]; } return null; };
function onTap(p = {}) {
  const sc = G.scene;
  if (G.trans || G.wipe) return;
  if (sc === 'title') { SFX.clack(); toStable(); }
  else if (sc === 'stable' && G.now - G.st > .3) { const f = uiHit(p); if (f) f(); else if (p.key) leaveStable(); }
  else if (sc === 'chanko' && G.now - G.st > .5) {
    const C = G.chanko;
    if (C.picked == null) { const f = uiHit(p); if (f) f(); else if (p.key) pickChanko(0); }
    else if (G.now - C.pickT > .6) leaveChanko();
  }
  else if (sc === 'result' && G.now - RS.t0 > 1.4) nextAfterResult();
  else if (sc === 'final' && G.now - G.st > 1.5) toStable();
}

// ───────────────────────────────── scenes
function go(fn) { G.trans = { t0: G.now, dur: .55, fn, done: false }; }
function startIntro() {
  G.scene = 'intro'; G.st = G.now; G.pos = 0; G.posE = 0; G.spirit = Math.min(G.spirit, 0); G.combo = 0; G.fx = []; G.pops = []; G.hint = null; G.cue = null;
  const M = G.run.mods; G.bout = { perfect: 0, miss: 0, forgive: M.forgive, heels: false }; G.clash = null; G.ph = null; G.clashN = 0; G.lastHitT = G.lastMissT = -9; G.lastMove = null; G.lastBy = null;
  notesReset(); G.notes = []; N.demo = false;
  NQ.ring = [NQ0.ring[0] * M.winK, NQ0.ring[1] * M.winK]; NQ.press = [NQ0.press[0] * M.winK, NQ0.press[1] * M.winK]; // your timing windows, as the run has widened them
  G.gate = { list: OPPd().mechs.slice(), i: 0, on: false, next: 0, doneT: 0 };
  // ink flung off him as he lands: [angle, distance, radius, delay]
  G.intro = { done: new Set(), b: Array.from({ length: 30 }, () => [rnd(0, Math.PI * 2), rnd(150, 300), rnd(2, 10), rnd(0, .12)]) };
  pluck(0, .5); pluck(4, .4, .25); pluck(7, .35, .5);
}
// the intro's beats: the slash, his landing, each character of his name, the seal
const INTRO_BEATS = [[0, () => SFX.whoosh()], [.45, () => { SFX.drum(1.3); G.ishake = 1; buzz(40); }], [.6, () => SFX.drum(.6)], [.8, () => SFX.drum(.6)], [1.05, () => { SFX.seal(); buzz(15); }]];
// an ink curtain sweeps across; behind it the scene changes
function startWipe(fn) { if (G.wipe) return; G.wipe = { t0: G.now, dur: .85, fn, done: false }; SFX.whoosh(); }
// hakkeyoi: the two step in and lock; the first marks follow
// the gate: after his print lands, a tray rises with one of each of his marks. Play them all and the bout begins.
const GATE_T = 2.1;
const gateOn = () => G.scene === 'intro' && G.gate && G.gate.on && !G.wipe;
const trayTop = () => Math.max(H * .62, H - 340);
function gateUpdate(dt) {
  const g = G.gate, t = G.now - G.st;
  if (!g.on && !g.doneT && t >= GATE_T) {
    g.on = true; N.demo = true; G.notes = []; N.own = {}; g.next = G.now + .35;
    const ty = trayTop(); G.gateField = { x0: 100, x1: W - 100, y0: ty + 100, y1: H - 64 };
  }
  if (!g.on) return;
  notesUpdate(dt);
  if (g.doneT) { if (G.now - g.doneT > .7 && !G.wipe) { g.on = false; N.demo = false; startWipe(startBout); } return; }
  if (G.now >= g.next && !G.notes.some(n => n.state !== 'done')) { demoSpawn(g.list[g.i]); g.next = Infinity; }
}
function gateResult(q, n) {
  const g = G.gate; if (!g) return;
  if (q === 'miss') { SFX.thud(); buzz(25); g.next = G.now + .45; g.miss = G.now; return; }
  SFX.slap(); pluck(3 + g.i * 2); buzz(15); g.i++;
  if (g.i >= g.list.length) { g.doneT = G.now; SFX.drum(1.1); }
  else g.next = G.now + .5;
}
function startBout() { const ch = OPPd().champ; if (ch) for (const id of ch.abil) teach('champ-' + id, CHAMP_ABIL[id].teach); N.demo = false; G.gate = null; G.scene = 'bout'; G.spirit = G.run.mods.spiritStart; G.st = G.now; G.clash = null; G.ph = null; G.clashN = 0; notesReset(1.5); SFX.clack(); SFX.drum(1.1); }

// meter cue: a short beat before the throw meter runs. The bar paints on, the needle waits and quivers,
// the world slows and the view leans in on the two of them; then the needle goes. Counted in real time.
const CUE_T = .8;
function cue(kind) { G.cue = { kind, t0: G.real || 0 }; }
function cueP() { return G.cue ? Math.min(1, ((G.real || 0) - G.cue.t0) / CUE_T) : 1; }
function cueEnv() { const p = cueP(); return G.cue ? (p < .25 ? Math.sin(p / .25 * Math.PI / 2) : p > .82 ? 1 - (p - .82) / .18 : 1) : 0; } // ease in, hold, ease out
function cueing(kind) { return !!G.cue && (!kind || G.cue.kind === kind); }
function teach(key, text) { if (G.seen.has(key)) return; G.seen.add(key); G.hint = { t: G.now, text }; } // each instruction shows once
const pingPong = (m, dt) => { m.u += m.dir * m.spd * dt; if (m.u > 1) { m.u = 2 - m.u; m.dir = -1; } else if (m.u < 0) { m.u = -m.u; m.dir = 1; } };
const contact = () => [W / 2 + G.posE * LAY.travel, LAY.ringY - 125];

// every mark lands in the phrase's tally; the ring above only strains. The clash spends it all at once.
function noteResult(q, n) {
  const [cx, cy] = contact(), ph = G.ph, M = G.run.mods;
  const live = ph && ph.kind === 'input';
  if (live) ph.tally.push({ q, type: n.type, t: G.now });
  if (q === 'miss') {
    G.spirit = Math.max(0, G.spirit - M.missSpirit); G.combo = 0; G.lastMissT = G.now; G.bout.miss++;
    if (ph) ph.lean -= 9;
    G.shake = 4; buzz(30); SFX.thud(); splat(cx - 30, cy + 10, 3, .5);
    if (live) checkBreak(ph);
    return;
  }
  const perfect = q === 'perfect';
  G.combo++;
  const sp0 = G.spirit;
  G.spirit = Math.min(100, G.spirit + (perfect ? 8 * M.perfSpiritK : 4) * M.spiritK * heavyK(G.run.mass));
  if (sp0 < 100 && G.spirit >= 100) teach('spirit-full', 'spirit full — drive him to the straw to throw him');
  if (M.momentum && G.combo % 8 === 0) { G.pos = Math.min(.95, G.pos + .07); pop('momentum', 'pl'); } // never quite over the straw on its own
  G.lastHitT = G.now; if (ph) ph.lean += perfect ? 5 : 3;
  if (perfect) { G.bout.perfect++; pluck(Math.min(10, 3 + (G.combo % 8))); } else pluck(3, .35);
  SFX.slap(); G.shake = perfect ? 3 : 1.5; buzz(perfect ? 20 : 10);
  if (G.combo && G.combo % 10 === 0) pop(`${G.combo} unbroken`, 'pl', true);
  if (live && q === 'good') checkBreak(ph);
}
// what the phrase has cost you so far against his allowance: a miss is one, a good what he charges for it
const phraseBad = (ph, gc = goodCost(G.run, OPPd())) => ph.tally.reduce((s, t) => s + (t.q === 'miss' ? 1 : t.q === 'good' ? gc : 0), 0);
// past his allowance the phrase breaks there and then: the marks still to come are gone and he drives you back
function checkBreak(ph) {
  if (ph.broke != null || !ph.built) return false;
  const left = (ph.spare || 0) - phraseBad(ph);
  if (left < -1e-6) {
    ph.broke = ph.tally.length - 1; ph.brokeQ = ph.tally[ph.broke].q;
    notesClear(); G.hint = null;
    pop('broken', 'pl', true);
    startClash(); return true;
  }
  if (left < 1 - 1e-6 && ph.tally.length < ph.len) teach('last-spare', 'one more slip and he drives you back');
  return false;
}

// ── phases: an input phrase (the marks), then the clash (the ring takes the screen and the phrase resolves)
function startPhase(delay = .7) {
  G.ph = { kind: 'input', t0: G.now, at: G.now + delay, built: false, len: 0, tally: [], lean: 0, n: (G.ph && G.ph.n || 0) + 1 };
}
const CLASH = { lean: .36, impact: .6, settle: 1.42, dur: 1.85 }; // seconds into the clash
// the stakes: each clash in a bout is worth more than the last, win or lose, so bouts come to a head
const stakes = k => Math.min(3, 1 + .35 * k);
function startClash() {
  const ph = G.ph, op = OPPd(), c = op.chart, T = ph.tally, esc = stakes(G.clashN || 0); G.clashN = (G.clashN || 0) + 1;
  const perf = T.filter(t => t.q === 'perfect').length, good = T.filter(t => t.q === 'good').length, miss = T.length - perf - good;
  let delta, kind;
  // within what he allows: your strength against his weight. Past it: his power against your body.
  const R = G.run, bad = miss + good * goodCost(R, op), over = bad - (ph.spare || 0), acc = (perf + .6 * good) / Math.max(1, T.length);
  if (over <= 0) {
    const flawless = perf === T.length;
    delta = pushFor(R, op) * (.55 + .45 * acc) * (flawless ? 1.25 : 1); // how far the run's push curve says, as clean as you played it
    kind = flawless ? 'flawless' : 'push';
  } else {
    delta = -Math.max(.2, .3 + .08 * (over - 1) - .015 * (perf + good)) / footing(R, op);
    if (R.mods.heels && !G.bout.heels) { G.bout.heels = true; delta *= .5; }
    kind = 'broken';
  }
  delta *= esc;
  const from = G.pos, to = Math.max(-1.05, Math.min(1.05, from + delta));
  ph.kind = 'clash'; ph.t0 = G.now; ph.perf = perf; ph.good = good; ph.miss = miss;
  G.clash = { t0: G.now, from, to, delta, kind, esc, win: delta > 0, fx: W / 2 + lerp(from, to, .4) * LAY.travel, hit: false, ended: false,
    by: T.some(t => t.q === 'miss' && ['drag', 'hold', 'charge', 'grip'].includes(t.type)) ? 'force' : 'push' };
  if (G.hint && G.now - G.hint.t > 1) G.hint = null; // a lesson just given gets to finish
  SFX.drum(.7); SFX.roll(CLASH.impact * .9);
}
function clashUpdate() {
  const C = G.clash, t = G.now - C.t0;
  if (!C.hit && t >= CLASH.impact) {
    C.hit = true; G.pos = C.to; G.hitstop = .09 + .03 * G.clash.esc;
    const [cx, cy] = contact();
    if (C.win) {
      G.lastMove = C.kind === 'flawless' || G.combo >= 5 ? 'shove' : 'force'; G.lastHitT = G.now;
      G.shake = (C.kind === 'flawless' ? 18 : 12) * (.8 + .2 * C.esc); buzz(C.kind === 'flawless' ? 70 : 45); SFX.drum(1.3); SFX.slap(); SFX.whoosh();
      addFx({ type: 'streak', x: cx + 40, y: cy - 10, rot: rnd(-.25, .1), sc: .9, dur: .55, i: 1 });
      addFx({ type: 'streak', x: cx + 10, y: cy + 30, rot: rnd(-.1, .2), sc: .6, dur: .5, i: 2 });
      if (C.kind === 'flawless') addFx({ type: 'slash', x: cx + 20, y: cy - 20, rot: .35, sc: .75, dur: .9 });
      splat(cx + 60, cy, 10, 1);
    } else {
      G.lastBy = C.by; G.lastMissT = G.now; G.combo = 0;
      G.shake = 20 * (.8 + .2 * C.esc); buzz([40, 30, 60]); SFX.drum(1.2); SFX.thud(); SFX.drum(.8, .12);
      addFx({ type: 'streak', x: cx - 60, y: cy, rot: Math.PI + rnd(-.15, .15), sc: .9, dur: .55, i: 0 });
      splat(cx - 70, cy + 10, 12, 1.1);
    }
  }
  if (C.hit && !C.ended && t >= CLASH.impact + (Math.abs(C.to) >= 1 ? .95 : .5)) { C.ended = true; checkEnd(); if (G.scene !== 'bout') return; }
  if (t >= CLASH.dur) { G.clash = null; if (throwReady(C)) startThrow(); else startPhase(.25); }
}
// the throw comes on its own: spirit full, and a won clash has him at the straw
const THROW_EDGE = .6;
const throwReady = C => C.win && G.scene === 'bout' && G.pos >= THROW_EDGE && G.pos < 1 && G.spirit >= 100;
// how far into the clash's camera move we are: lean in, hold through the step, ease back out
function camEnv() {
  if (!G.clash && !(G.scene === 'result' && RS.cam)) return 0;
  const t = G.clash ? G.now - G.clash.t0 : 0;
  if (!G.clash) return Math.max(0, 1 - (G.now - RS.t0) / .5);
  const io = x => x < .5 ? 2 * x * x : 1 - Math.pow(2 - 2 * x, 2) / 2;
  return t < CLASH.lean ? io(t / CLASH.lean) : t < CLASH.settle ? 1 : 1 - io(clamp((t - CLASH.settle) / (CLASH.dur - CLASH.settle)));
}
function checkEnd() {
  if (G.scene !== 'bout' && G.scene !== 'throw') return;
  if (G.clash && !G.clash.ended) return; // the clash finishes its step before the bout is called
  if (G.pos <= -1 && G.run.tawara > 0) { // tawara save: a heel on the straw, and you hang on
    G.run.tawara--; G.pos = -.8; pop('tawara!', 'pl', true); G.shake = 10; buzz([30, 20, 50]); SFX.drum(1.2); return;
  }
  if (G.pos >= 1) endBout(true); else if (G.pos <= -1) endBout(false);
}
const KIMARITE = { force: ['Yorikiri', 'forced out'], shove: ['Oshidashi', 'pushed out'], push: ['Oshidashi', 'pushed out'], throw: ['Uwatenage', 'overarm throw'], slip: ['Utchari', 'thrown at the edge'] };
function endBout(win) {
  G.pos = Math.max(-1, Math.min(1, G.pos));
  const cam = !!G.clash; G.clash = null; G.scene = 'result'; RS = { cam, win, t0: G.now, km: win && G.lastMove === 'throw' ? METERS[G.run.meter].km : KIMARITE[win ? G.lastMove || 'force' : G.lastBy || 'force'], stamped: false };
  G.hint = null; G.pops = []; G.cue = null; G.notes = []; notesClear();
  const R = G.run; if (win) R.wins++; R.perfect += G.bout.perfect; R.miss += G.bout.miss;
  if (win) { // kenshō: the envelopes are yours the moment the bout is
    RS.env = envelopesFor(R, R.bout, G.bout); R.envRun += RS.env; META.env += RS.env;
    R.mass = Math.min(maxMass(), R.mass + .03); saveMeta();
  }
  if (!win) { R.beatenBy = G.opp.name; try { R.prevBest = +localStorage.getItem('sumi-best') || 0; R.best = Math.max(+localStorage.getItem('sumi-best') || 0, R.wins); localStorage.setItem('sumi-best', R.best); } catch (e) { R.best = R.wins; } }
  SFX.drum(1.3); if (win) { SFX.gong(); } else { SFX.drum(.8, .3); }
}
function nextAfterResult() {
  if (RS.win) go(startChanko);
  else { G.spirit = 0; go(() => { G.scene = 'final'; G.st = G.now; SFX.gong(); }); }
}

// ── chanko: after a win, the table. Pick one dish; it stays with you until the scroll ends.
function startChanko() {
  G.scene = 'chanko'; G.st = G.now; G.spirit = 0;
  G.chanko = { list: chankoChoices(G.run), picked: null, m0: G.run.mass, tier0: massTier(G.run.mass) };
  if (!G.chanko.list.length) { G.chanko.picked = -1; leaveChanko(); }
}
function pickChanko(i) {
  const C = G.chanko; if (C.picked != null) return;
  C.picked = i; C.pickT = G.now; takeBoon(G.run, C.list[i]); SFX.seal(); pluck(6); buzz(20);
  C.grew = massTier(G.run.mass) > C.tier0;
}
function rerollChanko() {
  const C = G.chanko; if (C.picked != null || G.run.rerolled || !lvl('reroll')) return;
  G.run.rerolled = true; C.list = chankoChoices(G.run); C.rollT = G.now; SFX.clack();
}
function leaveChanko() {
  const R = G.run; R.bout++; G.opp = genOpponent(R.seed, R.bout, R.used);
  const tasks = [...(plKey() !== G.plKey ? figTasks('pl') : []), ...figTasks('opp')];
  go(() => { G.scene = 'loading'; runQueue(tasks, () => go(startIntro)); });
}

// ── the stable: between scrolls, spend envelopes and choose what to wear and how to throw
// nothing to spend and nothing bought yet: the stable has nothing to show, so go straight to the ring
const firstRun = () => META.env === 0 && Object.keys(META.own).every(k => k === 'pendulum' || k === 'kaki');
function toStable() { if (firstRun()) leaveStable(); else go(startStable); }
function startStable() { G.scene = 'stable'; G.st = G.now; G.stab = G.stab || { tab: 0 }; G.stab.msg = null; }
function leaveStable() {
  SFX.drum(1); pluck(4);
  go(() => { newRun(); G.scene = 'loading'; runQueue([...figTasks('pl'), ...figTasks('opp')], () => go(startIntro)); });
}

// throw: with spirit full, a won clash that leaves him at the straw opens the meter you wear. Each one: an aim updater, a press, a release, a draw.
// Out of passes (or overdrawn) and he slips your grip.
const THROW_SWEEPS = 4;
const grade = (d, z) => d < z.black ? [1, 'perfect'] : d < z.grey ? [.7, 'clean'] : [.2, 'off balance'];
function throwZones() { const k = G.run.mods.blackK * (METERS[G.run.meter].zone || 1); return { black: TZ0.black * k, grey: TZ0.grey * k }; }
const TWIN_C = [.28, .72];
function startThrow() {
  const M = G.run.meter, mods = G.run.mods;
  G.scene = 'throw'; notesClear();
  TH = { kind: M, phase: 'aim', u: 0, dir: 1, spd: OPPd().chart.throwSpd * mods.needleK, sweeps: 0, max: THROW_SWEEPS + mods.sweeps, t: 0, z: throwZones(), stage: 0, held: false, wait: 0, marks: [] };
  if (M === 'ring') TH.spd *= .3 / (1 + .12 * mods.sweeps);
  cue('throw'); teach('throw-' + M, METERS[M].teach);
  SFX.seal(); pluck(5); buzz(20);
}
function throwAim(dt) {
  const k = TH.kind;
  if (k === 'pendulum' || k === 'twin') { const d0 = TH.dir; pingPong(TH, dt); if (TH.dir !== d0 && ++TH.sweeps >= TH.max) finishThrow(.2, 'hesitated'); }
  else if (k === 'draw') {
    if (TH.held) { TH.u += dt * TH.spd * (.3 + .9 * TH.u); if (TH.u >= 1) { TH.u = 1; finishThrow(.2, 'overdrawn'); } }
    else if ((TH.wait += dt) > 1.6 + .35 * TH.max) finishThrow(.2, 'hesitated');
  }
  else if (k === 'ring') { TH.u += dt * TH.spd; if (TH.u >= 1) finishThrow(.2, 'hesitated'); }
}
function throwTap() {
  if (TH.phase !== 'aim') return;
  const k = TH.kind;
  if (k === 'draw') { TH.held = true; return; } // the draw is let go, not tapped
  if (k === 'twin') {
    const [q, w] = grade(Math.abs(TH.u - TWIN_C[TH.stage]), TH.z); TH.marks.push(TH.u);
    if (TH.stage === 0) { TH.q1 = q; TH.stage = 1; TH.spd *= 1.3; TH.sweeps = 0; pluck(q === 1 ? 8 : 5); buzz(15); if (q < .5) finishThrow(.2, w); return; }
    const both = TH.q1 === 1 && q === 1, avg = (TH.q1 + q) / 2;
    return finishThrow(both ? 1.15 : avg, both ? 'perfect' : avg >= .5 ? 'clean' : 'off balance');
  }
  TH.marks.push(TH.u);
  const [q, w] = grade(Math.abs(TH.u - TZ0.c), TH.z); finishThrow(q, w);
}
function throwRelease() {
  if (TH.phase !== 'aim' || TH.kind !== 'draw' || !TH.held) return;
  TH.marks.push(TH.u); const [q, w] = grade(Math.abs(TH.u - TZ0.c), TH.z); finishThrow(q, w);
}
function finishThrow(q, word) {
  const mods = G.run.mods, MT = METERS[TH.kind];
  TH.phase = 'done'; TH.t = 0; TH.q = q; TH.word = word; G.spirit = mods.ember; G.hint = null;
  const [cx, cy] = contact();
  if (q >= .5) { // the mega push: he gathers, then drives through him; the ground is given at the impact
    TH.to = G.pos + ((.3 + q * .85) * MT.pow + mods.throwPow) * leverage(G.run, OPPd()); TH.hit = false; TH.dur = PUSH.dur;
    G.lastMove = 'throw'; if (q >= 1) G.bout.perfect++;
    SFX.drum(.6); buzz(20);
  } else { TH.dur = .7; G.pos -= .1; G.lastBy = 'slip'; G.lastMissT = G.now; G.combo = 0; pop(word === 'hesitated' ? 'too slow' : 'slipped', 'pl'); SFX.thud(); }
}
// the push, in throw-time: a gather (he sinks and draws back), the hit, the flight, the landing, the walk-up
const PUSH = { hit: .24, hop: .34, dur: 1.55 };
function throwImpact() {
  const MT = METERS[TH.kind], [cx, cy] = contact();
  TH.hit = true; TH.x0 = W / 2 + G.posE * LAY.travel + LAY.gap; TH.from = G.posE; // where his feet were when it landed
  G.pos = TH.to; G.lastHitT = G.now; G.hitstop = .14; G.shake = 22; buzz([90, 20, 40]);
  SFX.drum(1.5); SFX.slap(); SFX.whoosh(); SFX.drum(.9, .1);
  pop(TH.q >= 1 ? MT.word : 'thrown', 'opp', true);
  addFx({ type: 'slash', x: cx + 30, y: cy - 20, rot: .3, sc: .9, dur: 1 });
  addFx({ type: 'streak', x: cx + 70, y: cy - 30, rot: rnd(-.12, .02), sc: 1.1, dur: .6, i: 1 });
  addFx({ type: 'streak', x: cx + 40, y: cy + 25, rot: rnd(-.04, .1), sc: .8, dur: .55, i: 2 });
  splat(cx + 50, cy, 12, 1.1);
}
function throwLand() { TH.landed = true; G.shake = Math.max(G.shake, 7); SFX.thud(); buzz(25); splat(W / 2 + G.pos * LAY.travel + LAY.gap, LAY.ringY - 6, 6, .6); }

// ───────────────────────────────── effects
function addFx(f) { f.t0 = G.now; G.fx.push(f); }
function splat(x, y, n, sz) { const b = []; for (let i = 0; i < n; i++) { const a = Math.random() * 7, r = Math.random() * 46 * sz; b.push([x + Math.cos(a) * r, y + Math.sin(a) * r * .7, (1.5 + Math.random() * 5) * sz, Math.random() * 3, Math.random()]); } addFx({ type: 'splat', b, dur: 1.4 }); }
function pop(text, at = 'opp', big = false) { G.pops = [{ text, at, big, t0: G.now }]; } // one word at a time, over whoever it happened to

// ───────────────────────────────── update
function update(dt) {
  G.real = (G.real || 0) + dt;
  if (G.cue && cueP() >= 1) { G.cue = null; pluck(6, .35); buzz(12); }
  if (G.cue) dt *= 1 - .7 * cueEnv(); // slow-motion, easing in and out
  if (G.hitstop > 0) { G.hitstop -= dt; dt *= .06; } // the frame holds on impact
  else if (G.clash) { const t = G.now - G.clash.t0; if (t < CLASH.impact && t > CLASH.lean * .6) dt *= .55; } // the breath before it
  G.now += dt;
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 40);
  if (G.trans && !G.trans.done && G.now - G.trans.t0 > G.trans.dur / 2) { G.trans.done = true; G.trans.fn(); }
  if (G.trans && G.now - G.trans.t0 > G.trans.dur) G.trans = null;
  G.fx = G.fx.filter(f => G.now - f.t0 < f.dur);
  G.pops = G.pops.filter(p => G.now - p.t0 < 1.1);
  G.posE += (G.pos - G.posE) * Math.min(1, dt * (G.clash ? 4.2 : G.scene === 'throw' && TH.hit ? 3.2 : 7)); // after a push, you walk up to him
  if (G.ph) G.ph.leanE = (G.ph.leanE || 0) + ((G.ph.kind === 'input' ? clamp(G.ph.lean, -26, 20) : 0) - (G.ph.leanE || 0)) * Math.min(1, dt * 6);
  const sc = G.scene;
  if (G.wipe) { const p = (G.now - G.wipe.t0) / G.wipe.dur; if (!G.wipe.done && p >= .5) { G.wipe.done = true; G.wipe.fn(); } if (p >= 1) G.wipe = null; }
  if (sc === 'intro') {
    const t = G.now - G.st; for (const [bt, f] of INTRO_BEATS) if (t >= bt && !G.intro.done.has(bt)) { G.intro.done.add(bt); f(); }
    if (G.gate) gateUpdate(dt);
  }
  if (sc === 'bout') {
    if (G.clash) clashUpdate();
    if (G.scene === 'bout') notesUpdate(dt);
  }
  if (sc === 'throw') {
    notesUpdate(dt); // only lets the last result words fade
    if (!cueing('throw')) {
      TH.t += dt;
      if (TH.phase === 'aim') throwAim(dt);
      else if (TH.phase === 'done') {
        if (TH.to != null && !TH.hit && TH.t >= PUSH.hit) throwImpact();
        if (TH.hit && !TH.landed && TH.t >= PUSH.hit + PUSH.hop) throwLand();
        if (TH.t > TH.dur) { G.posE = G.pos; G.scene = 'bout'; if (G.pos >= 1 || G.pos <= -1) checkEnd(); else notesResume(); }
      }
    }
  }
  // danger heartbeat
  if ((sc === 'bout' || sc === 'throw') && G.pos < -.55) { G.hb = (G.hb || 0) + dt; if (G.hb > .9) { G.hb = 0; SFX.drum(.35); } }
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

// a printed label: cream slip, thick + thin rule, a small red square at the left, the words in sumi
function label(s, x, y, size, o = {}) {
  const a = o.a ?? 1; if (a <= 0) return;
  ctx.save(); ctx.font = `${o.italic === false ? '' : 'italic '}${o.weight || 500} ${size}px ${o.font || SERIF}`;
  const tw = ctx.measureText(s).width, mark = o.mark !== false, padX = size * .55, w = tw + padX * 2 + (mark ? size * .5 : 0), h = size * 1.5;
  ctx.globalAlpha = a; ctx.translate(x, y + (o.lift ?? 0)); slip(ctx, -w / 2, -h / 2, w, h, o.fill);
  if (mark) { ctx.fillStyle = `rgb(${VERMILION.join(',')})`; const m = size * .26; ctx.fillRect(-w / 2 + padX * .75, -m / 2, m, m); }
  ctx.fillStyle = o.color || PIG.sumi; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s, mark ? size * .25 : 0, 1);
  ctx.restore();
}
const q12 = t => Math.floor(t * 12) / 12; // figures step on twos

// who holds what pose: [you, him]. Momentum shows for a moment after every mark.
function sidePoses() {
  const sc = G.scene, n = G.now;
  if (sc === 'title' || sc === 'intro' || sc === 'final' || sc === 'stable' || sc === 'chanko') return ['squat', 'squat'];
  if (sc === 'result') return RS.win ? ['drive', 'fall'] : ['fall', 'drive'];
  if (sc === 'throw') {
    if (TH.phase !== 'done') return ['throwing', 'lock'];
    if (TH.q < .5) return ['reel', 'drive'];
    if (!TH.hit) return ['brace', 'lock']; // the gather
    const u = TH.t - PUSH.hit; return [u < .9 ? 'drive' : 'lock', u < .55 ? 'reel' : u < 1.05 ? 'brace' : 'lock'];
  }
  if (n - G.st < .45) return ['squat', 'squat'];
  if (G.clash) { const t = n - G.clash.t0; if (t < CLASH.impact) return t > CLASH.lean ? ['brace', 'brace'] : ['lock', 'lock']; if (t < CLASH.impact + .8) return G.clash.win ? ['drive', 'reel'] : ['reel', 'drive']; }
  if (n - G.lastHitT < .3) return ['drive', 'reel'];
  if (n - G.lastMissT < .3) return ['reel', 'drive'];
  if (G.posE < -.62) return ['brace', 'drive'];
  if (G.posE > .62) return ['drive', 'brace'];
  return ['lock', 'lock'];
}

function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const bg = G.scene === 'intro' ? BG : (G.stage || BG);
  if (bg) ctx.drawImage(bg, 0, 0); else { ctx.fillStyle = '#f2ecde'; ctx.fillRect(0, 0, cv.width, cv.height); }
  const k = S * DPR; ctx.setTransform(k, 0, 0, k, 0, 0);
  const sc = G.scene, n = G.now, tq = q12(n);
  if (sc === 'loading' || !SPR.pl || !SPR.opp || G.loading) { drawLoading(); drawTrans(); return; }
  if (sc === 'intro') { drawIntro(); drawWipe(); drawTrans(); return; } // his scroll alone, full screen

  // ── top band: the ring, side-on (shake and the throw's lean-in stay up here)
  const sh = G.shake, sx = sh ? (Math.sin(tq * 91) * sh * .6) : 0, sy = sh ? Math.cos(tq * 77) * sh * .4 : 0;
  // in a clash the ring takes the screen: the band opens down over the field and the view leans in on the pair
  const ce = camEnv(), cam = clashCam(ce), bandY = LAY.divY + ce * LAY.expand;
  if (ce) { // the field goes quiet under a wash while the ring plays
    ctx.save(); ctx.globalAlpha = ce; ctx.fillStyle = 'rgb(236,229,212)'; ctx.fillRect(0, LAY.divY - 2, W, H - LAY.divY + 2); ctx.restore();
  }
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, bandY); ctx.clip(); ctx.translate(sx, sy);
  const zc = cueEnv();
  if (zc) { const z = 1 + .12 * zc, [fx, fy] = contact(); ctx.translate(fx, fy); ctx.scale(z, z); ctx.translate(-fx, -fy); }
  if (ce) { ctx.translate(W / 2, cam.fy + cam.dy); ctx.scale(cam.z, cam.z); ctx.translate(-cam.fx, -cam.fy); ctx.drawImage(G.stage || BG, 0, 0, W, H); } // the whole print leans in, sky and all
  if (G.opp.print.rain) drawRain(LAY.ringY - 20, 1, .8);
  spr(ST.dohyo, 0, LAY.ringY - 30);
  if (G.clash) drawSkid();
  drawPair();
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

  // ── bottom band: the field
  spr(ST.div, 0, bandY - 20);
  if (sc === 'bout' || sc === 'throw') { if (ce < 1) { ctx.save(); ctx.beginPath(); ctx.rect(0, bandY, W, H - bandY); ctx.clip(); drawNotes(); ctx.restore(); } }
  if (sc === 'bout') drawTally(ce, cam);
  if (ce) drawLetterbox(ce, bandY);
  if (G.clash) drawVerdict(ce, bandY);
  if (sc === 'throw') drawThrow();
  if (sc === 'bout' && n - G.st < 1.5) drawHakkeyoi();
  if (sc === 'bout' || sc === 'throw' || sc === 'result') drawHUD();
  if (sc === 'result') drawResult();
  if (sc === 'title') drawTitle();
  if (sc === 'final') drawFinal();
  UI = [];
  if (sc === 'stable') drawStable();
  if (sc === 'chanko') drawChanko();
  frameBorder();
  drawWipe();
  drawTrans();
}

// the pair: you on the left facing right, him mirrored on the right. Where they stand is the score.
function drawPair() {
  const sc = G.scene, n = G.now, tq = q12(n), [pp, op] = sidePoses();
  let cx = W / 2 + G.posE * LAY.travel, gap = LAY.gap;
  if (sc === 'title' || sc === 'intro' || sc === 'final' || sc === 'stable' || sc === 'chanko') gap *= 1.9;
  if (sc === 'bout') { const t = clamp((n - G.st - .35) / .4); gap *= lerp(1.9, 1, t * t); }
  cx += 12 * (Math.max(0, 1 - (n - G.lastHitT) / .25) - Math.max(0, 1 - (n - G.lastMissT) / .25)); // the shove of each mark
  const ph = G.ph, C = G.clash, ct = C ? n - C.t0 : 9;
  const tension = ph && ph.kind === 'input' && ph.len ? ph.tally.length / ph.len : 0;
  const strain = sc === 'bout' ? Math.sin(tq * 29) * (C && ct < CLASH.impact ? 4 : 1.4 + 2.6 * tension) : 0;
  if (sc === 'bout' && ph) cx += ph.leanE || 0;
  if (C && ct >= CLASH.impact) { const u = ct - CLASH.impact; cx += Math.sign(C.delta) * 34 * Math.sin(Math.min(u / .5, 1) * Math.PI) * Math.exp(-u * 2.2); }
  if (C && ct < CLASH.impact) { const g = clamp((ct - CLASH.lean * .5) / (CLASH.impact - CLASH.lean * .5)); gap *= 1 + .16 * Math.sin(g * Math.PI * .92); } // they draw back… and slam
  const bs = bodyScale(G.run.mass); // you, at your size: a bigger man stands a little further back to meet him
  let px = cx - gap - (bs - 1) * 70 + strain, ox = cx + gap + strain, py = 0, oy = 0, pr = 0, orr = 0, pa = 1, oa = 1;
  if (sc === 'title') pa = oa = .35;
  if (sc === 'result') {
    const p = clamp((n - RS.t0) / 1.1);
    if (RS.win) { ox += 70 * p; oy += 90 * p * p; orr = .7 * p; oa = 1 - .6 * p; }
    else { px -= 70 * p; py += 90 * p * p; pr = -.7 * p; pa = 1 - .6 * p; }
  }
  if (sc === 'throw' && TH.phase === 'done' && TH.q >= .5) {
    if (!TH.hit) { const g = easeOut(TH.t / PUSH.hit); px -= 28 * g; py += 6 * g; pr = -.06 * g; } // he sinks and draws back
    else {
      const u = TH.t - PUSH.hit, h = clamp(u / PUSH.hop);
      ox += (G.pos - G.posE) * LAY.travel * easeOut(u / .16); // he is blasted to where the push puts him; you follow on foot
      oy -= 34 * Math.sin(h * Math.PI); orr = .32 * Math.sin(clamp(u / .7) * Math.PI) * Math.exp(-u * 1.5); // off his feet, leaning back
      px += 34 * Math.exp(-u * 5) * clamp(u / .04); pr = .08 * Math.exp(-u * 4); // the lunge through
      const sk = clamp((TH.dur - PUSH.hit - u) / .45), x1 = ox - 18; // his heels dragged across the clay once he lands
      if (h >= 1 && x1 - TH.x0 > 4) {
        ctx.save(); ctx.lineCap = 'round';
        for (let i = 0; i < 3; i++) { ctx.strokeStyle = `rgba(${INK},${(.5 - i * .13) * sk})`; ctx.lineWidth = 9 - i * 3; ctx.beginPath(); ctx.moveTo(TH.x0 + (x1 - TH.x0) * .45, LAY.ringY + i * 3); ctx.lineTo(x1, LAY.ringY + i * 3 + (i - 1)); ctx.stroke(); }
        ctx.restore();
      }
    }
  }
  for (const [x, a, s] of [[px, pa, bs], [ox, oa, 1]]) { ctx.globalAlpha = .55 * a; ctx.drawImage(ST.shadow.c, x - 75 * s, LAY.ringY - 9, 150 * s, 22); }
  ctx.globalAlpha = 1;
  fig(SPR.opp[op], ox, LAY.ringY + oy, 1, orr, true, oa, 1 + .008 * Math.sin(tq * 2.4));
  fig(SPR.pl[pp], px, LAY.ringY + py, bs, pr, false, pa, 1 + .008 * Math.sin(tq * 2.7));
}

// the clash camera: fixed on where the step happens (not on the men, so the ground they gain reads)
function clashCam(ce) {
  const C = G.clash, t = C ? G.now - C.t0 : 0, push = C ? .06 * clamp((t - CLASH.lean) / (CLASH.settle - CLASH.lean)) : 0;
  const fx = C ? C.fx + (C.to - C.from) * LAY.travel * .35 * easeOut((t - CLASH.impact) / .6) : W / 2 + G.posE * LAY.travel;
  const z = 1 + (.36 + push) * ce, m = W / (2 * z); // follow the action to the centre, but never past the print's edge
  return { fx: clamp(fx, m, W - m), fy: LAY.ringY - 120, z, dy: ce * LAY.expand * .5 };
}
const toScreen = (x, y, cam) => [W / 2 + (x - cam.fx) * cam.z, cam.fy + cam.dy + (y - cam.fy) * cam.z];
// the skid: feet dragged across the clay from where the step began
function drawSkid() {
  const C = G.clash, t = G.now - C.t0; if (t < CLASH.impact) return;
  const a = clamp((CLASH.dur - t) / .5), off = (C.win ? 1 : -1) * LAY.gap * .9; // the loser's feet drag
  const x0 = W / 2 + C.from * LAY.travel + off - Math.sign(C.delta) * 22, x1 = W / 2 + G.posE * LAY.travel + off, y = LAY.ringY + 2;
  if (Math.abs(x1 - x0) < 2) return;
  ctx.save(); ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) { ctx.strokeStyle = `rgba(${INK},${(.55 - i * .14) * a})`; ctx.lineWidth = 10 - i * 3; ctx.beginPath(); ctx.moveTo(x0, y + i * 3 - 2); ctx.lineTo(x1, y + i * 3 - 2 + (i - 1)); ctx.stroke(); }
  ctx.restore();
}
// the phrase's tally: one slot per mark, sitting on the clay face. Filled as you play; in the clash they fly up into the pair.
function drawTally(ce, cam) {
  const ph = G.ph; if (!ph || !ph.len) return;
  const C = G.clash, ct = C ? G.now - C.t0 : -1, n = ph.len, sp = 30, y = LAY.tallyY, x0 = W / 2 - (n - 1) * sp / 2;
  const [tx, ty] = toScreen(W / 2 + G.posE * LAY.travel, LAY.ringY - 120, cam);
  const fadeIn = clamp((G.now - ph.t0) / .3);
  const spare = ph.spare || 0, gc = goodCost(G.run, OPPd()), bad = phraseBad(ph, gc);
  if (!C) {
    paperWash(W / 2, y, (n * sp) / 2 + 40, 20, .8 * fadeIn);
    if (ph.built && spare - bad < 1 - 1e-6) { // one more slip breaks it: the wash blushes
      ctx.save(); ctx.globalAlpha = fadeIn * (.1 + .06 * Math.sin(G.now * 7)); ctx.fillStyle = `rgb(${VERMILION.join(',')})`;
      ctx.beginPath(); ctx.ellipse(W / 2, y, (n * sp) / 2 + 30, 18, 0, 0, 7); ctx.fill(); ctx.restore();
    }
  }
  const esc = stakes(G.clashN || 0);
  if (!C && esc > 1 && ph.len) { // the stakes, stamped beside the tally as the phrase opens
    const age = G.now - (ph.builtT || ph.t0), z = 1 + 1.2 * Math.max(0, 1 - age / .3), hot = esc >= 2;
    ctx.save(); ctx.translate(x0 + (n - 1) * sp + 44, y + 1); ctx.scale(z, z);
    ctx.globalAlpha = fadeIn * clamp(age * 6); ctx.font = `600 ${hot ? 32 : 27}px ${SC}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = hot ? `rgb(${VERMILION.join(',')})` : PIG.sumi; ctx.fillText('×' + +esc.toFixed(2), 0, 0); ctx.restore();
  }
  if (!C && spare) { // the misses he'll let go, as faint strokes waiting beside the tally; a good he's strict about eats part of one
    const left = Math.max(0, spare - bad);
    ctx.save(); ctx.strokeStyle = `rgb(${INK})`; ctx.lineCap = 'round'; ctx.lineWidth = 4;
    for (let i = 0; i < Math.ceil(left - 1e-6); i++) { const x = x0 - 34 - i * 24, d = 7; ctx.globalAlpha = fadeIn * .3 * Math.min(1, left - i); ctx.beginPath(); ctx.moveTo(x - d, y - d); ctx.lineTo(x + d, y + d); ctx.moveTo(x + d, y - d); ctx.lineTo(x - d, y + d); ctx.stroke(); }
    ctx.restore();
  }
  let missN = 0;
  for (let i = 0; i < n; i++) {
    const r = ph.tally[i]; let x = x0 + i * sp, yy = y, s = 1, a = fadeIn;
    if (C) { // gather, then fly into the contact point and vanish on impact
      const hold = ph.broke != null ? .28 : .08; // a broken phrase holds a beat, so you see which mark did it
      const f = clamp((ct - hold - i * .04) / (CLASH.impact - hold - .04)), e = f * f;
      if (ct >= CLASH.impact) continue;
      x = lerp(x, tx, e); yy = lerp(y, ty, e) - Math.sin(f * Math.PI) * 60; s = 1 - .5 * e;
    }
    if (!r) { if (C) continue; const pi = backOut((G.now - (ph.builtT || ph.t0) - i * .06) / .22); if (pi > 0) inkRing(x, yy, 9 * pi, 2, .45 * a); continue; } // a broken phrase's unplayed marks are gone
    const brk = ph.broke === i, age = G.now - r.t, pop = (1 + .6 * Math.max(0, 1 - age / .2)) * (brk ? 1.5 + .15 * Math.sin(G.now * 14) : 1);
    if (brk) { ctx.save(); ctx.globalAlpha = a * .3; ctx.fillStyle = `rgb(${VERMILION.join(',')})`; ctx.beginPath(); ctx.arc(x, yy, 17 * s * pop, 0, 7); ctx.fill(); ctx.restore(); } // the mark that broke it
    if (r.q === 'miss') { // a miss he lets go is struck in ink; past that, in red
      const spared = missN++ < spare && !brk;
      ctx.save(); ctx.globalAlpha = a * (spared ? .55 : 1); ctx.strokeStyle = spared ? `rgb(${INK})` : `rgb(${VERMILION.join(',')})`; ctx.lineCap = 'round'; ctx.lineWidth = 5 * s;
      const d = 9 * s * pop; ctx.beginPath(); ctx.moveTo(x - d, yy - d); ctx.lineTo(x + d, yy + d); ctx.moveTo(x + d, yy - d); ctx.lineTo(x - d, yy + d); ctx.stroke(); ctx.restore();
    } else {
      blot(ctx, x, yy, (r.q === 'perfect' ? 10 : 7) * s * pop, .9 * a, 0, 1, i + 60);
      if (r.q === 'good' && gc > .05) { // he counts it against you: a thin red cut through the blot
        ctx.save(); ctx.globalAlpha = a * (brk ? 1 : Math.min(1, .35 + gc * .65)); ctx.strokeStyle = `rgb(${VERMILION.join(',')})`; ctx.lineCap = 'round'; ctx.lineWidth = (brk ? 4.5 : 3) * s;
        const d = 10 * s * pop; ctx.beginPath(); ctx.moveTo(x - d, yy + d * .6); ctx.lineTo(x + d, yy - d * .6); ctx.stroke(); ctx.restore();
      }
    }
  }
}
// cinema bars: sumi bands close in at the top and along the band's edge
function drawLetterbox(ce, bandY) {
  const h = 34 * ce;
  ctx.save(); ctx.fillStyle = `rgba(${INK},.96)`;
  ctx.fillRect(0, 0, W, h);
  ctx.fillRect(0, bandY - 4, W, 10 * ce + 4);
  ctx.restore();
}
// what the phrase was worth, called over the ring as the step lands
function drawVerdict(ce, bandY) {
  const C = G.clash, t = G.now - C.t0, ph = G.ph, y0 = bandY + 54;
  const words = { flawless: ['一気', 'in one breath'], push: ['寄り', 'he gives ground'], broken: ['崩れ', ph && ph.brokeQ === 'good' ? 'too loose — he wants clean strokes' : 'one miss too many'] }[C.kind];
  const red = !C.win, col = red ? `rgb(${VERMILION.join(',')})` : undefined;
  // before the hit: the tally read out
  if (t >= CLASH.impact) {
    const age = t - CLASH.impact, a = clamp(age * 8) * clamp((CLASH.dur - .2 - t) / .3) * ce, z = 1 + .5 * Math.max(0, 1 - age / .18);
    ctx.save(); ctx.translate(W / 2, y0); ctx.scale(z, z);
    ctx.globalAlpha = a; ctx.font = `68px ${CAL}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = red ? `rgb(${VERMILION.join(',')})` : PIG.sumi; ctx.fillText(words[0], 0, 0); ctx.restore();
    label(words[1], W / 2, y0 + 62, FS.m, { a, weight: 600, color: col, mark: !red });
    const thr = throwReady(C);
    const edge = C.to <= -1 ? 'out of the ring' : C.to >= 1 ? 'he goes over the straw' : thr ? 'he\'s at the straw — throw!' : C.to <= -.66 ? 'your heel is on the straw' : C.to >= .66 ? 'his heel is on the straw' : '';
    if (edge) txt(edge, W / 2, y0 + 104, thr ? FS.m : FS.s, { a: a * (.65 + .35 * Math.sin(G.now * 12)), weight: 600, color: C.to < 0 || thr ? `rgb(${VERMILION.join(',')})` : undefined });
  }
  ringTrack(y0 + 140, ce * clamp((t - .1) / .25), C);
}
// the ring from above, flattened to a line: your straw, his straw, and where the two of you stand
function ringTrack(y, a, C) {
  if (a <= 0) return;
  const x0 = 70, x1 = W - 70, X = p => lerp(x0, x1, (clamp(p, -1, 1) + 1) / 2), t = G.now - C.t0;
  ctx.save(); ctx.globalAlpha = a; ctx.lineCap = 'round';
  ctx.strokeStyle = `rgba(${INK},.35)`; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
  for (const [x, red] of [[x0, true], [x1, false]]) { ctx.fillStyle = red ? `rgb(${VERMILION.join(',')})` : PIG.sumi; ctx.fillRect(x - 3, y - 12, 6, 24); }
  ctx.fillStyle = PIG.sumi; ctx.fillRect(W / 2 - 1, y - 6, 2, 12);
  const xf = X(C.from), xn = X(G.posE);
  if (t >= CLASH.impact && Math.abs(xn - xf) > 1) { // the ground gained or given, brushed between the two
    ctx.strokeStyle = C.win ? `rgba(${INK},.85)` : `rgba(${VERMILION.join(',')},.9)`; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(xf, y); ctx.lineTo(xn, y); ctx.stroke();
  }
  inkRing(xf, y, 7, 2, .4); blot(ctx, xn, y, 9, .95, 0, 1, 77);
  ctx.restore();
}

function drawHUD() {
  const n = G.now, op = OPPd();
  // the two ends of the ring: yours on the left, his on the right
  // his title slip, top right, tabbed in his colour
  const ce = camEnv();
  { const cx = W - 44, w = 50, y0 = 22 - ce * 260, ks = 30, h = op.kanji.length * ks * 1.04 + 30;
    slip(ctx, cx - w / 2, y0, w, h); ctx.fillStyle = op.look.mawashi; ctx.fillRect(cx - w / 2 + 6, y0 + 6, w - 12, 8);
    ctx.fillStyle = PIG.sumi; ctx.font = `${ks}px ${CAL}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    [...op.kanji].forEach((c, i) => ctx.fillText(c, cx, y0 + 20 + ks * .55 + i * ks * 1.04)); }
  // spirit: three pips at the head of the scroll
  if (ce < .05) {
    if (G.spirit >= 100 && G.scene === 'bout') { // full: the pips glow red, waiting for him to reach the straw
      ctx.save(); ctx.globalAlpha = .28 + .14 * Math.sin(n * 6); ctx.fillStyle = `rgb(${VERMILION.join(',')})`;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(W / 2 + (i - 1) * 34, 40, 15, 0, 7); ctx.fill(); }
      ctx.restore();
    }
    for (let i = 0; i < 3; i++) { const f = Math.max(0, Math.min(1, G.spirit / (100 / 3) - i)); blot(ctx, W / 2 + (i - 1) * 34, 40, 4 + 7 * f, .35 + .6 * f, 0, 1, i + 30); }
  }
  // the unbroken chain of marks
  if (G.combo >= 3 && G.scene === 'bout' && !ce) txt(String(G.combo), 30, 42, 40, { align: 'left', font: SC, italic: false, weight: 600, a: .85 });
  // first-time instruction
  if (G.hint && n - G.hint.t < 2.4) { const a = Math.min(1, (n - G.hint.t) * 6) * Math.min(1, (2.4 - (n - G.hint.t)) * 3); label(G.hint.text, W / 2, LAY.hintY, FS.s, { a, lift: -6 * (1 - Math.min(1, (n - G.hint.t) * 6)) }); }
  // one word, rising off whoever it happened to
  for (const p of G.pops) {
    const age = n - p.t0; if (age > .8) continue;
    const a = Math.min(1, age * 14) * Math.min(1, (.8 - age) / .25), x = W / 2 + G.posE * LAY.travel + (p.at === 'pl' ? -1 : 1) * LAY.gap, y = LAY.ringY - 215 - age * 24;
    label(p.text, x, y, p.big ? 32 : 26, { a, weight: 600, mark: p.at !== 'pl' });
  }
}
function drawHakkeyoi() {
  const t = G.now - G.st, a = clamp(t * 4) * clamp((1.5 - t) * 3), y = (LAY.fieldY0 + LAY.fieldY1) / 2;
  label('hakkeyoi!', W / 2, y, 44, { a, weight: 600, lift: -10 * (1 - clamp(t * 4)) });
}

// the throw meter, shown across the middle of the field
function sprIn(s, x, y) { const r = Math.min(1, cueP() / .4); if (r >= 1) return spr(s, x, y); ctx.drawImage(s.c, 0, 0, s.c.width * r, s.c.height, x, y, s.w * r, s.h); }
function needle(u, y) {
  const p = cueP(), a = G.cue ? Math.max(0, Math.min(1, (p - .3) / .2)) : 1; if (!a) return;
  const q = G.cue ? Math.max(0, (p - .55) / .45) : 0, x = bx(u) + (q ? Math.sin(G.real * 70) * 1.6 * q : 0);
  if (q) blot(ctx, x, y + 40, 5 + 9 * q, .22 * q, 0, 1, 41); // ink gathering at the needle: it is about to go
  ctx.globalAlpha = a; ctx.strokeStyle = `rgba(${INK},.95)`; ctx.lineCap = 'round'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x, y + 24); ctx.lineTo(x, y + 56); ctx.stroke(); ctx.globalAlpha = 1;
}
const stripWash = y => { paperWash(W / 2, y + 40, 270, 38, .98); paperWash(W / 2, y + 40, 230, 26, .95); };
function drawThrow() {
  const k = TH.kind, y = LAY.barY;
  if (k === 'ring') return drawRingMeter();
  stripWash(y);
  sprIn(barFor(k === 'twin' ? TWIN_C : [TZ0.c], TH.z), 0, y);
  TH.marks.forEach((u, i) => blot(ctx, bx(u), y + 40, 7, .75, 0, 1, 9 + i)); // where you struck
  if (k === 'twin' && TH.phase === 'aim') { const c = TWIN_C[TH.stage]; ctx.fillStyle = `rgb(${VERMILION.join(',')})`; ctx.fillRect(bx(c) - 5, y + 8, 10, 10); } // the black you're after
  if (k === 'draw' && TH.phase === 'aim') { // the drawn length, brushed behind the needle
    if (TH.held) { ctx.save(); ctx.strokeStyle = `rgba(${VERMILION.join(',')},.55)`; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(bx(0), y + 62); ctx.lineTo(bx(TH.u), y + 62); ctx.stroke(); ctx.restore(); }
    else if (!G.cue) txt('press and hold', W / 2, y + 90, FS.s, { a: .6 + .3 * Math.sin(G.now * 6) });
  }
  if (TH.phase !== 'done') needle(TH.u, y);
}
// the closing ring: a ring of ink falls in on the seal; the black band is where to strike
function drawRingMeter() {
  const { x, y } = LAY.seal, R0 = 190, rAt = u => R0 * (1 - u), z = TH.z, a = G.cue ? clamp(cueP() / .4) : 1;
  paperWash(x, y, 230, 230, .95 * a);
  const s = ST.seals['投']; ctx.globalAlpha = a; ctx.drawImage(s.c, x - 34, y - 34, 68, 68); ctx.globalAlpha = 1;
  ctx.save(); ctx.globalAlpha = a; // the target band: grey margin, black core
  ctx.strokeStyle = `rgba(${INK},.25)`; ctx.lineWidth = rAt(TZ0.c - z.grey) - rAt(TZ0.c + z.grey); ctx.beginPath(); ctx.arc(x, y, rAt(TZ0.c), 0, 7); ctx.stroke();
  ctx.strokeStyle = `rgba(${INK},.8)`; ctx.lineWidth = rAt(TZ0.c - z.black) - rAt(TZ0.c + z.black); ctx.beginPath(); ctx.arc(x, y, rAt(TZ0.c), 0, 7); ctx.stroke();
  ctx.restore();
  if (TH.phase === 'aim' && !G.cue) { ctx.strokeStyle = `rgb(${VERMILION.join(',')})`; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, y, Math.max(1, rAt(TH.u)), 0, 7); ctx.stroke(); }
  for (const u of TH.marks) inkRing(x, y, rAt(u), 6, .6);
}

function drawLoading() {
  const p = G.loadDone / Math.max(1, G.loadTotal);
  vtxt('墨を磨る', W / 2, H * .3, 52, .8);
  ctx.strokeStyle = `rgba(${INK},.85)`; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(W / 2 - 110, H * .58); ctx.lineTo(W / 2 - 110 + 220 * p, H * .58 - 3 * Math.sin(p * 3)); ctx.stroke();
  txt('grinding the ink…', W / 2, H * .63, FS.m, { a: .85 });
}
const easeOut = t => 1 - Math.pow(1 - clamp(t), 3);
const backOut = t => { t = clamp(t); return 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2); };
function reveal(s, x, y, w, h, r) { r = clamp(r); if (r > 0) ctx.drawImage(s.c, 0, 0, s.c.width * r, s.c.height, x, y, w * r, h); }
// ── the intro is a woodblock print: key block (border) first, then each colour block lands, then he does
const SHEET = () => ({ x0: 10, y0: 10, x1: W - 10, y1: H - 10 });
function bakeIntroPrint(P) {
  const oi = P.seed, k = S * DPR, cw = cv.width, ch = cv.height, sh = SHEET(), fy = Math.round(H * .69);
  const out = {}, mk2 = () => { const c = mkCanvas(cw, ch); return [c, c.getContext('2d')]; };
  { // sky: a bokashi wiped down from the top, mist bands left as paper
    const [c, x] = mk2();
    bokashi(x, sh.x0 * k, sh.y0 * k, sh.x1 * k, H * P.to * k, P.sky, P.a[0], P.a[1], { rough: 26 * k, seed: oi * 7 + 3, col2: P.sky2 });
    for (const [u, v, w, h] of P.mist) kasumiCut(x, W * u * k, H * v * k, W * w * k, h * k * 2);
    out.sky = inkify(c, { grain: .14, baren: .55, speck: .28, s: k * .8, seed: oi + 1 });
  }
  if (P.sun) { // one red: the sun rising behind his head
    const [c, x] = mk2(), R = 92 * k, cx = W * .6 * k, cy = H * .25 * k;
    x.fillStyle = P.sun; x.beginPath();
    for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, r = R * (1 + (vnoise(i * .7 + oi) - .5) * .02); i ? x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r) : x.moveTo(cx + r, cy); }
    x.fill(); kasumiCut(x, W * .3 * k, H * .3 * k, W * .5 * k, 36 * k);
    out.sun = inkify(c, { grain: .1, baren: .4, speck: .25, s: k * .8, seed: oi + 9 });
  }
  { // ground: the clay of the dohyō, its top edge wiped
    const [c, x] = mk2();
    bokashi(x, sh.x0 * k, (fy - 40) * k, sh.x1 * k, (fy - 8) * k, PIG.clay, 0, .95, { rough: 6 * k, seed: oi + 11 });
    x.fillStyle = PIG.clay; x.globalAlpha = .95; x.fillRect(sh.x0 * k, (fy - 8) * k, (sh.x1 - sh.x0) * k, (sh.y1 - fy + 8) * k);
    out.ground = inkify(c, { grain: .2, baren: .5, speck: .3, s: k * .8, seed: oi + 17 });
  }
  return out;
}
// rain: two sets of fine lines at slightly different angles, stepping at 12 fps
function drawRain(yMax, a, d) {
  const tq = q12(G.now); ctx.save(); ctx.strokeStyle = PIG.sumi; ctx.lineCap = 'butt';
  for (let set = 0; set < 2; set++) {
    const ang = set ? 1.36 : 1.44, dx = Math.cos(ang), dy = Math.sin(ang), R = mulberry(71 + set + Math.floor(tq * 12) * 2);
    ctx.globalAlpha = a * (set ? .22 : .32); ctx.lineWidth = set ? .9 : 1.2; ctx.beginPath();
    for (let i = 0; i < 70 * d; i++) { const x = R() * (W + 200) - 100, y = R() * yMax - 30, l = 40 + R() * 70; ctx.moveTo(x, y); ctx.lineTo(x + dx * l, Math.min(yMax, y + dy * l)); }
    ctx.stroke();
  }
  ctx.restore();
}
// the stage during play: his impression's sky printed over the landscape (baked into one paper, no per-frame cost)
function bakeStage(P) {
  const oi = P.seed, k = S * DPR, cw = cv.width, ch = cv.height, rY = LAY.ringY;
  const out = mkCanvas(cw, ch), ox = out.getContext('2d'); ox.drawImage(BG, 0, 0);
  const sky = mkCanvas(cw, ch), x = sky.getContext('2d');
  bokashi(x, 0, 0, cw, (rY - 30) * k, P.sky, P.a[0] * .85, 0, { rough: 18 * k, seed: oi * 7 + 5, col2: P.sky2 });
  kasumiCut(x, W * .7 * k, (rY - 118) * k, W * .55 * k, 26 * k); kasumiCut(x, W * .25 * k, (rY - 190) * k, W * .5 * k, 20 * k);
  inkify(sky, { grain: .12, baren: .5, speck: .25, s: k * .8, seed: oi + 21 });
  ox.globalCompositeOperation = 'multiply'; ox.drawImage(sky, 1.5 * k, -k);
  if (P.sun) {
    const sun = mkCanvas(cw, ch), y = sun.getContext('2d'), R = 64 * k;
    y.fillStyle = P.sun; y.beginPath(); y.arc(W / 2 * k, (rY - 205) * k, R, 0, 7); y.fill();
    kasumiCut(y, W * .5 * k, (rY - 190) * k, W * .5 * k, 20 * k);
    inkify(sun, { grain: .1, baren: .4, speck: .25, s: k * .8, seed: oi + 29 });
    ox.drawImage(sun, -1.2 * k, 1.3 * k);
  }
  return out;
}
// the whole screen is one sheet: a thick + thin rule just inside the edge (it crops the ring, as prints do)
function frameBorder() {
  ctx.save(); ctx.strokeStyle = PIG.sumi; ctx.lineWidth = 3.4; ctx.strokeRect(8, 8, W - 16, H - 16);
  ctx.lineWidth = 1.2; ctx.strokeRect(3, 3, W - 6, H - 6); ctx.restore();
}
function sheetBorder() { // the key block: thick + thin ink rule
  const s = SHEET();
  ctx.strokeStyle = PIG.sumi; ctx.lineWidth = 3.4; ctx.strokeRect(s.x0 + 12, s.y0 + 12, s.x1 - s.x0 - 24, s.y1 - s.y0 - 24);
  ctx.lineWidth = 1.2; ctx.strokeRect(s.x0 + 6, s.y0 + 6, s.x1 - s.x0 - 12, s.y1 - s.y0 - 12);
}
function drawIntro() {
  const n = G.now - G.st, op = OPPd(), I = G.intro, tq = q12(G.now), P = op.print, B = G.introPrint, k = S * DPR, s = SHEET();
  // the mount behind the sheet, then the sheet itself
  ctx.fillStyle = PIG.mount; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(60,45,25,.25)'; ctx.fillRect(s.x0 + 3, s.y0 + 4, s.x1 - s.x0, s.y1 - s.y0);
  ctx.save(); ctx.beginPath(); ctx.rect(s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0); ctx.clip();
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(BG, 0, 0); ctx.setTransform(k, 0, 0, k, 0, 0);
  const sh = n > .45 ? 12 * Math.max(0, 1 - (n - .45) / .45) : 0;
  if (sh) ctx.translate(Math.sin(tq * 91) * sh, Math.cos(tq * 77) * sh * .6);
  // colour blocks, one after another, each a little out of register
  if (B) {
    stampBlock(ctx, B.sky, n / .4, [1.5 * k, -1 * k]);
    if (B.sun) stampBlock(ctx, B.sun, (n - .18) / .3, [-1.2 * k, 1.3 * k], [-6, 5]);
    stampBlock(ctx, B.ground, (n - .3) / .3, [1 * k, 1.4 * k]);
  }
  ctx.setTransform(k, 0, 0, k, 0, 0); if (sh) ctx.translate(Math.sin(tq * 91) * sh, Math.cos(tq * 77) * sh * .6);
  const fx = W * .6, fy = Math.round(H * .69), cy = fy - 270;
  if (P.rain) drawRain(fy - 40, clamp((n - .3) / .4), 1);
  // he lands, flinging ink (the brush stays the action)
  const kk = easeOut((n - .25) / .2);
  if (kk > 0) {
    ctx.globalAlpha = .7 * kk; ctx.drawImage(ST.shadow.c, fx - 190, fy - 26, 380, 54); ctx.globalAlpha = 1;
    for (const [ang, d, r, dl] of I.b) { const g = easeOut((n - .45 - dl) / .12); if (g > 0) blot(ctx, fx + Math.cos(ang) * d * (.6 + .4 * g), cy + 60 + Math.sin(ang) * d * .8 * (.6 + .4 * g), r * g, .85, 0, 1, ang * 10); }
    fig(SPR.opp.front, fx, fy, lerp(1.4, .94, kk) + .006 * n, 0, false, kk, 1 + .01 * Math.sin(tq * 2.4));
  }
  // the title cartouche: a cream slip drops in, his name is brushed into it, then the seal stamps beside it
  const cx = 70, cy0 = 34, cw = 92, ssz = 26, ksz = 62, tabH = [...P.series].length * ssz * 1.06 + 22, slipH = tabH + op.kanji.length * ksz * 1.04 + 28;
  const ca = easeOut((n - .5) / .2);
  if (ca) {
    ctx.save(); ctx.globalAlpha = ca; ctx.translate(0, -14 * (1 - ca));
    slip(ctx, cx - cw / 2, cy0, cw, slipH);
    ctx.fillStyle = PIG.beniL; ctx.fillRect(cx - cw / 2 + 6, cy0 + 6, cw - 12, tabH - 6);
    ctx.strokeStyle = PIG.sumi; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(cx - cw / 2 + 5, cy0 + tabH); ctx.lineTo(cx + cw / 2 - 5, cy0 + tabH); ctx.stroke();
    ctx.fillStyle = PIG.sumi; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `${ssz}px ${CAL}`; [...P.series].forEach((c, i) => ctx.fillText(c, cx, cy0 + 12 + ssz * .55 + i * ssz * 1.06));
    [...op.kanji].forEach((c, i) => {
      const t = clamp((n - .6 - i * .2) / .16); if (!t) return;
      const z = lerp(1.7, 1, easeOut(t));
      ctx.save(); ctx.translate(cx, cy0 + tabH + 14 + ksz * .55 + i * ksz * 1.04); ctx.scale(z, z); ctx.globalAlpha = t * ca;
      ctx.font = `${ksz}px ${CAL}`; ctx.fillText(c, 0, 0); ctx.restore();
    });
    ctx.restore();
  }
  const st1 = clamp((n - 1.05) / .2);
  if (st1) { const z = 64 * lerp(1.35, 1, easeOut(st1)); ctx.globalAlpha = Math.min(1, st1 * 3); if (op.seal) ctx.drawImage(op.seal.c, cx + cw / 2 + 6, cy0 + slipH - 64 + (64 - z) / 2, z, z); ctx.globalAlpha = 1; }
  ctx.restore();
  sheetBorder();
  // the plate: a horizontal cartouche with which bout, his name, what he is, how he fights
  const y0 = Math.round(H * .71), pa = easeOut((n - .9) / .3);
  if (pa) {
    ctx.save(); ctx.globalAlpha = pa; ctx.translate(0, 10 * (1 - pa));
    slip(ctx, 30, y0 - 10, W - 60, Math.min(206, H - 52 - y0));
    ctx.restore();
    const ch = op.champ; // a title bout: his rank, in red
    txt(ch ? `bout ${G.run.bout + 1} · ${ch.rank} ${ch.kanji} · title bout` : `bout ${G.run.bout + 1}`, 52, y0 + 16, FS.s, { align: 'left', a: pa * .85, mark: true, weight: ch ? 600 : undefined, color: ch ? `rgb(${VERMILION.join(',')})` : undefined });
  }
  const na = easeOut((n - 1.0) / .3);
  if (na) txt(op.name, lerp(10, 52, na), y0 + 58, 62, { align: 'left', a: na, italic: false, font: SC, weight: 600 });
  if (pa) { ctx.fillStyle = op.look.mawashi; ctx.globalAlpha = .9 * na; ctx.fillRect(52, y0 + 84, 150 * clamp((n - 1.15) / .25), 5); ctx.globalAlpha = 1; } // his colour, as a printed rule
  // as the practice tray rises over the plate, what his name means (and a champion's warnings) lifts onto a strip just above it
  const warns = op.champ ? op.champ.abil.map(id => CHAMP_ABIL[id].warn) : [];
  const lift = n > GATE_T - .3 ? easeOut((n - GATE_T + .3) / .35) : 0, capH = 44 + 30 * warns.length, capY = trayTop() - capH - 6;
  if (lift) { ctx.save(); ctx.globalAlpha = lift; slip(ctx, 30, capY, W - 60, capH); ctx.restore(); }
  const lineY = lerp(y0 + 112, capY + 24, lift);
  const ea = easeOut((n - 1.3) / .3); if (ea) txt(op.line, 52, lineY, FS.s, { align: 'left', a: ea * .9 });
  if (op.champ && ea) { // a champion: a red seal stamped in the print's corner for each of his tricks, and what each one means
    op.champ.abil.forEach((id, i) => {
      const t = easeOut((n - 1.3 - i * .25) / .3); if (!t) return;
      const sx = W - 78, sy = 78 + i * 76, z = 1 + .8 * Math.max(0, 1 - (n - 1.3 - i * .25) / .2);
      ctx.save(); ctx.globalAlpha = t; ctx.translate(sx, sy); ctx.scale(z, z); ctx.rotate(-.06 + i * .09);
      ctx.fillStyle = `rgb(${VERMILION.join(',')})`; ctx.fillRect(-30, -30, 60, 60);
      ctx.fillStyle = PIG.cream; ctx.font = `40px ${CAL}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(CHAMP_ABIL[id].kanji, 0, 2); ctx.restore();
      txt(warns[i], 52, lerp(y0 + 142 + 26 * i, capY + 56 + 30 * i, lift), FS.s, { align: 'left', a: t, weight: 600, color: `rgb(${VERMILION.join(',')})` });
    });
  }
  if (G.gate || n > GATE_T) drawGate(n);
}
// the practice tray: his marks, one at a time. New ones are tagged 新 with their name.
function drawGate(n) {
  const g = G.gate, op = OPPd(), top = trayTop(), r = easeOut((n - GATE_T + .3) / .35); if (r <= 0) return;
  const y = lerp(H + 10, top, r);
  ctx.save(); ctx.fillStyle = 'rgba(60,45,25,.25)'; ctx.fillRect(25, y + 4, W - 50, H - y); ctx.restore();
  slip(ctx, 22, y, W - 44, H - 22 - y);
  ctx.fillStyle = op.look.mawashi; ctx.fillRect(28, y + 6, W - 56, 6);
  txt(op.name, 44, y + 40, 30, { align: 'left', italic: false, font: SC, weight: 600 });
  // how he measures up against you: 重 his weight vs your strength, 力 his power vs your body, 速 his pace vs your eye
  const pips = (lab, r, x) => { const v = clamp(Math.round((r - .85) / .2) + 1, 1, 5); txt(lab, x, y + 80, 26, { font: CAL, italic: false, a: .85 }); for (let i = 0; i < 5; i++) blot(ctx, x + 24 + i * 12, y + 81, i < v ? 4.5 : 2.6, i < v ? (v >= 4 ? .95 : .8) : .25, 0, 1, i + v * 5); };
  const R = G.run; pips('重', 1 / leverage(R, op), W - 392); pips('力', 1 / footing(R, op), W - 300); pips('速', tempo(R, op), W - 208);
  { const gc = goodCost(R, op), v = gc < .05 ? 0 : clamp(Math.ceil(gc * 5), 1, 5), x = W - 116; // 正: how much a good stroke costs you against him
    txt('正', x, y + 80, 26, { font: CAL, italic: false, a: .85, color: hasAbil(op, 'clean') ? `rgb(${VERMILION.join(',')})` : undefined });
    for (let i = 0; i < 5; i++) blot(ctx, x + 24 + i * 12, y + 81, i < v ? 4.5 : 2.6, i < v ? (v >= 4 ? .95 : .8) : .25, 0, 1, i + v * 5 + 40); }
  if (!g) return;
  // one pip per mark: filled as you play it
  for (let i = 0; i < g.list.length; i++) { const x = W - 50 - (g.list.length - 1 - i) * 24; if (i < g.i) blot(ctx, x, y + 40, 8, .9, 0, 1, i + 90); else inkRing(x, y + 40, 7, 2.5, i === g.i ? .8 : .35); }
  if (!g.on && !g.doneT) return;
  const m = g.list[Math.min(g.i, g.list.length - 1)], isNew = op.newMechs.includes(m);
  if (!g.doneT && isNew) { // 新: the new mark's name, stamped
    ctx.fillStyle = `rgb(${VERMILION.join(',')})`; ctx.fillRect(44, y + 66, 26, 26);
    ctx.fillStyle = PIG.cream; ctx.font = `20px ${CAL}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('新', 57, y + 80);
    txt(MECH_NAME[m], 80, y + 79, FS.m, { align: 'left', weight: 600 });
  }
  if (g.miss && G.now - g.miss < .6) txt('again', W - 60, y + 112, FS.m, { align: 'right', weight: 600, a: 1 - (G.now - g.miss) / .6, color: `rgb(${VERMILION.join(',')})` });
  ctx.save(); ctx.beginPath(); ctx.rect(22, y + 50, W - 44, H - 72 - y); ctx.clip(); drawNotes(); ctx.restore();
  if (g.doneT) label('hakkeyoi!', W / 2, (G.gateField.y0 + G.gateField.y1) / 2, 40, { a: clamp((G.now - g.doneT) * 5), weight: 600 });
}
// the ink curtain: a ragged-edged wash sweeps across left to right, then pulls away off the right
function drawWipe() {
  if (!G.wipe) return;
  const p = clamp((G.now - G.wipe.t0) / G.wipe.dur), io = t => t < .5 ? 2 * t * t : 1 - Math.pow(2 - 2 * t, 2) / 2;
  const lead = p < .5 ? io(p * 2) : 1, tail = p < .5 ? 0 : io((p - .5) * 2);
  const X = (u, y) => lerp(-280, W + 280, u) + (vnoise(y * .016 + 3) - .5) * 120 + (vnoise(y * .045 + 9) - .5) * 16 - (y - H / 2) * .25;
  ctx.save(); ctx.fillStyle = `rgba(${INK},.99)`; ctx.beginPath();
  for (let y = -20; y <= H + 20; y += 6) ctx.lineTo(X(lead, y), y);
  for (let y = H + 20; y >= -20; y -= 6) ctx.lineTo(X(tail, y), y);
  ctx.closePath(); ctx.fill();
  // dry bristles dragged out at both edges
  ctx.strokeStyle = `rgb(${INK})`; ctx.lineCap = 'round';
  for (let i = 0; i < 40; i++) {
    const y = (i + .5) / 40 * H + (vnoise(i * 3.7) - .5) * 20, l = 30 + vnoise(i * 1.9 + 5) * 110;
    ctx.globalAlpha = .35 + .4 * vnoise(i * 2.3); ctx.lineWidth = 1.5 + vnoise(i * 4.1) * 4;
    if (lead < 1) { const x = X(lead, y); ctx.beginPath(); ctx.moveTo(x - 4, y); ctx.lineTo(x + l, y + (vnoise(i) - .5) * 6); ctx.stroke(); }
    if (tail > 0) { const x = X(tail, y); ctx.beginPath(); ctx.moveTo(x + 4, y); ctx.lineTo(x - l * .8, y + (vnoise(i + 9) - .5) * 6); ctx.stroke(); }
  }
  if (lead < 1) for (let i = 0; i < 14; i++) { const y = vnoise(i * 5.1 + 2) * H; blot(ctx, X(lead, y) + 40 + vnoise(i * 3.3) * 120, y, 2 + vnoise(i * 7.7) * 7, .8, 0, 1, i); }
  ctx.restore();
}
function drawResult() {
  const n = G.now - RS.t0, cy = (LAY.fieldY0 + LAY.fieldY1) / 2 - 60;
  if (n > .5) {
    if (!RS.stamped) { RS.stamped = true; SFX.seal(); }
    const s = ST.seals[RS.win ? '勝' : '負'], z = 150 * (1 + Math.max(0, .5 - (n - .5)) * .6);
    slip(ctx, W / 2 - 170, cy - 96, 340, 312);
    ctx.fillStyle = (RS.win ? playerLook() : OPPd().look).mawashi; ctx.fillRect(W / 2 - 164, cy - 90, 328, 8); // the winner's colour
    ctx.drawImage(s.c, W / 2 - z / 2, cy - z / 2, z, z);
    txt(RS.win ? 'victory' : 'defeat', W / 2, cy + 110, 34, { weight: 600 });
    txt(RS.km[0], W / 2, cy + 152, FS.m, { a: .9, mark: true });
    if (RS.win && OPPd().champ && n > 1) txt(`took the ${OPPd().champ.rank}'s title`, W / 2, cy + 182, FS.s, { a: clamp((n - 1) / .3), weight: 600, color: `rgb(${VERMILION.join(',')})` });
    if (RS.env && n > .9) { const e = clamp((n - .9) / .2); envChip(`+${RS.env}`, W / 2 + 118, cy - 52, 1 + .4 * (1 - e), e); }
    if (n > 1.4) txt('tap', W / 2, cy + (RS.win && OPPd().champ ? 206 : 192), FS.s, { a: .5 + .3 * Math.sin(G.now * 3) });
  }
}
function drawTitle() {
  const n = G.now, y0 = LAY.fieldY0;
  const c = vcartouche(ctx, W - 76, y0 + 30, '墨土俵', '相撲絵', { w: 96, size: 66, ssize: 24, font: CAL });
  ctx.drawImage(ST.seals['墨'].c, W - 76 - 32, c.y0 + c.h + 12, 64, 64);
  slip(ctx, 26, y0 + 34, 330, 132);
  txt('Sumi Dohyō', 44, y0 + 72, 48, { align: 'left', italic: false, font: SC, weight: 600 });
  ctx.fillStyle = PIG.kaki; ctx.fillRect(44, y0 + 98, 120, 4);
  txt('the ring of ink', 46, y0 + 130, FS.m, { align: 'left' });
  label('tap to begin', W / 2 - 50, LAY.fieldY1 - 90, FS.m, { a: .65 + .35 * Math.sin(n * 2.5) });
}
function drawFinal() {
  const n = G.now - G.st, a = Math.min(1, n * 1.5), R = G.run, rk = rankFor(R.wins), best = rankFor(R.best || 0);
  ctx.fillStyle = `rgba(243,237,223,${.9 * a})`; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.globalAlpha = a; vcartouche(ctx, W / 2, H * .06, rk[2], '番付', { w: 112, size: 72, ssize: 26, font: CAL, tab: PIG.kaki }); ctx.restore();
  txt(rk[1], W / 2, H * .52, 46, { a, italic: false, font: SC, weight: 600 });
  txt(`${R.wins} won · beaten by ${R.beatenBy || 'the ring'}`, W / 2, H * .52 + 46, FS.m, { a });
  if (R.wins && R.wins >= (R.best || 0) && R.wins > (R.prevBest || 0)) txt('new best', W / 2, H * .52 + 88, FS.s, { a, weight: 600, mark: true, color: `rgb(${VERMILION.join(',')})` });
  else if (R.best) txt(`best · ${best[1]}`, W / 2, H * .52 + 88, FS.s, { a: a * .85 });
  if (R.envRun) envChip(`+${R.envRun}`, W / 2, H * .52 + 140, 1.2, a * clamp((n - .5) / .3));
  else if (n > .6) ctx.drawImage(ST.seals['墨'].c, W / 2 - 40, H * .52 + 130, 80, 80);
  if (n > 1.5) txt('tap', W / 2, H - 70, FS.s, { a: .5 + .3 * Math.sin(G.now * 3) });
}
// ───────────────────────────────── the roguelite screens
// an envelope count: a small red 賞 seal and the number beside it
function envChip(s, x, y, z = 1, a = 1, align = 'center') {
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.scale(z, z);
  ctx.font = `600 22px ${SC}`; const tw = ctx.measureText(s).width, w = 30 + 8 + tw, x0 = align === 'right' ? -w : align === 'left' ? 0 : -w / 2;
  ctx.fillStyle = `rgb(${VERMILION.join(',')})`; ctx.fillRect(x0, -15, 30, 30);
  ctx.fillStyle = PIG.cream; ctx.font = `21px ${CAL}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('賞', x0 + 15, 1);
  ctx.fillStyle = PIG.sumi; ctx.font = `600 22px ${SC}`; ctx.textAlign = 'left'; ctx.fillText(s, x0 + 38, 1);
  ctx.restore();
}
function kseal(ch, size = 64) { ST.kseals = ST.kseals || {}; const k = ch + size; return ST.kseals[k] || (ST.kseals[k] = sealSprite(ch, size)); }
function wrapLines(s, maxW, font) {
  ctx.save(); ctx.font = font; const out = []; let line = '';
  for (const w of s.split(' ')) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; }
  if (line) out.push(line); ctx.restore(); return out;
}
const btn = (x0, y0, x1, y1, fn) => UI.push([x0, y0, x1, y1, fn]);
// a row on a menu: a slip with a seal or swatch at the left, the name, a line or two of what it does, and its state at the right
function menuRow(y, h, o) {
  const x0 = 26, x1 = W - 26, dim = o.dim ? .45 : 1;
  ctx.save(); ctx.globalAlpha = (o.a ?? 1);
  slip(ctx, x0, y, x1 - x0, h, o.hot ? '#f7eccd' : undefined);
  if (o.hot) { ctx.strokeStyle = `rgb(${VERMILION.join(',')})`; ctx.lineWidth = 2.5; ctx.strokeRect(x0 + 4, y + 4, x1 - x0 - 8, h - 8); }
  if (o.swatch) { ctx.fillStyle = o.swatch; ctx.fillRect(x0 + 14, y + 14, 52, h - 28); ctx.strokeStyle = PIG.sumi; ctx.lineWidth = 1.5; ctx.strokeRect(x0 + 14, y + 14, 52, h - 28); }
  ctx.globalAlpha *= dim;
  if (o.kanji) { const s = kseal(o.kanji, 56); ctx.drawImage(s.c, x0 + 12, y + (h - 56) / 2, 56, 56); }
  ctx.restore();
  const tx = x0 + 84, a = (o.a ?? 1) * dim, right = x1 - 18;
  txt(o.name, tx, y + 28, FS.m, { align: 'left', italic: false, font: SC, weight: 600, a });
  txt(o.text, tx, y + 58, FS.s, { align: 'left', a: a * .85 });
  if (o.state) txt(o.state, right, y + 28, FS.s, { align: 'right', italic: o.stateItalic !== false, weight: 600, a: (o.a ?? 1), color: o.stateRed ? `rgb(${VERMILION.join(',')})` : undefined, font: o.stateFont });
  if (o.cost != null) envChip(String(o.cost), right, y + 28, .95, (o.a ?? 1) * (o.poor ? .4 : 1), 'right');
  if (o.pips) for (let i = 0; i < o.pips[1]; i++) { const px = right - (o.pips[1] - 1 - i) * 16 - 6; if (i < o.pips[0]) blot(ctx, px, y + h - 22, 5, .85 * a, 0, 1, i + 40); else inkRing(px, y + h - 22, 4.5, 2, .4 * a); }
}

function drawStable() {
  const n = G.now - G.st, a = clamp(n * 4), T = G.stab, R = G.run;
  ctx.fillStyle = `rgba(243,237,223,${.95 * a})`; ctx.fillRect(0, 0, W, H);
  if (a < 1) return;
  txt('the stable', 36, 52, 42, { align: 'left', italic: false, font: SC, weight: 600 });
  ctx.fillStyle = PIG.kaki; ctx.fillRect(38, 76, 110, 4);
  envChip(String(META.env), W - 40, 52, 1.15, 1, 'right');
  // tabs
  TABS.forEach(([name, kj], i) => {
    const cx = W / 2 + (i - (TABS.length - 1) / 2) * 125, on = T.tab === i, y = 140;
    txt(name, cx, y, FS.m, { a: on ? 1 : .5, weight: 600 });
    if (on) { ctx.fillStyle = `rgb(${VERMILION.join(',')})`; ctx.fillRect(cx - 44, y + 20, 88, 4); }
    btn(cx - 60, y - 24, cx + 60, y + 26, () => { if (T.tab !== i) { T.tab = i; T.msg = null; SFX.clack(); } });
  });
  // rows
  const ids = TABS[T.tab][2], y0 = 184, rh = Math.min(92, (H - 120 - y0) / ids.length - 8);
  ids.forEach((id, i) => {
    const y = y0 + i * (rh + 8), cost = shopCost(id), o = { a: 1 };
    if (UPGRADES[id]) {
      const U = UPGRADES[id], lv = lvl(id);
      Object.assign(o, { kanji: U.kanji, name: U.name, text: cost == null ? 'complete' : U.text(lv), pips: [lv, U.costs.length], cost, poor: cost != null && META.env < cost });
      if (cost == null) Object.assign(o, { state: 'done' });
    } else {
      const D = METERS[id] || MAWASHI_DEFS[id], kind = METERS[id] ? 'meter' : 'mawashi', worn = META.equip[kind] === id;
      Object.assign(o, { kanji: METERS[id] ? D.kanji : null, swatch: MAWASHI_DEFS[id] ? D.color : null, name: D.name, text: D.text, hot: worn });
      if (worn) Object.assign(o, { state: kind === 'meter' ? 'in hand' : 'worn', stateRed: true });
      else if (cost == null) Object.assign(o, { state: 'wear' + (kind === 'meter' ? ' it' : ''), stateItalic: true });
      else Object.assign(o, { cost, poor: META.env < cost });    }
    const m = T.msg && T.msg.id === id && G.now - T.msg.t < 1.2 ? T.msg : null;
    if (m && m.r === 'poor') { o.state = 'not enough'; o.stateRed = true; o.cost = null; }
    const jig = m && m.r === 'poor' ? Math.sin((G.now - m.t) * 50) * 4 * Math.max(0, 1 - (G.now - m.t) / .4) : 0;
    ctx.save(); ctx.translate(jig, 0); menuRow(y, rh, o); ctx.restore();
    if (m && m.r === 'buy') { const e = clamp((G.now - m.t) / .25), s = kseal('賞', 70); ctx.globalAlpha = 1 - clamp((G.now - m.t - .6) / .6); const z = 70 * lerp(1.6, 1, easeOut(e)); ctx.drawImage(s.c, W - 140 - z / 2, y + rh / 2 - z / 2, z, z); ctx.globalAlpha = 1; }
    btn(26, y, W - 26, y + rh, () => {
      const r = shopAct(id); T.msg = { id, r, t: G.now };
      if (r === 'buy') { SFX.seal(); pluck(7); buzz(25); } else if (r === 'equip') { SFX.clack(); pluck(5); } else if (r === 'poor') { SFX.thud(); buzz(30); }
    });
  });
  // out the door
  const by = H - 62;
  label('begin a new scroll', W / 2, by, FS.l, { weight: 600, a: .85 + .15 * Math.sin(G.now * 2.5) });
  btn(W / 2 - 190, by - 32, W / 2 + 190, by + 32, leaveStable);
}

function drawChanko() {
  const C = G.chanko, n = G.now - G.st, a = clamp(n * 4), R = G.run;
  ctx.fillStyle = `rgba(243,237,223,${.95 * a})`; ctx.fillRect(0, 0, W, H);
  if (a < 1 || !C) return;
  txt('the chanko table', 36, 52, 40, { align: 'left', italic: false, font: SC, weight: 600 });
  ctx.fillStyle = playerLook().mawashi; ctx.fillRect(38, 76, 110, 4);
  envChip(String(META.env), W - 40, 52, 1, 1, 'right');
  // the body: a brushed track from light to the heaviest you could ever be, your cap ticked, you blotted on it
  const ty = 120, X0 = 110, X1 = W - 50, X = m => lerp(X0, X1, clamp((m - 1) / .8));
  txt('body', 38, ty, FS.s, { align: 'left', weight: 600 });
  ctx.save(); ctx.lineCap = 'round';
  ctx.strokeStyle = `rgba(${INK},.18)`; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(X0, ty); ctx.lineTo(X1, ty); ctx.stroke();
  ctx.strokeStyle = `rgba(${INK},.35)`; ctx.beginPath(); ctx.moveTo(X0, ty); ctx.lineTo(X(maxMass()), ty); ctx.stroke();
  const grow = C.picked != null ? easeOut((G.now - C.pickT) / .6) : 0, mNow = lerp(C.m0, R.mass, grow);
  ctx.strokeStyle = `rgba(${INK},.9)`; ctx.beginPath(); ctx.moveTo(X0, ty); ctx.lineTo(X(mNow), ty); ctx.stroke();
  ctx.fillStyle = `rgb(${VERMILION.join(',')})`; ctx.fillRect(X(maxMass()) - 2, ty - 13, 4, 26);
  ctx.restore();
  txt(MASS_WORDS[massTier(mNow)], X0, ty + 30, FS.s, { align: 'left', a: .85 });
  if (R.tawara) txt(`俵 ×${R.tawara}`, X1, ty + 30, FS.s, { align: 'right', a: .85, font: CAL, italic: false });
  // the dishes
  const y0 = 180, rh = Math.min(118, (H - 150 - y0) / C.list.length - 12);
  C.list.forEach((id, i) => {
    const B = BOONS[id], y = y0 + i * (rh + 12), picked = C.picked === i, other = C.picked != null && !picked, shown = (R.boons[id] || 0) + (picked ? 0 : 1);
    const inA = C.rollT ? clamp((G.now - C.rollT - i * .06) / .25) : clamp((n - .1 - i * .08) / .25);
    ctx.save(); ctx.translate(0, 18 * (1 - easeOut(inA)));
    menuRow(y, rh, { kanji: B.kanji, name: B.name, text: B.text, a: inA * (other ? .35 : 1), hot: picked, state: shown > 1 && id !== 'feast' ? `×${shown}` : null, stateItalic: false, rw: 40 });
    ctx.restore();
    if (picked) { const e = clamp((G.now - C.pickT) / .25), z = 74 * lerp(1.6, 1, easeOut(e)); ctx.globalAlpha = Math.min(1, e * 3); ctx.drawImage(kseal('食', 74).c, W - 120 - z / 2, y + rh / 2 - z / 2, z, z); ctx.globalAlpha = 1; }
    if (C.picked == null) btn(26, y, W - 26, y + rh, () => pickChanko(i));
  });
  const by = H - 70;
  if (C.picked == null && lvl('reroll') && !R.rerolled) {
    label('send the dishes back', W / 2, by, FS.m, { weight: 600 }); btn(W / 2 - 170, by - 28, W / 2 + 170, by + 28, rerollChanko);
  }
  if (C.picked != null && G.now - C.pickT > .6 && !C.grew) txt('tap', W / 2, by, FS.s, { a: .5 + .3 * Math.sin(G.now * 3) });
  if (C.picked != null && C.grew && G.now - C.pickT > .5) {
    const e = clamp((G.now - C.pickT - .5) / .25);
    label('you have grown', W / 2, by - 6, 30, { weight: 600, a: e, lift: -8 * (1 - e) });
  }
  // what you've eaten this scroll
  const ate = Object.keys(R.boons); if (ate.length) txt(ate.map(k => BOONS[k].kanji + (R.boons[k] > 1 ? R.boons[k] : '')).join(' '), W / 2, H - 30, FS.s, { font: CAL, italic: false, a: .7 });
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
  buildPrintTex();
  const changed = Math.abs(nk - K) / K > .2; K = nk;
  buildStatic();
  if (full || changed) {
    const keep = G.scene; G.scene = 'loading';
    runQueue([...figTasks('pl'), ...figTasks('opp')], () => { G.scene = keep === 'loading' ? 'title' : keep; });
  }
}
let rz = 0;
window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => rebuild(false), 250); });
(async function boot() {
  K = layout(); newRun();
  requestAnimationFrame(frame);
  try { await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 2500))]); await Promise.race([Promise.all([document.fonts.load(`40px 'Yuji Syuku'`, '墨土俵投勝負を磨る心得番付新第番〇一二三四五六七八九十一気寄崩序ノ口二段目幕下十両前頭小結関脇大関横綱食' + PROG_KANJI + NAME_KANJI + CHAMP_KANJI), document.fonts.load(`600 50px 'Cormorant SC'`, 'Sumi Dohyō Ōarashi Ōzeki')]), new Promise(r => setTimeout(r, 1500))]); } catch (e) { }
  rebuild(true);
})();
