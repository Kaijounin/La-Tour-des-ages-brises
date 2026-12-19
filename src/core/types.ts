// Types de l'état de jeu. Aucune dépendance à l'affichage : ces règles tournent
// aussi bien dans le navigateur que sur un serveur ou dans les tests.
import type { ItemInstance, SlotId, Team } from '../data/types';

/** Type de case : g herbe, m boue, p poison, d chemin, w eau, r rocher, t arbre, v vide. */
export type Terrain = 'g' | 'm' | 'p' | 'd' | 'w' | 'r' | 't' | 'v';
export interface Cell { t: Terrain; obj?: number | null; [extra: string]: unknown }

export interface Dot { n: number; t: number; src?: number; fire?: boolean }

export interface Entity {
  id: number; kind: string; name: string; emoji: string; team: Team;
  controller: 'human' | 'ai'; ai?: 'melee' | 'ranged' | 'support';
  x: number; y: number;
  hp: number; maxHp: number;
  /** Énergie ⚡ : réserve unique (déplacement + sorts). */
  en: number; maxEn: number; maxRes: number; pool: boolean;
  pa: number; pm: number; maxPa: number; maxPm: number;
  spells: string[]; cd: Record<string, number>; casts: Record<string, number>;
  dmgMul: number; healMul: number; crit: number; range: number; regen: number; steal: number;
  shield: number; shieldBy: number; taunt: number; rooted: number; mark: number;
  guardBy: number; guardSrc: number; riposte: number; buff: number; buffBy: number;
  dots: Dot[]; hots: Dot[];
  anchored: boolean; regrow: number; boss: boolean; size: number;
  lvl: number; xp: number; pend: number; lvEn: number; picks?: string[];
  equip: Record<SlotId, ItemInstance | null>;
  owner: number; alive: boolean;
  /** Champs optionnels : bonus d'équipement, traits, postures. */
  mudproof?: number; dr?: number; flatRed?: number; critMul?: number; critEn?: number; critHeal?: number;
  trait?: string | null; tenaceUsed?: boolean; stance?: string; rid?: string; elite?: boolean;
  [extra: string]: unknown;
}

/** Plateau de combat : grille + combattants. */
export interface Board {
  cols: number; rows: number;
  grid: Cell[][];
  ents: Entity[];
}
