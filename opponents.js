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

// ── champions: every third bout is a title bout against a ranked man with a signature trick
const CHAMP_RANKS = [['Komusubi', '小結'], ['Sekiwake', '関脇'], ['Ōzeki', '大関'], ['Yokozuna', '横綱']];
const CHAMP_ABIL = {
  clean: { name: 'Clean strokes only', kanji: '正', warn: 'he takes only clean strokes', teach: 'against him, only perfect strokes count' },
  fade: { name: 'Fading ink', kanji: '霧', warn: 'his marks fade as they come', teach: 'his ink fades: remember where each mark lands' },
  henka: { name: 'Sidestep', kanji: '変', warn: 'his marks sidestep', teach: 'henka: some marks jump aside just before their moment' },
  disguise: { name: 'Disguised feints', kanji: '偽', warn: 'his feints wear a tap\'s face', teach: 'some taps are feints: they show red only at the last moment' },
  rush: { name: 'Rising tempo', kanji: '雷', warn: 'each phrase rushes to its end', teach: 'his phrases quicken: every mark comes sooner than the last' },
};
const CHAMP_KANJI = Object.values(CHAMP_ABIL).map(a => a.kanji).join('') + CHAMP_RANKS.map(r => r[1]).join('');
const isChampBout = bout => bout % 3 === 2;
const hasAbil = (op, id) => !!(op && op.champ && op.champ.abil.includes(id));
// the run's champions, by order of appearance: the first always wants clean strokes (the rule you already know);
// the rest walk a shuffle of the other tricks, seeded by the run, so none repeats until all have been seen.
// From the Yokozuna on, each brings a second trick as well.
function champFor(runSeed, bout) {
  const c = Math.floor(bout / 3), rank = CHAMP_RANKS[Math.min(c, CHAMP_RANKS.length - 1)];
  if (c === 0) return { rank: rank[0], kanji: rank[1], abil: ['clean'] };
  const S = mulberry(runSeed * 131 + 7), deck = ['fade', 'henka', 'disguise', 'rush'];
  for (let i = deck.length - 1; i > 0; i--) { const k = Math.floor(S() * (i + 1)); [deck[i], deck[k]] = [deck[k], deck[i]]; }
  const abil = [deck[(c - 1) % deck.length]];
  if (c >= 3) { const T = mulberry(runSeed * 173 + c * 29), rest = Object.keys(CHAMP_ABIL).filter(a => a !== abil[0]); abil.push(rest[Math.floor(T() * rest.length)]); }
  return { rank: rank[0], kanji: rank[1], abil };
}

// the ladder: what each bout teaches. After the last, every opponent draws from all of it.
const CORE = ['ring', 'swipe']; // the heart of it: every bout has them; the rest come and go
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

  // what is his own: how fast each mark closes · his power (drives you back). The weight is kept for the
  // seed's sake but no longer resists your push: that is the run's push curve (see CURVES in progress.js).
  const d = 1 - Math.exp(-bout / 9), j = () => rr(-.06, .06);
  const L = (a, b) => lerp(a, b, d);
  const weight = (1 + .05 * bout) * (1 + j());
  const power = (1 + .05 * bout) * (1 + j());
  // tempo, hits needed, how clean, how far you push: those belong to the run, not to him (CURVES in progress.js).
  // every third bout is a champion: a title, and a trick (champFor). 'clean' is the old wall rule.
  const champ = isChampBout(bout) ? champFor(runSeed, bout) : null, wall = !!champ && champ.abil.includes('clean');
  const chart = {
    spd: Math.min(2, 1 + .04 * bout) * (1 + j() * .5),
    throwSpd: L(1.5, 2.4) * (1 + j()), d,
  };

  // his marks: the core (tap and swipe, every bout), what this bout teaches, and a little of what came before to mix it up
  const newMechs = UNLOCK[bout] ? UNLOCK[bout].slice() : [];
  const old = UNLOCK.slice(0, Math.min(bout, UNLOCK.length)).flat();
  const want = (newMechs.length ? 0 : 1) + Math.floor(R() * 3), pool = old.filter(m => !CORE.includes(m)), pickd = [];
  while (pickd.length < want && pool.length) pickd.push(pool.splice(Math.floor(R() * pool.length), 1)[0]);
  const mechs = [...UNLOCK.flat().filter(m => CORE.includes(m) || pickd.includes(m)), ...newMechs.filter(m => !CORE.includes(m))]; // in ladder order, the new ones last
  if (champ && champ.abil.includes('disguise') && !mechs.includes('feint')) mechs.push('feint'); // nothing to disguise without them
  chart.mix = {}; for (const m of mechs) chart.mix[m] = MECH_W[m] * (newMechs.includes(m) ? 1.6 : 1);
  if (champ && champ.abil.includes('disguise')) chart.mix.feint = Math.max(chart.mix.feint, 2.5);

  return { name, kanji, line, look, print, chart, mechs, newMechs, weight, power, wall, champ, seal: null, bout };
}
