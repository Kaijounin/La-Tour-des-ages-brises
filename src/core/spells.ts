// Portée, ciblage et zone des sorts.
import { KINDS } from '../data';
import { RULES } from '../data/rules.generated';
import type { SpellDef } from '../data/types';
import { apOf, cell, entAt, los, manh, walkable } from './grid';
import type { Board, Entity } from './types';

export const spellRange = (c: Entity, sp: SpellDef) => sp.maxR + (sp.boost ? c.range + ((c.farsight || 0) > 0 ? 2 : 0) : 0);

/**
 * Le sort `sp` (identifiant `sid`) peut-il être lancé par `c` sur (tx, ty) depuis (fx, fy) ?
 * `bag` : consommables restants, pour les sorts « objet ».
 */
export function canCast(b: Board, c: Entity, sid: string, sp: SpellDef, tx: number, ty: number,
  fx = c.x, fy = c.y, bag: Record<string, number> = {}) {
  if (apOf(c) < sp.cost || (c.cd[sid] || 0) > 0) return false;
  if (RULES.limits && sp.perTurn && (c.casts[sid] || 0) >= sp.perTurn) return false;
  if (sp.item && !(bag[sid] > 0)) return false;
  const tc = cell(b, tx, ty);
  if (!tc) return false;
  const d = manh(tx, ty, fx, fy);
  if (d < sp.minR || d > spellRange(c, sp)) return false;
  const o = entAt(b, tx, ty), occ = o && o !== c ? o : tx === fx && ty === fy ? c : null;
  switch (sp.target) {
    case 'self': if (tx !== fx || ty !== fy) return false; break;
    case 'empty': if (!walkable(b, tx, ty) || (o && o !== c)) return false; break;
    case 'enemy': if (!occ || occ.team === c.team) return false; break;
    case 'ally': if (!occ || occ.team !== c.team) return false; break;
    case 'dead': if (o || !b.ents.some(d => !d.alive && d.team === c.team && d.x === tx && d.y === ty && !KINDS[d.kind]?.construct) || !walkable(b, tx, ty)) return false; break;
    default: if (tc.t === 'r' || tc.t === 't') return false;
  }
  if (sp.line && tx !== fx && ty !== fy) return false;
  if (sp.los && !los(b, fx, fy, tx, ty, c)) return false;
  return true;
}

/** Cases touchées par un sort de zone centré sur (tx, ty). */
/** Cases touchées par un sort visant (tx, ty). « pierce » : la case visée puis celle(s) derrière, dans le sens du lanceur (fx, fy). */
export function areaCells(b: Board, sp: SpellDef, tx: number, ty: number, fx?: number, fy?: number): [number, number][] {
  if (!sp.area) return [[tx, ty]];
  if (sp.area.t === 'pierce') {
    const out: [number, number][] = [[tx, ty]];
    if (fx == null || fy == null || (fx === tx && fy === ty)) return out;
    const dx = Math.sign(tx - fx), dy = Math.sign(ty - fy);
    for (let k = 1; k <= sp.area.r; k++) { const x = tx + dx * k, y = ty + dy * k; if (cell(b, x, y)) out.push([x, y]); }
    return out;
  }
  const out: [number, number][] = [], r = sp.area.r;
  for (let y = ty - r; y <= ty + r; y++) for (let x = tx - r; x <= tx + r; x++)
    if (cell(b, x, y) && manh(x, y, tx, ty) <= r) out.push([x, y]);
  return out;
}
