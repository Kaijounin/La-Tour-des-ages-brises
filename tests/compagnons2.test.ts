import { describe, expect, it } from 'vitest';
import * as C from '../src/core';
import { KINDS, RECRUITS, SPELLS, SPELL_POOL, TRAITS } from '../src/data';
import type { Cell, Entity } from '../src/core/types';

function arena(kinds: [string, number, number, 'hero' | 'mob'][]) {
  const factory = C.newFactory();
  const grid = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => ({ t: 'g' } as Cell)));
  const ents: Entity[] = kinds.map(([k, x, y, t]) => { const e = C.makeEntity(factory, k, x, y, t); e.owner = 0; e.en = e.maxEn; return e; });
  const board = { cols: 8, rows: 8, grid, ents };
  const party = ents.filter(e => e.team === 'hero');
  const b = new C.Battle({ board, rng: new C.Rng(3), factory, party, wave: 2, order: [...ents] });
  return { b, ents, board };
}

describe("compagnons d'Hautefaille", () => {
  it('trois recrues avec classe, sorts, trait et sorts à apprendre', () => {
    expect(RECRUITS[2].map(r => r.name)).toEqual(['Mara', 'Sergent Kowal', 'Docteure Inès']);
    for (const r of RECRUITS[2]) {
      const k = KINDS[r.kind]; expect(k).toBeTruthy(); expect(TRAITS[r.trait]).toBeTruthy();
      for (const s of [...k.spells, ...SPELL_POOL[r.kind]]) expect(SPELLS[s], s).toBeTruthy();
    }
  });
  it('la barricade est une construction alliée qui bloque la vue et ne sauve pas la partie', () => {
    const { b, ents, board } = arena([['inge', 1, 1, 'hero'], ['tadpole', 6, 1, 'mob']]);
    b.castSpell(ents[0], 'barricade', 3, 1);
    const bar = board.ents.find(e => e.kind === 'barricade')!;
    expect(bar.team).toBe('hero');
    expect(C.los(board, 1, 1, 6, 1)).toBe(false);
    ents[0].alive = false;
    expect(b.heroes().length).toBe(0);
  });
  it('le défibrillateur relève un allié tombé à 30 %, une fois', () => {
    const { b, ents } = arena([['medecin', 1, 1, 'hero'], ['tireur', 2, 1, 'hero'], ['tadpole', 6, 6, 'mob']]);
    ents[1].alive = false; ents[1].hp = 0;
    expect(C.canCast(b.board, ents[0], 'defib', SPELLS.defib, 2, 1)).toBe(true);
    b.castSpell(ents[0], 'defib', 2, 1);
    expect(ents[1].alive).toBe(true);
    expect(ents[1].hp).toBe(Math.round(ents[1].maxHp * 0.3));
    expect(ents[0].cd.defib).toBeGreaterThan(50);
  });
  it("l'adrénaline donne 3 ⚡ à l'allié", () => {
    const { b, ents } = arena([['medecin', 1, 1, 'hero'], ['tireur', 3, 1, 'hero'], ['tadpole', 6, 6, 'mob']]);
    const before = ents[1].en;
    b.castSpell(ents[0], 'adrena', 3, 1);
    expect(ents[1].en).toBe(before + 3);
  });
});

describe('anneaux', () => {
  it('4e emplacement : un anneau se fabrique, se porte à côté de l\'amulette et donne son bonus', () => {
    const f = C.newFactory(), h = C.makeEntity(f, 'lame', 0, 0, 'hero'), forge = new C.Forge(C.newArmory(), { pierre: 9, laine: 9, soie: 9, cristal: 9 });
    const hp = h.maxHp;
    expect(forge.craft(h, 'a_pierre')).toBe(true);
    expect(h.equip.anneau?.id).toBe('a_pierre'); expect(h.maxHp).toBe(hp + 8);
    expect(forge.craft(h, 'a_pierre')).toBe(true); expect(h.maxHp).toBe(hp + 12);   // ★★
    expect(forge.craft(h, 'a_circuit')).toBe(true); expect(h.equip.anneau?.id).toBe('a_circuit'); expect(h.openEn).toBe(1);
  });
  it('Anneau-circuit : +1 ⚡ au premier tour seulement', () => {
    const { b, ents } = arena([['lame', 1, 1, 'hero'], ['tadpole', 6, 6, 'mob']]);
    ents[0].openEn = 1;
    ents[0].en = 0; b.startTurn(ents[0]); expect(ents[0].en).toBe(ents[0].maxEn + 1);
    ents[0].en = 0; b.startTurn(ents[0]); expect(ents[0].en).toBe(ents[0].maxEn);
  });
});
