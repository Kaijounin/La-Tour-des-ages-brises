// Encyclopédie (passifs, monstres, équipements, événements) et Autel des Échos (changer de passif).
// Tout est rangé dans le profil : ce qui est connu s'affiche, le reste apparaît en noir pour donner envie de le chercher.
import { EVENTS, ITEMS, TRAITS } from '../data';
import type { Profile } from './profile';
import type { Rng } from './rng';

export interface Codex {
  /** Passifs connus (possédés, tirés à l'autel ou révélés par le spectre). */
  traits: Record<string, true>;
  /** Monstres croisés au moins une fois, et nombre de chacun abattu. */
  met: Record<string, true>;
  kills: Record<string, number>;
  /** Objets possédés au moins une fois. */
  items: Record<string, true>;
  /** Événements rencontrés. */
  events: Record<string, true>;
}

/** Bestiaire : monstres rangés par lieu, dans l'ordre où on les croise. */
export const BESTIARY: { id: string; name: string; icon: string; kinds: string[] }[] = [
  { id: 'foret', name: "Forêt d'Ombrebois", icon: '🌲', kinds: ['bouf', 'arch', 'gnome', 'sham', 'spider', 'golem', 'golem2'] },
  { id: 'marais', name: 'Marais Putride', icon: '🐸', kinds: ['toad', 'leech', 'tadpole', 'shark', 'gnoll', 'witch', 'toadking', 'turtle'] },
  { id: 'grotte', name: 'Grotte du Minotaure', icon: '🐂', kinds: ['g_bat', 'g_slime', 'g_slimelet', 'g_crane', 'g_voleur', 'g_lancier', 'g_torche', 'g_frondeur', 'g_diablotin', 'g_capitaine', 'g_minotaure', 'g_mimique'] },
  { id: 'gardien', name: 'Antre du Gardien', icon: '🌀', kinds: ['w_golem', 'w_toad', 'w_turtle'] },
  { id: 'musee', name: "Musée d'Histoire", icon: '🏛️', kinds: ['m_chevalier', 'm_corbeau', 'm_spectre', 'm_faucheur', 'm_oeil', 'm_molosse', 'm_garou', 'm_dragon'] },
  { id: 'ombretech', name: 'Tour Ombretech', icon: '🏢', kinds: ['o_entretien', 'o_agent', 'o_drone', 'o_oeil', 'o_sentinelle', 'o_char', 'o_proto', 'o_meca', 'o_aigle', 'o_pdg'] }
];

/** Prix d'un tirage à l'autel, et nombre de passifs proposés. */
export const ALTAR_COST = 1;
export const ALTAR_CHOICES = 3;

/** Encyclopédie du profil (créée au besoin), complétée de ce que l'on possède déjà : passifs de l'équipe, objets. */
export function codexOf(p: Profile): Codex {
  const c = p.codex ??= { traits: {}, met: {}, kills: {}, items: {}, events: {} };
  for (const b of p.roster) if (b.trait) c.traits[b.trait] = true;
  const noteItem = (it: { id?: string; parts?: string[] }) => { if (it.id) c.items[it.id] = true; for (const x of it.parts ?? []) c.items[x] = true; };
  for (const it of p.armory.chest) noteItem(it);
  for (const b of p.roster) for (const it of b.equip ?? []) noteItem(it);
  return c;
}

/** Fin d'expédition : on range les découvertes dans l'encyclopédie. */
export function noteFound(p: Profile, f: { met: Record<string, true>; kills: Record<string, number>; events: Record<string, true>; traits: Record<string, true> }) {
  const c = codexOf(p);
  Object.assign(c.met, f.met); Object.assign(c.events, f.events); Object.assign(c.traits, f.traits);
  for (const [k, n] of Object.entries(f.kills)) { c.kills[k] = (c.kills[k] || 0) + n; c.met[k] = true; }
}

/** Progression de l'encyclopédie, par rubrique : connus / total. */
export function codexProgress(p: Profile) {
  const c = codexOf(p), kinds = BESTIARY.flatMap(z => z.kinds);
  return {
    traits: [Object.keys(TRAITS).filter(k => c.traits[k]).length, Object.keys(TRAITS).length],
    kinds: [kinds.filter(k => c.met[k]).length, kinds.length],
    items: [ITEMS.filter(i => c.items[i.id]).length, ITEMS.length],
    events: [EVENTS.filter(e => c.events[e.id]).length, EVENTS.length]
  } as Record<'traits' | 'kinds' | 'items' | 'events', [number, number]>;
}

/**
 * Autel des Échos : 1 éclat pour un tirage de 3 passifs au hasard (jamais celui que le héros a déjà).
 * Le tirage est gardé dans le profil : fermer l'écran ne permet pas de retenter sa chance gratuitement.
 */
export function altarRoll(p: Profile, rid: string, rng: Rng): string[] | null {
  const b = p.roster.find(x => x.rid === rid);
  if (!b || (p.inv.eclat || 0) < ALTAR_COST) return null;
  p.inv.eclat -= ALTAR_COST;
  const offer = rng.shuffle(Object.keys(TRAITS).filter(t => t !== b.trait)).slice(0, ALTAR_CHOICES);
  (p.altar ??= {})[rid] = offer;
  const c = codexOf(p);
  for (const t of offer) c.traits[t] = true;
  return offer;
}
/** Garde l'un des passifs proposés. */
export function altarPick(p: Profile, rid: string, trait: string) {
  const b = p.roster.find(x => x.rid === rid), offer = p.altar?.[rid];
  if (!b || !offer?.includes(trait)) return false;
  b.trait = trait; delete p.altar![rid];
  return true;
}
/** Garde son passif actuel : le tirage est perdu. */
export function altarKeep(p: Profile, rid: string) { if (p.altar) delete p.altar[rid]; }
