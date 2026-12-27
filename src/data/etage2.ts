// Étage 2 (Hautefaille) : contenu propre au jeu, absent du prototype d'Ombrebois.
// Ajouté aux tables générées (KINDS, SPELLS, DUNGEONS) au chargement des données.
import { DEFAULT_STANCE, RECRUITS, TRAITS } from './companions.generated';
import { DUNGEONS } from './dungeons.generated';
import { KINDS, LOOT } from './kinds.generated';
import { SPELL_POOL, SPELLS } from './spells.generated';
import type { DungeonDef, KindDef, RecruitDef, SpellDef, TraitDef } from './types';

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
    name: "Musée d'Histoire", icon: '🏛️', stars: 3, rooms: 10, lvl: 3, floor: 2,
    arenas: { first: 'hall', boss: 'rotonde', rest: ['galerie', 'antiques', 'jardin', 'fossiles', 'reserves', 'couloir'] },
    res: ['pierre', 'cristal', 'os', 'plume', 'soie'],
    desc: "Les pièces de collection se sont échappées de leurs vitrines : chevaliers, spectres, corbeaux empaillés, molosses… et, dans la Rotonde, le Dragon.",
    rule: '🏛️ 10 salles : un combat dans le Hall, puis votre chemin sur la carte du musée (une élite garde la salle 5), et le Dragon dans la Rotonde. Chaque combat se joue dans une salle du musée tirée au hasard.',
    mobs: ['m_chevalier', 'm_corbeau', 'm_spectre', 'm_faucheur', 'm_oeil', 'm_molosse', 'm_garou'],
    boss: 'Dragon de la Rotonde (salle 10)',
    theme: { gH: 30, gS: 30, gL: 26, bg: ['#3a2a1c', '#1c130c', '#080504'], fly: '255,220,150', tree: 'dead', water: 200, skirt: 30 }
  }
};

// ------------------------------------------------------------------ Tour Ombretech

/** Sorts des robots de la Tour Ombretech. */
export const SPELLS_3: Record<string, SpellDef> = {
  o_balai: { name: 'Balai électrique', cost: 3, minR: 1, maxR: 1, dmg: [4, 6], perTurn: 2, fx: 'slash', target: 'enemy' },
  o_taser: { name: 'Taser', cost: 3, minR: 1, maxR: 2, dmg: [5, 7], effect: 'push', perTurn: 1, fx: 'bolt', target: 'enemy' },
  o_matraque: { name: 'Matraque', cost: 3, minR: 1, maxR: 1, dmg: [6, 8], perTurn: 2, fx: 'slash', target: 'enemy' },
  o_scan: { name: 'Balayage laser', cost: 3, minR: 2, maxR: 5, los: true, dmg: [3, 5], effect: 'mark', perTurn: 1, fx: 'bolt', target: 'enemy' },
  o_laser: { name: 'Rayon optique', cost: 3, minR: 2, maxR: 6, los: true, dmg: [6, 8], perTurn: 2, fx: 'bolt', target: 'enemy' },
  o_canon: { name: 'Canon de garde', cost: 4, minR: 2, maxR: 7, los: true, dmg: [9, 12], perTurn: 1, fx: 'arrow', target: 'enemy' },
  o_obus: { name: 'Obus', cost: 4, minR: 2, maxR: 5, los: true, line: true, dmg: [7, 9], area: { t: 'pierce', r: 2 }, perTurn: 1, fx: 'arrow', target: 'cell' },
  o_mortier: { name: 'Canon lourd', cost: 4, minR: 2, maxR: 5, cd: 1, dmg: [7, 10], area: { t: 'circle', r: 1 }, perTurn: 1, fx: 'quake', target: 'cell' },
  o_marteau: { name: 'Marteau-piqueur', cost: 4, minR: 1, maxR: 1, dmg: [11, 14], perTurn: 2, fx: 'slash', target: 'enemy' },
  o_onde: { name: 'Onde de choc', cost: 4, minR: 1, maxR: 3, cd: 2, dmg: [6, 8], area: { t: 'circle', r: 1 }, perTurn: 1, fx: 'quake', target: 'cell' },
  o_pique: { name: 'Piqué', cost: 3, minR: 1, maxR: 1, dmg: [7, 9], effect: 'dot', dot: [3, 2], perTurn: 2, fx: 'slash', target: 'enemy' },
  o_surcharge: { name: 'Surcharge', cost: 3, minR: 1, maxR: 5, los: true, cd: 2, dmg: [4, 6], effect: 'sap', perTurn: 1, fx: 'bolt', target: 'enemy' },
  o_eclair: { name: 'Foudre du Conseil', cost: 4, minR: 2, maxR: 6, cd: 1, dmg: [8, 11], area: { t: 'circle', r: 1 }, perTurn: 1, fx: 'bolt', target: 'cell' },
  o_canons: { name: 'Canons jumeaux', cost: 4, minR: 1, maxR: 4, los: true, line: true, dmg: [9, 12], area: { t: 'pierce', r: 2 }, perTurn: 1, fx: 'arrow', target: 'cell' }
};

/** Les robots d'Ombretech : la sécurité de la tour s'est emballée. */
export const KINDS_3: Record<string, KindDef> = {
  o_entretien: { name: "Robot d'entretien", emoji: '🧹', hp: 18, ini: 12, pa: 4, pm: 4, spells: ['o_balai'], ai: 'melee', xp: 16, size: 0.8,
    info: 'Il nettoie tout, y compris les intrus.' },
  o_agent: { name: 'Agent-bot de sécurité', emoji: '🤖', hp: 30, ini: 9, pa: 5, pm: 3, spells: ['o_taser', 'o_matraque'], ai: 'melee', xp: 26,
    info: 'Son taser repousse de 2 cases.' },
  o_drone: { name: 'Drone de surveillance', emoji: '🛸', hp: 16, ini: 14, pa: 4, pm: 4, spells: ['o_scan'], ai: 'ranged', xp: 18, size: 0.85,
    info: 'Il marque sa cible : les coups suivants la touchent plus fort.' },
  o_oeil: { name: 'Œil-caméra', emoji: '📹', hp: 18, ini: 11, pa: 5, pm: 3, spells: ['o_laser'], ai: 'ranged', xp: 22, size: 0.9,
    info: 'Il tire de loin, en ligne de vue.' },
  o_sentinelle: { name: 'Sentinelle', emoji: '🗼', hp: 40, ini: 6, pa: 4, pm: 0, spells: ['o_canon'], ai: 'ranged', xp: 30, anchored: true,
    info: 'Une tourelle : elle ne bouge jamais, mais tire fort et loin. Contournez sa ligne de vue.' },
  o_char: { name: 'Char de livraison', emoji: '🚜', hp: 44, ini: 7, pa: 4, pm: 2, spells: ['o_obus'], ai: 'ranged', xp: 32, shell: 0.15,
    info: 'Blindé (bouclier de 15 % qui se reforme). Ses obus traversent 3 cases en ligne.' },
  o_proto: { name: 'Prototype M-1', emoji: '💣', hp: 36, ini: 6, pa: 4, pm: 2, spells: ['o_mortier'], ai: 'ranged', xp: 30,
    info: 'Lent, mais son canon lourd touche toute une zone.' },
  o_meca: { name: 'Méca de chantier', emoji: '🦾', hp: 60, ini: 8, pa: 6, pm: 3, spells: ['o_marteau', 'o_onde'], ai: 'melee', xp: 48, size: 1.15,
    info: 'Lourd et brutal ; son onde de choc frappe autour de la cible.' },
  o_aigle: { name: "Aigle d'acier", emoji: '🦅', hp: 34, ini: 16, pa: 5, pm: 5, spells: ['o_pique', 'o_surcharge'], ai: 'melee', xp: 40,
    info: 'Il plonge, fait saigner, et sa surcharge retire 3 ⚡ au prochain tour de sa cible.' },
  o_pdg: { name: "Le Conseil d'administration", emoji: '🏢', hp: 190, ini: 8, pa: 8, pm: 2, spells: ['o_eclair', 'o_canons', 'o_surcharge', 'summon'], summon: ['o_drone'], ai: 'ranged', xp: 300, size: 1.6, boss: true,
    info: "Le méca du PDG d'Ombretech, piloté depuis le dernier étage. Sa foudre frappe en zone, ses canons transpercent les lignes, sa surcharge coupe l'énergie, et il appelle des drones." }
};

export const DUNGEONS_3: Record<string, DungeonDef> = {
  ombretech: {
    name: 'Tour Ombretech', icon: '🏢', stars: 3, rooms: 10, lvl: 2, floor: 2,
    arenas: { first: 'accueil', boss: 'pdg', bossKind: 'o_pdg', rest: ['openspace', 'conseil', 'serveurs', 'labo', 'ascenseur', 'studio'] },
    res: ['pierre', 'cristal', 'soie', 'os', 'dent'],
    desc: "La sécurité de la tour s'est emballée : robots d'entretien, agents-bots, drones, tourelles… et, au dernier étage, le méca du PDG.",
    rule: "🏢 10 étages : un combat dans le Hall d'accueil, puis votre chemin d'étage en étage (une élite garde le 5e), et le Bureau du PDG au sommet.",
    mobs: ['o_entretien', 'o_agent', 'o_drone', 'o_oeil', 'o_sentinelle', 'o_char', 'o_proto', 'o_meca', 'o_aigle'],
    boss: "Le Conseil d'administration (étage 10)",
    theme: { gH: 210, gS: 20, gL: 22, bg: ['#1c2433', '#10151f', '#05070b'], fly: '140,220,255', tree: 'dead', water: 200, skirt: 30 }
  }
};

// ------------------------------------------------------------------ compagnons d'Hautefaille

/** Sorts des trois nouvelles classes : Ingénieure, Tireur, Médecin. */
export const HERO_SPELLS_2: Record<string, SpellDef> = {
  cle: { name: 'Clé à molette', icon: '🔧', cost: 3, minR: 1, maxR: 1, dmg: [10, 14], perTurn: 2, fx: 'slash', target: 'enemy', desc: 'Un bon coup de clé à molette au contact.' },
  barricade: { name: 'Barricade', icon: '🧱', cost: 3, minR: 1, maxR: 2, cd: 3, perTurn: 1, effect: 'summon', fx: 'summon', target: 'empty', desc: 'Monte une barricade (30 PV) sur une case libre : elle bloque le passage et la vue, et attire les coups.' },
  rafisto: { name: 'Rafistolage', icon: '🛠️', cost: 3, minR: 0, maxR: 3, cd: 1, perTurn: 1, shield: [12, 16], heal: [5, 8], fx: 'heal', target: 'ally', desc: 'Répare l\'armure d\'un allié : un bouclier et quelques PV.' },
  mine: { name: 'Mine artisanale', icon: '⚙️', cost: 4, minR: 2, maxR: 4, cd: 2, perTurn: 1, dmg: [10, 14], area: { t: 'circle', r: 1 }, fx: 'quake', target: 'cell', desc: 'Fait sauter une case et tout ce qui la touche.' },
  pistol: { name: 'Tir de pistolet', icon: '🔫', cost: 3, minR: 2, maxR: 6, los: true, boost: true, dmg: [9, 12], perTurn: 2, fx: 'arrow', target: 'enemy', desc: 'Un tir précis à distance (ligne de vue requise).' },
  rafale: { name: 'Rafale', icon: '💥', cost: 4, minR: 1, maxR: 4, los: true, line: true, dmg: [7, 10], area: { t: 'pierce', r: 2 }, perTurn: 1, fx: 'arrow', target: 'cell', desc: 'Arrose une ligne : la case visée et les 2 suivantes.' },
  grenade: { name: 'Grenade', icon: '🧨', cost: 4, minR: 2, maxR: 5, cd: 2, perTurn: 1, dmg: [9, 13], area: { t: 'circle', r: 1 }, fx: 'quake', target: 'cell', desc: 'Lancée par-dessus les obstacles : touche la case et ses voisines.' },
  couvert: { name: 'À couvert', icon: '🪨', cost: 2, minR: 0, maxR: 0, cd: 3, perTurn: 1, shield: [10, 14], fx: 'heal', target: 'self', desc: 'Se met à l\'abri : un bouclier jusqu\'à ce qu\'il soit usé.' },
  seringue: { name: 'Seringue', icon: '💉', cost: 2, minR: 0, maxR: 4, cd: 1, perTurn: 1, heal: [7, 10], effect: 'hot', fx: 'heal', target: 'ally', desc: 'Soigne tout de suite, puis l\'allié récupère 7 PV au début de chacun de ses 3 prochains tours.' },
  adrena: { name: 'Adrénaline', icon: '⚡', cost: 2, minR: 1, maxR: 3, cd: 3, perTurn: 1, effect: 'energy', fx: 'heal', target: 'ally', desc: 'Un allié gagne +3 ⚡ tout de suite.' },
  defib: { name: 'Défibrillateur', icon: '❤️‍🩹', cost: 4, minR: 1, maxR: 1, cd: 99, perTurn: 1, effect: 'revive', fx: 'heal', target: 'dead', desc: 'Une fois par combat : relève un allié tombé à côté de vous, avec 30 % de ses PV.' },
  hack: { name: 'Court-circuit', icon: '📡', cost: 3, minR: 1, maxR: 4, los: true, cd: 4, perTurn: 1, effect: 'stun', fx: 'bolt', target: 'enemy', desc: 'Un ennemi saute son prochain tour (sans effet sur les boss).' },
  bistouri: { name: 'Bistouri', icon: '🔪', cost: 3, minR: 1, maxR: 1, dmg: [8, 11], effect: 'dot', dot: [3, 3], perTurn: 2, fx: 'slash', target: 'enemy', desc: 'Une incision nette : la cible saigne 3 PV pendant 3 tours.' }
};
export const HERO_KINDS_2: Record<string, KindDef> = {
  inge: { name: 'Ingénieure', cls: 'Soutien', emoji: '🔧', hp: 82, ini: 8, en: 8, pa: 5, pm: 3, spells: ['cle', 'barricade', 'rafisto', 'mine'], desc: 'Bricole des barricades, répare les armures et piège le terrain.' },
  tireur: { name: 'Tireur', cls: 'Dégâts', emoji: '🔫', hp: 76, ini: 10, en: 8, pa: 5, pm: 3, spells: ['pistol', 'rafale', 'grenade', 'couvert'], desc: 'Tire de loin, arrose les lignes et lance des grenades. Se met à couvert.' },
  medecin: { name: 'Médecin', cls: 'Soin', emoji: '💉', hp: 72, ini: 9, en: 8, pa: 5, pm: 3, spells: ['seringue', 'adrena', 'defib', 'bistouri'], desc: 'Soigne dans la durée, redonne de l\'énergie et relève les tombés.' },
  barricade: { name: 'Barricade', emoji: '🧱', hp: 30, pa: 0, pm: 0, spells: [], anchored: true, construct: true, info: 'Bloque le passage et la vue. Ne joue pas.' }
};
export const TRAITS_2: Record<string, TraitDef> = {
  debrouillarde: { n: 'Débrouillarde', d: '+2 ⚡ à son premier tour de chaque combat.' },
  sangfroid: { n: 'Sang-froid', d: '+25 % de dégâts s\'il ne s\'est pas déplacé ce tour-ci.' },
  triage: { n: 'Triage', d: 'Ses soins rendent 30 % de plus aux alliés sous 50 % de PV.' }
};
/** Recrues d'Hautefaille (elles remplacent les recrues futuristes prévues pour Néo-Ombre). */
export const RECRUITS_2: RecruitDef[] = [
  { rid: 'r_mara', kind: 'inge', name: 'Mara', title: 'Cheffe de chantier', trait: 'debrouillarde', emoji: '🔧', cost: { w_bois: 6, w_herbe: 4 } },
  { rid: 'r_kowal', kind: 'tireur', name: 'Sergent Kowal', title: 'Agent de sécurité', trait: 'sangfroid', emoji: '🔫', cost: { w_champi: 5, w_eau: 4 } },
  { rid: 'r_ines', kind: 'medecin', name: 'Docteure Inès', title: 'Urgentiste', trait: 'triage', emoji: '💉', cost: { w_fleur: 6, w_eau: 4 } }
];

Object.assign(SPELLS, SPELLS_2, SPELLS_3, HERO_SPELLS_2);
Object.assign(KINDS, HERO_KINDS_2);
Object.assign(TRAITS, TRAITS_2);
Object.assign(SPELL_POOL, { inge: ['hack', 'guard', 'push'], tireur: ['mark', 'hawk', 'riposte'], medecin: ['regen', 'hymn', 'recall'] });
Object.assign(DEFAULT_STANCE, { inge: 'protecteur', tireur: 'prudent', medecin: 'soutien' });
RECRUITS[2] = RECRUITS_2;

Object.assign(KINDS, KINDS_2, KINDS_3);
/** Butin des monstres de l'étage 2 (en plus des éclats runiques et des gemmes que tout monstre peut lâcher). */
export const LOOT_2: Record<string, Record<string, [number, number]>> = {
  m_chevalier: { os: [1, 1] }, m_corbeau: { plume: [1, 2] }, m_spectre: { soie: [1, 1] }, m_faucheur: { os: [1, 2] }, m_oeil: { soie: [0, 1] },
  m_molosse: { os: [1, 1] }, m_garou: { os: [1, 2], plume: [0, 1] }, m_dragon: { cristal: [1, 2], os: [2, 3] },
  o_entretien: { soie: [0, 1] }, o_agent: { soie: [1, 1] }, o_drone: { soie: [0, 1] }, o_oeil: { pierre: [1, 1] }, o_sentinelle: { pierre: [1, 2] },
  o_char: { dent: [1, 1] }, o_proto: { dent: [1, 1] }, o_meca: { dent: [1, 2] }, o_aigle: { dent: [1, 1], soie: [0, 1] }, o_pdg: { cristal: [1, 2], dent: [2, 3] }
};
Object.assign(LOOT, LOOT_2);
Object.assign(DUNGEONS, DUNGEONS_2, DUNGEONS_3);
