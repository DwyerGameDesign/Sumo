// opponents.js — the endless banzuke: every opponent is cut fresh from a seed.
// A ring name from two halves, a body and its marks, the sky of his print, and the marks he fights with.
'use strict';

// shikona halves: [kanji, romaji, gloss]
const NAME_A = [
  ['若', 'Waka', 'young'], ['朝', 'Asa', 'morning'], ['琴', 'Koto', 'harp-string'], ['千代', 'Chiyo', 'thousand-year'],
  ['北', 'Kita', 'northern'], ['大', 'Ō', 'great'], ['白', 'Haku', 'white'], ['黒', 'Kuro', 'black'],
  ['豊', 'Toyo', 'bountiful'], ['鶴', 'Tsuru', 'crane'], ['栃', 'Tochi', 'chestnut'], ['玉', 'Tama', 'jewelled'],
  ['旭', 'Asahi', 'rising-sun'], ['霧', 'Kiri', 'misted'], ['雷', 'Ikazuchi', 'thunder'], ['石', 'Ishi', 'stone'],
  ['剛', 'Gō', 'iron'], ['松', 'Matsu', 'pine'], ['月', 'Tsuki', 'moonlit'], ['雪', 'Yuki', 'snowbound'],
];
const NAME_B = [
  ['山', 'yama', 'mountain'], ['海', 'umi', 'sea'], ['龍', 'ryū', 'dragon'], ['風', 'kaze', 'wind'],
  ['錦', 'nishiki', 'brocade'], ['富士', 'fuji', 'peak'], ['嵐', 'arashi', 'storm'], ['岩', 'iwa', 'rock'],
  ['鵬', 'hō', 'great bird'], ['波', 'nami', 'wave'], ['城', 'shiro', 'castle'], ['島', 'shima', 'island'],
  ['川', 'kawa', 'river'], ['里', 'sato', 'village'], ['峰', 'mine', 'ridge'], ['獅子', 'jishi', 'lion'],
];
const CLAUSES = ['that does not move', 'off the northern sea', 'that swallows the sun', 'come down from the pass', 'that the wind could not bend',
  'with a debt to settle', 'who never steps back', 'that falls on the ring like rain', 'from the far provinces', 'that the old men still talk of',
  'who bows only once', 'that arrived without a sound', 'who eats before dawn', 'heavy with salt and silence'];
const NAME_KANJI = [...NAME_A, ...NAME_B].map(x => x[0]).join('');

// the ladder: what each bout teaches. After the last, every opponent draws from all of it.
const UNLOCK = [['ring', 'swipe'], ['hold'], ['drag'], ['tsuppari'], ['chain'], ['feint'], ['grip'], ['salt'], ['charge']];
const MECH_NAME = { ring: 'tap', swipe: 'swipe', hold: 'hold', drag: 'stroke', tsuppari: 'barrage', chain: 'string', feint: 'feint', grip: 'grip', salt: 'salt', charge: 'charge' };
const MECH_W = { ring: 4, swipe: 3, hold: 2.5, drag: 2.5, tsuppari: 2.2, chain: 2.2, feint: 1.1, grip: 2.2, salt: 2.2, charge: 2.2 };

const MAWASHI = () => [PIG.moss, PIG.murasaki, PIG.prussian, PIG.indigo, PIG.teal, PIG.ochreD, PIG.beniD, PIG.ai, PIG.storm, PIG.jade, PIG.beni];
const SKIES = () => [
  { sky: PIG.beniL, sky2: PIG.peach, a: [.9, 0], to: .42, sun: PIG.beni },
  { sky: PIG.storm, sky2: PIG.stormL, a: [.97, .05], to: .52 },
  { sky: PIG.prussian, sky2: PIG.prussianL, a: [.97, .1], to: .5, rain: true },
  { sky: PIG.dusk, sky2: PIG.duskL, a: [.92, 0], to: .46, sun: PIG.beniD },
  { sky: PIG.night, sky2: PIG.nightL, a: [.98, .1], to: .55, sun: PIG.moon },
  { sky: PIG.jade, sky2: PIG.jadeL, a: [.9, 0], to: .44 },
  { sky: PIG.storm, sky2: PIG.prussianL, a: [.97, .08], to: .52, rain: true },
];

const KNUM = '〇一二三四五六七八九';
function kanjiNum(n) {
  if (n < 10) return KNUM[n];
  if (n < 100) { const t = Math.floor(n / 10), o = n % 10; return (t > 1 ? KNUM[t] : '') + '十' + (o ? KNUM[o] : ''); }
  return String(n).split('').map(d => KNUM[+d]).join('');
}

function genOpponent(runSeed, bout, used = new Set()) {
  const R = mulberry(runSeed * 997 + bout * 7919 + 13), rr = (a, b) => a + R() * (b - a), pk = a => a[Math.floor(R() * a.length)];
  // name: two halves, never twice in a run
  let A, B, kanji;
  for (let i = 0; i < 40; i++) { A = pk(NAME_A); B = pk(NAME_B); kanji = A[0] + B[0]; if (!used.has(kanji) && kanji.length <= 4) break; }
  used.add(kanji);
  const name = A[1] + B[1];
  const line = `the ${A[2]} ${B[2]} ${pk(CLAUSES)}`;

  // body: an archetype, then jitter
  const arch = pk(['anko', 'soppu', 'even']);
  const base = { anko: { w: 1.1, belly: 1.18, head: 1.04 }, soppu: { w: .9, belly: .9, head: .94 }, even: { w: 1, belly: 1.02, head: 1 } }[arch];
  const look = {
    mawashi: pk(MAWASHI()), seed: 3 + Math.floor(R() * 900),
    w: base.w + rr(-.05, .05), belly: base.belly + rr(-.06, .06), head: base.head + rr(-.05, .05),
    tone: rr(.9, 1.4), brow: rr(.8, 1.7),
    beard: R() < .35, scar: R() < .25, wild: R() < .2, stache: R() < .25,
    tape: R() < .3 ? (R() < .5 ? -1 : 1) : 0, knot: rr(.75, 1.4),
  };

  // his print
  const sky = pk(SKIES()), mist = [];
  for (let i = 0, n = 1 + Math.floor(R() * 3); i < n; i++) mist.push([rr(.2, .75), rr(.14, .45), rr(.45, .7), rr(15, 22)]);
  const print = Object.assign({}, sky, { mist, series: '第' + kanjiNum(bout + 1) + '番', seed: (runSeed + bout * 31) % 997 });

  // how hard he comes: five levers, each climbing steadily up the banzuke. None of them levels off for long,
  // so a scroll ends when he has outgrown what you've built (see progress.js for what answers each one).
  //   marks per phrase · how many he lets you miss · how fast they come · his weight (resists your push) · his power (drives you back)
  const d = 1 - Math.exp(-bout / 9), j = () => rr(-.06, .06);
  const L = (a, b) => lerp(a, b, d);
  const nMid = Math.min(9.5, 4 + .3 * bout);
  const weight = (1 + .05 * bout) * (1 + j());
  const power = (1 + .05 * bout) * (1 + j());
  // a sixth: how clean he wants it. strict is what a good stroke costs you against his spare (0 free, 1 a miss).
  // every third bout is a wall: he takes only perfect strokes unless you've trained your form (see progress.js).
  const wall = bout % 3 === 2;
  const strict = wall ? .75 + .08 * Math.floor(bout / 3) : bout < 2 ? 0 : Math.min(.6, .06 * (bout - 2)); // past 1 a wall punishes a sloppy stroke harder than a miss
  const chart = {
    n: [Math.round(nMid - .5), Math.round(nMid + .5)], need: Math.min(1, .65 + .03 * bout + (wall ? .05 : 0)), spd: Math.min(2, 1 + .04 * bout) * (1 + j() * .5),
    throwSpd: L(1.5, 2.4) * (1 + j()), d, strict,
  };

  // his marks: what this bout teaches, plus some of what came before
  const newMechs = UNLOCK[bout] ? UNLOCK[bout].slice() : [];
  const old = UNLOCK.slice(0, Math.min(bout, UNLOCK.length)).flat();
  let mechs;
  if (bout === 0) mechs = ['ring', 'swipe'];
  else {
    const want = (newMechs.length ? 1 : 2) + Math.floor(R() * 3), pool = old.slice(), pickd = [];
    while (pickd.length < want && pool.length) pickd.push(pool.splice(Math.floor(R() * pool.length), 1)[0]);
    mechs = [...UNLOCK.flat().filter(m => pickd.includes(m)), ...newMechs]; // in ladder order, the new ones last
  }
  if (mechs.every(m => m === 'feint')) mechs.unshift('ring');
  chart.mix = {}; for (const m of mechs) chart.mix[m] = MECH_W[m] * (newMechs.includes(m) ? 1.6 : 1);

  return { name, kanji, line, look, print, chart, mechs, newMechs, weight, power, wall, seal: null, bout };
}
