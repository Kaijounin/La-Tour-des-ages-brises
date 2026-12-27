import { describe, expect, it } from 'vitest';
import * as C from '../src/core';
import { newFactory } from '../src/core/entity';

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
