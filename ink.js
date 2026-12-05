// ink.js — sumi-e ink brush engine for realtime canvas (adapted from the Lemo-Opuscar Ink Wash engine)
// Strokes = centreline × pressure profile + bristles (flying white). Masses = soft wet polygons.
// Everything is baked once into sprites: a wet layer (bleeds, pools pigment at its edges) + a dry layer.
'use strict';
const INK = '19,17,16';
const VERMILION = [176, 46, 34];
const TONE = { jiao: .96, nong: .82, zhong: .6, dan: .34, qing: .16 };
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hash1(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x) { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(hash1(i), hash1(i + 1), u); }
function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }

function densify(P, per = 8) {
  if (P.length < 3) {
    const out = [], a = P[0], b = P[P.length - 1];
    for (let i = 0; i <= per; i++) { const t = i / per; out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2] ?? 1, b[2] ?? 1, t)]); }
    return out;
  }
  const out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => .5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1]), lerp(p1[2] ?? 1, p2[2] ?? 1, t)]);
    }
  }
  const l = P[P.length - 1]; out.push([l[0], l[1], l[2] ?? 1]);
  return out;
}
function resample(D, ds) {
  const acc = [0];
  for (let i = 1; i < D.length; i++) acc.push(acc[i - 1] + Math.hypot(D[i][0] - D[i - 1][0], D[i][1] - D[i - 1][1]));
  const L = acc[acc.length - 1] || 1e-6, n = Math.max(2, Math.min(400, Math.ceil(L / ds) + 1)), out = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const s = L * i / (n - 1);
    while (j < D.length - 2 && acc[j + 1] < s) j++;
    const u = clamp((s - acc[j]) / ((acc[j + 1] - acc[j]) || 1e-6));
    out.push([lerp(D[j][0], D[j + 1][0], u), lerp(D[j][1], D[j + 1][1], u), lerp(D[j][2], D[j + 1][2], u)]);
  }
  return { pts: out, len: L };
}

const PROF = {
  brush: s => Math.min(1, .45 + s / .1 * .55) * Math.pow(1 - s * .9, .45),
  even: s => Math.min(1, .55 + s / .05 * .45) * Math.min(1, .5 + (1 - s) / .06 * .5),
  tip: s => Math.pow(Math.sin(Math.PI * clamp(s * .96 + .02)), .6),
  lens: s => Math.pow(Math.sin(Math.PI * clamp(s)), .75),
  nail: s => Math.pow(1 - s, .7) * Math.min(1, .7 + s * 6),
  robe: s => (.75 + .25 * s) * Math.min(1, s / .05 * .5 + .5) * Math.min(1, (1 - s) / .08 * .7 + .3),
  rise: s => Math.min(1, .12 + s / .14 * .88) * Math.min(1, (1 - s) / .08 * .7 + .3),
  cone: s => Math.pow(1 - s, .55) * Math.min(1, s / .04 * .6 + .4),
};

let SEED = 1;
function reseed(s) { SEED = (s | 0) || 1; }

function mk(pts, o = {}) {
  const w = o.w ?? 4, seed = o.seed ?? (SEED = (SEED * 16807) % 2147483647);
  const ds = o.ds ?? Math.max(.6, w * .2);
  const { pts: P, len } = resample(densify(pts, o.per ?? 8), ds);
  const n = P.length, prof = typeof o.prof === 'function' ? o.prof : PROF[o.prof || 'brush'];
  const rough = o.rough ?? .12, ws = [], nx = [], ny = [];
  for (let i = 0; i < n; i++) {
    const s = i / (n - 1);
    ws.push(Math.max(w * .04, w * prof(s) * P[i][2] * (1 + rough * (vnoise(seed * .013 + s * len / (w * 1.3 + 1)) * 2 - 1))));
    const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    nx.push(-dy / L); ny.push(dx / L);
  }
  const dry = o.dry ?? .25;
  let side = o.side || 0;
  if (o.darkDir) {
    let ax = 0, ay = 0; for (let i = 0; i < n; i++) { ax += nx[i]; ay += ny[i]; }
    side = Math.abs(o.side || 1) * Math.sign(ax * o.darkDir[0] + ay * o.darkDir[1] || 1);
  }
  const nb = o.nb ?? Math.round(clamp(w * 1.1, 4, 40));
  const R = mulberry(seed), br = [];
  for (let j = 0; j < nb; j++) {
    const off = (j + .5) / nb - .5 + (R() - .5) * .6 / nb, edge = Math.abs(off) * 2;
    br.push({ off, bw: w / nb * (1 + R() * 1.1), a: .55 + R() * .45, ph: R() * 1000, load: 1 - dry * (.15 + .85 * edge) * (.5 + R() * .7), gs: .5 + R() * 1.6, end: 1 - R() * dry * .35 });
  }
  return { P, n, len, ws, nx, ny, w, tone: o.tone ?? TONE.nong, dry, wet: o.wet ?? 0, br, fade: o.fade ?? dry * .55, bodyK: o.body ?? 1, brK: o.bristle ?? 1, color: o.color || null, side };
}

function draw(L, s, p = 1, am = 1) {
  if (p <= 0 || am <= 0) return;
  p = clamp(p);
  const { P, n, ws, nx, ny } = s, m = (n - 1) * p, k = Math.floor(m), f = m - k;
  const cnt = f > .001 && k < n - 1 ? k + 2 : k + 1;
  const X = i => i <= k ? P[i][0] : lerp(P[k][0], P[k + 1][0], f), Y = i => i <= k ? P[i][1] : lerp(P[k][1], P[k + 1][1], f);
  const CC = s.color ? s.color.join(',') : INK;
  const WW = i => ws[Math.min(i, n - 1)];
  const bodyA = s.tone * Math.pow(1 - s.dry, 1.6) * s.bodyK * am;
  if (bodyA > .004) {
    const path = new Path2D();
    for (let i = 0; i < cnt; i++) { const j = Math.min(i, n - 1), hw = WW(i) / 2; const x = X(i) + nx[j] * hw, y = Y(i) + ny[j] * hw; i ? path.lineTo(x, y) : path.moveTo(x, y); }
    for (let i = cnt - 1; i >= 0; i--) { const j = Math.min(i, n - 1), hw = WW(i) / 2; path.lineTo(X(i) - nx[j] * hw, Y(i) - ny[j] * hw); }
    path.closePath();
    const g = (c, a) => {
      if (!c || a <= .003) return;
      const gr = c.createLinearGradient(P[0][0], P[0][1], P[n - 1][0], P[n - 1][1]);
      gr.addColorStop(0, `rgba(${CC},${clamp(a)})`); gr.addColorStop(1, `rgba(${CC},${clamp(a * (1 - s.fade))})`);
      c.fillStyle = gr; c.fill(path);
    };
    if (s.color) g(L.col, bodyA);
    else { if (s.wet > 0) g(L.wet, bodyA * s.wet); if (s.wet < 1) g(L.dry, bodyA * (1 - s.wet) * .85); }
  }
  const c = s.color ? L.col : L.dry; if (!c || s.brK <= 0) return;
  const brA = s.tone * am * s.brK * (s.wet > .6 ? .15 : 1);
  c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = `rgb(${CC})`;
  const dsl = s.len / (n - 1);
  for (const b of s.br) {
    const e = Math.min(m, (n - 1) * b.end), kk = Math.floor(e); if (kk < 1) continue;
    const lat = s.side ? lerp(1 - Math.abs(s.side), 1, clamp(b.off * Math.sign(s.side) * 1.6 + .5)) : 1;
    c.globalAlpha = clamp(brA * b.a * lat); c.lineWidth = b.bw;
    c.beginPath(); let on = false;
    const gsc = Math.max(6, s.w * 1.4) * b.gs;
    for (let i = 0; i <= kk; i++) {
      const u = i / (n - 1), sl = i * dsl;
      const ink = b.load - s.dry * (.08 + 1.15 * Math.pow(u, 1.25));
      const v = ink + (vnoise(b.ph + sl / gsc) - .5) * .9 * s.dry + (vnoise(b.ph * 1.7 + sl / (gsc * .18)) - .5) * .25 * s.dry;
      if (v > .42 * s.dry + .02) {
        const hw = ws[i] * (b.off + (vnoise(b.ph * 3 + sl / (gsc * 2)) - .5) * .07), x = P[i][0] + nx[i] * hw, y = P[i][1] + ny[i] * hw;
        on ? c.lineTo(x, y) : c.moveTo(x, y); on = true;
      } else on = false;
    }
    c.stroke();
  }
  c.globalAlpha = 1;
}

function blot(c, x, y, r, a, rot = 0, sq = 1, seed = 0) {
  if (a <= .003 || r <= .05) return;
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(1, sq);
  c.globalAlpha = clamp(a); c.fillStyle = `rgb(${INK})`;
  c.beginPath();
  const N = 16, ph = seed * 7.13 + x * .01;
  for (let i = 0; i <= N; i++) {
    const t = i / N * Math.PI * 2, rr = r * (.78 + .44 * vnoise(ph + i * .9) + .12 * Math.sin(t * 3 + ph));
    i ? c.lineTo(Math.cos(t) * rr, Math.sin(t) * rr) : c.moveTo(Math.cos(t) * rr, Math.sin(t) * rr);
  }
  c.fill(); c.restore(); c.globalAlpha = 1;
}

function mass(c, poly, a, jit = 0, seed = 0, g = null) {
  if (a <= .003) return;
  const pts = [], N = poly.length;
  for (let i = 0; i < N; i++) {
    const p = poly[i], q = poly[(i + 1) % N], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const k = jit ? Math.max(1, Math.min(24, Math.round(L / Math.max(2, jit * 2.5)))) : 1;
    const nx = -(q[1] - p[1]) / (L || 1), ny = (q[0] - p[0]) / (L || 1);
    for (let j = 0; j < k; j++) {
      const u = j / k, d = jit ? (vnoise(seed * 3.1 + i * 5.3 + u * k * .8) - .5) * jit * 2 : 0;
      pts.push([lerp(p[0], q[0], u) + nx * d, lerp(p[1], q[1], u) + ny * d]);
    }
  }
  c.globalAlpha = 1;
  if (g) { const gr = c.createLinearGradient(g[0], g[1], g[2], g[3]); gr.addColorStop(0, `rgba(${INK},${clamp(a * g[4])})`); gr.addColorStop(1, `rgba(${INK},${clamp(a * g[5])})`); c.fillStyle = gr; }
  else c.fillStyle = `rgba(${INK},${clamp(a)})`;
  c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill();
}

function ellipsePts(cx, cy, rx, ry, n = 16, a0 = 0, a1 = Math.PI * 2) {
  const o = []; for (let i = 0; i < n; i++) { const t = a0 + (a1 - a0) * i / n; o.push([cx + Math.cos(t) * rx, cy + Math.sin(t) * ry]); } return o;
}
function arcPts(cx, cy, rx, ry, a0, a1, n = 12, p0 = 1, p1 = 1) {
  const o = []; for (let i = 0; i <= n; i++) { const t = i / n, a = lerp(a0, a1, t); o.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, lerp(p0, p1, t)]); } return o;
}

// Box-blur approximation by down/up sampling (works on every mobile browser, unlike ctx.filter)
function blurAlpha(src, factor) {
  const W = src.width, H = src.height;
  const w1 = Math.max(1, Math.round(W / factor)), h1 = Math.max(1, Math.round(H / factor));
  const a = mkCanvas(Math.max(1, Math.round(W / Math.sqrt(factor))), Math.max(1, Math.round(H / Math.sqrt(factor))));
  const ac = a.getContext('2d'); ac.imageSmoothingQuality = 'high'; ac.drawImage(src, 0, 0, a.width, a.height);
  const b = mkCanvas(w1, h1), bc = b.getContext('2d'); bc.imageSmoothingQuality = 'high'; bc.drawImage(a, 0, 0, w1, h1);
  const out = mkCanvas(W, H), oc = out.getContext('2d'); oc.imageSmoothingQuality = 'high'; oc.drawImage(b, 0, 0, W, H);
  return oc.getImageData(0, 0, W, H).data;
}

// Bake a drawing into one sprite. fn(L) draws in logical units; us = unit scale, k = pixel density.
function bake(w, h, k, fn, us = 1, opaque = false) {
  const W = Math.ceil(w * k), H = Math.ceil(h * k);
  const wet = mkCanvas(W, H), dry = mkCanvas(W, H), col = mkCanvas(W, H);
  const L = { wet: wet.getContext('2d'), dry: dry.getContext('2d'), col: col.getContext('2d') };
  for (const c of Object.values(L)) c.setTransform(k * us, 0, 0, k * us, 0, 0);
  L.blk = {}; L.size = [W, H]; // colour blocks (print.js), printed over the key block
  fn(L);
  const out = mkCanvas(W, H), oc = out.getContext('2d');
  // wet bleed: soft halo + pigment pooled at the edge (small blur − large blur) + paper granulation
  const A = L.wet.getImageData(0, 0, W, H);
  const bs = blurAlpha(wet, Math.max(2, 2.2 * k)), bl = blurAlpha(wet, Math.max(4, 8 * k));
  const d = A.data, R = mulberry(W * 31 + H);
  for (let i = 3; i < d.length; i += 4) {
    const a0 = d[i] / 255, s = bs[i] / 255, l = bl[i] / 255;
    let a = a0 * .45 + s * .62 + Math.max(0, s - l) * 1.25;
    a = clamp(a * (.9 + R() * .16));
    if (opaque) { // lift the paper under a figure so the landscape doesn't show through its body
      const u = clamp((s - .015) * 9), A2 = u + a * (1 - u);
      if (A2 > 0) { const pw = u * (1 - a) / A2, iw = a / A2; d[i - 3] = 19 * iw + 243 * pw; d[i - 2] = 17 * iw + 237 * pw; d[i - 1] = 16 * iw + 223 * pw; }
      d[i] = A2 * 255;
    } else { d[i] = a * 255; d[i - 3] = 19; d[i - 2] = 17; d[i - 1] = 16; }
  }
  oc.putImageData(A, 0, 0);
  oc.drawImage(dry, 0, 0);
  oc.drawImage(col, 0, 0);
  if (typeof printBlocks === 'function') printBlocks(oc, L, k);
  return { c: out, w, h, k };
}

// Procedural rice paper (never a texture file)
function makePaper(W, H, scale) {
  const c = mkCanvas(W, H), x = c.getContext('2d');
  const img = x.createImageData(W, H), d = img.data, R = mulberry(7);
  const g1 = 90 * scale, g2 = 22 * scale;
  const gw1 = Math.ceil(W / g1) + 2, gh1 = Math.ceil(H / g1) + 2, gw2 = Math.ceil(W / g2) + 2, gh2 = Math.ceil(H / g2) + 2;
  const G1 = new Float32Array(gw1 * gh1).map(() => R()), G2 = new Float32Array(gw2 * gh2).map(() => R());
  const smp = (G, gw, gs, px, py) => {
    const fx = px / gs, fy = py / gs, ix = fx | 0, iy = fy | 0, u = fx - ix, v = fy - iy, uu = u * u * (3 - 2 * u), vv = v * v * (3 - 2 * v);
    const a = G[iy * gw + ix], b = G[iy * gw + ix + 1], cc = G[(iy + 1) * gw + ix], dd = G[(iy + 1) * gw + ix + 1];
    return lerp(lerp(a, b, uu), lerp(cc, dd, uu), vv);
  };
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const n = smp(G1, gw1, g1, px, py) * .65 + smp(G2, gw2, g2, px, py) * .35;
    const m = 1 + (n - .5) * .09 + (R() - .5) * .035;
    const i = (py * W + px) * 4;
    d[i] = 243 * m; d[i + 1] = 237 * m; d[i + 2] = 223 * m; d[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  // long fibres and pulp flecks
  x.lineCap = 'round';
  for (let i = 0; i < (W * H) / 9000; i++) {
    const px = R() * W, py = R() * H, a = R() * Math.PI, len = (20 + R() * 70) * scale;
    x.strokeStyle = R() < .6 ? 'rgba(255,255,250,.35)' : 'rgba(120,105,80,.07)';
    x.lineWidth = (.4 + R() * .8) * scale;
    x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(a) * len * .5 + (R() - .5) * 8 * scale, py + Math.sin(a) * len * .5, px + Math.cos(a) * len, py + Math.sin(a) * len); x.stroke();
  }
  for (let i = 0; i < (W * H) / 14000; i++) { x.fillStyle = `rgba(90,75,55,${.05 + R() * .12})`; x.beginPath(); x.arc(R() * W, R() * H, (.4 + R() * 1.1) * scale, 0, 7); x.fill(); }
  const vg = x.createRadialGradient(W / 2, H * .45, Math.min(W, H) * .35, W / 2, H * .45, Math.max(W, H) * .78);
  vg.addColorStop(0, 'rgba(120,100,70,0)'); vg.addColorStop(1, 'rgba(110,90,60,.22)');
  x.fillStyle = vg; x.fillRect(0, 0, W, H);
  return c;
}
