// Fichier généré par tools/extract-data.mjs depuis le prototype. Ne pas modifier à la main :
// changez le prototype ou les données, puis relancez le script.
import type { ConsDef, ItemDef, ResDef, SlotId } from './types';

export const RES: Record<string, ResDef> = {
  vase: { n: "Vase", i: "🫧" },
  ecaille: { n: "Écaille", i: "🦎" },
  laine: { n: "Fourrure", i: "🐾" },
  plume: { n: "Plume", i: "🪶" },
  herbe: { n: "Herbe sylvestre", i: "🌿" },
  eclat: { n: "Éclat d'écho", i: "✨" },
  pierre: { n: "Éclat runique", i: "🪨" },
  cristal: { n: "Cristal", i: "💎" },
  soie: { n: "Soie", i: "🕸️" },
  os: { n: "Os", i: "🦴" },
  dent: { n: "Dent de requin", i: "🦷" }
};

export const SLOTS: Record<SlotId, string> = { arme: "Arme", armure: "Armure", amulette: "Amulette" };

export const ITEMS: ItemDef[] = [
  {
    id: "epee",
    slot: "arme",
    i: "🗡️",
    n: "Épée dentelée",
    d: "+15 % de dégâts",
    mods: { dmg: 0.15 },
    cost: { plume: 2, pierre: 2 },
    sp: { bleedChance: 0.2 }
  },
  {
    id: "baton",
    slot: "arme",
    i: "🪄",
    n: "Bâton d'herbes",
    d: "+20 % de soins, +1 portée à distance",
    mods: { heal: 0.2, range: 1 },
    cost: { herbe: 3, plume: 1 },
    sp: { shieldOnHeal: 5 }
  },
  {
    id: "rune",
    slot: "arme",
    i: "⚔️",
    n: "Lame runique",
    d: "+30 % de dégâts, +5 % de critique",
    mods: { dmg: 0.3, crit: 0.05 },
    cost: { pierre: 4, cristal: 2 },
    sp: { critMul: 0.5 }
  },
  {
    id: "manteau",
    slot: "armure",
    i: "🧥",
    n: "Manteau de fourrure",
    d: "+15 PV max",
    mods: { hp: 15 },
    cost: { laine: 3 },
    sp: { regen: 3 }
  },
  {
    id: "cuirasse",
    slot: "armure",
    i: "🛡️",
    n: "Cuirasse de pierre",
    d: "+25 PV max, bouclier de 5 PV chaque tour",
    mods: { hp: 25, ward: 5 },
    cost: { pierre: 4, laine: 2 },
    sp: { flatRed: 2 }
  },
  {
    id: "cape",
    slot: "armure",
    i: "🪶",
    n: "Cape de plumes",
    d: "+1 ⚡ par tour, +5 PV max",
    mods: { en: 1, hp: 5 },
    cost: { plume: 4, cristal: 1 },
    sp: { res: 1 }
  },
  {
    id: "trefle",
    slot: "amulette",
    i: "🍀",
    n: "Trèfle séché",
    d: "+10 % de critique",
    mods: { crit: 0.1 },
    cost: { herbe: 2, laine: 1 },
    sp: { critEn: 1 }
  },
  {
    id: "ambre",
    slot: "amulette",
    i: "🔋",
    n: "Ambre d'énergie",
    d: "+1 ⚡ par tour et +1 ⚡ de réserve",
    mods: { en: 1, res: 1 },
    cost: { cristal: 2, herbe: 2 },
    sp: { res: 1 }
  },
  {
    id: "harpon",
    slot: "arme",
    i: "🔱",
    n: "Harpon des marais",
    d: "+20 % de dégâts",
    mods: { dmg: 0.2 },
    cost: { ecaille: 2, pierre: 2 },
    sp: { range: 1 }
  },
  {
    id: "bottes",
    slot: "armure",
    i: "🥾",
    n: "Bottes de marais",
    d: "+10 PV, la boue ne ralentit plus, immunité aux flaques",
    mods: { hp: 10, mudproof: 1 },
    cost: { vase: 3, ecaille: 1 },
    sp: { mudEn: 1 }
  },
  {
    id: "cotte",
    slot: "armure",
    i: "🦎",
    n: "Cotte d'écailles",
    d: "+15 PV, −10 % de dégâts subis",
    mods: { hp: 15, dr: 0.1 },
    cost: { ecaille: 3, pierre: 2 },
    sp: { flatRed: 2 }
  },
  {
    id: "oeil",
    slot: "amulette",
    i: "👁️",
    n: "Œil de crapaud",
    d: "+6 % critique, +1 portée à distance",
    mods: { crit: 0.06, range: 1 },
    cost: { vase: 2, ecaille: 1, cristal: 1 },
    sp: { crit: 0.05 }
  },
  {
    id: "croc",
    slot: "amulette",
    i: "🩸",
    n: "Croc vampirique",
    d: "Vol de vie 15 %",
    mods: { steal: 0.15 },
    cost: { laine: 2, plume: 2, cristal: 1 },
    sp: { critHeal: 10 }
  },
  {
    id: "arc",
    slot: "arme",
    i: "🏹",
    n: "Arc d'if",
    d: "+1 portée à distance, +10 % de dégâts",
    mods: { range: 1, dmg: 0.1 },
    cost: { plume: 3, herbe: 2 },
    sp: { crit: 0.05 }
  },
  {
    id: "masse",
    slot: "arme",
    i: "🔨",
    n: "Masse du pèlerin",
    d: "+20 % de soins, vos soins ajoutent un bouclier de 4",
    mods: { heal: 0.2, shieldOnHeal: 4 },
    cost: { herbe: 3, pierre: 2 },
    sp: { regen: 2 }
  },
  {
    id: "hache",
    slot: "arme",
    i: "🪓",
    n: "Hache de bûcheron",
    d: "Critiques ×2, +4 % de critique",
    mods: { critMul: 0.5, crit: 0.04 },
    cost: { pierre: 3, laine: 1 },
    sp: { dmg: 0.1 }
  },
  {
    id: "chene",
    slot: "armure",
    i: "🪵",
    n: "Bouclier de chêne",
    d: "+10 PV, −2 dégâts sur chaque coup subi",
    mods: { hp: 10, flatRed: 2 },
    cost: { pierre: 2, laine: 2 },
    sp: { ward: 3 }
  },
  {
    id: "tunique",
    slot: "armure",
    i: "👘",
    n: "Tunique de soie",
    d: "+10 PV, +1 ⚡ de réserve, +2 initiative",
    mods: { hp: 10, res: 1, ini: 2 },
    cost: { soie: 3, plume: 1 },
    sp: { ini: 1 }
  },
  {
    id: "lievre",
    slot: "amulette",
    i: "🐇",
    n: "Talisman du lièvre",
    d: "+3 initiative : vous jouez plus tôt",
    mods: { ini: 3 },
    cost: { plume: 2, laine: 1, herbe: 1 },
    sp: { crit: 0.05 }
  },
  {
    id: "sang",
    slot: "amulette",
    i: "♦️",
    n: "Pierre de sang",
    d: "Un critique vous soigne de 6 PV, +4 % de critique",
    mods: { critHeal: 6, crit: 0.04 },
    cost: { cristal: 2, herbe: 1 },
    sp: { critHeal: 4 }
  },
  {
    id: "barbelee",
    slot: "arme",
    i: "🪝",
    n: "Lance barbelée",
    d: "+10 % de dégâts, 25 % de chances de faire saigner",
    mods: { dmg: 0.1, bleedChance: 0.25 },
    cost: { os: 2, pierre: 2 },
    sp: { bleedChance: 0.15 }
  },
  {
    id: "dague",
    slot: "arme",
    i: "🔪",
    n: "Dague en dent de requin",
    d: "+8 % de critique, un critique rend 2 ⚡",
    mods: { crit: 0.08, critEn: 2 },
    cost: { dent: 2, ecaille: 1 },
    sp: { crit: 0.05 }
  },
  {
    id: "ossature",
    slot: "armure",
    i: "💀",
    n: "Armure d'os",
    d: "+20 PV, renvoie 3 dégâts à qui vous frappe au contact",
    mods: { hp: 20, thorns: 3 },
    cost: { os: 3, ecaille: 1 },
    sp: { thorns: 2 }
  },
  {
    id: "tabard",
    slot: "armure",
    i: "🌾",
    n: "Tabard du marais",
    d: "+2 PV à chaque tour, +1 ⚡ si vous commencez dans la boue",
    mods: { regen: 2, mudEn: 1 },
    cost: { vase: 2, herbe: 2 },
    sp: { hp: 10 }
  },
  {
    id: "collier",
    slot: "amulette",
    i: "📿",
    n: "Collier de dents",
    d: "+25 % de dégâts sur une cible sous la moitié de ses PV",
    mods: { finisher: 0.25 },
    cost: { dent: 2, cristal: 1 },
    sp: { finisher: 0.1 }
  }
];

export const CONS: ConsDef[] = [
  { id: "potion", cost: { herbe: 2, laine: 1 }, costs: { marais: { herbe: 2, vase: 1 } } },
  { id: "bomb", cost: { pierre: 1, plume: 2 }, costs: { marais: { pierre: 1, vase: 2 } } },
  { id: "antidote", cost: { vase: 2, herbe: 1 } },
  { id: "elixir", cost: { cristal: 1, herbe: 1 } },
  { id: "vial", cost: { pierre: 2, herbe: 1 } }
];

export const INT_MODS: string[] = ["hp", "en", "res", "range", "ward", "regen", "flatRed", "critEn", "critHeal", "mudEn", "shieldOnHeal", "mudproof", "ini", "thorns"];

