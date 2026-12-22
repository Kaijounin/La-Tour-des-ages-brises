// Fichier généré par tools/extract-data.mjs depuis le prototype. Ne pas modifier à la main :
// changez le prototype ou les données, puis relancez le script.
import type { ConsDef, ItemDef, ResDef, SlotId } from './types';

export const RES: Record<string, ResDef> = {
  vase: { n: "Vase", i: "🫧" },
  ecaille: { n: "Écaille", i: "🦎" },
  laine: { n: "Fourrure", i: "🐾" },
  plume: { n: "Plume", i: "🪶" },
  herbe: { n: "Herbe sylvestre", i: "🌿" },
  pierre: { n: "Éclat runique", i: "🪨" },
  cristal: { n: "Cristal", i: "💎" }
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
  }
];

export const CONS: ConsDef[] = [
  { id: "potion", cost: { herbe: 2, laine: 1 }, costs: { marais: { herbe: 2, vase: 1 } } },
  { id: "bomb", cost: { pierre: 1, plume: 2 }, costs: { marais: { pierre: 1, vase: 2 } } },
  { id: "antidote", cost: { vase: 2, herbe: 1 } },
  { id: "elixir", cost: { cristal: 1, herbe: 1 } },
  { id: "vial", cost: { pierre: 2, herbe: 1 } }
];

export const INT_MODS: string[] = ["hp", "en", "res", "range", "ward", "regen", "flatRed", "critEn", "critHeal", "mudEn", "shieldOnHeal", "mudproof"];

