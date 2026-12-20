// Fichier généré par tools/extract-data.mjs depuis le prototype. Ne pas modifier à la main :
// changez le prototype ou les données, puis relancez le script.
import type { KindDef } from './types';

export const KINDS: Record<string, KindDef> = {
  lame: {
    name: "Lame",
    cls: "Dégâts",
    emoji: "🗡️",
    hp: 70,
    en: 8,
    pa: 5,
    pm: 3,
    spells: ["slash", "fire", "leap", "quake", "exec"],
    desc: "Frappe fort au corps à corps et à distance. Fragile."
  },
  tank: {
    name: "Gardien",
    cls: "Tank",
    emoji: "🛡️",
    hp: 105,
    en: 7,
    pa: 4,
    pm: 3,
    spells: ["bash", "taunt", "wall", "charge"],
    size: 1.06,
    desc: "Encaisse, provoque les monstres et protège l'équipe."
  },
  prie: {
    name: "Prêtresse",
    cls: "Soigneuse",
    emoji: "✨",
    hp: 55,
    en: 8,
    pa: 5,
    pm: 3,
    spells: ["smite", "cure", "bless", "aegis"],
    desc: "Soigne et pose des boucliers. Dégâts modestes."
  },
  bouf: { name: "Bouftor", emoji: "🐑", hp: 26, pa: 4, pm: 3, spells: ["bite"], ai: "melee", xp: 20 },
  arch: { name: "Gobelin archer", emoji: "🏹", hp: 18, pa: 5, pm: 2, spells: ["arrow"], ai: "ranged", xp: 22 },
  sham: {
    name: "Chaman sylvestre",
    emoji: "🔮",
    hp: 21,
    pa: 5,
    pm: 2,
    spells: ["mend", "bolt"],
    ai: "support",
    xp: 24
  },
  golem: {
    name: "Golem ancien",
    emoji: "🗿",
    hp: 110,
    pa: 7,
    pm: 2,
    spells: ["stomp", "smash"],
    ai: "melee",
    size: 1.35,
    boss: true,
    xp: 120
  },
  w_golem: {
    name: "Gardien · forme de Golem",
    emoji: "🗿",
    hp: 150,
    pa: 7,
    pm: 2,
    spells: ["stomp", "smash"],
    ai: "melee",
    size: 1.6,
    boss: true,
    xp: 150,
    draw: "golem",
    next: "w_toad",
    info: "🌀 Première forme du Gardien des Âges. À sa chute, il renaît en Crapaud-roi."
  },
  w_toad: {
    name: "Gardien · forme de Crapaud-roi",
    emoji: "👑",
    hp: 140,
    pa: 6,
    pm: 2,
    spells: ["tongue", "belly"],
    ai: "melee",
    size: 1.6,
    boss: true,
    xp: 150,
    draw: "toad",
    next: "w_hydra",
    summon: ["tadpole", "tadpole"],
    info: "🌀 Deuxième forme : vous attire à lui et appelle des têtards. À sa chute, il renaît en Hydre."
  },
  w_hydra: {
    name: "Gardien · forme d'Hydre",
    emoji: "🐍",
    hp: 130,
    pa: 7,
    pm: 1,
    spells: ["hbite", "hspit"],
    ai: "ranged",
    size: 1.5,
    boss: true,
    xp: 200,
    draw: "hydra",
    summon: ["leech", "leech"],
    info: "🌀 Dernière forme : crache de l'acide de loin. Abattez-la pour briser le Gardien."
  },
  golem2: {
    name: "Golem primordial",
    emoji: "🗿",
    hp: 190,
    pa: 8,
    pm: 2,
    spells: ["stomp", "smash"],
    ai: "melee",
    size: 1.6,
    boss: true,
    xp: 250,
    draw: "golem"
  },
  toad: {
    name: "Crapaud gonflé",
    emoji: "🐸",
    hp: 22,
    pa: 4,
    pm: 3,
    spells: ["lick"],
    ai: "melee",
    xp: 18,
    explode: { r: 1, dmg: [10, 14] },
    info: "💥 Explose à sa mort : 10–14 dégâts à tous les combattants adjacents, alliés compris."
  },
  tadpole: { name: "Têtard", emoji: "🫧", hp: 9, pa: 3, pm: 3, spells: ["nip"], ai: "melee", xp: 6, size: 0.7 },
  leech: {
    name: "Sangsue",
    emoji: "🪱",
    hp: 26,
    pa: 4,
    pm: 3,
    spells: ["suck"],
    ai: "melee",
    xp: 20,
    leech: true,
    info: "🪱 Collée à un héros, chaque case lui coûte +1 ⚡. Repoussez-la ou attirez-la pour la décrocher."
  },
  witch: {
    name: "Sorcière des marais",
    emoji: "🧙",
    hp: 24,
    pa: 5,
    pm: 2,
    spells: ["venom", "summon"],
    ai: "support",
    xp: 26,
    info: "🐣 Invoque un Têtard tous les 3 tours. ☠️ Son venin empoisonne."
  },
  toadking: {
    name: "Crapaud-roi",
    emoji: "👑",
    hp: 95,
    pa: 6,
    pm: 2,
    spells: ["tongue", "belly"],
    ai: "melee",
    size: 1.5,
    boss: true,
    xp: 110,
    draw: "toad",
    explode: { r: 2, dmg: [12, 16] },
    info: "💥 Explose à sa mort dans un rayon de 2 (12–16 dégâts). 👅 Sa langue vous attire à lui."
  },
  hydra: {
    name: "Tête d'Hydre",
    emoji: "🐍",
    hp: 50,
    pa: 6,
    pm: 0,
    spells: ["hbite", "hspit"],
    ai: "ranged",
    anchored: true,
    boss: true,
    xp: 60,
    size: 1.2,
    info: "🔥 Une tête tranchée repousse en 2 tours (2 fois au plus), sauf si elle est achevée par le feu (Flèche ardente, Bombe). Immobile."
  }
};

export const LOOT: Record<string, Record<string, [number, number]>> = {
  bouf: { laine: [1, 2] },
  arch: { plume: [1, 2] },
  sham: { herbe: [1, 2] },
  golem: { pierre: [3, 4], cristal: [1, 2] },
  golem2: { pierre: [4, 5], cristal: [2, 3] },
  toad: { vase: [1, 2] },
  tadpole: { vase: [0, 1] },
  leech: { ecaille: [1, 1], vase: [0, 1] },
  witch: { herbe: [1, 2], vase: [1, 1] },
  toadking: { vase: [3, 4], ecaille: [2, 2], cristal: [1, 1] },
  hydra: { ecaille: [2, 3], cristal: [0, 1] }
};

