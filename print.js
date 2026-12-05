// print.js — ukiyo-e woodblock layer (adapted from the Lemo-Opuscar Ukiyo-e print engine).
// The ink brush (ink.js) stays the key block; this adds flat colour blocks printed over it:
// each block is its own canvas, textured with woodgrain, baren rubbing and goma-zuri specks,
// and composited with multiply a couple of pixels out of register.
'use strict';
const PIG = {
  paper: '#eee2c6', mount: '#bfa982', mountD: '#8a7656', sumi: '#231f1c', cream: '#f3e7c6',
  prussian: '#1d3a66', prussianL: '#4d6f98', paleBlue: '#bcd0d6',
  beni: '#b8412f', beniL: '#e3a08a', peach: '#efc4a8',
  ochre: '#cf9f4a', straw: '#c9a45c', clay: '#d8b77a', sand: '#e6d3a4',
  moss: '#6f7d4a', murasaki: '#5b3f6e', kaki: '#c4622d', storm: '#3d3848', stormL: '#8a8494',
  indigo: '#2b3d5c', teal: '#2f6b68', ochreD: '#a8742e', beniD: '#8f2f25', ai: '#3f5f7f',
  night: '#2a2540', nightL: '#6a6188', dusk: '#d99a4e', duskL: '#f0cf96', moon: '#f1e8cf', jade: '#7f9a7a', jadeL: '#c7d3b4',
};
const hexRGB = s => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];

// —— noise lattice + fbm (for woodgrain, specks and the reveal masks)
function pfield(w, h, cell, seed) {
  const R = mulberry(seed), gw = Math.ceil(w / cell) + 2, gh = Math.ceil(h / cell) + 2, g = new Float32Array(gw * gh);
  for (let i = 0; i < g.length; i++) g[i] = R();
  const f = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = y / cell, iy = fy | 0, ty = fy - iy, sy = ty * ty * (3 - 2 * ty);
    for (let x = 0; x < w; x++) {
      const fx = x / cell, ix = fx | 0, tx = fx - ix, sx = tx * tx * (3 - 2 * tx), o = iy * gw + ix;
      const a = g[o], b = g[o + 1], c = g[o + gw], d = g[o + gw + 1], top = a + (b - a) * sx;
      f[y * w + x] = top + ((c + (d - c) * sx) - top) * sy;
    }
  }
  return f;
}
function pfbm(w, h, cells, seed, weights) {
  const out = new Float32Array(w * h); let tot = 0;
  cells.forEach((c, i) => { const wt = weights ? weights[i] : 1 / (i + 1); tot += wt; const f = pfield(w, h, c, seed + i * 101); for (let k = 0; k < out.length; k++) out[k] += f[k] * wt; });
  for (let k = 0; k < out.length; k++) out[k] /= tot;
  return out;
}

// —— textures, generated once (tiles; stretched or tiled where used)
const PT = { ready: false };
function buildPrintTex() {
  if (PT.ready) return;
  const T = 512;
  { // woodgrain: iso-lines of a warped field = growth rings, plus wide density bands
    const m = pfbm(T / 2, T / 2, [80, 24, 7], 41, [1, .45, .2]), c = mkCanvas(T, T), x = c.getContext('2d'), id = x.createImageData(T, T);
    for (let y = 0; y < T; y++) for (let X = 0; X < T; X++) {
      const i = y * T + X, mv = m[(y >> 1) * (T / 2) + (X >> 1)];
      const u = y * .07 + mv * 9 + Math.sin(X * .012) * 1.2, f = u - Math.floor(u), d = Math.abs(f - .5) * 2;
      const line = d > .8 ? Math.pow((d - .8) / .2, 1.6) : 0, band = .5 + .5 * Math.sin(u * .9);
      id.data[i * 4] = 24; id.data[i * 4 + 1] = 20; id.data[i * 4 + 2] = 30; id.data[i * 4 + 3] = (line * .85 + band * .28) * 255;
    }
    x.putImageData(id, 0, 0); PT.grain = c;
  }
  { // goma-zuri specks (used with destination-out)
    const m = pfbm(T, T, [40, 11], 31), R = mulberry(32), c = mkCanvas(T, T), x = c.getContext('2d'), id = x.createImageData(T, T);
    for (let i = 0; i < T * T; i++) { const p = .02 + .32 * Math.pow(m[i], 3.5); id.data[i * 4 + 3] = R() < p ? 90 + R() * 140 : 0; }
    x.putImageData(id, 0, 0); PT.speck = c;
  }
  { // baren rubbing: soft circular arcs and zigzag rubs (used with destination-out → uneven ink take)
    const c = mkCanvas(T, T), x = c.getContext('2d'), R = mulberry(61);
    x.lineCap = 'round';
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < 40; i++) { // three widths stand in for a blur
      const cx = R() * T, cy = R() * T, r = 20 + R() * 90, a0 = R() * 7;
      x.strokeStyle = `rgba(0,0,0,${(.03 + R() * .06) / (pass + 1)})`; x.lineWidth = (8 + R() * 20) * (1 + pass * .8);
      x.beginPath(); x.arc(cx, cy, r, a0, a0 + 1 + R() * 3.5); x.stroke();
    }
    for (let i = 0; i < 16; i++) {
      let px = R() * T, py = R() * T; x.strokeStyle = `rgba(0,0,0,${.03 + R() * .05})`; x.lineWidth = 12 + R() * 18; x.beginPath(); x.moveTo(px, py);
      for (let k = 0; k < 6; k++) { px += 30 + R() * 40; py += (k % 2 ? 1 : -1) * (15 + R() * 25); x.lineTo(px, py); } x.stroke();
    }
    PT.baren = c;
  }
  { // ink-take reveal masks: a diagonal baren sweep with a noisy edge, 13 levels
    const w = 180, h = 320, m = pfbm(w, h, [40, 14, 4, 1.5], 51, [1, .7, .45, .35]);
    PT.reveal = [];
    for (let k = 0; k <= 12; k++) {
      const thr = 1.35 - k / 12 * 1.75, c = mkCanvas(w, h), x = c.getContext('2d'), id = x.createImageData(w, h);
      for (let i = 0; i < w * h; i++) { const X = i % w, Y = (i / w) | 0, v = 1 - (X / w * .45 + Y / h * .55) + (m[i] - .5) * .55; id.data[i * 4 + 3] = clamp((v - thr) / .06) * 255; }
      x.putImageData(id, 0, 0); PT.reveal.push(c);
    }
  }
  PT.ready = true;
}

// tile a texture across a canvas (pattern scaled by s, offset by seed)
function tileTex(x, tex, w, h, s, seed) {
  const p = x.createPattern(tex, 'repeat'), o = (seed * 97) % 512;
  if (p.setTransform) p.setTransform(new DOMMatrix([s, 0, 0, s, -o * s, -o * .6 * s]));
  x.fillStyle = p; x.fillRect(0, 0, w, h);
}
// make a colour block look printed
function inkify(c, { grain = .12, baren = .5, speck = .35, s = 1, seed = 1 } = {}) {
  const x = c.getContext('2d'); x.save(); x.setTransform(1, 0, 0, 1, 0, 0);
  if (grain) { x.globalCompositeOperation = 'source-atop'; x.globalAlpha = grain; tileTex(x, PT.grain, c.width, c.height, s, seed); }
  if (baren) { x.globalCompositeOperation = 'destination-out'; x.globalAlpha = baren; tileTex(x, PT.baren, c.width, c.height, s * 1.6, seed + 3); }
  if (speck) { x.globalCompositeOperation = 'destination-out'; x.globalAlpha = speck; tileTex(x, PT.speck, c.width, c.height, s * .5, seed + 7); }
  x.restore(); return c;
}

// —— blocks inside a bake(): rig code calls block(L, poly, hex); bake() prints them over the key block
function block(L, poly, col, jit = 1.5, seed = 1) {
  if (!L.blk) return;
  let b = L.blk[col];
  if (!b) { const c = mkCanvas(L.size[0], L.size[1]), x = c.getContext('2d'); x.setTransform(L.wet.getTransform()); b = L.blk[col] = { c, x }; }
  const x = b.x, N = poly.length; x.fillStyle = col; x.beginPath();
  for (let i = 0; i < N; i++) { // edges wobble a little, like a gouged block
    const p = poly[i], q = poly[(i + 1) % N];
    for (let j = 0; j < 4; j++) { const u = j / 4, d = (vnoise(seed * 3.1 + i * 5.3 + j * .9) - .5) * jit * 2; const px = lerp(p[0], q[0], u), py = lerp(p[1], q[1], u); i || j ? x.lineTo(px + d, py - d * .6) : x.moveTo(px + d, py); }
  }
  x.closePath(); x.fill();
}
function printBlocks(oc, L, k) {
  if (!L.blk) return;
  let i = 0;
  for (const col in L.blk) {
    const c = inkify(L.blk[col].c, { grain: .16, baren: .45, speck: .3, s: k * .5, seed: i * 13 + 5 });
    const reg = [[1.6, -1.1], [-1.3, 1.4], [1.1, 1.5]][i++ % 3];
    oc.save(); oc.globalCompositeOperation = 'multiply'; oc.drawImage(c, reg[0] * k, reg[1] * k); oc.restore();
  }
}

// —— full-sheet pieces (device pixels)
// bokashi: a hand-wiped gradient whose leading edge wanders per column, built per pixel (no seams)
function bokashi(x, x0, y0, x1, y1, col, a0, a1, { rough = 22, seed = 3, col2 } = {}) {
  const cw = x.canvas.width, ch = x.canvas.height;
  const X0 = Math.max(0, Math.floor(x0)), X1 = Math.min(cw, Math.ceil(x1));
  const Y0 = Math.max(0, Math.floor(Math.min(y0, y1) - rough * 1.4)), Y1 = Math.min(ch, Math.ceil(Math.max(y0, y1) + rough * 1.4));
  const w = X1 - X0, h = Y1 - Y0; if (w <= 0 || h <= 0) return;
  const c = mkCanvas(w, h), cx = c.getContext('2d'), id = cx.createImageData(w, h), d = id.data, A = hexRGB(col), B = hexRGB(col2 || col);
  for (let i = 0; i < w; i++) {
    const X = X0 + i, off = (vnoise(X / cw * 3.2 + seed) - .5) * 2 * rough + (vnoise(X / cw * 16 + seed * 5) - .5) * rough * .35;
    for (let j = 0; j < h; j++) {
      let u = (Y0 + j - (y0 + off)) / (y1 - y0); u = u < 0 ? 0 : u > 1 ? 1 : u;
      const k = (j * w + i) * 4;
      d[k] = A[0] + (B[0] - A[0]) * u; d[k + 1] = A[1] + (B[1] - A[1]) * u; d[k + 2] = A[2] + (B[2] - A[2]) * u; d[k + 3] = (a0 + (a1 - a0) * u) * 255;
    }
  }
  cx.putImageData(id, 0, 0); x.drawImage(c, X0, Y0);
}
// suyari-gasumi: a long rounded mist band, cut back to paper (mist is unprinted)
function kasumiCut(x, cx, cy, w, h) {
  x.save(); x.globalCompositeOperation = 'destination-out';
  const g = x.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.14, 'rgba(0,0,0,1)'); g.addColorStop(.86, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.beginPath();
  x.moveTo(cx - w / 2 + h / 2, cy - h / 2); x.lineTo(cx + w / 2 - h / 2, cy - h / 2); x.arc(cx + w / 2 - h / 2, cy, h / 2, -Math.PI / 2, Math.PI / 2);
  x.lineTo(cx - w / 2 + h / 2, cy + h / 2); x.arc(cx - w / 2 + h / 2, cy, h / 2, Math.PI / 2, Math.PI * 1.5); x.fill(); x.restore();
}
// print one block onto the screen: the baren sweep reveals it as it slides the last few px into register
function stampBlock(dst, src, reveal, reg = [0, 0], shift = [6, -5]) {
  if (reveal <= 0) return;
  dst.save(); dst.setTransform(1, 0, 0, 1, 0, 0); dst.globalCompositeOperation = 'multiply';
  if (reveal >= 1) { dst.drawImage(src, reg[0], reg[1]); dst.restore(); return; }
  if (!PT.tmp || PT.tmp.width !== src.width || PT.tmp.height !== src.height) PT.tmp = mkCanvas(src.width, src.height);
  const t = PT.tmp, x = t.getContext('2d'), k = Math.min(12, Math.floor(reveal * 12.999));
  const e = 1 - clamp(reveal * 1.6), ee = e * e * (3 - 2 * e);
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'copy'; x.drawImage(src, reg[0] + shift[0] * ee, reg[1] + shift[1] * ee);
  x.globalCompositeOperation = 'destination-in'; x.drawImage(PT.reveal[k], 0, 0, t.width, t.height); x.globalCompositeOperation = 'source-over';
  dst.drawImage(t, 0, 0); dst.restore();
}

// —— cartouches (logical units, on the main ctx)
function slip(x, x0, y0, w, h, fill = PIG.cream) {
  x.fillStyle = fill; x.fillRect(x0, y0, w, h);
  x.strokeStyle = PIG.sumi; x.lineWidth = 3; x.strokeRect(x0, y0, w, h);
  x.lineWidth = 1.2; x.strokeRect(x0 + 5, y0 + 5, w - 10, h - 10);
}
// vertical cartouche: a pale tab with the series, the title below in a brush hand
function vcartouche(x, cx, y0, title, series, { w = 92, size = 62, ssize = 26, tab = PIG.beniL, font } = {}) {
  const sh = [...series].length * ssize * 1.06 + 22, th = [...title].length * size * 1.04 + 28, x0 = cx - w / 2;
  x.save(); slip(x, x0, y0, w, sh + th);
  x.fillStyle = tab; x.fillRect(x0 + 6, y0 + 6, w - 12, sh - 6);
  x.lineWidth = 1.5; x.beginPath(); x.moveTo(x0 + 5, y0 + sh); x.lineTo(x0 + w - 5, y0 + sh); x.stroke();
  x.fillStyle = PIG.sumi; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `${ssize}px ${font}`; [...series].forEach((c, i) => x.fillText(c, cx, y0 + 12 + ssize * .55 + i * ssize * 1.06));
  x.font = `${size}px ${font}`; [...title].forEach((c, i) => x.fillText(c, cx, y0 + sh + 14 + size * .55 + i * size * 1.04));
  x.restore();
  return { x0, y0, w, h: sh + th };
}
