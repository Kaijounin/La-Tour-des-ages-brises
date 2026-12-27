// Étage 2 : Hautefaille et le Musée d'Histoire (donjon court à arènes fixes).
import { describe, expect, it } from 'vitest';
import * as C from '../src/core';
import { ARENAS, DUNGEONS, EVENTS, KINDS, SPELLS, STANCES } from '../src/data';

function team(f: C.EntityFactory, lvl = 1) {
  return (['lame', 'tank', 'prie'] as const).map((k, i) => {
    const h = C.makeEntity(f, k, 0, 0, 'hero');
    h.stance = ['agressif', 'protecteur', 'soutien'][i]; h.controller = 'ai'; h.ai = STANCES[h.stance].ai; h.lvl = lvl;
    return h;
  });
}

describe('arènes du Musée', () => {
  for (const A of Object.values(ARENAS)) it(`${A.name} : d'un seul tenant, place à gauche pour les héros et à droite pour les monstres`, () => {
    const grid = C.arenaMap(new C.Rng(1), A.id);
    const b: C.Board = { cols: 12, rows: 12, grid, ents: [] };
    const cells: [number, number][] = [];
    for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) if (C.walkable(b, x, y)) cells.push([x, y]);
    expect(cells.filter(([x]) => x <= 2).length).toBeGreaterThanOrEqual(4);
    expect(cells.filter(([x]) => x >= 8).length).toBeGreaterThanOrEqual(12);
    const r = C.bfs(b, cells[0][0], cells[0][1], 999, (x, y) => C.walkable(b, x, y));
    expect(r.dist.size).toBe(cells.length);
    for (const k of A.mobs) expect(KINDS[k], k).toBeDefined();
  });
  it('chaque sort des Échappés existe', () => {
    for (const k of DUNGEONS.musee.mobs.concat('m_dragon')) for (const s of KINDS[k].spells) expect(SPELLS[s], s).toBeDefined();
  });
});

describe("expédition au Musée d'Histoire", () => {
  it('10 salles : le Hall, une élite en salle 5, le chemin choisi sur la carte, puis le Dragon dans la Rotonde', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const rng = new C.Rng(seed), f = C.newFactory();
      const x = new C.Expedition({ rng, factory: f, dungeon: 'musee', party: team(f, 9), bag: {} });
      expect(x.rooms).toBe(10);
      x.start();
      expect(x.battle!.board.arena).toBe('hall');
      for (let guard = 0; guard < 300 && x.phase !== 'won' && x.phase !== 'lost'; guard++) {
        if (x.phase === 'battle') {
          if (x.wave === 10) { expect(x.battle!.board.arena).toBe('rotonde'); expect(x.battle!.ents.some(e => e.kind === 'm_dragon')).toBe(true); }
          else { expect(x.battle!.ents.some(e => e.kind === 'm_dragon')).toBe(false); if (x.wave > 1) expect(ARENAS[x.battle!.board.arena!]).toBeDefined(); }
          if (x.battle!.result === 'play') x.battle!.advance();
          x.afterBattleStep();
        } else if (x.phase === 'levelup') { const c = x.levelChoice()!; x.pickLevel(C.autoPickIdx(c.hero, c.list)); }
        else if (x.phase === 'doors') {
          if (x.wave + 1 === 5) expect(x.doors.map(d => d.type)).toEqual(['elite']);
          if (x.wave + 1 === 10) expect(x.doors.map(d => d.type)).toEqual(['boss']);
          expect(x.doors.some(d => d.type === 'smith')).toBe(false);
          x.chooseDoor(rng.int(0, x.doors.length - 1));
        }
        else if (x.phase === 'fire') { x.fire(0); x.leaveRoom(); }
        else if (x.phase === 'event') { const i = x.event!.c.findIndex((_, k) => x.canChoose(k)); x.choose(Math.max(0, i), 0); x.leaveRoom(); }
        else if (x.phase === 'smith') x.leaveRoom();
      }
      expect(['won', 'lost']).toContain(x.phase);
    }
  });
  it('le Dragon attend au milieu de la Rotonde', () => {
    const rng = new C.Rng(9), f = C.newFactory();
    const { board } = C.createRoom({ rng, factory: f, dungeon: 'musee', wave: 10, party: team(f), rooms: 10 });
    const d = board.ents.find(e => e.kind === 'm_dragon')!;
    expect([d.x, d.y]).toEqual([6, 5]);
  });
  it('les monstres du Musée partent avec 3 niveaux d\'avance', () => {
    const rng = new C.Rng(3), f = C.newFactory();
    const { board } = C.createRoom({ rng, factory: f, dungeon: 'musee', wave: 1, party: team(f), rooms: 10 });
    const m = board.ents.find(e => e.team === 'mob')!;
    expect(m.maxHp).toBe(Math.round(KINDS[m.kind].hp * (1 + 0.16 * 3)));
  });
});

describe('Tour Ombretech', () => {
  it("10 étages : le Hall d'accueil, des évènements de la Tour seulement, puis le PDG au sommet", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const rng = new C.Rng(seed), f = C.newFactory();
      const x = new C.Expedition({ rng, factory: f, dungeon: 'ombretech', party: team(f, 12), bag: { potion: 2 } });
      x.start(); expect(x.battle!.board.arena).toBe('accueil');
      const seen: string[] = [];
      for (let guard = 0; guard < 300 && x.phase !== 'won' && x.phase !== 'lost'; guard++) {
        if (x.phase === 'battle') {
          if (x.wave === 10) { expect(x.battle!.board.arena).toBe('pdg'); expect(x.battle!.ents.some(e => e.kind === 'o_pdg')).toBe(true); }
          for (const e of x.battle!.ents) expect(KINDS[e.kind]).toBeDefined();
          if (x.battle!.result === 'play') x.battle!.advance();
          x.afterBattleStep();
        } else if (x.phase === 'levelup') { const c = x.levelChoice()!; x.pickLevel(C.autoPickIdx(c.hero, c.list)); }
        else if (x.phase === 'doors') x.chooseDoor(x.doors.findIndex(d => d.type === 'event') >= 0 ? x.doors.findIndex(d => d.type === 'event') : 0);
        else if (x.phase === 'event') {
          expect(x.event!.dg?.includes('ombretech') || x.event!.any).toBe(true); expect(seen).not.toContain(x.event!.id); seen.push(x.event!.id);
          const i = x.event!.c.findIndex((_, k) => x.canChoose(k)); x.choose(Math.max(0, i), 0); x.leaveRoom();
        }
        else if (x.phase === 'fire') { x.fire(0); x.leaveRoom(); }
        else if (x.phase === 'smith') x.leaveRoom();
      }
      expect(['won', 'lost']).toContain(x.phase);
    }
  });
  it('chaque sort et chaque robot existent ; trois évènements pour le Musée et pour la Tour', () => {
    for (const k of DUNGEONS.ombretech.mobs.concat('o_pdg')) for (const s of KINDS[k].spells) expect(SPELLS[s], s).toBeDefined();
    expect(EVENTS.filter(e => e.dg?.includes('musee')).length).toBe(4);
    expect(EVENTS.filter(e => e.dg?.includes('ombretech')).length).toBe(4);
  });
  it("s'ouvre quand le Dragon du Musée est battu, même après l'Ascension", () => {
    const o = { type: 'portal', dg: 'ombretech', x: 0, y: 0 } as C.WorldObj;
    expect(C.lockedReason({ musee: 9 }, { 1: true }, o)).toBeTruthy();
    expect(C.lockedReason({ musee: 10 }, { 1: true }, o)).toBeNull();
  });
  it('court-circuit : un ennemi perd son prochain tour ; surcharge : 3 ⚡ de moins', () => {
    const f = C.newFactory(), grid = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => ({ t: 'g' } as never)));
    const a = C.makeEntity(f, 'inge', 1, 1, 'hero'), m = C.makeEntity(f, 'o_agent', 3, 1, 'mob'), g = C.makeEntity(f, 'o_aigle', 2, 1, 'mob');
    for (const e of [a, m, g]) e.en = e.maxEn;
    const board = { cols: 8, rows: 8, grid, ents: [a, m, g] };
    const b = new C.Battle({ board, rng: new C.Rng(2), factory: f, party: [a], wave: 2, order: [a, m, g] });
    b.castSpell(a, 'hack', 3, 1); expect(m.stunned).toBe(1);
    b.castSpell(g, 'o_surcharge', 1, 1); expect(a.sapped).toBe(3);
  });
});

describe('hameau : recrues devant les maisons', () => {
  it('chaque recrue de l\'étage 1 a sa place, atteignable depuis le départ', () => {
    const w = C.genWorld(1);
    C.placeRecruits(w, ['r_brann', 'r_ilya', 'r_vex', 'r_lyra']);
    const rs = w.objs.filter(o => o.type === 'recruit');
    expect(rs.map(o => o.rid).sort()).toEqual(['r_brann', 'r_ilya', 'r_lyra', 'r_vex']);
    for (const o of rs) expect(C.approach(w, w.spawn.x, w.spawn.y, o)).toBeTruthy();
  });
});
