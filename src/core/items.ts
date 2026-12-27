// Équipement : rangs ★, fusion, bonus appliqués au porteur.
import { FUSE_RATE, RANK_MUL } from '../data/constants';
import { INT_MODS, ITEMS } from '../data/items.generated';
import type { ItemDef, ItemInstance, Mods, SlotId } from '../data/types';
import type { Entity } from './types';

const itemDef = (id: string): ItemDef => {
  const b = ITEMS.find(x => x.id === id);
  if (!b) throw new Error(`Objet inconnu : ${id}`);
  return b;
};
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const roundMod = (k: string, v: number) =>
  k === 'mudproof' ? (v > 0 ? 1 : 0) : INT_MODS.includes(k) ? Math.round(v) : Math.round(v * 1000) / 1000;

/** Bonus d'un objet au rang donné ; le rang ★★★ ajoute son bonus spécial. */
export function modsFor(base: ItemDef, rank: number): Mods {
  const out: Mods = {}, mul = RANK_MUL[rank - 1];
  for (const [k, v] of Object.entries(base.mods))
    out[k] = k === 'mudproof' ? 1 : INT_MODS.includes(k) && k !== 'hp' ? Math.floor(v * mul) : roundMod(k, v * mul);
  if (rank === 3 && base.sp) for (const [k, v] of Object.entries(base.sp)) out[k] = roundMod(k, (out[k] || 0) + v);
  return out;
}

/** Armurerie : compteur d'identifiants + objets non portés. */
export interface Armory { nextUid: number; chest: ItemInstance[] }
export const newArmory = (): Armory => ({ nextUid: 0, chest: [] });

export function makeInst(a: Armory, id: string, rank = 1): ItemInstance {
  const b = itemDef(id);
  return { uid: ++a.nextUid, id, rank, slot: b.slot, i: b.i, mods: modsFor(b, rank) };
}
export const instName = (it: ItemInstance) => (it.fused ? it.n! : `${itemDef(it.id!).n} ${'★'.repeat(it.rank!)}`);

/** Fusionne deux objets du même emplacement : chacun garde 75 % de ses bonus. */
export function fuseInst(a: Armory, x: ItemInstance, y: ItemInstance): ItemInstance {
  const m: Mods = {};
  for (const src of [x.mods, y.mods]) for (const [k, v] of Object.entries(src)) m[k] = (m[k] || 0) + v * FUSE_RATE;
  for (const k in m) m[k] = roundMod(k, m[k]);
  return { uid: ++a.nextUid, fused: true, slot: x.slot, i: x.i + y.i, n: `${instName(x)} ✦ ${instName(y)}`, parts: [x.id!, y.id!], mods: m };
}

/** Ajoute (sg = 1) ou retire (sg = -1) les bonus d'un objet. */
export function applyMods(h: Entity, m: Mods, sg: 1 | -1) {
  for (const [k, v] of Object.entries(m)) {
    if (k === 'hp') { h.maxHp += sg * v; h.hp = clamp(h.hp + sg * v, 1, h.maxHp); }
    else if (k === 'dmg') h.dmgMul += sg * v;
    else if (k === 'heal') h.healMul = (h.healMul || 1) + sg * v;
    else if (k === 'en') h.maxEn += sg * v;
    else if (k === 'res') h.maxRes += sg * v;
    else (h as Record<string, unknown>)[k] = (((h as Record<string, unknown>)[k] as number) || 0) + sg * v;
  }
}

/** Équipe un objet ; l'ancien retourne dans l'armurerie. */
export function equip(a: Armory, h: Entity, inst: ItemInstance) {
  const old = h.equip[inst.slot];
  if (old) { applyMods(h, old.mods, -1); a.chest.push(old); }
  h.equip[inst.slot] = inst;
  applyMods(h, inst.mods, 1);
}
export function unequip(h: Entity, slot: SlotId) {
  const it = h.equip[slot];
  if (it) { applyMods(h, it.mods, -1); h.equip[slot] = null; }
  return it;
}

/** Exemplaire non fusionné d'un objet, porté ou dans l'armurerie. */
export function owned(a: Armory, h: Entity, id: string): { inst: ItemInstance; where: 'eq' | 'chest' } | null {
  const b = itemDef(id), e = h.equip[b.slot];
  if (e && !e.fused && e.id === id) return { inst: e, where: 'eq' };
  const c = a.chest.find(x => !x.fused && !x.broken && !x.away && x.id === id);
  return c ? { inst: c, where: 'chest' } : null;
}

/** Coût d'amélioration : le passage à ★★★ demande 1 cristal de plus. */
export const upCost = (b: ItemDef, next: number) => (next === 3 ? { ...b.cost, cristal: (b.cost.cristal || 0) + 1 } : b.cost);

export function upgradeInst(h: Entity, o: { inst: ItemInstance; where: 'eq' | 'chest' }) {
  const b = itemDef(o.inst.id!);
  if (o.where === 'eq') applyMods(h, o.inst.mods, -1);
  o.inst.rank! += 1;
  o.inst.mods = modsFor(b, o.inst.rank!);
  if (o.where === 'eq') applyMods(h, o.inst.mods, 1);
}
