// Types de l'état de jeu. Aucune dépendance à l'affichage : ces règles tournent
// aussi bien dans le navigateur que sur un serveur ou dans les tests.
import type { ItemInstance, SlotId, Team } from '../data/types';

/** Type de case : g herbe, m boue, p poison, d chemin, w eau, r rocher, t arbre, v vide. */
/** g herbe · m boue · p poison · d chemin · w eau · r rocher · t arbre · v vide · s escalier (carte du monde). */
export type Terrain = 'g' | 'm' | 'p' | 'd' | 'w' | 'r' | 't' | 'v' | 's' | 'b';
export interface Cell { t: Terrain; obj?: number | null; [extra: string]: unknown }

/** Dégâts sur la durée (poison, saignement). */
export interface Dot { dmg: number; turns: number; src: number }
/** Soin sur la durée. */
export interface Hot { heal: number; turns: number; src: number }

export interface Entity {
  id: number; kind: string; name: string; emoji: string; team: Team;
  controller: 'human' | 'ai'; ai?: 'melee' | 'ranged' | 'support';
  /** Joué par l'IA à la place du joueur : le combat s'arrête avant chacun de ses tours (voir Battle.advance). */
  watch?: boolean;
  /** Réglage d'IA du héros (bouton en combat) : non, combat seulement, ou combat + améliorations de niveau. */
  ia?: 'non' | 'combat' | 'tout';
  x: number; y: number;
  hp: number; maxHp: number;
  /** Énergie ⚡ : réserve unique (déplacement + sorts). */
  en: number; maxEn: number; maxRes: number; pool: boolean;
  pa: number; pm: number; maxPa: number; maxPm: number;
  spells: string[]; cd: Record<string, number>; casts: Record<string, number>;
  dmgMul: number; healMul: number; crit: number; range: number; regen: number; steal: number;
  shield: number; shieldBy: number; taunt: number; rooted: number; mark: number;
  guardBy: number; guardSrc: number; riposte: number; buff: number; buffBy: number;
  dots: Dot[]; hots: Hot[];
  anchored: boolean; regrow: number; regrows?: number;
  /** Œil de faucon : tours restants de +2 portée. Carapace : tours depuis qu'elle est brisée. */
  farsight?: number; shellT?: number;
  /** Pied léger : le déplacement gratuit de ce combat a été utilisé. */
  legerUsed?: boolean; boss: boolean; size: number;
  /** Débrouillarde : bonus d'énergie du premier tour déjà pris. Sang-froid : s'est déplacé ce tour-ci. */ debUsed?: boolean; movedTurn?: boolean;
  /** Surcharge : ⚡ en moins au prochain tour. Court-circuit : saute son prochain tour. */ sapped?: number; stunned?: number;
  /** Anneau-circuit : ⚡ en plus au premier tour du combat (openUsed : déjà pris). */ openEn?: number; openUsed?: boolean;
  /** Balance du juge : bouclier reçu au début de chaque combat. */ startShield?: number;
  /** Apparence choisie à la création (héros du joueur). */ skin?: string; look?: { h: number; s: number; t: number; b: number };
  lvl: number; xp: number; pend: number; lvEn: number; picks?: string[];
  equip: Record<SlotId, ItemInstance | null>;
  owner: number; alive: boolean;
  /** Champs optionnels : bonus d'équipement, traits, postures. */
  mudproof?: number; dr?: number; flatRed?: number; critMul?: number; critEn?: number; critHeal?: number;
  /** Objets : bonus d'initiative, dégâts renvoyés au contact, bonus contre une cible sous la moitié de ses PV. */
  ini?: number; thorns?: number; finisher?: number;
  trait?: string | null; tenaceUsed?: boolean; stance?: string; rid?: string; elite?: boolean;
  ward?: number; mudEn?: number; bleedChance?: number; shieldOnHeal?: number; carry?: number;
  intent?: Intent | null;
  [extra: string]: unknown;
}

/** Ce qu'un monstre annonce pour son prochain tour. */
export interface Intent {
  kind: 'attack' | 'heal' | 'summon' | 'move' | 'wait';
  sid?: string; path: [number, number][]; dest?: [number, number];
  tx?: number; ty?: number; cells?: [number, number][]; n?: number;
  victims?: Entity[]; hitsHero?: number; min?: number; max?: number;
  healT?: Entity | null; after?: [number, number][]; final?: [number, number];
}

/** Plateau de combat : grille + combattants. */
export interface Board {
  cols: number; rows: number;
  grid: Cell[][];
  ents: Entity[];
  /** Arène à plan fixe (voir data/arenas.ts), dessinée avec ses propres images. */ arena?: string;
}
