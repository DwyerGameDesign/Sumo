// rig.js — xieyi rikishi: one pale body mass + loaded contour strokes + burnt-ink details.
// Units: a figure about 520 tall, feet at (0,0), y up = negative. Front view (opponent) or back view (you).
'use strict';

function st(L, pts, o) { draw(L, mk(pts, o)); }

// Outline of a limb through pts with radii → {poly, sideA, sideB}
function limb(pts, rads) {
  const A = [], B = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const r = rads[i];
    A.push([pts[i][0] - dy * r, pts[i][1] + dx * r]); B.push([pts[i][0] + dy * r, pts[i][1] - dx * r]);
  }
  const e = pts[pts.length - 1], e2 = pts[pts.length - 2], s0 = pts[0], s1 = pts[1];
  const el = Math.hypot(e[0] - e2[0], e[1] - e2[1]) || 1, sl = Math.hypot(s1[0] - s0[0], s1[1] - s0[1]) || 1;
  const re = rads[rads.length - 1], rs = rads[0];
  const capE = [e[0] + (e[0] - e2[0]) / el * re * .8, e[1] + (e[1] - e2[1]) / el * re * .8];
  const capS = [s0[0] - (s1[0] - s0[0]) / sl * rs * .5, s0[1] - (s1[1] - s0[1]) / sl * rs * .5];
  return { poly: [capS, ...A, capE, ...B.slice().reverse()], A, B };
}

// arm poses, relative to hip: [shoulder, elbow, hand, handScale]
function armRel(mode, s, back) {
  const S = [s * 132, -245];
  if (back) switch (mode) {
    case 'thrust': return [S, [s * 112, -330], [s * 42, -410], .85];
    case 'push': return [S, [s * 135, -322], [s * 74, -392], .85];
    case 'locked': return [S, [s * 158, -320], [s * 86, -372], .9];
    case 'flail': return [S, [s * 212, -285], [s * 245, -365], 1];
    case 'wide': return [S, [s * 220, -165], [s * 252, -88], 1];
    case 'knees': return [S, [s * 172, -90], [s * 140, 70], 1];
    default: return [S, [s * 182, -152], [s * 172, -62], 1];
  }
  switch (mode) {
    case 'up': return [S, [s * 205, -282], [s * 178, -385], 1.2];
    case 'slap': return [S, [s * 100, -212], [-s * 20, -196], 1.55];
    case 'wide': return [S, [s * 218, -198], [s * 246, -118], 1.2];
    case 'grab': return [S, [s * 175, -150], [s * 100, -70], 1.45];
    case 'push': return [S, [s * 175, -215], [s * 112, -150], 1.5];
    case 'guard': return [S, [s * 122, -168], [s * 46, -206], 1.25];
    case 'flail': return [S, [s * 208, -252], [s * 228, -322], 1];
    case 'knees': return [S, [s * 165, -95], [s * 128, 62], 1.1];
    case 'locked': return [S, [s * 192, -165], [s * 128, -40], 1.2];
    default: return [S, [s * 178, -160], [s * 160, -70], 1];
  }
}
const ARM_BEHIND = { thrust: 1, push: 1, locked: 1 };

// strapping tape round a limb: a cream band across the segment a→b at t, inked at both edges
function tapeBand(L, a, b, t, r, seed) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, nx = -uy, ny = ux, h = 13;
  const c = [a[0] + dx * t, a[1] + dy * t], P = (s, k) => [c[0] + ux * s * h + nx * k * r, c[1] + uy * s * h + ny * k * r];
  block(L, [P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)], PIG.cream, 1, seed);
  for (const s of [-1, 1]) st(L, [P(s, -1), P(s, 1)], { w: 2.5, tone: TONE.zhong, dry: .4, prof: 'tip' });
}
function rikishi(L, P, K, back) {
  reseed(K.seed * 1000 + (P.id || 1) * 97);
  const cr = P.cr || 0, lean = P.lean || 0, tilt = P.tilt || 0, w = K.w, bw = K.w * K.belly, bt = K.tone;
  const hip = [P.dx || 0, -175 + cr * 58];
  const ca = Math.cos(tilt), sa = Math.sin(tilt), sc = 1 + lean * .14, dn = lean * 26;
  const U = (x, y) => { const X = x * sc, Y = y * sc; return [hip[0] + X * ca - Y * sa, hip[1] + dn + X * sa + Y * ca]; };
  const fL = [-112 - cr * 40, 0], fR = [112 + cr * 40, 0];
  const kn = s => [s * (130 + cr * 58) * Math.min(1.08, w), -92 + cr * 24];

  // ── legs
  for (const s of [-1, 1]) {
    const f = s < 0 ? fL : fR, k = kn(s);
    const hipOut = [hip[0] + s * 140 * bw, hip[1] + 6], crotch = [hip[0] + s * 18, hip[1] + 72];
    const poly = [hipOut, [k[0] + s * 36, k[1] - 6], [f[0] + s * 30, f[1] - 26], [f[0] + s * 46, f[1] - 3], [f[0] - s * 28, f[1] - 2], [f[0] - s * 22, f[1] - 26], [k[0] - s * 30, k[1] + 8], crotch];
    mass(L.wet, poly, TONE.dan * .78 * bt, 3, s + 5);
    st(L, [hipOut, [k[0] + s * 36, k[1] - 4], [f[0] + s * 30, f[1] - 20]], { w: 10, tone: TONE.nong, dry: .35, prof: 'robe', darkDir: [s, 0], side: .7 });
    st(L, [crotch, [k[0] - s * 28, k[1] + 8], [f[0] - s * 20, f[1] - 22]], { w: 5, tone: TONE.zhong, dry: .45, prof: 'tip' });
    st(L, [[k[0] - s * 14, k[1] - 6], [k[0] + s * 4, k[1] + 2], [k[0] + s * 18, k[1] - 4]], { w: 4, tone: TONE.zhong, dry: .4, prof: 'tip' });
    mass(L.wet, ellipsePts(f[0] + s * 8, f[1] - 7, 44, 12, 12), TONE.zhong * .75, 2, s + 9);
    st(L, [[f[0] - s * 32, f[1] - 1], [f[0] + s * 8, f[1] + 1], [f[0] + s * 48, f[1] - 3]], { w: 6, tone: TONE.nong, dry: .3, prof: 'brush' });
  }

  // ── arms that sit behind the body (back view reaching forward)
  const arms = [];
  for (const s of [-1, 1]) {
    const mode = s < 0 ? P.armL : P.armR;
    const [S, E, Hn, hs] = armRel(mode || 'rest', s, back);
    arms.push({ s, mode, pts: [U(S[0] * w, S[1]), U(E[0], E[1]), U(Hn[0], Hn[1])], hs: hs * sc });
  }
  const drawArm = a => {
    const { s, pts, hs } = a, r = [42 * w * sc, 31 * sc, 24 * sc];
    const lb = limb(pts, r);
    mass(L.wet, lb.poly, TONE.dan * .82 * bt, 3, s * 3 + 40);
    // pick the outer side (normal pointing away from body centre)
    const mid = 1, outerA = Math.sign(lb.A[mid][0] - pts[mid][0]) === s;
    const outer = outerA ? lb.A : lb.B, inner = outerA ? lb.B : lb.A;
    st(L, outer.map(p => [p[0], p[1]]), { w: 9, tone: TONE.nong, dry: .35, prof: 'robe', darkDir: [s, 0], side: .7 });
    st(L, inner.slice(1).map(p => [p[0], p[1]]), { w: 4.5, tone: TONE.zhong, dry: .5, prof: 'tip' });
    // hand: a pale mass + loaded edge + finger strokes
    const h = pts[2], hr = 25 * hs;
    mass(L.wet, ellipsePts(h[0], h[1], hr * 1.05, hr * .92, 14), TONE.dan * 1.05 * bt, 2, s * 7 + 3);
    st(L, arcPts(h[0], h[1], hr, hr * .9, s > 0 ? -1.2 : Math.PI + 1.2, s > 0 ? 1.9 : Math.PI - 1.9, 10), { w: 6, tone: TONE.nong, dry: .35, prof: 'tip' });
    for (let i = 0; i < 3; i++) {
      const a0 = (s > 0 ? -.9 : Math.PI + .9) + s * i * .42;
      st(L, [[h[0] + Math.cos(a0) * hr * .35, h[1] + Math.sin(a0) * hr * .35], [h[0] + Math.cos(a0) * hr * 1.08, h[1] + Math.sin(a0) * hr * 1.08]], { w: 3, tone: TONE.zhong, dry: .3, prof: 'tip' });
    }
    if (K.tape === s && !back) tapeBand(L, pts[1], pts[2], .55, 30 * sc, 15);
  };
  if (back) for (const a of arms) if (ARM_BEHIND[a.mode]) drawArm(a);

  // ── mawashi
  const band = [U(-152 * bw, -20), U(152 * bw, -20), U(144 * bw, 26), U(-144 * bw, 26)], mc = K.mawashi;
  mass(L.wet, band, mc ? TONE.qing * .9 : TONE.zhong * 1.1, 3, 11); // a coloured mawashi keeps only a light wash under its block
  if (mc) block(L, band, mc, 2, 11);
  st(L, [U(-150 * bw, -16), U(0, back ? -12 : -6), U(150 * bw, -16)], { w: 8, tone: TONE.nong, dry: .5, prof: 'even' });
  st(L, [U(-142 * bw, 24), U(0, 31), U(142 * bw, 24)], { w: 7, tone: TONE.nong, dry: .55, prof: 'even' });
  if (!back) {
    const apron = [U(-34, 22), U(34, 22), U(27, 98), U(-27, 98)];
    mass(L.wet, apron, mc ? TONE.qing : TONE.zhong, 2, 12);
    if (mc) block(L, apron, mc, 1.5, 12);
    for (let i = 0; i < 9; i++) { const x = -34 + i * 8.5; st(L, [U(x, 26), U(x * 1.12 + (i % 2 ? 2 : -2), 90 + (i % 3) * 6)], { w: 2.6, tone: TONE.jiao, dry: .2, prof: 'tip' }); }
  } else {
    // buttocks below the band, the knot and the strap between them
    for (const s of [-1, 1]) st(L, [U(s * 8, 30), U(s * 70, 70), U(s * 132 * bw, 40)], { w: 6, tone: TONE.zhong, dry: .45, prof: 'tip' });
    const strap = [U(-18, 22), U(18, 22), U(7, 112), U(-7, 112)], knot = [U(-30, -30), U(30, -30), U(26, 26), U(-26, 26)];
    mass(L.wet, strap, mc ? TONE.dan : TONE.nong, 2, 13);
    mass(L.wet, knot, mc ? TONE.dan * 1.1 : TONE.nong * 1.05, 2, 14);
    if (mc) { block(L, strap, mc, 1.5, 13); block(L, knot, mc, 1.5, 14); }
    st(L, [U(-26, -28), U(-24, 24)], { w: 6, tone: TONE.jiao, dry: .4, prof: 'even' });
    st(L, [U(26, -28), U(24, 24)], { w: 6, tone: TONE.jiao, dry: .4, prof: 'even' });
  }

  // ── torso: one pale mass + two loaded strokes
  const rel = [[-58, -272, 1], [-128, -258, 1], [-152, -222, 1], [-174, -150, 2], [-180, -85, 2], [-162, -25, 2], [-112, 12, 2], [0, 22, 2], [112, 12, 2], [162, -25, 2], [180, -85, 2], [174, -150, 2], [152, -222, 1], [128, -258, 1], [58, -272, 1], [0, -278, 1]];
  const torso = rel.map(([x, y, t]) => U(x * (t === 1 ? w : bw), y));
  mass(L.wet, torso, TONE.dan * bt, 4, 21, [hip[0], hip[1] - 280, hip[0], hip[1], 1, .78]);
  for (const s of [-1, 1]) {
    st(L, [U(s * 150 * w, -224), U(s * 174 * bw, -150), U(s * 180 * bw, -85), U(s * 162 * bw, -25), U(s * 112 * bw, 10)], { w: 17, tone: TONE.nong, dry: .3, prof: 'robe', darkDir: [s, 0], side: .85, wet: .25 });
    st(L, [U(s * 36, -274), U(s * 96 * w, -268), U(s * 142 * w, -246)], { w: 8, tone: TONE.zhong, dry: .4, prof: 'tip' });
    if (!back) st(L, [U(s * 18, -206), U(s * 70 * w, -184), U(s * 120 * w, -198)], { w: 6, tone: TONE.zhong, dry: .45, prof: 'tip' });
    else st(L, [U(s * 40, -236), U(s * 70, -200), U(s * 96, -176)], { w: 6, tone: TONE.zhong, dry: .5, prof: 'tip' });
  }
  if (!back) {
    st(L, [U(-122 * bw, -34), U(0, -10), U(122 * bw, -34)], { w: 7, tone: TONE.zhong, dry: .45, prof: 'lens' });
    const nv = U(0, -78); blot(L.dry, nv[0], nv[1], 5, .7, 0, .7, 3);
    st(L, [U(-40, -60), U(0, -52), U(40, -60)], { w: 3, tone: TONE.dan, dry: .5, prof: 'lens' });
  } else {
    st(L, [U(0, -262), U(3, -160), U(0, -40)], { w: 5, tone: TONE.dan, dry: .55, prof: 'tip' });
    st(L, [U(-90 * bw, -38), U(0, -30), U(90 * bw, -38)], { w: 5, tone: TONE.dan, dry: .5, prof: 'lens' });
  }

  // ── arms in front of the body
  for (const a of arms) if (!back || !ARM_BEHIND[a.mode]) drawArm(a);

  // ── head
  const hr = 50 * K.head * sc, hc = U(0, -322 + lean * 10);
  const hx = hc[0], hy = hc[1];
  if (!back) {
    mass(L.wet, ellipsePts(hx, hy, hr * .98, hr * 1.08, 20), TONE.qing * 1.6 * bt, 2, 31);
    st(L, [[hx - hr * .96, hy - hr * .15], [hx - hr * .86, hy + hr * .55], [hx - hr * .3, hy + hr * 1.04], [hx + hr * .3, hy + hr * 1.04], [hx + hr * .86, hy + hr * .55], [hx + hr * .96, hy - hr * .15]], { w: 7, tone: TONE.nong, dry: .35, prof: 'tip' });
    st(L, [[hx - hr * .5, hy + hr * 1.16], [hx, hy + hr * 1.26], [hx + hr * .5, hy + hr * 1.16]], { w: 4, tone: TONE.dan, dry: .5, prof: 'lens' });
    for (const s of [-1, 1]) st(L, arcPts(hx + s * hr * 1.0, hy + hr * .08, hr * .16, hr * .26, s > 0 ? -1.4 : Math.PI + 1.4, s > 0 ? 1.4 : Math.PI - 1.4, 6), { w: 4, tone: TONE.zhong, dry: .4, prof: 'tip' });
    // hair cap, oiled back
    const cap = arcPts(hx, hy - hr * .05, hr * 1.04, hr * 1.12, Math.PI * 1.03, Math.PI * 1.97, 14).map(p => [p[0], p[1]]);
    cap.push([hx + hr * .78, hy - hr * .42], [hx, hy - hr * .62], [hx - hr * .78, hy - hr * .42]);
    mass(L.wet, cap, TONE.nong * 1.05, 2, 33);
    st(L, [[hx - hr * .8, hy - hr * .44], [hx, hy - hr * .64], [hx + hr * .8, hy - hr * .44]], { w: 4, tone: TONE.jiao, dry: .5, prof: 'tip' });
    face(L, hx, hy, hr, P.face || 'calm', K);
  } else {
    mass(L.wet, ellipsePts(hx, hy, hr * .98, hr * 1.06, 20), TONE.qing * 1.6 * bt, 2, 31);
    const cap = arcPts(hx, hy, hr * 1.03, hr * 1.1, Math.PI * .95, Math.PI * 2.05, 16).map(p => [p[0], p[1]]);
    cap.push([hx + hr * .7, hy + hr * .6], [hx, hy + hr * .72], [hx - hr * .7, hy + hr * .6]);
    mass(L.wet, cap, TONE.nong * 1.08, 2, 34);
    for (let i = -2; i <= 2; i++) st(L, [[hx + i * hr * .3, hy - hr * .9], [hx + i * hr * .34, hy + hr * .55]], { w: 3, tone: TONE.jiao, dry: .65, prof: 'tip' });
    for (const s of [-1, 1]) st(L, arcPts(hx + s * hr * 1.0, hy + hr * .1, hr * .14, hr * .24, s > 0 ? -1.4 : Math.PI + 1.4, s > 0 ? 1.4 : Math.PI - 1.4, 6), { w: 4, tone: TONE.zhong, dry: .4, prof: 'tip' });
  }
  // topknot (chonmage)
  const kz = back ? 1 : (K.kzot || 1), ty = hy - hr * (1.02 + .06 * kz);
  mass(L.wet, ellipsePts(hx, ty, hr * .44 * kz, hr * .2 * Math.sqrt(kz), 14), TONE.jiao * .95, 2, 35);
  st(L, [[hx - hr * .46 * kz, ty], [hx, ty - hr * .2 * Math.sqrt(kz)], [hx + hr * .46 * kz, ty + 2]], { w: 5, tone: TONE.jiao, dry: .3, prof: 'tip' });
  if (back) st(L, [[hx - hr * .12, ty + hr * .2], [hx + hr * .14, ty + hr * .2]], { w: 5, tone: 1, dry: .15, prof: 'even', color: VERMILION }); // the one red accent: your topknot cord
  else st(L, [[hx - hr * .1, ty + hr * .18], [hx + hr * .1, ty + hr * .18]], { w: 3, tone: TONE.jiao, dry: .2, prof: 'even' });
  if (K.scar && !back) st(L, [[hx + hr * .22, hy - hr * .42], [hx + hr * .4, hy - hr * .05], [hx + hr * .58, hy + hr * .3]], { w: 5, tone: TONE.nong, dry: .3, prof: 'tip' });
  if (K.wild && !back) for (let i = 0; i < 7; i++) { // storm-blown loose hair
    const a = Math.PI * (1.08 + i * .14), r0 = hr * .98, r1 = hr * (1.45 + (i % 2) * .25);
    st(L, [[hx + Math.cos(a) * r0, hy + Math.sin(a) * r0], [hx + Math.cos(a - .12) * (r0 + r1) / 2, hy + Math.sin(a - .12) * (r0 + r1) / 2], [hx + Math.cos(a - .3) * r1, hy + Math.sin(a - .3) * r1]], { w: 5, tone: TONE.jiao, dry: .55, prof: 'nail' });
  }
}

function face(L, hx, hy, hr, f, K) {
  const B = TONE.jiao, bw = 1.6 * (K.brow || 1);
  const ex = hr * .38, ey = hy + hr * .02, by = hy - hr * .24, my = hy + hr * .58;
  const brow = (s, inner, outer) => st(L, [[hx + s * hr * .14, by + inner], [hx + s * hr * .38, by + (inner + outer) / 2 - 2], [hx + s * hr * .64, by + outer]], { w: 6 * bw, tone: B, dry: .35, prof: 'nail' });
  // brows
  for (const s of [-1, 1]) {
    if (f === 'calm') brow(s, 0, -2);
    else if (f === 'pain' || f === 'dazed') brow(s, -8, 4);
    else brow(s, 7, -9);
  }
  // eyes
  for (const s of [-1, 1]) {
    const x = hx + s * ex;
    if (f === 'calm') st(L, [[x - hr * .14, ey], [x + hr * .14, ey - 1]], { w: 4, tone: B, dry: .2, prof: 'lens' });
    else if (f === 'angry' || f === 'strain') { st(L, [[x - s * hr * .16, ey + 2], [x + s * hr * .14, ey - 4]], { w: 4.5, tone: B, dry: .2, prof: 'lens' }); if (f === 'angry') blot(L.dry, x, ey + 1, 3.2, .95, 0, 1, s); }
    else if (f === 'shout') { st(L, arcPts(x, ey, hr * .13, hr * .1, 0, Math.PI * 2, 10), { w: 3, tone: B, dry: .25, prof: 'even' }); blot(L.dry, x, ey, 3.4, .95, 0, 1, s); }
    else if (f === 'pain') st(L, [[x - s * hr * .15, ey - 5], [x + s * hr * .1, ey + 1], [x - s * hr * .15, ey + 6]], { w: 3.5, tone: B, dry: .25, prof: 'tip' });
    else if (f === 'dazed') st(L, arcPts(x, ey, hr * .12, hr * .12, 0, Math.PI * 3.4, 14, 1, .6), { w: 2.5, tone: B, dry: .3, prof: 'even' });
  }
  // nose
  st(L, [[hx - 2, hy + hr * .1], [hx - 5, hy + hr * .32], [hx + 6, hy + hr * .36]], { w: 3.5, tone: TONE.nong, dry: .35, prof: 'tip' });
  // mouth
  if (f === 'calm') st(L, [[hx - hr * .24, my], [hx + hr * .24, my + 1]], { w: 4, tone: B, dry: .3, prof: 'lens' });
  else if (f === 'angry') st(L, [[hx - hr * .28, my + 4], [hx, my - 2], [hx + hr * .28, my + 4]], { w: 4.5, tone: B, dry: .3, prof: 'lens' });
  else if (f === 'strain') { st(L, [[hx - hr * .32, my], [hx + hr * .32, my]], { w: 4, tone: B, dry: .3, prof: 'lens' }); for (let i = -2; i <= 2; i++) st(L, [[hx + i * hr * .11, my - 5], [hx + i * hr * .11, my + 5]], { w: 2, tone: B, dry: .3, prof: 'even' }); }
  else if (f === 'shout' || f === 'pain') { mass(L.wet, ellipsePts(hx, my + 3, hr * (f === 'shout' ? .26 : .18), hr * (f === 'shout' ? .17 : .2), 12), TONE.jiao, 1.5, 4); }
  else if (f === 'dazed') st(L, arcPts(hx, my, hr * .08, hr * .08, 0, Math.PI * 2, 8), { w: 3, tone: B, dry: .3, prof: 'even' });
  if (K.stache) for (const s of [-1, 1]) st(L, [[hx + s * hr * .04, hy + hr * .42], [hx + s * hr * .22, hy + hr * .44], [hx + s * hr * .36, hy + hr * .54]], { w: 5, tone: TONE.jiao, dry: .4, prof: 'nail' });
  if (K.beard) for (const s of [-1, 1]) st(L, [[hx + s * hr * .12, hy + hr * .44], [hx + s * hr * .4, hy + hr * .56], [hx + s * hr * .5, hy + hr * .82]], { w: 4, tone: TONE.nong, dry: .5, prof: 'nail' });
}

// ── opponent poses (mirrored *R versions are drawn flipped)
const OPP_POSES = {
  idle: { id: 1, cr: .15, armL: 'rest', armR: 'rest', face: 'calm' },
  tell: { id: 2, cr: .1, armL: 'up', armR: 'rest', face: 'angry', tilt: .05 },
  slap: { id: 3, cr: .2, armL: 'slap', armR: 'rest', face: 'shout', tilt: -.07, lean: .3 },
  tellCharge: { id: 4, cr: .75, armL: 'knees', armR: 'knees', face: 'angry', lean: .35 },
  charge: { id: 5, cr: .45, armL: 'push', armR: 'push', face: 'shout', lean: 1 },
  tellGrab: { id: 6, cr: .3, armL: 'wide', armR: 'wide', face: 'angry', lean: .1 },
  grab: { id: 7, cr: .35, armL: 'grab', armR: 'grab', face: 'shout', lean: .65 },
  open: { id: 8, cr: 0, armL: 'flail', armR: 'rest', face: 'dazed', tilt: .08 },
  hit: { id: 9, cr: .05, armL: 'flail', armR: 'flail', face: 'pain', tilt: -.1, lean: -.3 },
  guard: { id: 10, cr: .2, armL: 'guard', armR: 'guard', face: 'angry' },
  squat: { id: 11, cr: 1, armL: 'knees', armR: 'knees', face: 'angry', lean: .25 },
  locked: { id: 12, cr: .4, armL: 'locked', armR: 'locked', face: 'strain', lean: .45 },
  win: { id: 13, cr: 0, armL: 'rest', armR: 'rest', face: 'calm', lean: -.1 },
};
const PL_POSES = {
  idle: { id: 1, cr: .2, armL: 'rest', armR: 'rest' },
  dodge: { id: 2, cr: .3, armL: 'wide', armR: 'rest', tilt: -.22 },
  brace: { id: 3, cr: .55, armL: 'push', armR: 'push', lean: .3 },
  thrust: { id: 4, cr: .25, armL: 'thrust', armR: 'rest', tilt: .06 },
  shove: { id: 5, cr: .35, armL: 'push', armR: 'push', lean: .5 },
  duck: { id: 6, cr: .95, armL: 'wide', armR: 'wide' },
  stagger: { id: 7, cr: .1, armL: 'flail', armR: 'flail', tilt: .14 },
  squat: { id: 8, cr: 1, armL: 'knees', armR: 'knees', lean: .2 },
  locked: { id: 9, cr: .45, armL: 'locked', armR: 'locked', lean: .3 },
};

// ── side view: two rikishi locked chest to chest. Faces right (+x); the opponent is drawn mirrored.
// Same units as above: feet on y=0, about 520 tall standing. lean > 0 tips the body forward at the hip.
function sideArm(mode) { // shoulder→elbow→hand, local to the torso (upright, facing +x)
  switch (mode) {
    case 'push': return [[40, -235], [140, -225], [235, -250]];
    case 'over': return [[40, -240], [120, -300], [225, -300]];
    case 'flail': return [[30, -240], [-40, -320], [-30, -410]];
    case 'drop': return [[30, -235], [60, -140], [70, -60]];
    default: return [[40, -235], [120, -150], [215, -95]]; // grip: reaching for his belt
  }
}
function rikishiSide(L, P, K, red) {
  reseed(K.seed * 1000 + (P.id || 1) * 131 + 7);
  const cr = P.cr || 0, lean = P.lean || 0, w = K.w, bw = K.w * K.belly, bt = K.tone;
  const hip = [P.dx || 0, -180 + cr * 62];
  const ca = Math.cos(lean), sa = Math.sin(lean);
  const U = (x, y) => [hip[0] + x * ca - y * sa, hip[1] + x * sa + y * ca];
  const fF = [P.front ?? 80, 0], fB = [-(P.back ?? 110), 0];

  // ── legs: back leg first (paler, behind), then the front one
  const leg = (f, near, s) => {
    const h = U(s * 30, 10), mid = [(h[0] + f[0]) / 2, (h[1] + f[1]) / 2];
    const bend = 46 + cr * 60, k = [mid[0] + bend * .9, mid[1] - bend * .25];
    const tone = (near ? TONE.dan * .8 : TONE.dan * .55) * bt;
    const lb = limb([h, k, [f[0], f[1] - 20]], [72 * bw, 46, 30]);
    mass(L.wet, lb.poly, tone, 3, s + 50);
    st(L, [h, k, [f[0] + 4, f[1] - 18]], { w: near ? 7 : 4, tone: near ? TONE.nong : TONE.zhong, dry: .4, prof: 'robe' });
    mass(L.wet, ellipsePts(f[0] + 18, f[1] - 8, 40, 11, 12), TONE.zhong * (near ? .8 : .55), 2, s + 60);
    st(L, [[f[0] - 20, f[1] - 1], [f[0] + 20, f[1] + 1], [f[0] + 58, f[1] - 4]], { w: 6, tone: near ? TONE.nong : TONE.zhong, dry: .35, prof: 'brush' });
  };
  leg(fB, false, -1); leg(fF, true, 1);

  // ── arms: far arm behind the body (pale), near arm in front
  const arm = (mode, near) => {
    const [S, E, Hn] = sideArm(mode).map(p => near ? p : [p[0] - 30, p[1] - 8]);
    const pts = [U(S[0] * w, S[1]), U(E[0], E[1]), U(Hn[0], Hn[1])];
    const lb = limb(pts, [44 * w, 32, 24]);
    mass(L.wet, lb.poly, TONE.dan * (near ? .85 : .5) * bt, 3, near ? 70 : 71);
    if (near) {
      st(L, lb.A, { w: 8, tone: TONE.nong, dry: .38, prof: 'robe' });
      st(L, lb.B.slice(1), { w: 4.5, tone: TONE.zhong, dry: .5, prof: 'tip' });
    } else st(L, lb.A, { w: 4, tone: TONE.zhong, dry: .55, prof: 'tip' });
    const h = pts[2], hr = 24;
    mass(L.wet, ellipsePts(h[0], h[1], hr, hr * .86, 12), TONE.dan * (near ? 1.05 : .6) * bt, 2, near ? 72 : 73);
    if (near && K.tape) tapeBand(L, pts[1], pts[2], .55, 28, 74);
    if (near) for (let i = 0; i < 3; i++) { const a = -.5 + i * .45 + lean; st(L, [[h[0] + Math.cos(a) * hr * .3, h[1] + Math.sin(a) * hr * .3], [h[0] + Math.cos(a) * hr * 1.1, h[1] + Math.sin(a) * hr * 1.1]], { w: 3, tone: TONE.zhong, dry: .3, prof: 'tip' }); }
  };
  arm(P.armFar || P.arm || 'grip', false);

  // ── torso, profile: flat-ish back on the left, the belly bulging forward
  const rel = [[-96, 18], [-122, -70], [-114, -170], [-84, -246], [-28, -284], [40, -282], [96, -246], [128, -186], [160 * bw, -112], [164 * bw, -50], [136 * bw, 4], [70, 26], [0, 30]];
  const torso = rel.map(([x, y]) => U(x, y));
  mass(L.wet, torso, TONE.dan * bt, 4, 80, [...U(0, -284), ...U(0, 20), 1, .8]);
  st(L, [U(-84, -246), U(-114, -170), U(-122, -70), U(-98, 12)], { w: 15, tone: TONE.nong, dry: .32, prof: 'robe', side: .8, darkDir: [-1, 0] });
  st(L, [U(96, -246), U(128, -186), U(160 * bw, -112), U(164 * bw, -50), U(136 * bw, 4)], { w: 12, tone: TONE.nong, dry: .35, prof: 'robe', side: .8, darkDir: [1, 0] });
  st(L, [U(60, -214), U(104, -200), U(122, -178)], { w: 5, tone: TONE.zhong, dry: .45, prof: 'tip' }); // chest
  st(L, [U(120 * bw, -40), U(150 * bw, -60)], { w: 4, tone: TONE.zhong, dry: .5, prof: 'tip' }); // belly fold

  // ── mawashi: band round the hips, the knot standing out at the back
  const sband = [U(-110, -22), U(150 * bw, -26), U(140 * bw, 18), U(-104, 22)], mc = K.mawashi;
  mass(L.wet, sband, mc ? TONE.qing * .9 : TONE.zhong * .85, 3, 81);
  if (mc) block(L, sband, mc, 2, 81);
  st(L, [U(-110, -24), U(20, -30), U(150 * bw, -28)], { w: 8, tone: TONE.nong, dry: .5, prof: 'even' });
  st(L, [U(-104, 24), U(20, 28), U(140 * bw, 20)], { w: 7, tone: TONE.nong, dry: .55, prof: 'even' });
  const sknot = [U(-104, -20), U(-130, -16), U(-132, 14), U(-104, 18)];
  mass(L.wet, sknot, mc ? TONE.dan : TONE.nong * .9, 2, 82);
  if (mc) block(L, sknot, mc, 1.5, 82);
  st(L, [U(-130, -16), U(-131, 14)], { w: 4, tone: TONE.jiao, dry: .45, prof: 'even' });
  st(L, [U(130 * bw, 22), U(122 * bw, 70), U(110 * bw, 96)], { w: 5, tone: TONE.nong, dry: .4, prof: 'tip' }); // sagari

  arm(P.arm || 'grip', true);

  // ── head in profile: nose and brow to the right, hair cap to the left, topknot folded forward
  const hr = 48 * K.head, hc = U(52, -326 + (P.duck || 0)), hx = hc[0], hy = hc[1];
  mass(L.wet, ellipsePts(hx, hy, hr * .95, hr * 1.06, 20), TONE.qing * 1.6 * bt, 2, 83);
  st(L, [[hx + hr * .7, hy - hr * .7], [hx + hr * .96, hy - hr * .2], [hx + hr * .9, hy + hr * .5], [hx + hr * .5, hy + hr * 1.0], [hx, hy + hr * 1.06]], { w: 6, tone: TONE.nong, dry: .35, prof: 'tip' });
  const cap = arcPts(hx, hy, hr * 1.0, hr * 1.1, Math.PI * .62, Math.PI * 1.62, 14).map(p => [p[0], p[1]]);
  cap.push([hx + hr * .2, hy - hr * .7], [hx - hr * .25, hy - hr * .15], [hx - hr * .55, hy + hr * .4]);
  mass(L.wet, cap, TONE.nong * 1.05, 2, 84);
  // face
  const f = P.face || 'strain', B = TONE.jiao, bw2 = 1.5 * (K.brow || 1);
  st(L, [[hx + hr * .92, hy - hr * .04], [hx + hr * 1.18, hy + hr * .26], [hx + hr * .95, hy + hr * .34]], { w: 5, tone: TONE.nong, dry: .3, prof: 'tip' }); // nose
  st(L, [[hx + hr * .38, hy - hr * .3 + (f === 'pain' || f === 'dazed' ? -4 : 4)], [hx + hr * .8, hy - hr * .26 + (f === 'pain' || f === 'dazed' ? 4 : -4)]], { w: 6 * bw2, tone: B, dry: .35, prof: 'nail' }); // brow
  if (f === 'dazed') st(L, arcPts(hx + hr * .62, hy - hr * .04, hr * .1, hr * .1, 0, Math.PI * 3, 10), { w: 2.5, tone: B, dry: .3, prof: 'even' });
  else { st(L, [[hx + hr * .5, hy - hr * .06], [hx + hr * .76, hy - hr * .08]], { w: 4, tone: B, dry: .2, prof: 'lens' }); if (f === 'shout') blot(L.dry, hx + hr * .66, hy - hr * .07, 3, .95, 0, 1, 5); }
  if (f === 'shout' || f === 'pain') mass(L.wet, ellipsePts(hx + hr * .78, hy + hr * .62, hr * .14, hr * .16, 10), TONE.jiao, 1.2, 85);
  else st(L, [[hx + hr * .62, hy + hr * .62], [hx + hr * .88, hy + hr * .6]], { w: 4, tone: B, dry: .3, prof: 'lens' });
  st(L, arcPts(hx - hr * .08, hy + hr * .08, hr * .16, hr * .26, -1.3, 1.6, 6), { w: 4, tone: TONE.zhong, dry: .4, prof: 'tip' }); // ear
  if (K.beard) st(L, [[hx + hr * .3, hy + hr * .5], [hx + hr * .5, hy + hr * .85], [hx + hr * .7, hy + hr * .95]], { w: 4, tone: TONE.nong, dry: .5, prof: 'nail' });
  if (K.stache) st(L, [[hx + hr * .7, hy + hr * .48], [hx + hr * .9, hy + hr * .46], [hx + hr * 1.02, hy + hr * .56]], { w: 5, tone: TONE.jiao, dry: .4, prof: 'nail' });
  if (K.scar) st(L, [[hx + hr * .3, hy - hr * .5], [hx + hr * .5, hy + hr * .1]], { w: 4, tone: TONE.nong, dry: .3, prof: 'tip' });
  if (K.wild) for (let i = 0; i < 5; i++) { const a = Math.PI * (.85 + i * .16), r0 = hr * .98, r1 = hr * (1.45 + (i % 2) * .2); st(L, [[hx + Math.cos(a) * r0, hy + Math.sin(a) * r0], [hx + Math.cos(a + .15) * r1, hy + Math.sin(a + .15) * r1]], { w: 5, tone: TONE.jiao, dry: .55, prof: 'nail' }); }
  // chonmage: a small fan folded forward over the crown
  const ty = hy - hr * 1.02, kn = red ? 1 : (K.knot || 1), kx = x => hx - hr * .3 + (x + .3) * hr * kn;
  mass(L.wet, [[kx(-.3), ty + hr * .08], [kx(.5), ty - hr * .12 * kn], [kx(.62), ty + hr * .06], [kx(-.2), ty + hr * .22]], TONE.jiao * .95, 2, 86);
  st(L, [[kx(-.3), ty + hr * .12], [kx(.2), ty - hr * .06 * kn], [kx(.62), ty + hr * .02]], { w: 5, tone: TONE.jiao, dry: .3, prof: 'tip' });
  if (red) st(L, [[hx - hr * .3, ty + hr * .02], [hx - hr * .3, ty + hr * .26]], { w: 5, tone: 1, dry: .15, prof: 'even', color: VERMILION }); // your topknot cord
}
const SIDE_POSES = {
  lock: { id: 1, lean: .5, cr: .4, front: 70, back: 120, arm: 'grip', face: 'strain' },
  drive: { id: 2, lean: .72, cr: .48, front: 40, back: 190, arm: 'push', face: 'shout' },
  reel: { id: 3, lean: .12, cr: .25, front: 110, back: 40, arm: 'grip', armFar: 'drop', face: 'pain' },
  brace: { id: 4, lean: .38, cr: .75, front: 130, back: 90, arm: 'grip', face: 'strain' },
  fall: { id: 5, lean: -.55, cr: .1, front: 150, back: 10, arm: 'flail', armFar: 'flail', face: 'dazed' },
  throwing: { id: 6, lean: .35, cr: .55, front: 90, back: 150, arm: 'over', face: 'shout' },
  thrown: { id: 7, lean: 1.05, cr: .15, front: 20, back: 40, arm: 'flail', armFar: 'flail', face: 'dazed' },
  squat: { id: 8, lean: .38, cr: 1, front: 60, back: 80, arm: 'drop', armFar: 'drop', face: 'strain' },
};
