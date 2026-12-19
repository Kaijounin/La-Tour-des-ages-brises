// Fichier généré par tools/extract-data.mjs depuis le prototype. Ne pas modifier à la main :
// changez le prototype ou les données, puis relancez le script.
import type { NodeDef, ResDef, WorldRecipe } from './types';

export const WRES: Record<string, ResDef> = {
  w_herbe: { n: "Herbe médicinale", i: "🌿" },
  w_champi: { n: "Champignon", i: "🍄" },
  w_fleur: { n: "Fleur de lune", i: "🌸" },
  w_eau: { n: "Eau pure", i: "💧" },
  w_bois: { n: "Bois mort", i: "🪵" }
};

export const WCONS: WorldRecipe[] = [
  { id: "potion", cost: { w_herbe: 2, w_eau: 1 } },
  { id: "bomb", cost: { w_bois: 2, w_champi: 1 } },
  { id: "antidote", cost: { w_fleur: 2, w_eau: 1 } },
  { id: "elixir", cost: { w_champi: 2, w_fleur: 1, w_eau: 1 } },
  { id: "vial", cost: { w_bois: 2, w_herbe: 1, w_eau: 1 } }
];

export const NODES: Record<string, NodeDef> = {
  herbe: { res: "w_herbe", n: "Buisson d'herbes", amt: [1, 3] },
  champi: { res: "w_champi", n: "Champignons", amt: [1, 2] },
  fleur: { res: "w_fleur", n: "Fleurs de lune", amt: [1, 2] },
  eau: { res: "w_eau", n: "Source", amt: [1, 2] },
  bois: { res: "w_bois", n: "Bois mort", amt: [1, 3] }
};

export const RESPAWN: [number, number] = [240000, 480000];

