import { describe, expect, it } from 'vitest';
import * as C from '../src/core';
import { makeEntity, newFactory } from '../src/core/entity';
import { EVENTS } from '../src/data';
import { waveComp } from '../src/core/room';

const hero = (p: C.Profile) => C.heroFromBuild(newFactory(), C.heroBuild(p));

describe('création du héros : origine, trait, apparence', () => {
  it('sans choix : comme avant', () => {
    const b = C.heroBuild(C.newProfile('A', 'lame'));
    expect(b.trait).toBe('tenace'); expect(b.title).toBe('Âme égarée'); expect(b.origin).toBeUndefined();
  });
  it('soldat : +10 PV ; érudit : +1 ⚡ au premier tour ; braconnier : +1 portée', () => {
    const base = hero(C.newProfile('A', 'tank'));
    expect(hero(C.newProfile('A', 'tank', { origin: 'soldat' })).maxHp).toBe(base.maxHp + 10);
    expect(hero(C.newProfile('A', 'tank', { origin: 'erudit' })).openEn || 0).toBe((base.openEn || 0) + 1);
    expect(hero(C.newProfile('A', 'tank', { origin: 'braconnier' })).range).toBe(base.range + 1);
  });
  it('herboriste : une potion offerte au départ ; marchand : des matériaux', () => {
    const p = C.newProfile('A', 'prie', { origin: 'herboriste' });
    expect(C.packBag(p, {}).potion).toBe(1);
    expect(C.newProfile('A', 'prie', { origin: 'marchand' }).inv.herbe).toBe(4);
  });
  it('trait choisi seulement parmi ceux de la classe ; titre au féminin', () => {
    expect(C.heroBuild(C.newProfile('A', 'arc', { trait: 'tirailleur' })).trait).toBe('tirailleur');
    expect(C.heroBuild(C.newProfile('A', 'arc', { trait: 'rempart' })).trait).toBe('tenace');
    const b = C.heroBuild(C.newProfile('A', 'arc', { origin: 'soldat', skin: 'adv_f', look: { h: 2, s: 0, t: 1, b: 0 } }));
    expect(b.title).toBe('Ancienne soldate'); expect(hero(C.parseProfile(JSON.stringify(C.newProfile('A', 'arc', { skin: 'adv_f', look: { h: 2, s: 0, t: 1, b: 0 } })))).look).toEqual({ h: 2, s: 0, t: 1, b: 0 });
  });
});

describe('Grotte du Minotaure', () => {
  it('ouverte après la Tortue du Marais, Capitaine en salle 5, Minotaure en salle 10', () => {
    const o = { idx: 0, type: 'portal' as const, x: 0, y: 0, dg: 'grotte' };
    expect(C.lockedReason({ marais: 9 }, {}, o)).toMatch(/Tortue/);
    expect(C.lockedReason({ marais: 10 }, {}, o)).toBeNull();
    const r = new C.Rng(3);
    expect(waveComp(r, 'grotte', 5)).toContain('g_capitaine');
    expect(waveComp(r, 'grotte', 10)).toContain('g_minotaure');
  });
  it("la Mimique : un coffre qui mord devient un combat d'élite", () => {
    const p = C.newProfile('A', 'lame'), f = C.newFactory();
    const x = new C.Expedition({ rng: new C.Rng(1), factory: f, dungeon: 'grotte', party: C.teamOf(p, f), inv: {}, armory: p.armory, bag: {} });
    x.start(); x.battle!.result = 'won'; x.afterBattleStep();
    (x as any).event = EVENTS.find(e => e.id === 'mimique');
    (x as any).phase = 'event'; (x as any).roomResult = null; (x as any).rng.next = () => 0.9;
    expect(x.choose(1)).toBe(true);
    expect(x.leaveRoom()).toBe(true);
    expect(x.phase).toBe('battle');
    const m = x.battle!.board.ents.find(e => e.kind === 'g_mimique')!;
    expect(m.elite).toBe(true); expect(m.hp).toBe(Math.round(m.maxHp * 0.6));
  });
  it('le slime se divise, le crâne se relève une fois', () => {
    const p = C.newProfile('A', 'lame'), f = C.newFactory();
    const x = new C.Expedition({ rng: new C.Rng(2), factory: f, dungeon: 'grotte', party: C.teamOf(p, f), inv: {}, armory: p.armory, bag: {} });
    x.start();
    const b = x.battle!, sl = b.board.ents.find(e => e.kind === 'g_slime')!;
    b.kill(sl);
    expect(b.ents.filter(e => e.kind === 'g_slimelet' && e.alive).length).toBe(2);
    const cr = makeEntity(f, 'g_crane', 6, 6, 'mob', 1); b.ents.push(cr); b.order.push(cr);
    b.kill(cr); expect(cr.regrow).toBe(1);
    b.newRound(); expect(cr.alive).toBe(true);
    b.kill(cr); b.newRound(); expect(cr.alive).toBe(false);
  });
});
