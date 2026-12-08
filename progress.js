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
    text: 'tap as the needle crosses the black', teach: 'tap as the needle crosses the black' },
  ring: { name: 'Closing ring', kanji: '環', cost: 30, pow: .85, zone: 1.4, km: ['Kotenage', 'armlock throw'], word: 'kotenage',
    text: 'tap as the ring meets the seal · easier, lighter', teach: 'tap as the ring closes on the seal' },
  draw: { name: 'Draw-back', kanji: '引', cost: 45, pow: 1.25, km: ['Sukuinage', 'beltless arm throw'], word: 'sukuinage',
    text: 'hold, let go in the black · strongest', teach: 'hold to draw — let go in the black' },
  twin: { name: 'Twin strike', kanji: '双', cost: 60, pow: 1.1, km: ['Shitatenage', 'underarm throw'], word: 'shitatenage',
    text: 'two blacks, two taps', teach: 'tap the first black, then the second' },
};
const METER_IDS = ['pendulum', 'ring', 'draw', 'twin'];

// ───────────────────────────────── mawashi: the colour you wear, and what it brings
const MAWASHI_DEFS = {
  kaki: { name: 'Kaki', kanji: '柿', color: '#c4622d', cost: 0, text: 'the belt you came with', mod: () => { } },
  ai: { name: 'Ai', kanji: '藍', color: '#3f5f7f', cost: 30, text: 'timing windows +15%', mod: m => { m.winK *= 1.15; } },
  beni: { name: 'Beni', kanji: '紅', color: '#b8412f', cost: 40, text: 'spirit +30% · misses cost double', mod: m => { m.spiritK *= 1.3; m.missSpirit *= 2; } },
  sumi: { name: 'Sumi', kanji: '墨', color: '#3a3430', cost: 50, text: 'perfect strokes: spirit +50%', mod: m => { m.perfSpiritK *= 1.5; } },
  kin: { name: 'Kin', kanji: '金', color: '#cf9f4a', cost: 60, text: 'envelopes +30%', mod: m => { m.envK *= 1.3; } },
  shiro: { name: 'Shiro', kanji: '白', color: '#e4dbc4', cost: 70, text: 'first miss each bout forgiven', mod: m => { m.forgive += 1; } },
};
const MAWASHI_IDS = ['kaki', 'ai', 'beni', 'sumi', 'kin', 'shiro'];

// ───────────────────────────────── the stable's shop: levelled upgrades (meters and mawashi are bought from their own tabs)
const UPGRADES = {
  start: { name: 'Morning chanko', kanji: '朝', costs: [20, 45, 90], text: lv => `start each scroll heavier (+.08)` },
  cap: { name: 'Big frame', kanji: '骨', costs: [15, 35, 70, 120], text: lv => `grow up to ${(1.3 + .12 * (lv + 1)).toFixed(2)} body` },
  str: { name: 'Teppo pole', kanji: '押', costs: [20, 45, 80, 130, 190], text: lv => `push ${bouts(READ.str * (lv + 1))} stronger` },
  eye: { name: 'Watching the elders', kanji: '見', costs: [15, 35, 65, 110, 170, 250], text: lv => `tempo eased ${bouts(READ.eye * (lv + 1))}` },
  tech: { name: 'Suriashi', kanji: '摺', costs: [30, 70, 130, 210], text: lv => `hits needed eased ${bouts(READ.tech * (lv + 1))}` },
  clinch: { name: 'Close grip', kanji: '組', costs: [70, 160], text: lv => `his phrases ${lv + 1} shorter` },
  form: { name: 'Kata drills', kanji: '型', costs: [30, 70, 130, 210], text: lv => `clean demand eased ${bouts(READ.form * (lv + 1))}` },
  throw: { name: 'Throwing drills', kanji: '投', costs: [25, 60, 110], text: lv => `throw zone +15%, more power` },
  table: { name: 'Bigger table', kanji: '卓', costs: [80], text: () => `four dishes, not three` },
  reroll: { name: 'Second pot', kanji: '鍋', costs: [50], text: () => `one reroll per scroll` },
};
const TABS = [['body', '体', ['start', 'cap', 'table', 'reroll']], ['train', '稽', ['form', 'str', 'eye', 'tech', 'clinch']], ['throw', '投', ['throw', ...METER_IDS]], ['mawashi', '廻', MAWASHI_IDS]];

// ───────────────────────────────── boons: one dish per win, kept until the scroll ends
const BOONS = {
  feast: { name: 'Chanko feast', kanji: '鍋', max: 99, text: 'body +0.1', apply: r => { r.mass = Math.min(maxMass(), r.mass + .1); } },
  salt: { name: 'Salt handful', kanji: '塩', max: 1, text: 'start each bout with spirit', apply: r => { r.mods.spiritStart = 34; } },
  heels: { name: 'Iron heels', kanji: '鉄', max: 1, text: 'first lost clash: half the push', apply: r => { r.mods.heels = true; } },
  tawara: { name: 'Tawara save', kanji: '俵', max: 2, text: 'survive one push out', apply: r => { r.tawara++; } },
  steady: { name: 'Steady hand', kanji: '静', max: 3, text: 'throw zone +25%', apply: r => { r.mods.blackK *= 1.25; } },
  breath: { name: 'Long breath', kanji: '息', max: 2, text: 'throw: +2 passes, slower needle', apply: r => { r.mods.sweeps += 2; r.mods.needleK *= .9; } },
  palms: { name: 'Thunder palms', kanji: '雷', max: 1, text: 'barrages: two fewer slaps', apply: r => { r.mods.palms = 2; } },
  momentum: { name: 'Momentum', kanji: '勢', max: 1, text: '8 in a row: half a step', apply: r => { r.mods.momentum = true; } },
  eye: { name: "Ancestors' eye", kanji: '眼', max: 2, text: 'timing windows +20%', apply: r => { r.mods.winK *= 1.2; } },
  cold: { name: 'Cold read', kanji: '読', max: 1, text: 'tapping a feint is forgiven', apply: r => { r.mods.coldRead = true; } },
  hips: { name: 'Heavy hips', kanji: '腰', max: 3, text: 'push half a bout stronger', apply: r => { r.mods.read.push += READ.hips; } },
  teppo: { name: 'Teppo slaps', kanji: '押', max: 3, text: 'push half a bout stronger', apply: r => { r.mods.read.push += READ.teppo; } },
  calm: { name: 'Still water', kanji: '緩', max: 2, text: 'his tempo eases half a bout', apply: r => { r.mods.read.tempo += READ.calm; r.mods.slow *= .96; } },
  suri: { name: 'Sliding feet', kanji: '摺', max: 1, text: 'hits needed eased a bout', apply: r => { r.mods.read.need += READ.suri; } },
  clinch: { name: 'Close quarters', kanji: '組', max: 1, text: 'his phrases one shorter', apply: r => { r.mods.clinch += 1; } },
  ember: { name: 'Ember', kanji: '燠', max: 1, text: 'keep some spirit after a throw', apply: r => { r.mods.ember = 34; } },
  fury: { name: 'Fury', kanji: '怒', max: 2, text: 'spirit +20%', apply: r => { r.mods.spiritK *= 1.2; } },
  clean: { name: 'Clean lines', kanji: '正', max: 2, text: 'clean demand eased half a bout', apply: r => { r.mods.read.strict += READ.clean; } },
};
const BOON_IDS = Object.keys(BOONS);

// the run's modifiers: from the stable, then the mawashi, then each boon in the order eaten
function baseMods() {
  const t = lvl('throw');
  return { winK: 1, spiritK: 1, perfSpiritK: 1, missSpirit: 6, envK: 1, forgive: 0, blackK: 1 + .15 * t, throwPow: .06 * t,
    sweeps: 0, needleK: 1, spiritStart: 0, heels: false, palms: 0, momentum: false, coldRead: false, ember: 0,
    slow: 1 - .06 * lvl('eye'), clinch: lvl('clinch'),
    read: { tempo: READ.eye * lvl('eye'), need: READ.tech * lvl('tech'), strict: READ.form * lvl('form'), push: READ.str * lvl('str') } };
}

// ───────────────────────────────── difficulty: every lever is a curve over the bout you've reached
// None of it belongs to the man in front of you. Each lever climbs steeply up the banzuke, and what you've
// built holds it back, counted in bouts (r.mods.read). A first scroll drowns around the third bout; a few
// levels in the stable later, the third is comfortable and the fourth is the wall.
//   curveAt(k, b) = end + (start - end) · e^(-b / fall): start at the first bout, closing on end; lower fall = steeper
const CURVES = {
  tempo:  { start: .95, end: .22, fall: 3 },             // s from one mark letting your finger go to the next one's moment
  need:   { start: .6,  end: 1,   fall: 4 },             // share of a phrase that must land (the rest is his spare)
  strict: { start: 0,   end: 1,   fall: 3 },             // what a good stroke costs against his spare (0 free, 1 a miss)
  marks:  { start: 5,   end: 10,  fall: 8, spread: 1.25 }, // marks per phrase: each phrase rolls centre ± spread
  push:   { start: .34, end: .1,  fall: 4, free: true }, // how far a clean phrase drives him (1 = the straw from the centre).
                                                         // free: what you've built can carry it below the first bout,
                                                         // so a strong enough stable ends the first bout in one phrase
};
const WALL_BOUTS = 3; // a champion who takes only clean strokes wants them as if he were this many bouts further up
// bouts each level / dish holds a lever back
const READ = { eye: .9, calm: .5, tech: .9, suri: 1, form: .9, clean: .5, str: .9, teppo: .5, hips: .5 };
const curveAt = (k, b) => { const c = CURVES[k]; if (!c.free) b = Math.max(0, b); return c.end + (c.start - c.end) * Math.exp(-b / c.fall); };
const effBout = (r, op, k) => (op.bout || 0) - ((r.mods.read && r.mods.read[k]) || 0);

// the levers, and what answers each
//   his tempo             ← your eye (Watching the elders · Still water)
//   hits a phrase needs   ← your technique (Suriashi · Sliding feet)
//   how clean he wants it ← your form (Kata drills · Clean lines)
//   how far you push      ← your strength (Teppo pole · Teppo slaps · Heavy hips)
//   marks per phrase      ← your clinch (each level takes a mark off the centre)
//   his power             ← your body (driven back less)
const markGap = (r, op) => curveAt('tempo', effBout(r, op, 'tempo'));
const tempo = (r, op) => Math.pow(CURVES.tempo.start / markGap(r, op), .75); // >1: he comes faster than at the foot
const spareFor = (r, op, n) => Math.max(0, Math.floor(n * (1 - curveAt('need', effBout(r, op, 'need'))) + 1e-6)); // misses a phrase can take and still push
const goodCost = (r, op) => curveAt('strict', effBout(r, op, 'strict') + (hasAbil(op, 'clean') ? WALL_BOUTS : 0)); // what one good stroke eats of his spare
const pushFor = (r, op) => curveAt('push', effBout(r, op, 'push'));
const leverage = (r, op) => pushFor(r, op) / CURVES.push.start; // >1: he moves more easily than at the foot
const footing = (r, op) => r.mass / (op.power || 1);            // >1: you hardly move
// marks per phrase: a fresh roll every phrase, centred where the run's difficulty puts it, never under 3
const phraseCentre = (r, op) => Math.max(3.6, curveAt('marks', effBout(r, op, 'marks')) - r.mods.clinch); // floored so a full clinch still mixes 3s and 4s
const phraseRoll = (r, op) => { const c = phraseCentre(r, op), s = CURVES.marks.spread; return Math.max(3, Math.round(c - s + Math.random() * 2 * s)); };
const markSpeed = (r, op) => (op.chart.spd || 1) * r.mods.slow;
const bouts = x => `${+x.toFixed(1)} bout${x === 1 ? '' : 's'}`;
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
  const base = 3 + boutIdx + (bout.miss === 0 ? 3 : 0) + Math.floor(bout.perfect / 5) + (isChampBout(boutIdx) ? 8 : 0); // a title bout pays extra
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

const PROG_KANJI = '型正押見摺組稽緩賞部屋鍋塩鉄俵静息雷勢眼読腰燠怒振環引双柿藍紅墨金白朝骨投卓体廻';
