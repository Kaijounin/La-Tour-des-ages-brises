// Le nouveau code doit donner exactement les mêmes résultats que le prototype.
import { beforeAll, describe, expect, it } from 'vitest';
import * as C from '../src/core';
import { HERO_SPELLS_2, ITEMS, KINDS, SPELLS, SPELLS_2, SPELLS_3, TUNED } from '../src/data';
import type { Board, Cell, Entity } from '../src/core';
import { loadProto } from './proto-sandbox';

let P: Record<string, any>;
beforeAll(() => { P = loadProto(); });

/** Plateau aléatoire reproductible : terrains variés et quelques combattants. */
function randomBoard(seed: number, n = 12): Board {
  const r = new C.Rng(seed), f = C.newFactory();
  const terr: Cell['t'][] = ['g', 'g', 'g', 'g', 'm', 'p', 'd', 'w', 'r', 't'];
  const grid = Array.from({ length: n }, () => Array.from({ length: n }, () => ({ t: r.choice(terr) } as Cell)));
  const ents: Entity[] = [];
  const kinds = ['lame', 'tank', 'prie', 'bouf', 'arch', 'leech', 'toad'];
  for (let i = 0; i < 7; i++) {
    const x = r.int(0, n - 1), y = r.int(0, n - 1);
    if (ents.some(e => e.x === x && e.y === y)) continue;
    grid[y][x].t = 'g';
    const k = kinds[i % kinds.length];
    const e = C.makeEntity(f, k, x, y, ['lame', 'tank', 'prie'].includes(k) ? 'hero' : 'mob', r.int(1, 6));
    e.en = r.int(2, 9);
    ents.push(e);
  }
  return { cols: n, rows: n, grid, ents };
}
function useBoard(b: Board) { P.COLS = b.cols; P.ROWS = b.rows; P.grid = b.grid; P.ents = b.ents; }

describe('hasard à graine', () => {
  it('produit la même suite que le prototype', () => {
    for (const seed of [1, 42, 123456789, 0xdeadbeef]) {
      const r = new C.Rng(seed); P.gseed(seed);
      for (let i = 0; i < 2000; i++) expect(r.next()).toBe(P.grng());
      expect(r.int(3, 9)).toBe(P.gri(3, 9));
      expect(r.shuffle([1, 2, 3, 4, 5, 6, 7, 8])).toEqual(P.gshuffle([1, 2, 3, 4, 5, 6, 7, 8]));
    }
  });
});

describe('grille', () => {
  it('déplacements atteignables et chemins identiques (boue, sangsues, obstacles)', () => {
    for (let s = 1; s <= 40; s++) {
      const b = randomBoard(s); useBoard(b);
      for (const e of b.ents) {
        const mine = C.reachOf(b, e), theirs = P.reachOf(e);
        expect([...mine.dist.entries()].sort()).toEqual([...theirs.dist.entries()].sort());
        for (const k of mine.dist.keys()) {
          const x = k % b.cols, y = (k / b.cols) | 0;
          expect(C.pathTo(b, mine, x, y)).toEqual(P.pathTo(theirs, x, y));
        }
      }
    }
  });
  it('ligne de vue identique', () => {
    for (let s = 1; s <= 20; s++) {
      const b = randomBoard(s); useBoard(b); const r = new C.Rng(s * 7);
      for (let i = 0; i < 200; i++) {
        const a = [r.int(0, 11), r.int(0, 11), r.int(0, 11), r.int(0, 11)] as const, ign = r.choice(b.ents);
        expect(C.los(b, ...a, ign)).toBe(P.los(...a, ign));
      }
    }
  });
  it('lancer de sort possible ou non : mêmes réponses', () => {
    // sorts du prototype seulement (ceux de l'étage 2 n'existent pas dans Ombrebois)
    const ids = Object.keys(SPELLS).filter(k => !(k in SPELLS_2) && !(k in SPELLS_3) && !(k in HERO_SPELLS_2) && !(k in TUNED));
    for (let s = 1; s <= 20; s++) {
      const b = randomBoard(s); useBoard(b); const r = new C.Rng(s * 13);
      for (let i = 0; i < 300; i++) {
        const c = r.choice(b.ents), sid = r.choice(ids), sp = SPELLS[sid];
        const tx = r.int(0, 11), ty = r.int(0, 11);
        expect(C.canCast(b, c, sid, sp, tx, ty)).toBe(P.canCast(c, { ...sp, id: sid }, tx, ty));
        expect(C.areaCells(b, sp, tx, ty)).toEqual(P.areaCells(sp, tx, ty));
      }
    }
  });
});

describe('équipement', () => {
  it('bonus par rang identiques pour chaque objet', () => {
    for (const it of ITEMS) for (const rank of [1, 2, 3]) expect(C.modsFor(it, rank)).toEqual(P.modsFor(it, rank));
  });
  it('fusion et application au porteur identiques', () => {
    const arm = C.newArmory(), f = C.newFactory();
    for (const [a, b] of [['epee', 'rune'], ['manteau', 'manteau']]) {
      const x = C.makeInst(arm, a, 2), y = C.makeInst(arm, b, 3);
      const mine = C.fuseInst(arm, x, y), theirs = P.fuseInst(x, y);
      expect(mine.mods).toEqual(theirs.mods); expect(mine.n).toBe(theirs.n);
      const h1 = C.makeEntity(f, 'lame', 0, 0, 'hero'), h2 = C.makeEntity(f, 'lame', 0, 0, 'hero');
      C.applyMods(h1, mine.mods, 1); P.applyMods(h2, theirs.mods, 1);
      expect({ ...h1, id: 0 }).toEqual({ ...h2, id: 0 });
    }
  });
});

describe('dégâts', () => {
  it('mêmes PV, boucliers et tirages que le prototype sur 3 000 coups variés', () => {
    const traits = [null, 'opportun', 'rempart', 'tenace', 'blindage', 'surcadence'];
    const seen = { kill: 0, crit: 0, shield: 0, guard: 0, riposte: 0, tenace: 0 };
    const realKill = P.kill; P.kill = (e: Entity) => { e.alive = false; };   // la mort complète est testée à part
    for (let s = 1; s <= 3000; s++) {
      const r = new C.Rng(s);
      const mk = () => {
        const b = randomBoard(s); const [src, tgt] = b.ents;
        for (const e of b.ents) {
          e.crit = r.range(0, 0.6); e.mark = r.next() < 0.2 ? 1 : 0; e.shield = r.next() < 0.3 ? r.int(1, 20) : 0;
          e.dr = r.next() < 0.2 ? 0.2 : 0; e.flatRed = r.next() < 0.2 ? 3 : 0; e.trait = r.choice(traits);
          e.riposte = r.next() < 0.3 ? 1 : 0; e.steal = r.next() < 0.2 ? 0.3 : 0; e.critEn = r.next() < 0.2 ? 2 : 0;
          e.hp = r.int(1, e.maxHp); e.rooted = r.next() < 0.2 ? 1 : 0;
        }
        if (b.ents[2] && r.next() < 0.3) tgt.guardBy = b.ents[2].id;
        return { b, src, tgt, base: r.int(3, 30), raw: r.next() < 0.1 };
      };
      // deux copies identiques du même scénario : une pour le nouveau code, une pour le prototype
      const A = mk();
      r.seed(s); const A2 = mk();
      if (!A.src || !A.tgt) continue;
      const rngMine = new C.Rng(s * 31 + 7);
      const ctx: C.CombatCtx = { board: A.b, rng: rngMine, kill: e => { e.alive = false; seen.kill++; },
        emit: ev => { if (ev.type in seen) seen[ev.type as keyof typeof seen]++; if (ev.type === 'hit' && ev.crit) seen.crit++; } };
      C.damage(ctx, A.src, A.tgt, A.base, { raw: A.raw });
      useBoard(A2.b); P.gseed(s * 31 + 7);
      P.damage(A2.src, A2.tgt, A2.base, { raw: A2.raw });
      const view = (e: Entity) => ({ hp: e.hp, shield: e.shield, en: e.en, alive: e.alive, tenace: !!e.tenaceUsed });
      expect(A.b.ents.map(view)).toEqual(A2.b.ents.map(view));
      expect(rngMine.state).toBe(P.gState);
    }
    P.kill = realKill;
    // le scénario aléatoire couvre bien chaque mécanique
    for (const [k, n] of Object.entries(seen)) expect(n, k).toBeGreaterThan(0);
  });
});

describe('salles', () => {
  it('même carte et mêmes monstres que le prototype, Forêt et Marais', () => {
    for (const dungeon of ['foret', 'marais']) for (let s = 1; s <= 150; s++) {
      P.dungeon = dungeon; P.COLS = 12; P.ROWS = 12; P.ents = [];
      const r = new C.Rng(s); P.gseed(s);
      const mine = C.genMap(r, dungeon); P.genMap();
      expect(mine).toEqual(P.grid);
      for (const w of [1, 2, 4, 5, 7, 10]) expect(C.waveComp(r, dungeon, w)).toEqual(P.waveComp(w));
      expect(r.state).toBe(P.gState);
    }
  });
});

describe('données', () => {
  it('chaque sort référencé par un combattant existe', () => {
    for (const k of Object.values(KINDS)) for (const sp of k.spells) expect(SPELLS[sp], sp).toBeDefined();
  });
});
