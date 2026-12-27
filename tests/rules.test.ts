// Règles sans équivalent direct à comparer : invariants et cas concrets.
import { describe, expect, it } from 'vitest';
import * as C from '../src/core';
import { EVENTS, type EventCtx } from '../src/data';

describe('carte du donjon', () => {
  const maps = (oneBoss = false) => Array.from({ length: 300 }, (_, k) => C.makeRows(new C.Rng(k + 1), 1, 10, 10, oneBoss));
  it('combat en salle 1, boss en salles 5 et 10 (une élite en salle 5 pour les donjons à un seul boss)', () => {
    for (const m of maps()) { expect(m).toHaveLength(10); expect(m[0].map(n => n.type)).toEqual(['combat']); expect(m[4].map(n => n.type)).toEqual(['boss']); expect(m[9].map(n => n.type)).toEqual(['boss']); }
    for (const m of maps(true)) { expect(m[4].map(n => n.type)).toEqual(['elite']); expect(m[9].map(n => n.type)).toEqual(['boss']); }
  });
  it('2 à 4 salles par rangée, un combat dans chacune, ni forgeron ni feu de camp avant la salle 3', () => {
    for (const m of maps()) m.forEach((row, r) => {
      if (row.length === 1) return;
      expect(row.length).toBeGreaterThanOrEqual(2); expect(row.length).toBeLessThanOrEqual(4);
      expect(row.some(n => n.type === 'combat')).toBe(true);
      expect(row.some(n => n.type === 'smith')).toBe(false);
      if (r < 2) expect(row.some(n => n.type === 'fire')).toBe(false);
    });
  });
  it('chaque salle mène plus loin, chaque salle est atteignable, jamais deux élites de suite, un feu de camp avant chaque boss', () => {
    for (const m of maps()) for (let r = 0; r < 9; r++) {
      for (const n of m[r]) { expect(n.next.length).toBeGreaterThan(0); for (const k of n.next) { expect(m[r + 1][k]).toBeDefined(); if (n.type === 'elite') expect(m[r + 1][k].type).not.toBe('elite'); } }
      for (let k = 0; k < m[r + 1].length; k++) expect(m[r].some(n => n.next.includes(k))).toBe(true);
      if (r === 3 || r === 8) expect(m[r].some(n => n.type === 'fire')).toBe(true);
    }
  });
  it('même graine, même carte (indispensable en coop en ligne)', () => {
    expect(C.makeRows(new C.Rng(77), 1, 10, 10)).toEqual(C.makeRows(new C.Rng(77), 1, 10, 10));
  });
});

describe('progression', () => {
  const hero = () => C.makeEntity(C.newFactory(), 'lame', 0, 0, 'hero');
  it("l'XP fait monter de niveau et laisse des choix en attente", () => {
    const h = hero();
    C.grantXp([h], 40 + 65);
    expect(h.lvl).toBe(3); expect(h.pend).toBe(2);
  });
  it('un sort au niveau 3, une statistique sinon', () => {
    const h = hero(); C.grantXp([h], 105);
    const a = C.levelOptions(h); expect(a.lvl).toBe(2); expect('spell' in a.list[0]).toBe(false);
    C.applyPick(h, a.list[0]);
    const b = C.levelOptions(h); expect(b.lvl).toBe(3); expect('spell' in b.list[0]).toBe(true);
    C.applyPick(h, b.list[0]);
    expect(h.pend).toBe(0); expect(h.picks).toHaveLength(2);
  });
  it('rejouer les choix reconstruit le même héros', () => {
    const h = hero(); C.grantXp([h], 300);
    while (h.pend) { const { list } = C.levelOptions(h); C.applyPick(h, list[C.autoPickIdx(h, list)]); }
    const g = hero(); C.replayPicks(g, h.picks!);
    expect({ ...g, id: 0, lvl: 0, xp: 0, pend: 0 }).toEqual({ ...h, id: 0, lvl: 0, xp: 0, pend: 0 });
  });
});

describe('événements', () => {
  const ctx = (seed: number): EventCtx => {
    const f = C.newFactory(), party = [C.makeEntity(f, 'lame', 0, 0, 'hero'), C.makeEntity(f, 'tank', 1, 0, 'hero')];
    const res: Record<string, number> = {};
    return {
      rng: new C.Rng(seed), party, hero: party[0], bag: { potion: 1, bomb: 1 }, flags: { revealNext: false, pendFaille: false },
      gainRes: (k, n) => { res[k] = (res[k] || 0) + n; }, randRes: () => 'cristal', addRandomItem: r => `objet ${'★'.repeat(r)}`,
      takeCons: n => { for (let i = 0; i < n; i++) { const k = Object.keys(ctx0.bag).find(x => ctx0.bag[x] > 0); if (k) ctx0.bag[k]--; } },
      bagTotal: () => Object.values(ctx0.bag).reduce((a, b) => a + b, 0),
      revealTrait: () => 'Pyromane'
    };
  };
  let ctx0: EventCtx;
  /** Une vraie expédition arrêtée sur l'évènement `id`, avec de l'équipement porté et en réserve. */
  const atEvent = (id: string) => {
    const ev = EVENTS.find(e => e.id === id)!, f = C.newFactory(), rng = new C.Rng(5);
    const party = [C.makeEntity(f, 'lame', 0, 0, 'hero'), C.makeEntity(f, 'tank', 1, 0, 'hero')]; party[1].trait = 'tenace';
    const x = new C.Expedition({ rng, factory: f, dungeon: ev.dg?.[0] ?? 'foret', party, bag: { potion: 3, bomb: 1 }, inv: { cristal: 5, pierre: 20, laine: 20, herbe: 20, plume: 20, ecaille: 20, vase: 20, os: 20, dent: 20, soie: 20, bois: 20 } });
    for (const id2 of ['epee', 'cotte', 'ambre', 'a_pierre']) expect(x.craft(party[0], id2), id2).toBe(true);
    x.craft(party[1], 'ambre'); x.armory.chest.push(C.makeInst(x.armory, 'cotte', 1));
    x.event = ev; x.phase = 'event'; x.roomResult = null;
    return x;
  };
  it("chaque choix de chaque évènement s'applique sans erreur et renvoie un texte (en désignant héros ou objet si demandé)", () => {
    for (const ev of EVENTS) ev.c.forEach((ch, i) => {
      const x = atEvent(ev.id);
      if (!x.canChoose(i)) return;
      if (ch.pick) expect(x.pickOptions(i).length, `${ev.id} ${i}`).toBeGreaterThan(0);
      expect(x.choose(i, 0), `${ev.id} ${i}`).toBe(true);
      expect(x.roomResult!.length).toBeGreaterThan(5);
    });
  });
  it("un objet perdu dans un évènement n'est pas détruit : il revient abîmé dans la réserve, et se répare à l'Armurerie", () => {
    const x = atEvent('puits'), h = x.party[0], arme = h.equip.arme!;
    const k = x.pickOptions(1).findIndex(o => o.h === h && o.slot === 'arme');
    x.choose(1, k);
    expect(h.equip.arme).toBeNull(); expect(arme.broken).toBe(true); expect(x.armory.chest).toContain(arme);
    expect(x.equipFromChest(h, arme.uid)).toBe(false);
    const forge = new C.Forge(x.armory, x.inv); expect(forge.repair(arme.uid)).toBe(true); expect(arme.broken).toBe(false);
    expect(forge.equipFromChest(h, arme.uid)).toBe(true);
  });
  it("le restaurateur rend l'objet amélioré d'un rang en cas de victoire", () => {
    const x = atEvent('restaurateur'), h = x.party[0], it = h.equip.armure!;
    x.choose(0, x.pickOptions(0).findIndex(o => o.h === h && o.slot === 'armure'));
    expect(it.away).toBe(true); expect(h.equip.armure).toBeNull();
    (x as unknown as { returnHeld(w: boolean): void }).returnHeld(true);
    expect(it.away).toBeUndefined(); expect(it.rank).toBe(2);
  });
  it("l'autel coûte 15 % de PV max et donne +20 % de dégâts", () => {
    ctx0 = ctx(1); const h = ctx0.party[0], hp = h.maxHp;
    EVENTS.find(e => e.id === 'autel')!.c[0].f(ctx0);
    expect(h.maxHp).toBe(Math.round(hp * 0.85)); expect(h.dmgMul).toBeCloseTo(1.2);
  });
  it('soigner le voyageur coûte une potion', () => {
    ctx0 = ctx(1);
    EVENTS.find(e => e.id === 'blesse')!.c[0].f(ctx0);
    expect(ctx0.bag.potion).toBe(0);
  });
});
