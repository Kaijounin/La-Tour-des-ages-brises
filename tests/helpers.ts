// Scénarios de combat aléatoires mais reproductibles, pour les tests.
import * as C from '../src/core';
import { SPELL_POOL, STANCES } from '../src/data';
import type { Board, Cell, Entity } from '../src/core';

const HEROES = ['lame', 'tank', 'prie'];
const MOBS = ['bouf', 'arch', 'sham', 'toad', 'leech', 'witch', 'golem', 'hydra', 'w_golem', 'w_toad'];
const TRAITS = [null, null, 'opportun', 'rempart', 'tenace', 'blindage', 'surcadence', 'priere', 'nanobots'];

export interface Scenario { board: Board; factory: C.EntityFactory; party: Entity[]; mobs: Entity[]; pick: C.Rng }

/** Petit champ de bataille : herbe surtout, un peu de boue, de poison et d'obstacles. */
export function scenario(seed: number, n = 12): Scenario {
  const r = new C.Rng(seed), factory = C.newFactory();
  const terr: Cell['t'][] = ['g', 'g', 'g', 'g', 'g', 'g', 'm', 'p', 'r', 't', 'w'];
  const grid = Array.from({ length: n }, () => Array.from({ length: n }, () => ({ t: r.choice(terr) } as Cell)));
  const ents: Entity[] = [], party: Entity[] = [], mobs: Entity[] = [];
  const spot = () => { for (;;) { const x = r.int(0, n - 1), y = r.int(0, n - 1); if (!ents.some(e => e.x === x && e.y === y)) { grid[y][x].t = 'g'; return [x, y]; } } };
  const nh = r.int(1, 3), nm = r.int(2, 5);
  for (let i = 0; i < nh; i++) {
    const [x, y] = spot(), h = C.makeEntity(factory, HEROES[(i + seed) % 3], x, y, 'hero');
    h.owner = 0; h.trait = r.choice(TRAITS); h.lvl = r.int(1, 8);
    for (const sp of SPELL_POOL[h.kind]) if (r.next() < 0.4) h.spells.push(sp);
    h.stance = r.choice(Object.keys(STANCES)); h.controller = 'ai'; h.ai = STANCES[h.stance].ai;
    h.crit = r.range(0, 0.3); h.bleedChance = r.next() < 0.2 ? 0.3 : 0;
    ents.push(h); party.push(h);
  }
  for (let i = 0; i < nm; i++) {
    const [x, y] = spot(), m = C.makeEntity(factory, r.choice(MOBS), x, y, 'mob', r.int(1, 5));
    ents.push(m); mobs.push(m);
  }
  for (const e of ents) { e.en = e.maxEn; e.hp = Math.max(1, Math.round(e.hp * r.range(0.4, 1))); }
  return { board: { cols: n, rows: n, grid, ents }, factory, party, mobs, pick: r };
}

/** Vue comparable d'un combattant (sans les champs purement visuels). */
export const view = (e: Entity) => ({
  id: e.id, kind: e.kind, x: e.x, y: e.y, hp: e.hp, maxHp: e.maxHp, alive: e.alive, en: e.en, shield: e.shield,
  dots: e.dots, hots: e.hots, buff: e.buff, taunt: e.taunt, rooted: e.rooted, mark: e.mark, guardBy: e.guardBy,
  riposte: e.riposte, regrow: e.regrow, lvl: e.lvl, xp: e.xp, pend: e.pend, cd: e.cd, casts: e.casts, spells: e.spells
});
