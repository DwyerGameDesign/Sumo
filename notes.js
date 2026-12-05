// notes.js — the input field: a stream of brush prompts in the lower half of the scroll.
// Each mark you land drives him back across the ring above; each one you miss gives ground.
// Types: ring (tap as it closes) · swing (tap the needle in the black) · swipe (the way the brush points)
//        hold (press and keep pressing until it fades) · drag (follow the stroke) · seal (the throw).
'use strict';

const NQ = { ring: [.07, .15], press: [.1, .22] }; // perfect / good windows, seconds either side
const NOTE_R = 40;
const N = { queue: [], nextPhrase: 0, id: 0, own: {}, last: null };

function notesReset(delay = 1.2) { G.notes = []; N.queue = []; N.own = {}; N.last = null; startPhase(delay); }
function notesClear() { G.notes = G.notes.filter(n => n.state === 'done'); N.queue = []; N.own = {}; }
function notesResume(delay = .7) { startPhase(delay); }

const field = () => ({ x0: 64, x1: W - 64, y0: LAY.fieldY0 + 56, y1: LAY.fieldY1 - 28 });
function pickW(mix) { let t = 0; for (const k in mix) t += mix[k]; let r = Math.random() * t; for (const k in mix) if ((r -= mix[k]) < 0) return k; return 'ring'; }
const DIRS = { R: 0, DR: Math.PI / 4, D: Math.PI / 2, DL: Math.PI * .75, L: Math.PI, UL: -Math.PI * .75, U: -Math.PI / 2, UR: -Math.PI / 4 };
const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

// ── phrases: 3–6 marks on a wandering path, numbered so you know the order
function buildPhrase() {
  const c = OPPd().chart, n = Math.round(rnd(c.n[0], c.n[1] + .49));
  let at = G.now;
  for (let i = 0; i < n; i++) {
    const type = pickW(c.mix);
    N.queue.push({ at, type, num: i + 1 });
    at += c.gap * (type === 'swing' || type === 'hold' ? 1.45 : type === 'drag' ? 1.6 : 1);
  }
  G.ph.len = n; G.ph.built = true; G.ph.builtT = G.now; SFX.clack();
}
function place(type) {
  const F = field(), live = G.notes.filter(n => n.state !== 'done');
  const wx = type === 'swing' ? 150 : 0, sealOn = G.notes.some(n => n.type === 'seal');
  for (let tries = 0; tries < 16; tries++) {
    let x, y;
    if (N.last && tries < 10) { const a = Math.random() * Math.PI * 2, d = rnd(120, 180); x = N.last[0] + Math.cos(a) * d; y = N.last[1] + Math.sin(a) * d; }
    else { x = rnd(F.x0, F.x1); y = rnd(F.y0, F.y1); }
    x = clamp(x, F.x0 + wx, F.x1 - wx); y = clamp(y, F.y0, F.y1);
    if (sealOn && Math.hypot(x - LAY.seal.x, y - LAY.seal.y) < 130) continue;
    if (live.every(n => Math.hypot(n.x - x, n.y - y) > (n.type === 'swing' || type === 'swing' ? 150 : 108) && (n.type !== 'drag' || Math.hypot(n.x2 - x, n.y2 - y) > 90))) return [x, y];
  }
  return null;
}
function spawn(q) {
  const c = OPPd().chart, p = place(q.type); if (!p) return false;
  const [x, y] = p, A = c.life;
  const n = { id: ++N.id, type: q.type, num: q.num, x, y, t0: G.now, tHit: G.now + A, A, state: 'live' };
  if (q.type === 'ring') n.end = n.tHit + NQ.ring[1];
  if (q.type === 'hold') { n.dur = rnd(.55, .85); n.end = n.tHit + NQ.press[1]; }
  if (q.type === 'swing') { n.u = 0; n.dir = 1; n.spd = c.swingSpd; n.tHit = G.now + .25; n.end = G.now + A * 1.6 + .8; }
  if (q.type === 'swipe') { n.dk = pick(Object.keys(DIRS)); n.ang = DIRS[n.dk]; n.tHit = G.now + .15; n.end = G.now + A * 1.15; }
  if (q.type === 'drag') {
    const F = field(); let ok = false;
    for (let t = 0; t < 12 && !ok; t++) { const a = Math.random() * Math.PI * 2, d = rnd(140, 200); n.x2 = x + Math.cos(a) * d; n.y2 = y + Math.sin(a) * d; ok = n.x2 > F.x0 && n.x2 < F.x1 && n.y2 > F.y0 && n.y2 < F.y1; }
    if (!ok) return false;
    n.len = Math.hypot(n.x2 - x, n.y2 - y); n.prog = 0; n.dev = 0; n.end = n.tHit + NQ.press[1]; n.dragT = n.len / 260 + .55;
  }
  G.notes.push(n); N.last = [n.type === 'drag' ? n.x2 : x, n.type === 'drag' ? n.y2 : y];
  teach('n_' + n.type, { ring: 'tap as the ring closes on the mark', swing: 'tap as the needle crosses the black', swipe: 'swipe the way the brush points', hold: 'press as it closes — and keep holding', drag: 'press as it closes, then follow the stroke' }[n.type]);
  return true;
}

function notesUpdate(dt) {
  const n0 = G.now;
  if (G.scene === 'bout' && G.ph && G.ph.kind === 'input') {
    if (!G.ph.built && n0 >= G.ph.at) buildPhrase();
    while (N.queue.length && N.queue[0].at <= n0) { if (!spawn(N.queue[0])) { N.queue[0].at += .15; break; } N.queue.shift(); }
    // the seal: spirit full → a red seal waits in the corner of the field
    const seal = G.notes.find(n => n.type === 'seal');
    if (G.spirit >= 100 && !seal) { G.notes.push({ id: ++N.id, type: 'seal', x: LAY.seal.x, y: LAY.seal.y, t0: n0, tHit: Infinity, end: Infinity, state: 'live' }); teach('seal', 'spirit full — tap the red seal to throw him'); }
    if (G.spirit < 100 && seal) G.notes = G.notes.filter(n => n !== seal);
  }
  for (const n of G.notes) {
    if (n.state === 'done') continue;
    if (n.type === 'swing') pingPong(n, dt);
    if (n.held && n.type === 'hold' && (n0 - n.pressT) / n.dur >= 1) { judge(n, n.pressQ); continue; }
    if (n.held && n.type === 'drag' && n0 - n.pressT > n.dragT) { judge(n, 'miss'); continue; }
    if (!n.held && n0 > n.end) judge(n, 'miss');
  }
  G.notes = G.notes.filter(n => n.state !== 'done' || n0 - n.tEnd < .55);
  // the phrase is spent: every mark judged → the clash plays out above
  if (G.scene === 'bout' && G.ph && G.ph.kind === 'input' && G.ph.built && !N.queue.length && !G.notes.some(n => n.state !== 'done' && n.type !== 'seal') && G.ph.tally.length >= G.ph.len) startClash();
}

function judge(n, q) {
  if (n.state === 'done') return;
  n.state = 'done'; n.q = q; n.tEnd = G.now; n.held = false;
  for (const k in N.own) if (N.own[k] === n) delete N.own[k];
  noteResult(q, n);
}
const pressGrade = n => { const d = Math.abs(G.now - n.tHit); return d < NQ.press[0] ? 'perfect' : 'good'; };

// ── input
function hits(n, p) {
  if (n.state === 'done' || n.held) return false;
  if (n.type === 'swing') return Math.abs(p.x - n.x) < 150 && Math.abs(p.y - n.y) < 42;
  const r = n.type === 'seal' ? LAY.seal.r + 10 : n.type === 'swipe' ? NOTE_R + 18 : NOTE_R + 14;
  return Math.hypot(p.x - n.x, p.y - n.y) < r;
}
function notesDown(p, id) {
  const c = G.notes.filter(n => hits(n, p)).sort((a, b) => a.tHit - b.tHit), n = c[0];
  if (!n) return;
  const now = G.now;
  if (n.type === 'seal') { startThrow(); return; }
  if (n.type === 'ring') { const d = Math.abs(now - n.tHit); judge(n, d < NQ.ring[0] ? 'perfect' : d < NQ.ring[1] ? 'good' : 'miss'); return; }
  if (n.type === 'swing') { const d = Math.abs(n.u - .5); judge(n, d < TZ.black ? 'perfect' : d < TZ.grey ? 'good' : 'miss'); return; }
  if (n.type === 'swipe') { n.held = true; n.px = p.x; n.py = p.y; N.own[id] = n; return; }
  if (n.type === 'hold' || n.type === 'drag') {
    if (now < n.tHit - NQ.press[1] * 1.6) return; // too early to take it
    n.held = true; n.pressT = now; n.pressQ = pressGrade(n); N.own[id] = n;
  }
}
function notesMove(p, id) {
  const n = N.own[id]; if (!n || n.state === 'done') return;
  if (n.type === 'swipe') {
    const dx = p.x - n.px, dy = p.y - n.py; if (Math.hypot(dx, dy) < 34) return;
    swipeResolve(n, Math.atan2(dy, dx));
  } else if (n.type === 'drag') {
    const ax = n.x2 - n.x, ay = n.y2 - n.y, t = clamp(((p.x - n.x) * ax + (p.y - n.y) * ay) / (n.len * n.len));
    const dev = Math.hypot(p.x - (n.x + ax * t), p.y - (n.y + ay * t));
    n.prog = Math.max(n.prog, t); n.dev = Math.max(n.dev, dev);
    if (dev > 56) judge(n, 'miss');
    else if (n.prog >= .95) judge(n, n.dev < 26 && n.pressQ === 'perfect' ? 'perfect' : 'good');
  }
}
function swipeResolve(n, a) {
  const f = (G.now - n.t0) / (n.end - n.t0);
  judge(n, angDiff(a, n.ang) > .8 ? 'miss' : f < .6 ? 'perfect' : 'good');
}
function notesUp(p, id) {
  const n = N.own[id]; delete N.own[id]; if (!n || n.state === 'done') return;
  if (n.type === 'swipe') { n.held = false; return; } // a press without a swipe: try again
  if (n.type === 'hold' || n.type === 'drag') judge(n, 'miss'); // let go too soon
}
// keyboard: space takes the most urgent tappable mark; arrows swipe the most urgent swipe
function notesKeyDown() {
  const n = G.notes.filter(n => n.state !== 'done' && !n.held && ['ring', 'swing', 'hold', 'seal'].includes(n.type)).sort((a, b) => a.tHit - b.tHit)[0];
  if (n) notesDown({ x: n.x, y: n.y }, 'key');
}
function notesKeySwipe(d) {
  const n = G.notes.filter(n => n.state !== 'done' && n.type === 'swipe').sort((a, b) => a.tHit - b.tHit)[0];
  if (n) swipeResolve(n, DIRS[d]);
}

// ── drawing
function inkRing(x, y, r, lw, a) { if (a <= 0) return; ctx.strokeStyle = `rgba(${INK},${clamp(a)})`; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke(); }
function numAt(n, x, y, a, light) { txt(String(n.num), x, y + 1, 24, { font: SC, italic: false, weight: 600, a, color: light ? 'rgb(243,237,223)' : undefined }); }
function approach(n, a) { const k = clamp((n.tHit - G.now) / n.A); if (k > 0) inkRing(n.x, n.y, NOTE_R + 78 * k, 2.5, a * (.75 - .35 * k)); }
function drawNotes() {
  const now = G.now;
  // drags first (their strokes sit under everything), then the rest, latest on the bottom
  const order = G.notes.slice().sort((a, b) => (b.type === 'drag') - (a.type === 'drag') || b.tHit - a.tHit);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const n of order) {
    if (n.state === 'done') { drawNoteResult(n); continue; }
    const a = clamp((now - n.t0) / .18);
    if (n.type === 'ring' || n.type === 'hold') {
      paperWash(n.x, n.y, 62, 62, .7 * a);
      const hp = n.held ? clamp((now - n.pressT) / n.dur) : 0;
      if (n.type === 'hold') {
        blot(ctx, n.x, n.y, (NOTE_R - 6) * (1 - hp * .85), .88 * a, 0, 1, n.id);
        inkRing(n.x, n.y, NOTE_R, 3, .5 * a);
        if (hp) { ctx.strokeStyle = `rgba(${VERMILION.join(',')},.9)`; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(n.x, n.y, NOTE_R + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hp); ctx.stroke(); }
        if (!n.held) approach(n, a);
        if (hp < .5) numAt(n, n.x, n.y, a * (1 - hp * 2), true);
      } else {
        inkRing(n.x, n.y, NOTE_R, 6, .9 * a); approach(n, a); numAt(n, n.x, n.y, a);
      }
    } else if (n.type === 'swing') {
      const s = .62, left = clamp((n.end - now) / (n.end - n.t0));
      paperWash(n.x, n.y, 170, 46, .85 * a);
      ctx.save(); ctx.globalAlpha = a; ctx.translate(n.x, n.y); ctx.scale(s, s); ctx.drawImage(ST.tbar.c, -W / 2, -40, W, 80);
      const nx = bx(n.u) - W / 2; ctx.strokeStyle = `rgba(${INK},.95)`; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(nx, -20); ctx.lineTo(nx, 20); ctx.stroke();
      ctx.strokeStyle = `rgba(${INK},.3)`; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-200 * left, 34); ctx.lineTo(200 * left, 34); ctx.stroke();
      ctx.restore(); numAt(n, n.x - 150, n.y, a);
    } else if (n.type === 'swipe') {
      const f = clamp((now - n.t0) / (n.end - n.t0)), aa = a * (1 - f * .6);
      paperWash(n.x, n.y, 60, 60, .7 * a);
      ctx.save(); ctx.translate(n.x, n.y);
      ctx.strokeStyle = `rgba(${INK},${.35 * aa})`; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 0, NOTE_R + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - f)); ctx.stroke();
      ctx.rotate(n.ang); ctx.strokeStyle = `rgba(${INK},${.92 * aa})`;
      ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(20, 0); ctx.stroke();
      ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(2, -17); ctx.lineTo(24, 0); ctx.lineTo(2, 17); ctx.stroke();
      ctx.restore(); numAt(n, n.x - 34, n.y - 34, aa);
    } else if (n.type === 'drag') {
      ctx.strokeStyle = `rgba(${INK},${.12 * a})`; ctx.lineWidth = 46; ctx.beginPath(); ctx.moveTo(n.x, n.y); ctx.lineTo(n.x2, n.y2); ctx.stroke();
      ctx.strokeStyle = `rgba(${INK},${.4 * a})`; ctx.lineWidth = 3; ctx.setLineDash([2, 10]); ctx.beginPath(); ctx.moveTo(n.x, n.y); ctx.lineTo(n.x2, n.y2); ctx.stroke(); ctx.setLineDash([]);
      inkRing(n.x2, n.y2, 22, 3, .7 * a);
      const hx = lerp(n.x, n.x2, n.prog), hy = lerp(n.y, n.y2, n.prog);
      if (n.prog > 0) { ctx.strokeStyle = `rgba(${INK},.9)`; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(n.x, n.y); ctx.lineTo(hx, hy); ctx.stroke(); }
      if (n.held) blot(ctx, hx, hy, 18, .92, 0, 1, n.id); else { paperWash(n.x, n.y, 56, 56, .7 * a); inkRing(n.x, n.y, NOTE_R, 6, .9 * a); approach(n, a); numAt(n, n.x, n.y, a); }
    } else if (n.type === 'seal') {
      const z = 92 * (1 + .06 * Math.sin(now * 9)), s = ST.seals['投'];
      paperWash(n.x, n.y, 80, 80, .6); ctx.drawImage(s.c, n.x - z / 2, n.y - z / 2, z, z);
    }
  }
}
function drawNoteResult(n) {
  const age = G.now - n.tEnd, p = clamp(age / .55), a = 1 - p;
  if (n.q !== 'miss') inkRing(n.x, n.y, NOTE_R + 30 * p, 4 * a, .6 * a);
  txt(n.q, n.type === 'drag' ? n.x2 : n.x, (n.type === 'drag' ? n.y2 : n.y) - 8 - age * 40, n.q === 'perfect' ? 26 : 22, { a: a * .9, weight: 600, color: n.q === 'miss' ? `rgb(${VERMILION.join(',')})` : undefined });
}
