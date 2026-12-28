// Types des données de jeu. Les valeurs viennent de *.generated.ts (extraites du prototype)
// et de quelques modules écrits à la main (progression, événements, textes).

export type Range2 = [number, number];
export type SlotId = 'arme' | 'armure' | 'amulette' | 'anneau';
export type Team = 'hero' | 'mob' | 'env';
export type SpellTarget = 'cell' | 'empty' | 'self' | 'enemy' | 'ally' | 'dead';
export type SpellEffect =
  | 'taunt' | 'swap' | 'guard' | 'rage' | 'hot' | 'root' | 'recall' | 'dot' | 'mark'
  | 'riposte' | 'push' | 'pull' | 'summon' | 'cleanse' | 'energy' | 'farsight' | 'revive' | 'sap' | 'stun';

export interface SpellDef {
  name: string; fx?: string;
  /** Absents pour les sorts de monstres. */ icon?: string; desc?: string;
  cost: number; minR: number; maxR: number; target: SpellTarget;
  perTurn?: number; cd?: number;
  /** Ligne de vue requise. */ los?: boolean;
  /** La portée profite du bonus de portée du lanceur. */ boost?: boolean;
  /** Cible en ligne droite uniquement. */ line?: boolean;
  dmg?: Range2; heal?: Range2; shield?: Range2;
  /** Dégâts par tour [montant, tours]. */ dot?: Range2;
  /** Part des dégâts rendue en PV. */ drain?: number;
  /** Bonus de dégâts accordé (ex. 0,35 = +35 %). */ buff?: number;
  /** Soin par tour d'un effet « hot » (7 par défaut). */ hot?: number;
  area?: { t: 'circle' | 'pierce'; r: number };
  execute?: boolean; refund?: number;
  effect?: SpellEffect; item?: boolean;
  [extra: string]: unknown;
}

export interface KindDef {
  name: string; emoji: string; hp: number; pa: number; pm: number; spells: string[];
  /** Initiative : les plus vifs jouent en premier (8 par défaut). */ ini?: number;
  /** Carapace : bouclier égal à cette part des PV max, reformé 2 tours après avoir été brisé. */ shell?: number;
  /** Énergie par tour des héros (sinon pa + pm). */ en?: number;
  cls?: string; desc?: string; info?: string; size?: number;
  ai?: 'melee' | 'ranged' | 'support'; xp?: number; boss?: boolean;
  /** Apparence d'un autre type (formes du Gardien). */ draw?: string;
  /** Forme suivante à la mort (Gardien). */ next?: string;
  summon?: string[]; explode?: { r: number; dmg: Range2 };
  leech?: boolean; anchored?: boolean;
  /** À sa mort, se divise en deux monstres de ce type. */ split?: string;
  /** Se relève une fois, au tour suivant sa première mort (sauf achevé au feu). */ undying?: boolean;
  /** Construction (barricade) : ne joue pas, ne compte ni pour la victoire ni pour la défaite. */ construct?: boolean;
}

export interface ResDef { n: string; i: string }
export type Mods = Record<string, number>;
export interface ItemDef { id: string; slot: SlotId; i: string; n: string; d: string; mods: Mods; cost: Record<string, number>; sp?: Mods }
export interface ConsDef { id: string; cost: Record<string, number>; costs?: Record<string, Record<string, number>> }
/** broken : objet abîmé lors d'un évènement ; inutilisable tant qu'il n'est pas réparé à l'Armurerie. */
export interface ItemInstance { uid: number; id?: string; rank?: number; slot: SlotId; i: string; mods: Mods; fused?: boolean; n?: string; parts?: string[]; broken?: boolean;
  /** Confié au restaurateur du Musée le temps de l'expédition. */ away?: boolean }

export interface DungeonTheme { gH: number; gS: number; gL: number; bg: string[]; fly: string; tree: string; water: number; skirt: number }
export interface DungeonDef {
  name: string; icon: string; stars: number; rooms?: number; hidden?: boolean;
  res: string[]; desc: string; rule: string; mobs: string[]; boss: string; theme: DungeonTheme;
  /** Donjon court : la salle 1 est un combat, les salles du milieu proposent toujours au moins une salle sans combat, la dernière est le boss. */ short?: boolean;
  /** Niveau de départ des monstres (s'ajoute au numéro de salle). */ lvl?: number;
  /** Étage du donjon (1 par défaut). */ floor?: number;
  /** Arènes à plan fixe (voir arenas.ts) : première salle, salle du boss, et les autres tirées au hasard. */ arenas?: { first: string; boss: string; rest: string[]; bossKind?: string };
}
export interface RoomDef { n: string; i: string; w: number; hints: string[] }

export interface WorldRecipe { id: string; cost: Record<string, number> }
export interface NodeDef { res: string; n: string; amt: Range2 }

export interface StanceDef { n: string; i: string; d: string; ai: 'melee' | 'ranged' | 'support' }
export interface TraitDef { n: string; d: string }
export interface RecruitDef { rid: string; kind: string; name: string; title: string; trait: string; emoji?: string; cost: Record<string, number> }
export interface PlatformCycle { p: number; on: number; ph: number }
export interface RulesDef { limits: boolean; heroEn: number; heroRes: number }
