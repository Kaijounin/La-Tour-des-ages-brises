// Forge : fabrication, amélioration, équipement et fusion des objets.
// Utilisée par le forgeron du hameau (prix normal) et par le forgeron itinérant des donjons (prix ×1,5).
import { FUSE_COST, FUSION_ON, ITEMS, type ItemInstance } from '../data';
import { equip, fuseInst, makeInst, owned, unequip, upCost, upgradeInst, type Armory } from './items';
import type { Entity } from './types';

export type Cost = Record<string, number>;

export class Forge {
  /** Multiplicateur de prix (1,5 chez le forgeron itinérant). */
  costMul = 1;
  constructor(public armory: Armory, public inv: Record<string, number>) {}

  scaled(c: Cost): Cost { return this.costMul === 1 ? c : Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Math.ceil(v * this.costMul)])); }
  canPay(c: Cost) { return Object.entries(this.scaled(c)).every(([k, v]) => (this.inv[k] || 0) >= v); }
  protected pay(c: Cost) { for (const [k, v] of Object.entries(this.scaled(c))) this.inv[k] -= v; }

  /** Coût pour fabriquer (ou améliorer, si déjà possédé) l'objet `id` pour `h`. */
  craftCost(h: Entity, id: string): Cost | null {
    const it = ITEMS.find(x => x.id === id)!, o = owned(this.armory, h, id);
    if (o) return (o.inst.rank ?? 1) >= 3 ? null : upCost(it, (o.inst.rank ?? 1) + 1);
    return it.cost;
  }
  craft(h: Entity, id: string) {
    const cost = this.craftCost(h, id);
    if (!cost || !this.canPay(cost)) return false;
    this.pay(cost);
    const o = owned(this.armory, h, id);
    if (o) upgradeInst(h, o); else equip(this.armory, h, makeInst(this.armory, id));
    return true;
  }
  equipFromChest(h: Entity, uid: number) {
    const i = this.armory.chest.findIndex(x => x.uid === uid);
    if (i < 0 || this.armory.chest[i].broken || this.armory.chest[i].away) return false;
    equip(this.armory, h, this.armory.chest.splice(i, 1)[0]);
    return true;
  }
  /** Réparer un objet abîmé coûte autant que le fabriquer (objets fusionnés : 3 éclats et 1 cristal). */
  repairCost(it: ItemInstance): Cost { return ITEMS.find(x => x.id === it.id)?.cost ?? { pierre: 3, cristal: 1 }; }
  repair(uid: number) {
    const it = this.armory.chest.find(x => x.uid === uid);
    if (!it?.broken || !this.canPay(this.repairCost(it))) return false;
    this.pay(this.repairCost(it)); it.broken = false; return true;
  }
  /** Démonter un objet de la réserve rend la moitié des matériaux qu'il a coûtés (fabrication et améliorations),
   *  un quart s'il est abîmé, au moins un du matériau principal ; un objet fusionné rend un éclat. */
  salvageGain(it: ItemInstance): Cost {
    const def = ITEMS.find(x => x.id === it.id);
    if (it.fused || !def) return { eclat: 1 };
    const total: Cost = { ...def.cost };
    for (let r = 2; r <= (it.rank ?? 1); r++) for (const [k, v] of Object.entries(upCost(def, r))) total[k] = (total[k] || 0) + v;
    const f = it.broken ? 0.25 : 0.5, out: Cost = {};
    for (const [k, v] of Object.entries(total)) { const n = Math.floor(v * f); if (n > 0) out[k] = n; }
    if (!Object.keys(out).length) { const main = Object.entries(total).sort((a, b) => b[1] - a[1])[0]; if (main) out[main[0]] = 1; }
    return out;
  }
  salvage(uid: number) {
    const i = this.armory.chest.findIndex(x => x.uid === uid);
    if (i < 0 || this.armory.chest[i].away) return false;
    const gain = this.salvageGain(this.armory.chest[i]);
    this.armory.chest.splice(i, 1);
    for (const [k, v] of Object.entries(gain)) this.inv[k] = (this.inv[k] || 0) + v;
    return true;
  }
  /** Retire l'objet porté à cet emplacement et le range dans la réserve (gratuit). */
  unequipToChest(h: Entity, slot: ItemInstance['slot']) {
    const it = unequip(h, slot);
    if (!it) return false;
    this.armory.chest.push(it);
    return true;
  }
  /** Fusionne deux objets du même emplacement (portés ou en réserve). */
  fuse(h: Entity, a: ItemInstance, b: ItemInstance) {
    if (!FUSION_ON || a === b || a.slot !== b.slot || !this.canPay(FUSE_COST)) return false;
    this.pay(FUSE_COST);
    let wasEq = false;
    for (const it of [a, b]) {
      if (h.equip[it.slot] === it) { unequip(h, it.slot); wasEq = true; }
      else { const i = this.armory.chest.indexOf(it); if (i >= 0) this.armory.chest.splice(i, 1); }
    }
    const f = fuseInst(this.armory, a, b);
    if (wasEq || !h.equip[f.slot]) equip(this.armory, h, f); else this.armory.chest.push(f);
    return true;
  }
}
