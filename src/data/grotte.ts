// L'Île aux Naufrageurs (étage 1, après le Marais) : la Grotte du Minotaure.
// Monstres, sorts, butin et donjon ; ajoutés aux tables générées au chargement des données.
import { DUNGEONS } from './dungeons.generated';
import { KINDS, LOOT } from './kinds.generated';
import { SPELLS } from './spells.generated';
import type { DungeonDef, KindDef, SpellDef } from './types';

export const SPELLS_4: Record<string, SpellDef> = {
  g_morsure: { name: 'Morsure de chauve-souris', cost: 3, minR: 1, maxR: 1, dmg: [3, 5], drain: 0.5, perTurn: 2, fx: 'slash', target: 'enemy' },
  g_gluant: { name: 'Étreinte gluante', cost: 3, minR: 1, maxR: 1, dmg: [4, 6], effect: 'root', perTurn: 1, fx: 'venom', target: 'enemy' },
  g_glu: { name: 'Glu', cost: 2, minR: 1, maxR: 1, dmg: [2, 4], perTurn: 2, fx: 'venom', target: 'enemy' },
  g_feufollet: { name: 'Feu follet', cost: 3, minR: 2, maxR: 5, los: true, dmg: [4, 6], perTurn: 2, fx: 'bolt', target: 'enemy' },
  g_dague: { name: 'Dague', cost: 3, minR: 1, maxR: 1, dmg: [4, 6], perTurn: 2, fx: 'slash', target: 'enemy' },
  g_vol: { name: 'Vol à la tire', cost: 2, minR: 1, maxR: 1, cd: 2, dmg: [2, 3], effect: 'sap', perTurn: 1, fx: 'slash', target: 'enemy' },
  g_lance: { name: 'Coup de lance', cost: 3, minR: 1, maxR: 2, line: true, dmg: [6, 8], area: { t: 'pierce', r: 1 }, perTurn: 1, fx: 'slash', target: 'enemy' },
  g_torche: { name: 'Torche', cost: 3, minR: 2, maxR: 4, los: true, dmg: [3, 5], effect: 'dot', dot: [3, 2], perTurn: 2, fx: 'arrow', target: 'enemy' },
  g_fronde: { name: 'Fronde', cost: 3, minR: 2, maxR: 6, los: true, dmg: [3, 5], effect: 'push', perTurn: 1, fx: 'arrow', target: 'enemy' },
  g_boule: { name: 'Boule de soufre', cost: 4, minR: 2, maxR: 5, los: true, cd: 1, dmg: [4, 6], area: { t: 'circle', r: 1 }, perTurn: 1, fx: 'quake', target: 'cell' },
  g_pacte: { name: 'Pacte infernal', cost: 3, minR: 0, maxR: 4, heal: [6, 9], perTurn: 1, cd: 1, fx: 'summon', target: 'ally' },
  g_hache: { name: 'Hache de capitaine', cost: 4, minR: 1, maxR: 1, dmg: [9, 12], perTurn: 2, fx: 'slash', target: 'enemy' },
  g_corne: { name: 'Coup de corne', cost: 3, minR: 1, maxR: 1, dmg: [9, 12], effect: 'push', perTurn: 2, fx: 'slash', target: 'enemy' },
  g_charge: { name: 'Charge du Minotaure', cost: 3, minR: 2, maxR: 4, cd: 2, dmg: [7, 10], area: { t: 'circle', r: 1 }, perTurn: 1, fx: 'leap', target: 'empty' },
  g_seisme: { name: 'Piétinement', cost: 4, minR: 0, maxR: 0, cd: 2, dmg: [6, 8], area: { t: 'circle', r: 2 }, perTurn: 1, fx: 'quake', target: 'self' },
  g_croc: { name: 'Crocs de coffre', cost: 3, minR: 1, maxR: 1, dmg: [8, 11], drain: 0.3, perTurn: 2, fx: 'slash', target: 'enemy' },
  g_langue: { name: 'Langue collante', cost: 3, minR: 2, maxR: 4, line: true, los: true, cd: 1, dmg: [3, 5], effect: 'pull', perTurn: 1, fx: 'arrow', target: 'enemy' }
};

export const KINDS_4: Record<string, KindDef> = {
  g_bat: { name: 'Chauve-souris géante', emoji: '🦇', hp: 16, ini: 16, pa: 4, pm: 5, spells: ['g_morsure'], ai: 'melee', xp: 14, size: 0.85,
    info: 'Très rapide ; chaque morsure lui rend la moitié des dégâts en PV.' },
  g_slime: { name: 'Slime des profondeurs', emoji: '🟢', hp: 30, ini: 6, pa: 4, pm: 2, spells: ['g_gluant'], ai: 'melee', xp: 18, split: 'g_slimelet',
    info: "Son étreinte immobilise. À sa mort, il se divise en deux petits slimes." },
  g_slimelet: { name: 'Petit slime', emoji: '🟩', hp: 10, ini: 9, pa: 3, pm: 3, spells: ['g_glu'], ai: 'melee', xp: 4, size: 0.6,
    info: 'Un morceau de slime, pressé de vous coller.' },
  g_crane: { name: 'Crâne hanté', emoji: '💀', hp: 22, ini: 10, pa: 5, pm: 3, spells: ['g_feufollet'], ai: 'ranged', xp: 22, undying: true,
    info: 'Il tire des feux follets. Abattu une première fois, il se relève au tour suivant (sauf achevé au feu).' },
  g_voleur: { name: 'Voleur gobelin', emoji: '🗡️', hp: 20, ini: 15, pa: 5, pm: 4, spells: ['g_dague', 'g_vol'], ai: 'melee', xp: 22,
    info: 'Rapide ; son vol à la tire retire 3 ⚡ au prochain tour de sa cible.' },
  g_lancier: { name: 'Gobelin lancier', emoji: '🔱', hp: 30, ini: 9, pa: 5, pm: 3, spells: ['g_lance'], ai: 'melee', xp: 24,
    info: 'Sa lance touche à 2 cases et transperce la case derrière la cible.' },
  g_torche: { name: 'Gobelin incendiaire', emoji: '🔥', hp: 24, ini: 8, pa: 5, pm: 2, spells: ['g_torche'], ai: 'ranged', xp: 24,
    info: 'Ses torches font brûler (3 dégâts pendant 2 tours).' },
  g_frondeur: { name: 'Gnome frondeur', emoji: '🪨', hp: 18, ini: 11, pa: 5, pm: 3, spells: ['g_fronde'], ai: 'ranged', xp: 20, size: 0.85,
    info: 'Tire de loin et repousse sa cible.' },
  g_diablotin: { name: 'Diablotin', emoji: '😈', hp: 22, ini: 13, pa: 6, pm: 3, spells: ['g_boule', 'g_pacte'], ai: 'support', xp: 26,
    info: 'Soigne ses alliés et lance des boules de soufre qui touchent une zone.' },
  g_capitaine: { name: 'Capitaine des naufrageurs', emoji: '👺', hp: 105, ini: 9, pa: 7, pm: 3, spells: ['g_hache', 'g_lance', 'summon'], summon: ['g_voleur'], ai: 'melee', xp: 120, size: 1.35, boss: true,
    info: "Le chef des naufrageurs de l'île, un requin qui manie la rame comme une hache. Il frappe fort, transperce les lignes et appelle ses voleurs." },
  g_minotaure: { name: 'Le Minotaure', emoji: '🐂', hp: 200, ini: 7, pa: 7, pm: 3, spells: ['g_corne', 'g_charge', 'g_seisme'], ai: 'melee', xp: 220, size: 1.6, boss: true, shell: 0.1,
    info: "Le gardien de la grotte. Il charge à travers la salle, piétine tout autour de lui et repousse d'un coup de corne. Cuir épais : bouclier de 10 % qui se reforme." },
  g_mimique: { name: 'Mimique', emoji: '🎁', hp: 60, ini: 12, pa: 6, pm: 3, spells: ['g_croc', 'g_langue'], ai: 'melee', xp: 90, size: 1.1,
    info: "Un coffre qui a des dents. Sa langue vous attire, ses crocs vous dévorent. On ne la croise qu'en ouvrant le mauvais coffre." }
};

export const LOOT_4: Record<string, Record<string, [number, number]>> = {
  g_bat: { os: [0, 1] }, g_slime: { vase: [1, 2] }, g_slimelet: { vase: [0, 1] }, g_crane: { os: [1, 2] }, g_voleur: { soie: [0, 1], cristal: [0, 1] },
  g_lancier: { os: [1, 1], pierre: [0, 1] }, g_torche: { herbe: [1, 1] }, g_frondeur: { pierre: [1, 2] }, g_diablotin: { cristal: [0, 1], soie: [0, 1] },
  g_capitaine: { cristal: [1, 2], os: [2, 3], eclat: [1, 1] }, g_minotaure: { cristal: [2, 3], dent: [2, 3], os: [2, 3], eclat: [1, 1] }, g_mimique: { cristal: [1, 2], eclat: [0, 1] }
};

export const DUNGEONS_4: Record<string, DungeonDef> = {
  grotte: {
    name: 'Grotte du Minotaure', icon: '🐂', stars: 3, rooms: 10, lvl: 3,
    res: ['pierre', 'cristal', 'os', 'soie', 'vase', 'dent'],
    desc: "Sous l'Île aux Naufrageurs : chauves-souris, slimes, crânes hantés et gobelins pilleurs. Le Capitaine garde la salle 5, le Minotaure le fond de la grotte.",
    rule: "🪨 Une grotte étroite : beaucoup de rochers et de flaques. 🎁 Méfiez-vous des coffres trop accueillants.",
    mobs: ['g_bat', 'g_slime', 'g_crane', 'g_voleur', 'g_lancier', 'g_torche', 'g_frondeur', 'g_diablotin'],
    boss: 'Capitaine des naufrageurs (salle 5) · Le Minotaure (salle 10)',
    theme: { gH: 30, gS: 14, gL: 20, bg: ['#2a2420', '#15110e', '#060504'], fly: '150,200,255', tree: 'cave', water: 200, skirt: 30 }
  }
};

/** Monstres des salles de la grotte : le Capitaine en salle 5, le Minotaure en salle 10. */
export function grotteComp(pick: <T>(a: T[]) => T, w: number, rooms: number, endless: boolean): string[] {
  const early = ['g_bat', 'g_bat', 'g_slime', 'g_voleur', 'g_frondeur'];
  const all = ['g_bat', 'g_slime', 'g_crane', 'g_voleur', 'g_lancier', 'g_torche', 'g_frondeur', 'g_diablotin'];
  if (w === 1) return ['g_bat', 'g_slime'];
  if (w === rooms && !endless) return ['g_minotaure', 'g_bat', 'g_crane'];
  if (w % 5 === 0) return w % 10 === 0 ? ['g_minotaure', 'g_bat', 'g_crane', 'g_diablotin'] : ['g_capitaine', 'g_lancier', 'g_torche'];
  const n = Math.min(7, 2 + Math.floor((w - 1) * 0.6));
  return Array.from({ length: n }, () => pick(w < 4 ? early : all));
}

Object.assign(SPELLS, SPELLS_4);
Object.assign(KINDS, KINDS_4);
Object.assign(LOOT, LOOT_4);
Object.assign(DUNGEONS, DUNGEONS_4);
