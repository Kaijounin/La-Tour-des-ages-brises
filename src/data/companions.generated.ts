// Fichier généré par tools/extract-data.mjs depuis le prototype. Ne pas modifier à la main :
// changez le prototype ou les données, puis relancez le script.
import type { RecruitDef, StanceDef, TraitDef } from './types';

export const STANCES: Record<string, StanceDef> = {
  agressif: { n: "Agressif", i: "⚔️", d: "Fonce sur l'ennemi le plus proche et privilégie les dégâts.", ai: "melee" },
  protecteur: {
    n: "Protecteur",
    i: "🛡️",
    d: "Se place près de l'allié le plus fragile et frappe ceux qui le menacent.",
    ai: "melee"
  },
  soutien: { n: "Soutien", i: "💚", d: "Soigne et protège en priorité, reste près des alliés blessés.", ai: "support" },
  prudent: { n: "Prudent", i: "🏹", d: "Attaque de loin et évite de finir au contact.", ai: "ranged" }
};

export const DEFAULT_STANCE: Record<string, string> = { tank: "protecteur", prie: "soutien", lame: "agressif", arc: "prudent" };

export const TRAITS: Record<string, TraitDef> = {
  tenace: { n: "Âme accrochée", d: "Une fois par expédition, reste à 1 PV au lieu de tomber." },
  rempart: { n: "Rempart", d: "Les alliés à son contact subissent 15 % de dégâts en moins." },
  priere: { n: "Prière continue", d: "Au début de son tour, soigne de 4 PV l'allié le plus blessé à 4 cases." },
  opportun: { n: "Opportuniste", d: "+25 % de dégâts sur les cibles sous 50 % de PV, enracinées ou marquées." },
  blindage: { n: "Blindage réactif", d: "Chaque coup reçu lui donne 3 de bouclier (12 max) jusqu'à son tour." },
  nanobots: { n: "Nuage de nanobots", d: "Au début de son tour, donne 3 de bouclier aux alliés à 2 cases (lui compris)." },
  surcadence: { n: "Surcadence", d: "Chaque ennemi abattu lui rend 2 ⚡." },
  tirailleur: { n: "Tirailleur", d: "+20 % de dégâts sur les cibles à 4 cases ou plus." },
  pyromane: { n: "Pyromane", d: "+30 % de dégâts de feu." },
  leger: { n: "Pied léger", d: "Son premier déplacement de chaque combat ne coûte pas d'énergie." },
  vigilant: { n: "Vigilant", d: "+3 d'initiative : joue plus tôt." },
  vampire: { n: "Vampire", d: "Récupère 10 % des dégâts infligés en PV." },
  enracine: { n: "Enraciné", d: "Ne peut être ni repoussé ni attiré." },
  oeilsur: { n: "Œil sûr", d: "+10 % de chances de critique sur les cibles marquées." }
};

export const RECRUITS: Record<number, RecruitDef[]> = {
  "1": [
    {
      rid: "r_brann",
      kind: "tank",
      name: "Brann",
      title: "Garde du hameau",
      trait: "rempart",
      cost: { w_bois: 4, w_eau: 2 }
    },
    {
      rid: "r_ilya",
      kind: "prie",
      name: "Frère Ilya",
      title: "Moine errant",
      trait: "priere",
      cost: { w_fleur: 4, w_eau: 2 }
    },
    {
      rid: "r_vex",
      kind: "lame",
      name: "Vex",
      title: "Lance sans maître",
      trait: "opportun",
      cost: { w_champi: 3, w_herbe: 3 }
    },
    {
      rid: "r_lyra",
      kind: "arc",
      name: "Lyra",
      title: "Archère des bois",
      trait: "tirailleur",
      cost: { w_bois: 3, w_fleur: 3 }
    }
  ],
  "2": [
    {
      rid: "r_k7",
      kind: "tank",
      name: "Unité K-7",
      emoji: "🤖",
      title: "Androïde de sécurité · an 2147",
      trait: "blindage",
      cost: { w_bois: 6, w_eau: 3 }
    },
    {
      rid: "r_nyx",
      kind: "prie",
      name: "Docteure Nyx",
      emoji: "💉",
      title: "Technomédic · an 2147",
      trait: "nanobots",
      cost: { w_fleur: 6, w_eau: 3 }
    },
    {
      rid: "r_zero",
      kind: "lame",
      name: "Zéro",
      emoji: "🕶️",
      title: "Runner · an 2147",
      trait: "surcadence",
      cost: { w_champi: 5, w_herbe: 4 }
    },
    {
      rid: "r_vega",
      kind: "arc",
      name: "Véga",
      emoji: "🎯",
      title: "Tireuse d'élite · an 2147",
      trait: "tirailleur",
      cost: { w_bois: 5, w_fleur: 5 }
    }
  ]
};

export const AUTO_STATS: string[] = ["hp", "dmg", "hp", "crit", "dmg", "res"];

