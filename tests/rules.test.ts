// Règles sans équivalent direct à comparer : invariants et cas concrets.
import { describe, expect, it } from 'vitest';
import * as C from '../src/core';
import { EVENTS, type EventCtx } from '../src/data';

describe('portes du donjon', () => {
  it('une seule porte, celle du boss, toutes les 5 salles', () => {
    const r = new C.Rng(3);
    for (const n of [5, 10, 15]) expect(C.makeDoors(r, n, false).map(d => d.type)).toEqual(['boss']);
  });
  it('2 ou 3 portes différentes, dont toujours un combat ou une élite', () => {
    const r = new C.Rng(9);
    for (let i = 0; i < 2000; i++) {
      const next = (i % 4) + 1 + 5 * (i % 2);
      const d = C.makeDoors(r, next, false), types = d.map(x => x.type);
      expect(d.length === 2 || d.length === 3).toBe(true);
      expect(types.some(t => t === 'combat' || t === 'elite')).toBe(true);
      expect(d.every(x => x.hint.length > 0)).toBe(true);
    }
  });
  it('même graine, mêmes portes (indispensable en coop en ligne)', () => {
    expect(C.makeDoors(new C.Rng(77), 3, true)).toEqual(C.makeDoors(new C.Rng(77), 3, true));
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
  it('chaque choix de chaque événement s\'applique sans erreur et renvoie un texte', () => {
    for (const ev of EVENTS) ev.c.forEach((ch, i) => {
      ctx0 = ctx(i + 1);
      if (ch.ok && !ch.ok(ctx0)) return;
      expect(ch.f(ctx0).length).toBeGreaterThan(5);
    });
  });
  it("l'autel coûte 15 % de PV max et donne +20 % de dégâts", () => {
    ctx0 = ctx(1); const h = ctx0.party[0], hp = h.maxHp;
    EVENTS.find(e => e.id === 'autel')!.c[0].f(ctx0);
    expect(h.maxHp).toBe(Math.round(hp * 0.85)); expect(h.dmgMul).toBeCloseTo(1.2);
  });
  it('soigner le voyageur révèle les prochaines portes', () => {
    ctx0 = ctx(1);
    EVENTS.find(e => e.id === 'blesse')!.c[0].f(ctx0);
    expect(ctx0.flags.revealNext).toBe(true); expect(ctx0.bag.potion).toBe(0);
  });
});
