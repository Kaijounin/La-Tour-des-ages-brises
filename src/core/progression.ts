// Expérience, niveaux et choix de progression.
import { SPELL_EVERY, xpNeed } from '../data/constants';
import { KINDS } from '../data/kinds.generated';
import { STANCE_STAT_PREF, STAT_CHOICES, type StatChoice } from '../data/progression';
import { SPELL_POOL } from '../data/spells.generated';
import type { Entity } from './types';

/** XP rapportée par un monstre : +10 % par salle. */
export const xpFor = (kind: string, wave: number) => Math.round((KINDS[kind].xp || 20) * (1 + 0.1 * (wave - 1)));

/** Donne l'XP aux héros vivants ; renvoie les héros qui ont pris au moins un niveau. */
export function grantXp(party: Entity[], amount: number): Entity[] {
  const up: Entity[] = [];
  for (const h of party) {
    if (!h.alive) continue;
    h.xp += amount;
    while (h.xp >= xpNeed(h.lvl)) { h.xp -= xpNeed(h.lvl); h.lvl++; h.pend++; if (!up.includes(h)) up.push(h); }
  }
  return up;
}

export type LevelOption = { spell: string } | StatChoice;

/** Options du prochain niveau en attente : un sort tous les 3 niveaux, sinon une statistique. */
export function levelOptions(h: Entity): { lvl: number; list: LevelOption[] } {
  const lvl = h.lvl - h.pend + 1;
  if (lvl % SPELL_EVERY === 0) {
    const spells = (SPELL_POOL[h.kind] || []).filter(x => !h.spells.includes(x)).map(x => ({ spell: x }));
    if (spells.length) return { lvl, list: spells };
  }
  return { lvl, list: STAT_CHOICES.filter(c => c.ok(h)) };
}

/** Applique un choix et l'enregistre dans `picks` (pour reconstruire le héros plus tard). */
export function applyPick(h: Entity, o: LevelOption) {
  if ('spell' in o) h.spells.push(o.spell);
  else o.apply(h);
  (h.picks = h.picks || []).push('spell' in o ? o.spell : o.id);
  h.pend--;
}

/** Choix automatique de l'IA selon sa posture. */
export function autoPickIdx(h: Entity, list: LevelOption[]) {
  if (list[0] && 'spell' in list[0]) return 0;
  for (const id of STANCE_STAT_PREF[h.stance || 'agressif']) {
    const i = list.findIndex(o => !('spell' in o) && o.id === id);
    if (i >= 0) return i;
  }
  return 0;
}

/** Reconstruit un héros à partir de sa liste de choix (sauvegarde persistante). */
export function replayPicks(h: Entity, picks: string[]) {
  for (const p of picks) {
    const st = STAT_CHOICES.find(c => c.id === p);
    if (st) st.apply(h);
    else if (!h.spells.includes(p)) h.spells.push(p);
  }
  h.picks = picks.slice();
}
