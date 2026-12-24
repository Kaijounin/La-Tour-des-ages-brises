// Étage 2 (Hautefaille) : contenu propre au jeu, absent du prototype d'Ombrebois.
// Ajouté aux tables générées (KINDS, SPELLS, DUNGEONS) au chargement des données.
import { DUNGEONS } from './dungeons.generated';
import { KINDS } from './kinds.generated';
import { SPELLS } from './spells.generated';
import type { DungeonDef, KindDef, SpellDef } from './types';

/** Sorts des Échappés (monstres du Musée). */
export const SPELLS_2: Record<string, SpellDef> = {
  m_estoc: { name: 'Estoc', cost: 3, minR: 1, maxR: 1, dmg: [6, 9], perTurn: 2, fx: 'slash', target: 'enemy' },
  m_bec: { name: 'Coup de bec', cost: 2, minR: 1, maxR: 1, dmg: [3, 5], perTurn: 2, fx: 'slash', target: 'enemy' },
  m_frisson: { name: 'Frisson glacé', cost: 3, minR: 2, maxR: 5, los: true, dmg: [3, 5], effect: 'dot', dot: [3, 2], perTurn: 2, fx: 'venom', target: 'enemy' },
  m_faux: { name: 'Faux du gardien', cost: 3, minR: 1, maxR: 2, dmg: [6, 8], drain: 0.5, perTurn: 2, fx: 'slash', target: 'enemy' },
  m_rayon: { name: 'Regard ardent', cost: 3, minR: 2, maxR: 5, los: true, dmg: [5, 7], perTurn: 2, fx: 'bolt', target: 'enemy' },
  m_croc: { name: 'Crocs', cost: 3, minR: 1, maxR: 1, dmg: [5, 8], perTurn: 2, fx: 'slash', target: 'enemy' },
  m_griffe: { name: 'Griffes', cost: 3, minR: 1, maxR: 1, dmg: [8, 11], perTurn: 2, fx: 'slash', target: 'enemy' },
  m_souffle: { name: 'Souffle de braise', cost: 4, minR: 1, maxR: 4, los: true, dmg: [7, 10], area: { t: 'circle', r: 1 }, effect: 'dot', dot: [3, 2], cd: 1, perTurn: 1, fx: 'fire', target: 'enemy' },
  m_queue: { name: 'Coup de queue', cost: 4, minR: 1, maxR: 1, dmg: [11, 14], perTurn: 2, fx: 'slash', target: 'enemy' }
};

/** Les Échappés : pièces de collection rendues à la vie par la Faille. */
export const KINDS_2: Record<string, KindDef> = {
  m_chevalier: { name: 'Chevalier de la vitrine', emoji: '⚔️', hp: 30, ini: 7, pa: 5, pm: 2, spells: ['m_estoc'], ai: 'melee', xp: 26, shell: 0.15,
    info: "Une armure d'exposition qui a retrouvé son chevalier. Son plastron (bouclier de 15 % de ses PV) se reforme 2 tours après avoir été brisé." },
  m_corbeau: { name: 'Corbeau empaillé', emoji: '🐦‍⬛', hp: 14, ini: 15, pa: 4, pm: 4, spells: ['m_bec'], ai: 'melee', xp: 14, size: 0.85,
    info: 'Rapide et fragile : il joue parmi les premiers.' },
  m_spectre: { name: 'Spectre de la Galerie', emoji: '👻', hp: 20, ini: 11, pa: 5, pm: 3, spells: ['m_frisson'], ai: 'ranged', xp: 24,
    info: 'Son frisson glacé continue de blesser 2 tours.' },
  m_faucheur: { name: 'Faucheur des Antiquités', emoji: '💀', hp: 28, ini: 9, pa: 5, pm: 2, spells: ['m_faux'], ai: 'melee', xp: 28,
    info: 'Frappe jusqu\'à 2 cases et reprend la moitié des dégâts en PV.' },
  m_oeil: { name: 'Œil du Cabinet', emoji: '👁️', hp: 16, ini: 12, pa: 5, pm: 3, spells: ['m_rayon'], ai: 'ranged', xp: 22, size: 0.9,
    info: 'Un spécimen en bocal qui flotte et brûle du regard, de loin.' },
  m_molosse: { name: 'Molosse des Réserves', emoji: '🐕', hp: 24, ini: 13, pa: 4, pm: 4, spells: ['m_croc'], ai: 'melee', xp: 22,
    info: 'Chien de garde des sous-sols : il court vite.' },
  m_garou: { name: 'Loup-garou naturalisé', emoji: '🐺', hp: 42, ini: 10, pa: 6, pm: 3, spells: ['m_griffe'], ai: 'melee', xp: 40, size: 1.1,
    info: 'La pièce maîtresse de la taxidermie. Robuste et brutal.' },
  m_dragon: { name: 'Dragon de la Rotonde', emoji: '🐉', hp: 155, ini: 8, pa: 8, pm: 3, spells: ['m_souffle', 'm_queue', 'summon'], summon: ['m_corbeau', 'm_corbeau'], ai: 'melee', xp: 260, size: 1.5, boss: true,
    info: 'Le squelette du grand hall a repris chair. Son souffle de braise brûle tout autour de la cible pendant 2 tours, et il appelle les corbeaux du musée à la rescousse.' }
};

/** Musée d'Histoire : 5 salles (un combat, trois salles à choisir, le Dragon). */
export const DUNGEONS_2: Record<string, DungeonDef> = {
  musee: {
    name: "Musée d'Histoire", icon: '🏛️', stars: 3, rooms: 5, short: true, lvl: 8, floor: 2,
    arenas: { first: 'hall', boss: 'rotonde', rest: ['galerie', 'antiques', 'jardin', 'fossiles', 'reserves', 'couloir'] },
    res: ['pierre', 'cristal', 'os', 'plume', 'soie'],
    desc: "Les pièces de collection se sont échappées de leurs vitrines : chevaliers, spectres, corbeaux empaillés, molosses… et, dans la Rotonde, le Dragon.",
    rule: '🏛️ 5 salles : un combat dans le Hall, trois salles au choix (au moins un évènement à chaque fois), puis le Dragon. Chaque combat se joue dans une salle du musée tirée au hasard.',
    mobs: ['m_chevalier', 'm_corbeau', 'm_spectre', 'm_faucheur', 'm_oeil', 'm_molosse', 'm_garou'],
    boss: 'Dragon de la Rotonde (salle 5)',
    theme: { gH: 30, gS: 30, gL: 26, bg: ['#3a2a1c', '#1c130c', '#080504'], fly: '255,220,150', tree: 'dead', water: 200, skirt: 30 }
  }
};

Object.assign(SPELLS, SPELLS_2);
Object.assign(KINDS, KINDS_2);
Object.assign(DUNGEONS, DUNGEONS_2);
