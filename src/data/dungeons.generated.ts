// Fichier généré par tools/extract-data.mjs depuis le prototype. Ne pas modifier à la main :
// changez le prototype ou les données, puis relancez le script.
import type { DungeonDef, RoomDef } from './types';

export const DUNGEONS: Record<string, DungeonDef> = {
  tuto: {
    name: "Tutoriel",
    icon: "🎓",
    stars: 0,
    rooms: 1,
    hidden: true,
    res: ["laine", "plume", "herbe", "pierre", "cristal"],
    desc: "Un combat guidé pour apprendre les bases.",
    rule: "",
    mobs: ["bouf", "arch"],
    boss: "—",
    theme: {
      gH: 88,
      gS: 44,
      gL: 33,
      bg: ["#1c3a3a", "#0d1f24", "#050b0e"],
      fly: "230,255,140",
      tree: "oak",
      water: 198,
      skirt: 25
    }
  },
  foret: {
    name: "Forêt d'Ombrebois",
    icon: "🌲",
    stars: 1,
    res: ["laine", "plume", "herbe", "pierre", "cristal", "soie"],
    desc: "Le donjon d'apprentissage. Ours, gobelins, gnomes lance-pierres et araignées.",
    rule: "Aucune règle particulière.",
    mobs: ["bouf", "arch", "sham", "gnome", "spider"],
    boss: "Golem ancien (salle 5) · Golem primordial (salle 10)",
    theme: {
      gH: 88,
      gS: 44,
      gL: 33,
      bg: ["#1c3a3a", "#0d1f24", "#050b0e"],
      fly: "230,255,140",
      tree: "oak",
      water: 198,
      skirt: 25
    }
  },
  gardien: {
    name: "Antre du Gardien",
    icon: "🌀",
    stars: 3,
    rooms: 1,
    hidden: true,
    res: ["laine", "plume", "herbe", "pierre", "cristal"],
    desc: "Le Gardien des Âges retient le passage vers l'étage suivant. Il prend tour à tour la forme des boss de l'étage.",
    rule: "🌀 Trois formes à abattre : Golem, Troll, Tortue. Ses PV augmentent avec le nombre de héros. ⭐ Vos héros gardent leurs niveaux. ✨ En coop : Écho d'âme, les héros entrent au niveau 5.",
    mobs: [],
    boss: "Gardien des Âges (3 formes)",
    theme: {
      gH: 268,
      gS: 22,
      gL: 24,
      bg: ["#22163a", "#0e0a1e", "#040308"],
      fly: "200,160,255",
      tree: "dead",
      water: 260,
      skirt: 268
    }
  },
  neo: {
    name: "Néo-Ombre",
    icon: "🌃",
    stars: 0,
    rooms: 1,
    hidden: true,
    res: ["laine", "plume", "herbe", "pierre", "cristal"],
    desc: "",
    rule: "",
    mobs: [],
    boss: "—",
    theme: {
      gH: 232,
      gS: 28,
      gL: 19,
      bg: ["#2a1450", "#0e0824", "#03020a"],
      fly: "255,70,170",
      tree: "neon",
      water: 186,
      skirt: 240
    }
  },
  marais: {
    name: "Marais Putride",
    icon: "🐸",
    stars: 2,
    res: ["vase", "ecaille", "herbe", "pierre", "cristal", "os", "dent"],
    desc: "Poissons-bombes, lézards, chamans maudits, requins harponneurs et gnolls. Gare au Troll et à la Tortue géante.",
    rule: "☠️ Les flaques de poison infligent 4 dégâts à qui y finit son tour. 🟫 La boue coûte 2 ⚡ par case.",
    mobs: ["toad", "leech", "witch", "shark", "gnoll"],
    boss: "Troll des marais (salle 5) · Tortue géante (salle 10)",
    theme: {
      gH: 68,
      gS: 26,
      gL: 25,
      bg: ["#26341c", "#121a0e", "#050804"],
      fly: "170,255,110",
      tree: "dead",
      water: 160,
      skirt: 30
    }
  }
};

export const ROOMS: Record<string, RoomDef> = {
  combat: {
    n: "Combat",
    i: "⚔️",
    w: 44,
    hints: ["Des grognements derrière la porte.", "Des pas traînants,  nombreux.", "Une odeur de bête mouillée."]
  },
  elite: {
    n: "Élite",
    i: "💀",
    w: 12,
    hints: ["Un grondement qui fait trembler le sol.", "Des grognements… et l'éclat de quelque chose de précieux.", "Un silence lourd,  menaçant."]
  },
  smith: {
    n: "Forgeron itinérant",
    i: "🔨",
    w: 12,
    hints: ["Le tintement d'un marteau sur une enclume.", "Une lueur chaude filtre sous la porte.", "Une odeur de métal chaud."]
  },
  fire: {
    n: "Feu de camp",
    i: "🔥",
    w: 14,
    hints: ["Une lueur chaude filtre sous la porte.", "Une odeur de feu de bois.", "Un silence apaisant."]
  },
  event: {
    n: "Événement",
    i: "❓",
    w: 18,
    hints: ["Une voix murmure ton nom…", "Un silence lourd,  menaçant.", "Quelque chose scintille,  puis s'éteint."]
  },
  boss: { n: "Boss", i: "👑", w: 0, hints: ["Une présence écrasante."] }
};

