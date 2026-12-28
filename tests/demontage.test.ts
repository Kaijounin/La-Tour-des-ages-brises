import { describe, expect, it } from 'vitest';
import * as C from '../src/core';
import { ITEMS } from '../src/data';

describe('démonter un objet de la réserve', () => {
  it('rend la moitié des matériaux (fabrication + améliorations), un quart s\'il est abîmé', () => {
    const a = C.newArmory(), inv: Record<string, number> = {}, f = new C.Forge(a, inv);
    const def = ITEMS.find(i => i.id === 'cuirasse')!;
    const it = C.makeInst(a, 'cuirasse', 3); a.chest.push(it);
    const total: Record<string, number> = { ...def.cost };
    for (const r of [2, 3]) for (const [k, v] of Object.entries(C.upCost(def, r))) total[k] = (total[k] || 0) + v;
    const g = f.salvageGain(it);
    for (const [k, v] of Object.entries(total)) expect(g[k] || 0).toBe(Math.floor(v / 2));
    it.broken = true;
    for (const [k, v] of Object.entries(f.salvageGain(it))) expect(v).toBeLessThanOrEqual(Math.max(1, Math.floor(total[k] / 4)));
    it.broken = false;
    expect(f.salvage(it.uid!)).toBe(true);
    expect(a.chest.length).toBe(0);
    expect(inv).toEqual(g);
    expect(f.salvage(it.uid!)).toBe(false);
  });
  it("un objet prêté (restaurateur) ne se démonte pas ; un objet fusionné rend un éclat", () => {
    const a = C.newArmory(), f = new C.Forge(a, {});
    const it = C.makeInst(a, 'cape', 1); it.away = true; a.chest.push(it);
    expect(f.salvage(it.uid!)).toBe(false);
    expect(f.salvageGain({ ...it, fused: true })).toEqual({ eclat: 1 });
  });
});
