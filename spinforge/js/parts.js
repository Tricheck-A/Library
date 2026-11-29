// Teile-Katalog, Werte-Berechnung, Standard-Kreisel und Gegner.
// Alle Werte sind Spieldaten: stat-Beiträge (atk/def/sta/spd) und Physik-Parameter.

export const RINGS = [
  { id: 'sichel', name: 'Sichelkrone', desc: 'Drei geschwungene Haken. Solide in jeder Lage.', shape: 'crescent', n: 3,
    atk: 6, def: 5, sta: 5, spd: 1, g: 10, radius: 0.62, smash: 1.0, grip: 0.6, bounce: 0.5, upper: 0 },
  { id: 'triton', name: 'Triton-Klinge', desc: 'Drei scharfe Klingen für harte Treffer.', shape: 'blade', n: 3,
    atk: 9, def: 2, sta: 3, spd: 2, g: 11, radius: 0.64, smash: 1.35, grip: 0.8, bounce: 0.7, upper: 0 },
  { id: 'bollwerk', name: 'Bollwerk', desc: 'Fast rund, acht Puffer schlucken jeden Stoß.', shape: 'bumps', n: 8,
    atk: 2, def: 9, sta: 6, spd: 0, g: 13, radius: 0.6, smash: 0.7, grip: 0.35, bounce: 0.3, upper: 0 },
  { id: 'orbit', name: 'Orbit', desc: 'Glatter Rand, kaum Reibung. Dreht ewig.', shape: 'smooth', n: 1,
    atk: 1, def: 5, sta: 9, spd: 0, g: 9, radius: 0.6, smash: 0.6, grip: 0.15, bounce: 0.45, upper: 0 },
  { id: 'zahnrad', name: 'Zahnrad', desc: 'Zwölf Zähne greifen und klauen Drehung.', shape: 'gear', n: 12,
    atk: 7, def: 6, sta: 3, spd: 1, g: 12, radius: 0.62, smash: 1.1, grip: 1.0, bounce: 0.5, upper: 0 },
  { id: 'falke', name: 'Falkenschwinge', desc: 'Zwei Schwingen hebeln den Gegner aus.', shape: 'wings', n: 2,
    atk: 8, def: 3, sta: 4, spd: 2, g: 10, radius: 0.66, smash: 1.2, grip: 0.6, bounce: 0.65, upper: 0.35 },
  { id: 'nova', name: 'Nova-Stern', desc: 'Sechs Zacken, gleich stark in Angriff und Abwehr.', shape: 'star', n: 6,
    atk: 7, def: 7, sta: 4, spd: 1, g: 12, radius: 0.63, smash: 1.1, grip: 0.7, bounce: 0.55, upper: 0.1 },
  { id: 'viper', name: 'Viper', desc: 'Vier Widerhaken. Brutal, aber durstig.', shape: 'hook', n: 4,
    atk: 9, def: 5, sta: 2, spd: 1, g: 12, radius: 0.64, smash: 1.3, grip: 0.9, bounce: 0.6, upper: 0.15 },
];

export const DISKS = [
  { id: 'std8', name: 'Standard 8', desc: 'Ausgewogenes Gewicht in der Mitte.', shape: 'round',
    atk: 1, def: 3, sta: 3, spd: 2, g: 18, inertia: 1.0 },
  { id: 'wide10', name: 'Weit 10', desc: 'Gewicht außen. Mehr Schwung, mehr Ausdauer.', shape: 'wide',
    atk: 0, def: 4, sta: 6, spd: 1, g: 22, inertia: 1.35 },
  { id: 'heavy12', name: 'Schwer 12', desc: 'Massiv. Lässt sich kaum verschieben.', shape: 'heavy',
    atk: 2, def: 6, sta: 4, spd: 0, g: 27, inertia: 1.25 },
  { id: 'wing6', name: 'Feder 6', desc: 'Leicht und flink, aber verwundbar.', shape: 'light',
    atk: 2, def: 1, sta: 1, spd: 5, g: 13, inertia: 0.8 },
  { id: 'octa', name: 'Oktagon 11', desc: 'Acht Kanten verstärken jeden Treffer.', shape: 'octa',
    atk: 3, def: 4, sta: 3, spd: 2, g: 21, inertia: 1.05 },
  { id: 'titan', name: 'Titan 14', desc: 'Das schwerste Rad der Liga.', shape: 'titan',
    atk: 3, def: 8, sta: 5, spd: -1, g: 32, inertia: 1.5 },
];

export const TIPS = [
  { id: 'flach', name: 'Flach', desc: 'Rast in Bögen über die Arena.', shape: 'flat',
    atk: 5, def: 1, sta: 1, spd: 6, g: 6, aggression: 0.85, damping: 0.4, footing: 0.3, decayMul: 1.12 },
  { id: 'spitz', name: 'Spitz', desc: 'Bleibt ruhig in der Mitte stehen.', shape: 'sharp',
    atk: 0, def: 3, sta: 7, spd: 0, g: 5, aggression: 0.04, damping: 1.8, footing: 0.15, decayMul: 0.78 },
  { id: 'kugel', name: 'Kugel', desc: 'Rollt Treffer einfach ab.', shape: 'ball',
    atk: 1, def: 6, sta: 4, spd: 2, g: 6, aggression: 0.3, damping: 1.1, footing: 0.75, decayMul: 0.95 },
  { id: 'halb', name: 'Halbflach', desc: 'Der Mittelweg aus Tempo und Ruhe.', shape: 'semi',
    atk: 3, def: 3, sta: 3, spd: 4, g: 6, aggression: 0.5, damping: 0.7, footing: 0.45, decayMul: 1.0 },
  { id: 'gummi', name: 'Gummi-Flach', desc: 'Maximaler Grip, maximales Tempo.', shape: 'rubber',
    atk: 7, def: 2, sta: -1, spd: 9, g: 7, aggression: 1.25, damping: 0.42, footing: 0.55, decayMul: 1.35 },
  { id: 'lager', name: 'Kugellager', desc: 'Freilaufende Spitze. Fast keine Reibung.', shape: 'bearing',
    atk: 0, def: 2, sta: 10, spd: 0, g: 6, aggression: 0.02, damping: 1.5, footing: 0.1, decayMul: 0.62 },
];

export const CORES = [
  { id: 'sturm', name: 'Sturm-Kern', desc: 'Spezial: Sturmangriff. Rammt den Gegner mit doppelter Wucht.', special: 'rush',
    specialName: 'Sturmangriff', glyph: 'bolt', atk: 2, def: 0, sta: 0, spd: 1, g: 4 },
  { id: 'fels', name: 'Fels-Kern', desc: 'Spezial: Bastion. Drei Sekunden unverrückbar, Angreifer prallen ab.', special: 'fortress',
    specialName: 'Bastion', glyph: 'shield', atk: 0, def: 2, sta: 1, spd: 0, g: 5 },
  { id: 'zyklon', name: 'Zyklon-Kern', desc: 'Spezial: Zyklonwirbel. Lädt Drehung auf und bläst Gegner weg.', special: 'cyclone',
    specialName: 'Zyklonwirbel', glyph: 'swirl', atk: 0, def: 0, sta: 2, spd: 1, g: 4 },
  { id: 'blitz', name: 'Blitz-Kern', desc: 'Spezial: Donnerkeil. Ein Blitz trifft den Gegner aus jeder Entfernung.', special: 'thunder',
    specialName: 'Donnerkeil', glyph: 'thunder', atk: 1, def: 0, sta: 0, spd: 1, g: 4 },
  { id: 'phantom', name: 'Phantom-Kern', desc: 'Spezial: Phantomschritt. Taucht hinter dem Gegner auf und stößt zu.', special: 'phantom',
    specialName: 'Phantomschritt', glyph: 'eye', atk: 1, def: 0, sta: 0, spd: 2, g: 4 },
];

export const FINISHES = [
  { id: 'metal', name: 'Metallic' },
  { id: 'matte', name: 'Matt' },
  { id: 'neon', name: 'Neon' },
  { id: 'chrome', name: 'Chrom' },
];

export const SWATCHES = [
  '#ff5a2b', '#ffb02e', '#ffe14d', '#9cff57', '#2ee6a6', '#2ec8ff',
  '#3b6bff', '#8a5bff', '#ff4fd8', '#ff2e5f', '#f2f4f8', '#2a2f3d',
];

export const CATALOG = { ring: RINGS, disk: DISKS, tip: TIPS, core: CORES };

export const STARTER_UNLOCKS = ['sichel', 'triton', 'bollwerk', 'orbit', 'std8', 'wide10', 'heavy12', 'wing6',
  'flach', 'spitz', 'kugel', 'halb', 'sturm', 'fels', 'zyklon'];

const BODY_GRAMS = 8;

export function getPart(kind, id) {
  const list = CATALOG[kind];
  return list.find(p => p.id === id) || list[0];
}

export function computeStats(cfg) {
  const parts = [getPart('ring', cfg.ring), getPart('disk', cfg.disk), getPart('tip', cfg.tip), getPart('core', cfg.core)];
  const sum = k => parts.reduce((a, p) => a + (p[k] || 0), 0);
  const scale = v => Math.max(5, Math.min(100, Math.round(v * 4.5)));
  const grams = BODY_GRAMS + parts.reduce((a, p) => a + p.g, 0);
  return {
    atk: scale(sum('atk')), def: scale(sum('def')), sta: scale(sum('sta')), spd: scale(sum('spd')),
    raw: { atk: sum('atk') * 4.5, def: sum('def') * 4.5, sta: sum('sta') * 4.5, spd: sum('spd') * 4.5 },
    grams,
  };
}

// Leitet aus der Konfiguration die Physik-Parameter für die Simulation ab.
export function deriveParams(cfg) {
  const ring = getPart('ring', cfg.ring), disk = getPart('disk', cfg.disk), tip = getPart('tip', cfg.tip), core = getPart('core', cfg.core);
  const st = computeStats(cfg);
  const c = v => Math.min(1.15, Math.max(0.05, v / 100));
  return {
    mass: st.grams / 45,
    radius: ring.radius,
    atkMul: 0.7 + c(st.raw.atk) * 0.9,
    defMul: 0.7 + c(st.raw.def) * 0.9,
    decay: (16 + (1 - Math.min(1, c(st.raw.sta))) * 12) * tip.decayMul,
    control: 2.4 + c(st.raw.spd) * 3.4,
    aggression: tip.aggression, damping: tip.damping, footing: tip.footing,
    smash: ring.smash, grip: ring.grip, bounce: ring.bounce, upper: ring.upper,
    inertia: disk.inertia,
    special: core.special, specialName: core.specialName,
    dir: cfg.dir === 'L' ? -1 : 1,
    stats: st,
  };
}

export const DEFAULT_TOPS = [
  { name: 'Glutfalke', ring: 'triton', disk: 'std8', tip: 'flach', core: 'sturm', dir: 'R',
    color: '#ff5a2b', accent: '#ffb02e', glow: '#ffb02e', finish: 'metal' },
  { name: 'Eisenwall', ring: 'bollwerk', disk: 'heavy12', tip: 'kugel', core: 'fels', dir: 'R',
    color: '#3b6bff', accent: '#f2f4f8', glow: '#2ec8ff', finish: 'chrome' },
  { name: 'Mondlauf', ring: 'orbit', disk: 'wide10', tip: 'spitz', core: 'zyklon', dir: 'L',
    color: '#8a5bff', accent: '#f2f4f8', glow: '#ff4fd8', finish: 'neon' },
];

export const PERSONALITIES = {
  aggro: 'Stürmer', guard: 'Wächter', stamina: 'Ausdauer', counter: 'Konter', adaptive: 'Adaptiv',
};

export const OPPONENTS = [
  { id: 'mika', name: 'Mika Brandt', title: 'Hitzkopf aus der Vorstadt', personality: 'aggro', skill: 0.22, power: [0.62, 0.8],
    top: { name: 'Funkenflug', ring: 'sichel', disk: 'wing6', tip: 'flach', core: 'sturm', dir: 'R', color: '#ffe14d', accent: '#ff5a2b', glow: '#ffe14d', finish: 'metal' },
    rewards: ['zahnrad', 'gummi'] },
  { id: 'lena', name: 'Lena Vogt', title: 'Steht wie eine Mauer', personality: 'guard', skill: 0.38, power: [0.7, 0.86],
    top: { name: 'Granitherz', ring: 'bollwerk', disk: 'heavy12', tip: 'kugel', core: 'fels', dir: 'R', color: '#9aa3b5', accent: '#2ee6a6', glow: '#2ee6a6', finish: 'matte' },
    rewards: ['octa'] },
  { id: 'jonas', name: 'Jonas Reiter', title: 'Gewinnt, wenn alle anderen stehen', personality: 'stamina', skill: 0.5, power: [0.75, 0.9],
    top: { name: 'Endlosschleife', ring: 'orbit', disk: 'wide10', tip: 'spitz', core: 'zyklon', dir: 'L', color: '#2ec8ff', accent: '#f2f4f8', glow: '#2ec8ff', finish: 'chrome' },
    rewards: ['lager'] },
  { id: 'kira', name: 'Kira Nakamura', title: 'Wartet auf deinen Fehler', personality: 'counter', skill: 0.64, power: [0.8, 0.94],
    top: { name: 'Mondsichel', ring: 'falke', disk: 'octa', tip: 'halb', core: 'phantom', dir: 'L', color: '#f2f4f8', accent: '#8a5bff', glow: '#8a5bff', finish: 'neon' },
    rewards: ['falke', 'phantom'] },
  { id: 'schmied', name: 'Der Schmied', title: 'Schmiedet seine Teile selbst', personality: 'aggro', skill: 0.8, power: [0.86, 0.98],
    top: { name: 'Glutamboss', ring: 'viper', disk: 'titan', tip: 'gummi', core: 'blitz', dir: 'R', color: '#ff2e5f', accent: '#2a2f3d', glow: '#ff5a2b', finish: 'metal' },
    rewards: ['viper', 'blitz'] },
  { id: 'vesper', name: 'Vesper', title: 'Amtierender Champion', personality: 'adaptive', skill: 0.95, power: [0.9, 1.0],
    top: { name: 'Nullpunkt', ring: 'nova', disk: 'titan', tip: 'halb', core: 'zyklon', dir: 'L', color: '#2a2f3d', accent: '#ff4fd8', glow: '#ff4fd8', finish: 'chrome' },
    rewards: ['nova', 'titan'] },
];

export function partKind(id) {
  for (const k of Object.keys(CATALOG)) if (CATALOG[k].some(p => p.id === id)) return k;
  return null;
}
