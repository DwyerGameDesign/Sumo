// notes.js — the input field: a stream of brush prompts in the lower half of the scroll.
// Each mark you land drives him back across the ring above; each one you miss gives ground.
// Types: ring (tap as it closes) · swipe (stroke through it the way the brush points) · hold (press and keep pressing till it's gone)
//        drag (press, then follow the stroke) · tsuppari (tap it N times) · chain (one stroke through the dots)
//        feint (leave it alone) · grip (trace once round it) · salt (cut the flung bundle) · charge (press, release as the rings meet)
//        seal (the throw).
// A phrase is laid out by when each mark must be acted on and how long it ties up your one finger,
// so the next mark never needs you before the last one has let you go.
'use strict';

const NQ0 = { ring: [.07, .15], press: [.1, .22] }; // perfect / good windows, seconds either side
const NQ = { ring: NQ0.ring.slice(), press: NQ0.press.slice() }; // this bout's, widened by the run (startIntro)
const NOTE_R = 46, DOT_R = 13;
const N = { queue: [], id: 0, own: {}, last: null, demo: false };
const LONG = { hold: 1, drag: 1, chain: 1, grip: 1, tsuppari: 1, charge: 1 };
const TAP_HOLD = .28; // a tap or a slap held longer than this is a press, not a tap: a miss

function notesReset(delay = 1.2) { G.notes = []; N.queue = []; N.own = {}; N.last = null; startPhase(delay); }
function notesClear() { G.notes = G.notes.filter(n => n.state === 'done'); N.queue = []; N.own = {}; }
function notesResume(delay = .7) { startPhase(delay); }

const field = () => N.demo && G.gateField ? G.gateField : { x0: 64, x1: W - 64, y0: LAY.fieldY0 + 56, y1: LAY.fieldY1 - 28 };
function pickW(mix) { let t = 0; for (const k in mix) t += mix[k]; let r = Math.random() * t; for (const k in mix) if ((r -= mix[k]) < 0) return k; return 'ring'; }
const DIRS = { R: 0, DR: Math.PI / 4, D: Math.PI / 2, DL: Math.PI * .75, L: Math.PI, UL: -Math.PI * .75, U: -Math.PI / 2, UR: -Math.PI / 4 };
const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const inF = (F, x, y, m = 0) => x > F.x0 + m && x < F.x1 - m && y > F.y0 + m && y < F.y1 - m;
function segDist(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1, t = clamp(((px - ax) * dx + (py - ay) * dy) / l2); return Math.hypot(px - ax - dx * t, py - ay - dy * t); }

// ── a mark's shape and timing. lead: how long it shows before its moment; tail: how long after before it's a miss;
//    busy: how long your finger is tied up from its moment on.
function makeMark(type, d, life) {
  const n = { type, lead: life, tail: NQ.ring[1], busy: 0 };
  if (type === 'hold') { n.dur = rnd(.55, .85) * (1 - .3 * d); n.tail = n.dur + .9; n.busy = n.dur + .05; n.hp = 0; }
  if (type === 'drag') { n.tail = NQ.press[1]; }
  if (type === 'charge') { n.chargeT = rnd(.55, .8) * (1 - .2 * d); n.tail = NQ.press[1]; n.busy = n.chargeT + .15; }
  if (type === 'swipe') { n.lead = .45; n.tail = .35 + .3 * life; n.busy = .15; }
  if (type === 'chain') { n.lead = .5; n.tail = .45 + .4 * life; }
  if (type === 'grip') { n.lead = .5; n.tail = .5 + .3 * life; n.dir = Math.random() < .5 ? 1 : -1; n.busy = .75; }
  if (type === 'tsuppari') { n.count = Math.max(2, Math.round(rnd(4, 6 - d)) - (G.run ? G.run.mods.palms : 0)); n.lead = .5; n.tail = n.count * .2 + .55; n.busy = n.count * .16 + .1; }
  if (type === 'salt') { n.fly = lerp(1.5, 1.1, d); n.lead = n.fly / 2; n.tail = n.fly / 2; n.busy = .15; }
  if (type === 'feint') { n.tail = .05; }
  return n;
}
// where it sits: a spot (and for strokes, dots and salt, a path) clear of everything live at the same time
function shapeAt(n, x, y, F) {
  n.x = x; n.y = y;
  if (n.type === 'swipe') { n.dk = pick(Object.keys(DIRS)); n.ang = DIRS[n.dk]; }
  if (n.type === 'drag' || n.type === 'chain') {
    for (let t = 0; t < 16; t++) {
      const a = Math.random() * Math.PI * 2, d = N.demo ? 200 : rnd(150, 210);
      n.x2 = x + Math.cos(a) * d; n.y2 = y + Math.sin(a) * d;
      if (N.demo) { n.x = W / 2 - 100; n.y = y; n.x2 = W / 2 + 100; n.y2 = y; }
      if (inF(F, n.x2, n.y2) || N.demo) break;
      if (t === 15) return false;
    }
    n.len = Math.hypot(n.x2 - n.x, n.y2 - n.y);
    if (n.type === 'drag') { n.prog = 0; n.dev = 0; n.dragT = n.len / 260 + .55; n.busy = n.len / 260 + .2; }
    else { // chain: dots along a gentle bow between the ends
      const k = 4 + Math.floor(Math.random() * 3), bow = rnd(-40, 40), nx = -(n.y2 - n.y) / n.len, ny = (n.x2 - n.x) / n.len;
      n.dots = []; for (let i = 0; i < k; i++) { const u = i / (k - 1), b = Math.sin(u * Math.PI) * bow; n.dots.push([lerp(n.x, n.x2, u) + nx * b, lerp(n.y, n.y2, u) + ny * b]); }
      n.got = 0; n.busy = n.len / 320 + .2; n.chainT = n.len / 220 + .5;
      if (!N.demo && n.dots.some(p => !inF(F, p[0], p[1], -8))) return false;
    }
  }
  if (n.type === 'salt') { // flung in from one side on an arc across the field
    const s = Math.random() < .5 ? -1 : 1;
    n.sx0 = s < 0 ? F.x0 - 30 : F.x1 + 30; n.sx1 = s < 0 ? F.x1 + 30 : F.x0 - 30;
    n.sy0 = rnd(F.y1 - 50, F.y1 - 10); n.sy1 = rnd(F.y1 - 70, F.y1 - 10); n.sh = rnd(.45, .7) * (F.y1 - F.y0);
    n.x = (n.sx0 + n.sx1) / 2; n.y = (n.sy0 + n.sy1) / 2 - n.sh;
  }
  return true;
}
function markPts(n) {
  if (n.type === 'chain') return n.dots;
  if (n.type === 'drag') return [[n.x, n.y], [(n.x + n.x2) / 2, (n.y + n.y2) / 2], [n.x2, n.y2]];
  if (n.type === 'salt') return [];
  return [[n.x, n.y]];
}
function endPt(n) { return n.type === 'drag' || n.type === 'chain' ? [n.x2, n.y2] : [n.x, n.y]; }
function placeMark(n, others) {
  const F = field(), from = N.last;
  for (let tries = 0; tries < 40; tries++) {
    let x, y;
    if (from && tries < 25) { const a = Math.random() * Math.PI * 2, d = rnd(120, 190); x = from[0] + Math.cos(a) * d; y = from[1] + Math.sin(a) * d; }
    else { x = rnd(F.x0, F.x1); y = rnd(F.y0, F.y1); }
    x = clamp(x, F.x0, F.x1); y = clamp(y, F.y0, F.y1);
    if (!shapeAt(n, x, y, F)) continue;
    const pts = markPts(n);
    if (!N.demo && G.spirit >= 60 && pts.some(p => Math.hypot(p[0] - LAY.seal.x, p[1] - LAY.seal.y) < LAY.seal.r + NOTE_R + 30)) continue;
    const t0 = n.tHit - n.lead, t1 = n.tHit + n.tail + n.busy;
    const clash = others.some(o => o.tHit - o.lead < t1 + .25 && o.tHit + o.tail + o.busy > t0 - .25 && markPts(o).some(p => pts.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 128)));
    if (!clash) return true;
  }
  // crowded: drop the spacing rule but keep it on the paper
  for (let tries = 0; tries < 60; tries++) if (shapeAt(n, rnd(F.x0, F.x1), rnd(F.y0, F.y1), F)) return true;
  Object.assign(n, { type: 'ring', busy: 0, tail: NQ.ring[1] }); shapeAt(n, (F.x0 + F.x1) / 2, (F.y0 + F.y1) / 2, F); return true;
}

// ── phrases: 4–8 marks, numbered so you know the order, spaced so one finger can play every one
function buildPhrase() {
  const op = OPPd(), c = op.chart, d = c.d || 0, n = phraseRoll(G.run, op);
  const sp = markSpeed(G.run, op), gap = markGap(G.run, op), life = Math.max(.72, 1.5 / sp); // his tempo and pace, as your eye slows them
  const react = lerp(.32, .22, d), built = [];
  // a champion's tricks (opponents.js CHAMP_ABIL)
  const rush = hasAbil(op, 'rush'), henka = hasAbil(op, 'henka'), maxFeints = hasAbil(op, 'disguise') ? 2 : 1;
  let T = G.now, prev = null, feints = 0;
  for (let i = 0; i < n; i++) {
    const noFeint = () => i === 0 || feints >= maxFeints || i === n - 1 || (prev && prev.type === 'feint');
    let type = pickW(c.mix);
    for (let k = 0; k < 6 && type === 'feint' && noFeint(); k++) type = pickW(c.mix);
    if (type === 'feint' && noFeint()) type = Object.keys(c.mix).find(m => m !== 'feint') || 'ring';
    if (type === 'feint') feints++;
    const m = Object.assign(makeMark(type, d, life), { num: i + 1 });
    if (!prev) m.tHit = G.now + m.lead;
    else {
      const r = LONG[prev.type] && LONG[type] ? Math.max(react, .45) : react;
      const g = rush ? gap * lerp(1.5, .55, i / Math.max(1, n - 1)) : gap; // rising tempo: each mark sooner than the last
      m.tHit = prev.tHit + prev.busy + Math.max(g, r) + (prev.henka ? HENKA.extra : 0); // travel added once we know where it sits
    }
    placeMark(m, built);
    if (prev) { const [ex, ey] = endPt(prev), tr = Math.hypot(m.x - ex, m.y - ey) / 1100; m.tHit += tr; }
    m.tHit = Math.max(m.tHit, G.now + m.lead);
    if (henka && HENKA.types[type] && Math.random() < HENKA.chance) m.henka = { at: m.tHit - Math.max(HENKA.before, HENKA.beforeK * m.lead), done: false };
    built.push(m); N.last = endPt(m); prev = m;
  }
  for (const m of built) N.queue.push(Object.assign(m, { at: m.tHit - m.lead }));
  N.queue.sort((a, b) => a.at - b.at);
  if (DEBUG) phraseCheck(built);
  G.ph.len = n; G.ph.spare = spareFor(G.run, op, n); G.ph.built = true; G.ph.builtT = G.now; SFX.clack();
}
// ── sidestep (henka): a tagged mark jumps to a clear spot a moment before it's due
const HENKA = { chance: .34, before: .3, beforeK: .4, dist: [110, 160], extra: .12, types: { ring: 1, hold: 1, charge: 1, tsuppari: 1, swipe: 1, grip: 1, feint: 1 } };
function sidestep(n) {
  const F = field(), ox = n.x, oy = n.y, live = G.notes.filter(o => o !== n && o.state !== 'done' && o.type !== 'seal');
  n.henka.done = true;
  for (let t = 0; t < 20; t++) {
    const a = Math.random() * Math.PI * 2, d = rnd(HENKA.dist[0], HENKA.dist[1]), x = ox + Math.cos(a) * d, y = oy + Math.sin(a) * d;
    if (!inF(F, x, y)) continue;
    if (live.some(o => markPts(o).some(p => Math.hypot(p[0] - x, p[1] - y) < 110))) continue;
    n.x = x; n.y = y; n.from = [ox, oy]; n.jumpT = G.now; SFX.whoosh(); return;
  }
}
// fading ink: what's left of a mark as it comes in (pressed marks show in full again)
const FADE = [.45, .75], FADE_MIN = .3; // share of its approach where it starts to fade, and where it's gone; never sooner than FADE_MIN s
function inkVis(n, fade) {
  if (!fade || n.held || n.type === 'salt' || n.type === 'seal') return 1;
  const A = n.A || 1, t = G.now - n.t0, t0 = Math.max(FADE[0] * A, FADE_MIN), t1 = Math.max(FADE[1] * A, t0 + .2); // quick marks still get a look
  return t < t0 ? 1 : t > t1 ? 0 : 1 - (t - t0) / (t1 - t0);
}
// disguised feints: drawn as a tap until this close to their moment
const DISGUISE_T = .3;
const disguised = n => n.type === 'feint' && !N.demo && hasAbil(OPPd(), 'disguise') && n.tHit - G.now > DISGUISE_T;
// dev check: no two marks may need your finger at the same time
function phraseCheck(list) {
  const act = list.filter(m => m.type !== 'feint').sort((a, b) => a.tHit - b.tHit);
  for (let i = 1; i < act.length; i++) { const a = act[i - 1], b = act[i]; if (b.tHit - (a.tHit + a.busy) < .2) console.warn('phrase overlap', a.type, b.type, (b.tHit - a.tHit - a.busy).toFixed(2)); }
}
function spawn(q) {
  const n = Object.assign(q, { id: ++N.id, t0: G.now, A: q.lead, end: q.tHit + q.tail, state: 'live' });
  if (n.type === 'tsuppari') n.perfBy = n.tHit + n.count * .2;
  G.notes.push(n);
}
// the intro gate: one mark, untimed, in the tray, until you play it
function demoSpawn(type) {
  const m = makeMark(type, 0, 1.4); m.num = 0; m.tHit = G.now + m.lead + .1;
  const F = field(); shapeAt(m, (F.x0 + F.x1) / 2, (F.y0 + F.y1) / 2 + (type === 'salt' ? 0 : 6), F);
  if (type === 'salt') { m.sy0 = F.y1 - 10; m.sy1 = F.y1 - 10; m.sh = (F.y1 - F.y0) * .6; }
  if (type === 'tsuppari') m.tail += .8;
  spawn(m);
}

const saltPos = (n, t = G.now) => { const u = (t - (n.tHit - n.fly / 2)) / n.fly; return [lerp(n.sx0, n.sx1, u), lerp(n.sy0, n.sy1, u) - 4 * n.sh * u * (1 - u), u]; };

function notesUpdate(dt) {
  const n0 = G.now;
  if (G.scene === 'bout' && G.ph && G.ph.kind === 'input') {
    if (!G.ph.built && n0 >= G.ph.at) buildPhrase();
    while (N.queue.length && N.queue[0].at <= n0) spawn(N.queue.shift());
    // the seal: spirit full → a red seal waits in the corner of the field
    const seal = G.notes.find(n => n.type === 'seal');
    if (G.spirit >= 100 && !seal) { G.notes.push({ id: ++N.id, type: 'seal', x: LAY.seal.x, y: LAY.seal.y, t0: n0, tHit: Infinity, end: Infinity, state: 'live' }); teach('seal', 'spirit full — tap the red seal to throw him'); }
    if (G.spirit < 100 && seal) G.notes = G.notes.filter(n => n !== seal);
  }
  for (const n of G.notes) {
    if (n.state === 'done') continue;
    if (n.henka && !n.henka.done && !n.held && !N.demo && n0 >= n.henka.at) sidestep(n);
    if (n.held && n.type === 'hold') { n.hp = Math.min(1, n.hp + dt / n.dur); if (n.hp >= 1) { judge(n, 'perfect'); continue; } }
    if (n.held && (n.type === 'ring' || n.type === 'tsuppari') && n0 - n.pressT > TAP_HOLD) { heldMiss(n, "tap, don't hold"); continue; }
    if (n.held && n.type === 'drag') {
      if (n.keyAuto) { n.prog = Math.min(1, n.prog + dt / (n.len / 300)); if (n.prog >= .95) { judge(n, n.pressQ); continue; } }
      if (n0 - n.pressT > n.dragT) { judge(n, 'miss'); continue; }
    }
    if (n.held && n.type === 'charge' && n0 - n.pressT > n.chargeT + .15) { judge(n, 'miss'); continue; }
    if (n.held && n.type === 'grip' && n0 - n.pressT > 1.4) { judge(n, 'miss'); continue; }
    if (n.held && n.type === 'chain' && n0 - n.pressT > n.chainT) { judge(n, 'miss'); continue; }
    if (n.type === 'feint' && n0 > n.end) { judge(n, 'perfect'); continue; } // you left it alone
    if ((!n.held || n.type === 'swipe') && n0 > n.end) judge(n, 'miss');
  }
  G.notes = G.notes.filter(n => n.state !== 'done' || n0 - n.tEnd < .55);
  // the phrase is spent: every mark judged → the clash plays out above
  if (G.scene === 'bout' && G.ph && G.ph.kind === 'input' && G.ph.built && !N.queue.length && !G.notes.some(n => n.state !== 'done' && n.type !== 'seal') && G.ph.tally.length >= G.ph.len) startClash();
}

function judge(n, q) {
  if (n.state === 'done') return;
  if (q === 'miss' && !N.demo && G.run) { // forgiveness: cold read pardons a tapped feint; the white belt, the bout's first miss
    if (n.type === 'feint' && G.run.mods.coldRead && n.tapped) { q = 'good'; pop('read it', 'pl'); }
    else if (G.bout && G.bout.forgive > 0) { G.bout.forgive--; q = 'good'; pop('forgiven', 'pl'); }
  }
  n.state = 'done'; n.q = q; n.tEnd = G.now; n.held = false;
  if (n.type === 'salt') { const [x, y] = saltPos(n); n.x = x; n.y = y; }
  if (n.type === 'chain') { n.x2 = n.dots[n.dots.length - 1][0]; n.y2 = n.dots[n.dots.length - 1][1]; }
  for (const k in N.own) if (N.own[k] === n) delete N.own[k];
  if (N.demo) gateResult(q, n); else noteResult(q, n);
}
const pressGrade = n => { const d = Math.abs(G.now - n.tHit); return d < NQ.press[0] ? 'perfect' : 'good'; };
const worse = (a, b) => a === 'miss' || b === 'miss' ? 'miss' : a === 'good' || b === 'good' ? 'good' : 'perfect';

// ── input
function hits(n, p) {
  if (n.state === 'done' || n.held || n.type === 'salt') return false;
  if (n.type === 'chain') return Math.hypot(p.x - n.dots[0][0], p.y - n.dots[0][1]) < DOT_R + 38;
  const r = n.type === 'seal' ? LAY.seal.r + 24 : NOTE_R + 30;
  return Math.hypot(p.x - n.x, p.y - n.y) < r;
}
function notesDown(p, id) {
  const c = G.notes.filter(n => hits(n, p)).sort((a, b) => (b.type === 'seal') - (a.type === 'seal') || (a.type === 'feint') - (b.type === 'feint') || a.tHit - b.tHit), n = c[0];
  if (!n) { N.own[id] = { free: true, px: p.x, py: p.y, trail: [[p.x, p.y]], cross: new Set() }; return; } // a free stroke: it can still cut the salt
  const now = G.now;
  if (n.type === 'seal') { startThrow(); return; }
  if (n.type === 'feint') { n.tapped = true; judge(n, 'miss'); return; }
  if (n.type === 'ring') { // graded as you press, kept when you let go: held on, it's a miss
    const d = Math.abs(now - n.tHit), q = d < NQ.ring[0] ? 'perfect' : d < NQ.ring[1] ? 'good' : 'miss';
    if (q === 'miss') { judge(n, q); return; }
    n.held = true; n.pressT = now; n.pressQ = q; N.own[id] = n; return;
  }
  if (n.type === 'tsuppari') { tsuppariTap(n); if (n.state !== 'done') { n.held = true; n.pressT = now; N.own[id] = n; } return; }
  if (n.type === 'swipe') { n.held = true; n.px = p.x; n.py = p.y; N.own[id] = n; return; }
  if (n.type === 'grip') { n.held = true; n.pressT = now; n.sum = 0; n.la = Math.atan2(p.y - n.y, p.x - n.x); N.own[id] = n; return; }
  if (n.type === 'chain') { n.held = true; n.pressT = now; n.got = 1; n.startQ = now - n.tHit < .2 ? 'perfect' : 'good'; N.own[id] = n; return; }
  if (n.type === 'hold') { n.held = true; N.own[id] = n; return; } // untimed: press whenever, keep pressing till it's gone
  if (n.type === 'drag' || n.type === 'charge') {
    if (now < n.tHit - NQ.press[1] * 1.6) return; // too early to take it
    n.held = true; n.pressT = now; n.pressQ = pressGrade(n); N.own[id] = n;
  }
}
function heldMiss(n, why) { if (!N.demo && typeof pop === 'function') pop(why, 'pl'); judge(n, 'miss'); }
function tsuppariTap(n) {
  n.count--; n.slapT = G.now; SFX.slap(); buzz(8);
  if (n.count <= 0) judge(n, G.now <= n.perfBy ? 'perfect' : 'good');
}
function notesMove(p, id) {
  const n = N.own[id]; if (!n) return;
  if (n.free) { // cut through any salt in flight; stroke through any swipe mark the way it points
    for (const s of G.notes) if (s.type === 'salt' && s.state !== 'done') {
      const [sx, sy, u] = saltPos(s);
      if (Math.hypot(p.x - n.px, p.y - n.py) > 10 && segDist(sx, sy, n.px, n.py, p.x, p.y) < 40) judge(s, Math.abs(u - .5) < .25 ? 'perfect' : 'good');
    }
    n.trail.push([p.x, p.y]); if (n.trail.length > 12) n.trail.shift();
    for (const s of G.notes) if (s.type === 'swipe' && s.state !== 'done' && !s.held && segDist(s.x, s.y, n.px, n.py, p.x, p.y) < NOTE_R + 30) n.cross.add(s);
    for (const s of n.cross) {
      if (s.state === 'done') { n.cross.delete(s); continue; }
      const [ox, oy] = n.trail[0], dx = p.x - ox, dy = p.y - oy; if (Math.hypot(dx, dy) < 34) continue;
      const a = Math.atan2(dy, dx); n.cross.delete(s);
      if (angDiff(a, s.ang) <= SWIPE_TOL) swipeResolve(s, a); // the wrong way through: just passing by
    }
    n.px = p.x; n.py = p.y; return;
  }
  if (n.state === 'done') return;
  if (n.type === 'swipe') {
    const dx = p.x - n.px, dy = p.y - n.py; if (Math.hypot(dx, dy) < 34) return;
    swipeResolve(n, Math.atan2(dy, dx));
  } else if (n.type === 'drag') {
    const ax = n.x2 - n.x, ay = n.y2 - n.y, t = clamp(((p.x - n.x) * ax + (p.y - n.y) * ay) / (n.len * n.len));
    const dev = Math.hypot(p.x - (n.x + ax * t), p.y - (n.y + ay * t));
    n.prog = Math.max(n.prog, t); n.dev = Math.max(n.dev, dev);
    if (dev > 56) judge(n, 'miss');
    else if (n.prog >= .95) judge(n, n.dev < 26 && n.pressQ === 'perfect' ? 'perfect' : 'good');
  } else if (n.type === 'chain') {
    const D = n.dots, a = D[n.got - 1], b = D[n.got];
    if (segDist(p.x, p.y, a[0], a[1], b[0], b[1]) > 62) { judge(n, 'miss'); return; }
    if (Math.hypot(p.x - b[0], p.y - b[1]) < DOT_R + 22) { n.got++; pluck(3 + n.got, .25); if (n.got >= D.length) judge(n, n.startQ); }
  } else if (n.type === 'grip') {
    const r = Math.hypot(p.x - n.x, p.y - n.y); if (r < 8) return;
    if (r > NOTE_R * 2.8) { judge(n, 'miss'); return; }
    const a = Math.atan2(p.y - n.y, p.x - n.x), da = Math.atan2(Math.sin(a - n.la), Math.cos(a - n.la)); n.la = a; n.sum += da;
    if (n.sum * n.dir < -1.3) judge(n, 'miss');
    else if (n.sum * n.dir >= Math.PI * 2 * .9) judge(n, n.pressT - n.tHit < .25 ? 'perfect' : 'good');
  }
}
const SWIPE_TOL = .9;
function swipeResolve(n, a) {
  const f = (G.now - n.t0) / (n.end - n.t0);
  judge(n, angDiff(a, n.ang) > SWIPE_TOL ? 'miss' : f < .6 ? 'perfect' : 'good');
}
function chargeRelease(n) {
  const d = Math.abs(G.now - n.pressT - n.chargeT);
  judge(n, worse(n.pressQ, d < .07 ? 'perfect' : d < .15 ? 'good' : 'miss'));
}
function notesUp(p, id) {
  const n = N.own[id]; delete N.own[id]; if (!n || n.free || n.state === 'done') return;
  if (n.type === 'swipe') { n.held = false; return; } // a press without a swipe: try again
  if (n.type === 'grip' && Math.abs(n.sum) < .4) { n.held = false; return; }
  if (n.type === 'chain' && n.got <= 1) { n.held = false; n.got = 0; return; }
  if (n.type === 'charge') { chargeRelease(n); return; }
  if (n.type === 'ring') { judge(n, n.pressQ); return; }
  if (n.type === 'tsuppari') { n.held = false; return; } // a slap landed; ready for the next
  if (n.type === 'hold') { heldMiss(n, 'hold it till it\'s gone'); return; } // let go early: a miss
  judge(n, 'miss'); // let go too soon
}
// keyboard: space takes the most urgent tappable mark; arrows swipe, string, cut and grip
const urgent = types => G.notes.filter(n => n.state !== 'done' && !n.held && (types.includes(n.type) || (types.includes('ring') && disguised(n)))).sort((a, b) => a.tHit - b.tHit)[0];
function notesKeyDown() {
  const n = urgent(['ring', 'hold', 'drag', 'charge', 'tsuppari', 'seal']);
  if (!n) return;
  if (n.type === 'drag') { notesDown({ x: n.x, y: n.y }, 'key'); if (n.held) n.keyAuto = true; return; }
  notesDown({ x: n.x, y: n.y }, 'key');
}
const KEY_ROT = { U: 0, R: 1, D: 2, L: 3 };
function notesKeySwipe(d) {
  const n = urgent(['swipe', 'chain', 'salt', 'grip']); if (!n) return;
  if (n.type === 'swipe') swipeResolve(n, DIRS[d]);
  else if (n.type === 'chain') { const a = Math.atan2(n.y2 - n.y, n.x2 - n.x); n.startQ = G.now - n.tHit < .2 ? 'perfect' : 'good'; judge(n, angDiff(DIRS[d], a) > .8 ? 'miss' : n.startQ); }
  else if (n.type === 'salt') { const u = saltPos(n)[2]; if (u > 0) judge(n, Math.abs(u - .5) < .25 ? 'perfect' : 'good'); }
  else if (n.type === 'grip') { // the four arrows in turn, round the way it points
    const k = KEY_ROT[d]; if (k == null) return;
    if (n.kseq == null) { n.kseq = 1; n.kk = k; n.kT = G.now; return; }
    if (k !== (n.kk + n.dir + 4) % 4) { judge(n, 'miss'); return; }
    n.kk = k; if (++n.kseq >= 4) judge(n, n.kT - n.tHit < .25 ? 'perfect' : 'good');
  }
}

// ── drawing
function inkRing(x, y, r, lw, a) { if (a <= 0) return; ctx.strokeStyle = `rgba(${INK},${clamp(a)})`; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke(); }
function redRing(x, y, r, lw, a) { if (a <= 0) return; ctx.strokeStyle = `rgba(${VERMILION.join(',')},${clamp(a)})`; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke(); }
function numAt(n, x, y, a, light) { if (n.num) txt(String(n.num), x, y + 1, 24, { font: SC, italic: false, weight: 600, a, color: light ? 'rgb(243,237,223)' : undefined }); }
function approach(n, a, red) { const k = clamp((n.tHit - G.now) / n.A); if (k > 0) (red ? redRing : inkRing)(n.x, n.y, NOTE_R + 78 * k, 2.5, a * (.75 - .35 * k)); }
function timeArc(x, y, r, f, a) { ctx.strokeStyle = `rgba(${INK},${.35 * a})`; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - f)); ctx.stroke(); }
function drawNotes() {
  const now = G.now;
  // strokes first (they sit under everything), then the rest, latest on the bottom
  const under = n => n.type === 'drag' || n.type === 'chain';
  const order = G.notes.slice().sort((a, b) => (a.type === 'seal') - (b.type === 'seal') || under(b) - under(a) || b.tHit - a.tHit);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const fade = !N.demo && G.scene === 'bout' && hasAbil(OPPd(), 'fade');
  for (const n of order) {
    if (n.state === 'done') { drawNoteResult(n); continue; }
    const a = clamp((now - n.t0) / .18) * inkVis(n, fade), f = clamp((now - n.t0) / (n.end - n.t0));
    if (n.jumpT && now - n.jumpT < .35) { // the sidestep's smear, from where it stood to where it went
      const k = 1 - (now - n.jumpT) / .35; ctx.strokeStyle = `rgba(${INK},${.45 * k})`; ctx.lineWidth = 30 * k + 4;
      ctx.beginPath(); ctx.moveTo(n.from[0], n.from[1]); ctx.lineTo(n.x, n.y); ctx.stroke();
    }
    if (n.type === 'ring' || n.type === 'hold' || disguised(n)) {
      paperWash(n.x, n.y, 72, 72, .7 * a);
      const hp = n.type === 'hold' ? n.hp : 0;
      if (n.type === 'hold') {
        blot(ctx, n.x, n.y, (NOTE_R - 6) * (1 - hp * .85), .88 * a, 0, 1, n.id);
        inkRing(n.x, n.y, NOTE_R, 3, .5 * a);
        if (hp) { ctx.strokeStyle = `rgba(${VERMILION.join(',')},.9)`; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(n.x, n.y, NOTE_R + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hp); ctx.stroke(); }
        else timeArc(n.x, n.y, NOTE_R + 8, f, a);
        if (hp < .5) numAt(n, n.x, n.y, a * (1 - hp * 2), true);
      } else {
        inkRing(n.x, n.y, NOTE_R, 6, .9 * a); approach(n, a); numAt(n, n.x, n.y, a);
      }
    } else if (n.type === 'charge') { // a ring within a ring: the inner one fills as you hold, let go as it meets the outer
      paperWash(n.x, n.y, 72, 72, .7 * a);
      inkRing(n.x, n.y, NOTE_R, 6, .9 * a); inkRing(n.x, n.y, NOTE_R - 14, 2, .45 * a);
      if (n.held) {
        const p = (now - n.pressT) / n.chargeT, r = (NOTE_R - 3) * Math.min(1.15, p);
        ctx.fillStyle = `rgba(${VERMILION.join(',')},${p > .9 && p < 1.1 ? .75 : .45})`; ctx.beginPath(); ctx.arc(n.x, n.y, Math.max(1, r), 0, 7); ctx.fill();
      } else { approach(n, a); blot(ctx, n.x, n.y, 7, .8 * a, 0, 1, n.id); numAt(n, n.x - 42, n.y - 42, a); }
    } else if (n.type === 'swipe') {
      const aa = a * (1 - f * .6);
      paperWash(n.x, n.y, 70, 70, .7 * a);
      ctx.save(); ctx.translate(n.x, n.y);
      timeArc(0, 0, NOTE_R + 6, f, aa);
      ctx.rotate(n.ang); ctx.strokeStyle = `rgba(${INK},${.92 * aa})`;
      ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(-30, 0); ctx.lineTo(23, 0); ctx.stroke();
      ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(2, -20); ctx.lineTo(28, 0); ctx.lineTo(2, 20); ctx.stroke();
      ctx.restore(); numAt(n, n.x - 40, n.y - 40, aa);
    } else if (n.type === 'drag') {
      ctx.strokeStyle = `rgba(${INK},${.12 * a})`; ctx.lineWidth = 52; ctx.beginPath(); ctx.moveTo(n.x, n.y); ctx.lineTo(n.x2, n.y2); ctx.stroke();
      ctx.strokeStyle = `rgba(${INK},${.4 * a})`; ctx.lineWidth = 3; ctx.setLineDash([2, 10]); ctx.beginPath(); ctx.moveTo(n.x, n.y); ctx.lineTo(n.x2, n.y2); ctx.stroke(); ctx.setLineDash([]);
      inkRing(n.x2, n.y2, 26, 3, .7 * a);
      const hx = lerp(n.x, n.x2, n.prog), hy = lerp(n.y, n.y2, n.prog);
      if (n.prog > 0) { ctx.strokeStyle = `rgba(${INK},.9)`; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(n.x, n.y); ctx.lineTo(hx, hy); ctx.stroke(); }
      if (n.held) blot(ctx, hx, hy, 21, .92, 0, 1, n.id); else { paperWash(n.x, n.y, 66, 66, .7 * a); inkRing(n.x, n.y, NOTE_R, 6, .9 * a); approach(n, a); numAt(n, n.x, n.y, a); }
    } else if (n.type === 'chain') { // a string of dots: start on the ringed one, sweep through the rest
      const D = n.dots;
      ctx.strokeStyle = `rgba(${INK},${.3 * a})`; ctx.lineWidth = 3; ctx.setLineDash([2, 9]); ctx.beginPath(); D.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); ctx.setLineDash([]);
      if (n.got > 1) { ctx.strokeStyle = `rgba(${INK},.85)`; ctx.lineWidth = 9; ctx.beginPath(); D.slice(0, n.got).forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); }
      D.forEach((p, i) => { paperWash(p[0], p[1], 28, 28, .6 * a); blot(ctx, p[0], p[1], i < n.got ? DOT_R + 3 : DOT_R - 2, (i < n.got ? .95 : .7) * a, 0, 1, n.id + i); });
      inkRing(D[0][0], D[0][1], DOT_R + 14, 4, .85 * a * (1 - f * .5)); timeArc(D[0][0], D[0][1], DOT_R + 22, f, a);
      numAt(n, D[0][0] - 34, D[0][1] - 34, a);
    } else if (n.type === 'tsuppari') { // a count: slap it down to nothing
      const k = n.slapT ? Math.max(0, 1 - (now - n.slapT) / .12) : 0, R = NOTE_R * (1 + .12 * k);
      paperWash(n.x, n.y, 74, 74, .7 * a);
      blot(ctx, n.x, n.y, R - 4, .85 * a, 0, 1, n.id); timeArc(n.x, n.y, NOTE_R + 8, f, a);
      for (let i = 0; i < n.count; i++) { const an = -Math.PI / 2 + i * Math.PI * 2 / Math.max(n.count, 1); blot(ctx, n.x + Math.cos(an) * (NOTE_R + 18), n.y + Math.sin(an) * (NOTE_R + 18), 4, .8 * a, 0, 1, i); }
      txt(String(n.count), n.x, n.y + 2, 38, { font: SC, italic: false, weight: 600, a, color: 'rgb(243,237,223)' });
      numAt(n, n.x - 52, n.y - 52, a);
    } else if (n.type === 'feint') { // vermilion, struck through: leave it be
      paperWash(n.x, n.y, 70, 70, .6 * a);
      redRing(n.x, n.y, NOTE_R, 5, .85 * a); approach(n, a * .8, true);
      ctx.strokeStyle = `rgba(${VERMILION.join(',')},${.85 * a})`; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(n.x - 26, n.y + 26); ctx.lineTo(n.x + 26, n.y - 26); ctx.stroke();
    } else if (n.type === 'grip') { // a ring with a curling arrow: trace round it the way it goes
      paperWash(n.x, n.y, 80, 80, .7 * a);
      inkRing(n.x, n.y, NOTE_R - 10, 3, .5 * a);
      const s = n.dir, a0 = -Math.PI / 2, sweep = Math.PI * 1.55, done = n.held ? clamp(Math.abs(n.sum) / (Math.PI * 2)) : 0;
      ctx.strokeStyle = `rgba(${INK},${.9 * a})`; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(n.x, n.y, NOTE_R + 4, a0, a0 + s * sweep, s < 0); ctx.stroke();
      const ae = a0 + s * sweep, hx = n.x + Math.cos(ae) * (NOTE_R + 4), hy = n.y + Math.sin(ae) * (NOTE_R + 4), tx = -Math.sin(ae) * s, ty = Math.cos(ae) * s;
      ctx.beginPath(); ctx.moveTo(hx + tx * 14, hy + ty * 14); ctx.lineTo(hx - tx * 4 + Math.cos(ae) * 13, hy - ty * 4 + Math.sin(ae) * 13); ctx.moveTo(hx + tx * 14, hy + ty * 14); ctx.lineTo(hx - tx * 4 - Math.cos(ae) * 13, hy - ty * 4 - Math.sin(ae) * 13); ctx.stroke();
      if (done) { ctx.strokeStyle = `rgba(${VERMILION.join(',')},.9)`; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(n.x, n.y, NOTE_R + 16, a0, a0 + s * Math.PI * 2 * done, s < 0); ctx.stroke(); }
      else timeArc(n.x, n.y, NOTE_R + 16, f, a);
      numAt(n, n.x, n.y, a);
    } else if (n.type === 'salt') { // a bundle of salt flung across: cut it
      const [x, y, u] = saltPos(n); if (u < 0) continue;
      const [px, py] = saltPos(n, now - .12);
      ctx.strokeStyle = `rgba(${INK},.25)`; ctx.lineWidth = 14; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke();
      paperWash(x, y, 46, 46, .6);
      ctx.save(); ctx.translate(x, y); ctx.rotate(now * 7);
      blot(ctx, 0, 0, 22, .92, 0, 1, n.id); blot(ctx, 0, -20, 9, .92, 0, 1, n.id + 1);
      ctx.fillStyle = 'rgb(243,237,223)'; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(Math.cos(i * 2.4) * 10, Math.sin(i * 2.4) * 10 + 3, 2.6, 0, 7); ctx.fill(); }
      ctx.restore(); numAt(n, x - 34, y - 34, 1);
    } else if (n.type === 'seal') {
      const z = 2.2 * LAY.seal.r * (1 + .06 * Math.sin(now * 9)), s = ST.seals['投'];
      paperWash(n.x, n.y, 100, 100, .6); ctx.drawImage(s.c, n.x - z / 2, n.y - z / 2, z, z);
    }
  }
}
function drawNoteResult(n) {
  const age = G.now - n.tEnd, p = clamp(age / .55), a = 1 - p, end = n.type === 'drag' || n.type === 'chain';
  if (n.q !== 'miss') inkRing(end ? n.x2 : n.x, end ? n.y2 : n.y, NOTE_R + 30 * p, 4 * a, .6 * a);
  const word = n.type === 'feint' && n.q === 'perfect' ? 'kept still' : n.q;
  txt(word, end ? n.x2 : n.x, (end ? n.y2 : n.y) - 8 - age * 40, n.q === 'perfect' ? 32 : 28, { a: a * .9, weight: 600, color: n.q === 'miss' ? `rgb(${VERMILION.join(',')})` : undefined });
}
