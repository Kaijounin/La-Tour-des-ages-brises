// Création des combattants à partir des données.
import { KINDS } from '../data/kinds.generated';
import { RULES } from '../data/rules.generated';
import type { Team } from '../data/types';
import type { Entity } from './types';

export interface EntityFactory { nextId: number }
export const newFactory = (): EntityFactory => ({ nextId: 0 });

/** Crée un combattant. Les monstres gagnent +16 % de PV et +8 % de dégâts par salle (`wave`). */
export function makeEntity(f: EntityFactory, kind: string, x: number, y: number, team: Team, wave = 1): Entity {
  const K = KINDS[kind];
  if (!K) throw new Error(`Type de combattant inconnu : ${kind}`);
  const mul = team === 'mob' ? 1 + 0.16 * (wave - 1) : 1;
  return {
    id: ++f.nextId, kind, name: K.name, emoji: K.emoji, team,
    controller: team === 'hero' ? 'human' : 'ai', ai: K.ai,
    x, y, hp: Math.round(K.hp * mul), maxHp: Math.round(K.hp * mul),
    maxPa: K.pa, maxPm: K.pm, pa: K.pa, pm: K.pm, pool: true, maxEn: K.en || K.pa + K.pm,
    anchored: !!K.anchored, regrow: 0, shield: 0, shieldBy: 0, taunt: 0, dots: [], hots: [],
    rooted: 0, mark: 0, guardBy: 0, guardSrc: 0, riposte: 0, lvl: 1, xp: 0, pend: 0, buff: 0, buffBy: 0,
    lvEn: 0, healMul: 1, equip: { arme: null, armure: null, amulette: null, anneau: null }, en: 0,
    maxRes: team === 'hero' ? RULES.heroRes : 0, casts: {},
    spells: K.spells.slice(), cd: {}, dmgMul: team === 'mob' ? 1 + 0.08 * (wave - 1) : 1,
    crit: 0.06, range: 0, regen: 0, steal: 0, owner: 0, alive: true, size: K.size || 1, boss: !!K.boss
  };
}

/** Dépense de l'énergie (réserve unique) ou des PA/PM (mode classique). */
export function spend(e: Entity, n: number, kind: 'pa' | 'pm') {
  if (e.pool) e.en = Math.max(0, e.en - n);
  else e[kind] -= n;
}

export const heroes = (ents: Entity[]) => ents.filter(e => e.alive && e.team === 'hero');
export const mobs = (ents: Entity[]) => ents.filter(e => e.alive && e.team === 'mob');
