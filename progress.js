// progress.js — the roguelite layer.
// Between scrolls: kenshō envelopes (賞), banked from every win, spent in the stable on what lasts.
// Within a scroll: you start light and put on weight; after each win the chanko table offers boons.
'use strict';

// ───────────────────────────────── the stable's ledger (kept in localStorage)
const META_KEY = 'sumi-meta';
const META_DEFAULT = () => ({ env: 0, own: { pendulum: 1, kaki: 1 }, equip: { meter: 'pendulum', mawashi: 'kaki' } });
const META = (() => {
  let m = META_DEFAULT();
  try { const s = JSON.parse(localStorage.getItem(META_KEY) || 'null'); if (s && typeof s === 'object') m = Object.assign(m, s, { own: Object.assign(m.own, s.own), equip: Object.assign(m.equip, s.equip) }); } catch (e) { }
  const q = new URLSearchParams(location.search).get('env'); if (q != null && !isNaN(+q)) m.env = +q; // dev: ?env=999
  return m;
})();
function saveMeta() { try { localStorage.setItem(META_KEY, JSON.stringify(META)); } catch (e) { } }
const lvl = id => META.own[id] || 0;

// ───────────────────────────────── body
// mass: 1 is a light jonokuchi boy. Pushes scale with it; past 1.45 the spirit comes slower (a heavy man throws less).
const startMass = () => 1 + .08 * lvl('start');
const maxMass = () => 1.3 + .12 * lvl('cap');
const massTier = m => Math.max(0, Math.min(5, Math.floor((m - 1) / .15 + 1e-6)));
const bodyScale = m => lerp(.84, 1.14, clamp((m - 1) / .8));
const heavyK = m => m > 1.65 ? .75 : m > 1.45 ? .87 : 1;
const MASS_WORDS = ['a slip of a boy', 'filling out', 'solid', 'heavy', 'massive', 'a mountain'];

// ───────────────────────────────── throw meters: what each is; how each plays lives in game.js
const METERS = {
  pendulum: { name: 'Pendulum', kanji: '振', cost: 0, pow: 1, km: ['Uwatenage', 'overarm throw'], word: 'uwatenage',
    text: 'the needle sweeps; tap it in the black', teach: 'tap as the needle crosses the black' },
  ring: { name: 'Closing ring', kanji: '環', cost: 30, pow: .85, zone: 1.4, km: ['Kotenage', 'armlock throw'], word: 'kotenage',
    text: 'a ring closes on the seal; tap as they meet. forgiving, lighter', teach: 'tap as the ring closes on the seal' },
  draw: { name: 'Draw-back', kanji: '引', cost: 45, pow: 1.25, km: ['Sukuinage', 'beltless arm throw'], word: 'sukuinage',
    text: 'hold to draw the needle up, let go in the black. overdraw and he slips', teach: 'hold to draw — let go in the black' },
  twin: { name: 'Twin strike', kanji: '双', cost: 60, pow: 1.1, km: ['Shitatenage', 'underarm throw'], word: 'shitatenage',
    text: 'two blacks, two taps; the needle quickens. both clean: a great throw', teach: 'tap the first black, then the second' },
};
const METER_IDS = ['pendulum', 'ring', 'draw', 'twin'];

// ───────────────────────────────── mawashi: the colour you wear, and what it brings
const MAWASHI_DEFS = {
  kaki: { name: 'Kaki', kanji: '柿', color: '#c4622d', cost: 0, text: 'persimmon. the belt you came with', mod: () => { } },
  ai: { name: 'Ai', kanji: '藍', color: '#3f5f7f', cost: 30, text: 'indigo: every timing window 15% wider', mod: m => { m.winK *= 1.15; } },
  beni: { name: 'Beni', kanji: '紅', color: '#b8412f', cost: 40, text: 'red: spirit rises 30% faster; a miss costs twice', mod: m => { m.spiritK *= 1.3; m.missSpirit *= 2; } },
  sumi: { name: 'Sumi', kanji: '墨', color: '#3a3430', cost: 50, text: 'ink-black: perfect strokes give half again the spirit', mod: m => { m.perfSpiritK *= 1.5; } },
  kin: { name: 'Kin', kanji: '金', color: '#cf9f4a', cost: 60, text: 'gold brocade: 30% more envelopes', mod: m => { m.envK *= 1.3; } },
  shiro: { name: 'Shiro', kanji: '白', color: '#e4dbc4', cost: 70, text: 'white: the first miss of every bout is forgiven', mod: m => { m.forgive += 1; } },
};
const MAWASHI_IDS = ['kaki', 'ai', 'beni', 'sumi', 'kin', 'shiro'];

// ───────────────────────────────── the stable's shop: levelled upgrades (meters and mawashi are bought from their own tabs)
const UPGRADES = {
  start: { name: 'Morning chanko', kanji: '朝', costs: [20, 45, 90], text: lv => `begin each scroll heavier (+.08 body): driven back less` },
  cap: { name: 'Big frame', kanji: '骨', costs: [15, 35, 70, 120], text: lv => `grow up to ${(1.3 + .12 * (lv + 1)).toFixed(2)} body in a scroll` },
  str: { name: 'Teppo pole', kanji: '押', costs: [20, 45, 80, 130, 190], text: lv => `strength ×${(1 + .1 * (lv + 1)).toFixed(1)}: every push and throw moves him further` },
  eye: { name: 'Watching the elders', kanji: '見', costs: [25, 55, 100, 160], text: lv => `his marks come ${6 * (lv + 1)}% slower` },
  tech: { name: 'Suriashi', kanji: '摺', costs: [60, 140], text: lv => `${lv + 1} more missed ${lv ? 'marks' : 'mark'} each phrase shrugged off` },
  clinch: { name: 'Close grip', kanji: '組', costs: [70, 160], text: lv => `his phrases ${lv + 1} ${lv ? 'marks' : 'mark'} shorter` },
  throw: { name: 'Throwing drills', kanji: '投', costs: [25, 60, 110], text: lv => `every throw: black zone +15%, a little more power` },
  table: { name: 'Bigger table', kanji: '卓', costs: [80], text: () => `four dishes at the chanko table, not three` },
  reroll: { name: 'Second pot', kanji: '鍋', costs: [50], text: () => `once a scroll, send the dishes back for new ones` },
};
const TABS = [['body', '体', ['start', 'cap', 'table', 'reroll']], ['train', '稽', ['str', 'eye', 'tech', 'clinch']], ['throw', '投', ['throw', ...METER_IDS]], ['mawashi', '廻', MAWASHI_IDS]];

// ───────────────────────────────── boons: one dish per win, kept until the scroll ends
const BOONS = {
  feast: { name: 'Chanko feast', kanji: '鍋', max: 99, text: 'eat. your body grows (+.1)', apply: r => { r.mass = Math.min(maxMass(), r.mass + .1); } },
  salt: { name: 'Salt handful', kanji: '塩', max: 1, text: 'begin each bout with a third of your spirit', apply: r => { r.mods.spiritStart = 34; } },
  heels: { name: 'Iron heels', kanji: '鉄', max: 1, text: 'the first broken clash of a bout drives you half as far', apply: r => { r.mods.heels = true; } },
  tawara: { name: 'Tawara save', kanji: '俵', max: 2, text: 'once, when driven over the straw, you hang on', apply: r => { r.tawara++; } },
  steady: { name: 'Steady hand', kanji: '静', max: 3, text: 'throw: the black zone 25% wider', apply: r => { r.mods.blackK *= 1.25; } },
  breath: { name: 'Long breath', kanji: '息', max: 2, text: 'throw: two more passes; the needle slower', apply: r => { r.mods.sweeps += 2; r.mods.needleK *= .9; } },
  palms: { name: 'Thunder palms', kanji: '雷', max: 1, text: 'barrage marks need two fewer slaps', apply: r => { r.mods.palms = 2; } },
  momentum: { name: 'Momentum', kanji: '勢', max: 1, text: 'every 8 unbroken marks shove him half a step', apply: r => { r.mods.momentum = true; } },
  eye: { name: "Ancestors' eye", kanji: '眼', max: 2, text: 'every timing window 20% wider', apply: r => { r.mods.winK *= 1.2; } },
  cold: { name: 'Cold read', kanji: '読', max: 1, text: 'tapping a feint is forgiven', apply: r => { r.mods.coldRead = true; } },
  hips: { name: 'Heavy hips', kanji: '腰', max: 3, text: 'opponents weigh 6% less against you', apply: r => { r.mods.hips += 1; } },
  teppo: { name: 'Teppo slaps', kanji: '押', max: 3, text: 'strength +12%: push and throw him further', apply: r => { r.mods.str += .12; } },
  calm: { name: 'Still water', kanji: '緩', max: 2, text: 'his marks come 8% slower', apply: r => { r.mods.slow *= .92; } },
  suri: { name: 'Sliding feet', kanji: '摺', max: 1, text: 'one more missed mark each phrase is shrugged off', apply: r => { r.mods.slack += 1; } },
  clinch: { name: 'Close quarters', kanji: '組', max: 1, text: 'his phrases are one mark shorter', apply: r => { r.mods.clinch += 1; } },
  ember: { name: 'Ember', kanji: '燠', max: 1, text: 'after a throw, keep a third of your spirit', apply: r => { r.mods.ember = 34; } },
  fury: { name: 'Fury', kanji: '怒', max: 2, text: 'spirit rises 20% faster', apply: r => { r.mods.spiritK *= 1.2; } },
};
const BOON_IDS = Object.keys(BOONS);

// the run's modifiers: from the stable, then the mawashi, then each boon in the order eaten
function baseMods() {
  const t = lvl('throw');
  return { winK: 1, spiritK: 1, perfSpiritK: 1, missSpirit: 6, envK: 1, forgive: 0, blackK: 1 + .15 * t, throwPow: .06 * t,
    sweeps: 0, needleK: 1, spiritStart: 0, heels: false, palms: 0, momentum: false, coldRead: false, hips: 0, ember: 0,
    str: 1 + .1 * lvl('str'), slow: 1 - .06 * lvl('eye'), slack: lvl('tech'), clinch: lvl('clinch') };
}

// ───────────────────────────────── the matchup: his five levers against what you answer each with
//   his marks per phrase   ← your clinch (shorter phrases)
//   how many he needs      ← your technique (misses shrugged off)
//   how fast they come     ← your eye (slower marks)
//   his weight             ← your strength (push and throw him further)
//   his power              ← your body (driven back less)
const leverage = (r, op) => r.mods.str / (op.weight * (1 - .06 * r.mods.hips)); // >1: he moves easily
const footing = (r, op) => r.mass / (op.power || 1);                                   // >1: you hardly move
const phraseLen = (r, op) => op.chart.n.map(n => Math.max(3, n - r.mods.clinch));
const spareFor = (r, op, n) => Math.max(0, Math.floor(n * (1 - op.chart.need) + 1e-6)) + r.mods.slack; // misses a phrase can take and still push
const markSpeed = (r, op) => (op.chart.spd || 1) * r.mods.slow;
function newRunState() {
  const r = { mass: startMass(), boons: {}, tawara: 0, rerolled: false, envRun: 0, mods: baseMods(),
    meter: META.equip.meter in METERS && lvl(META.equip.meter) ? META.equip.meter : 'pendulum',
    mawashi: META.equip.mawashi in MAWASHI_DEFS && lvl(META.equip.mawashi) ? META.equip.mawashi : 'kaki' };
  MAWASHI_DEFS[r.mawashi].mod(r.mods);
  return r;
}
function takeBoon(r, id) { r.boons[id] = (r.boons[id] || 0) + 1; BOONS[id].apply(r); }

// the dishes on the table: a feast always (unless you can grow no more), then the rest drawn at random
function chankoChoices(r) {
  const n = lvl('table') ? 4 : 3, out = [];
  if (r.mass < maxMass() - .005) out.push('feast');
  const pool = BOON_IDS.filter(id => id !== 'feast' && (r.boons[id] || 0) < BOONS[id].max);
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  return out;
}

// envelopes for a win: more the further up the banzuke, more for a clean bout
function envelopesFor(r, boutIdx, bout) {
  const base = 3 + boutIdx + (bout.miss === 0 ? 3 : 0) + Math.floor(bout.perfect / 5);
  return Math.round(base * r.mods.envK);
}

// the stable: buy, equip. Returns what happened (for the sound and the word).
function shopCost(id) {
  if (UPGRADES[id]) { const c = UPGRADES[id].costs[lvl(id)]; return c == null ? null : c; }
  if (METERS[id]) return lvl(id) ? null : METERS[id].cost;
  if (MAWASHI_DEFS[id]) return lvl(id) ? null : MAWASHI_DEFS[id].cost;
  return null;
}
function shopAct(id) {
  const c = shopCost(id);
  const equipKind = METERS[id] ? 'meter' : MAWASHI_DEFS[id] ? 'mawashi' : null;
  if (c == null) { // owned: equip it
    if (equipKind && META.equip[equipKind] !== id) { META.equip[equipKind] = id; saveMeta(); return 'equip'; }
    return 'none';
  }
  if (META.env < c) return 'poor';
  META.env -= c; META.own[id] = lvl(id) + 1;
  if (equipKind) META.equip[equipKind] = id;
  saveMeta(); return 'buy';
}

const PROG_KANJI = '押見摺組稽緩賞部屋鍋塩鉄俵静息雷勢眼読腰燠怒振環引双柿藍紅墨金白朝骨投卓体廻';
