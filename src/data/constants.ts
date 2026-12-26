// Constantes d'équilibrage (reprises du prototype).
export const SPELL_EVERY = 3;            // un nouveau sort tous les 3 niveaux
export const xpNeed = (lvl: number) => 40 + 25 * (lvl - 1);
export const RANK_MUL = [1, 1.5, 2];     // multiplicateur des bonus d'objet par rang ★
export const FUSE_RATE = 0.75;           // part de chaque objet conservée à la fusion
export const FUSE_COST = { cristal: 2 };
/** Fusion des objets : en pause le temps de la rééquilibrer (trop forte, peu lisible). */
export const FUSION_ON = false;
export const BAG_MAX = 3;                // consommables emportés de chaque type
export const STASH_MAX = 9;              // consommables gardés au coffre de chaque type
export const ROOMS_DEFAULT = 10;         // salles par donjon
export const WORLD_SIZE = 22;
