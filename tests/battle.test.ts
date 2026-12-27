// Combat complet : chaque action du nouveau moteur est comparée au prototype.
import { beforeAll, describe, expect, it } from 'vitest';
import * as C from '../src/core';
import { SPELLS, TUNED } from '../src/data';
import { scenario, view } from './helpers';
import { loadProto, withStubs } from './proto-sandbox';

let P: Record<string, any>;
beforeAll(() => { P = loadProto(); });

const WAVE = 3;
function battleFor(s: ReturnType<typeof scenario>, rngSeed: number) {
  return new C.Battle({ board: s.board, rng: new C.Rng(rngSeed), factory: s.factory, party: s.party, wave: WAVE, order: [...s.party, ...s.mobs] });
}
/** Installe le même scénario dans le prototype. */
function protoFor(s: ReturnType<typeof scenario>, rngSeed: number) {
  P.COLS = s.board.cols; P.ROWS = s.board.rows; P.grid = s.board.grid; P.ents = s.board.ents;
  P.party = s.party; P.order = [...s.party, ...s.mobs]; P.wave = WAVE; P.state = 'play';
  P.uid = s.factory.nextId; P.inv = {}; P.waveLoot = {}; P.bag = {}; P.hero = s.party[0];
  P.gseed(rngSeed);
}

describe('sorts', () => {
  it('mêmes effets que le prototype pour 1 500 sorts lancés au hasard', async () => {
    let cast = 0;
    const used = new Set<string>();
    for (let seed = 1; seed <= 1500; seed++) {
      const A = scenario(seed);
      const c = A.pick.choice(A.board.ents.filter(e => e.alive));
      const sid = A.pick.choice(c.spells);
      if (sid in TUNED) continue;   // sorts retouchés depuis le prototype
      const sp = SPELLS[sid];
      const opts: [number, number][] = [];
      for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) if (C.canCast(A.board, c, sid, sp, x, y)) opts.push([x, y]);
      if (!opts.length) continue;
      const [tx, ty] = A.pick.choice(opts);
      const ci = A.board.ents.indexOf(c);
      const b = battleFor(A, seed * 7);
      b.castSpell(c, sid, tx, ty);
      const B = await withStubs(P, async () => {
        const B = scenario(seed); protoFor(B, seed * 7);
        await P.castSpell(B.board.ents[ci], P.SPELLS[sid], tx, ty);
        return B;
      });
      expect(A.board.ents.map(view), `graine ${seed}, ${sid}`).toEqual(B.board.ents.map(view));
      expect(b.rng.state).toBe(P.gState);
      expect(b.loot).toEqual(P.inv);
      cast++; used.add(sid);
    }
    expect(cast).toBeGreaterThan(650);
    expect(used.size).toBeGreaterThan(30);   // presque tous les sorts y passent
  });
});

describe('IA', () => {
  it('mêmes plans, intentions et tours complets que le prototype', async () => {
    let turns = 0;
    for (let seed = 1; seed <= 800; seed++) {
      const A = scenario(seed);
      const e = A.pick.choice(A.board.ents.filter(x => x.alive));
      const ei = A.board.ents.indexOf(e);
      const b = battleFor(A, seed * 3);
      // intentions (aucun hasard, aucun changement d'état)
      for (const m of A.mobs) {
        const mine = b.predictIntent(m);
        protoFor(scenario(seed), 1);
        const B0 = P.ents[A.board.ents.indexOf(m)];
        P.predictIntent(B0);
        const th = B0.intent;
        expect({ kind: mine.kind, path: mine.path, dest: mine.dest, tx: mine.tx, ty: mine.ty, n: mine.n, min: mine.min, max: mine.max, after: mine.after },
          `intention graine ${seed}`).toEqual({ kind: th.kind, path: th.path, dest: th.dest, tx: th.tx, ty: th.ty, n: th.n, min: th.min, max: th.max, after: th.after });
        expect(mine.sid).toBe(th.sp ? th.sp.id : undefined);
      }
      // tour complet (sauf les héros qui connaissent un sort que l'IA sait maintenant utiliser, contrairement au prototype)
      const NEW_AI = ['taunt', 'guard', 'swap', 'recall', 'rage', 'hot', 'root', 'mark', 'riposte', 'farsight'];
      if (e.team === 'hero' && e.spells.some(s => NEW_AI.includes(SPELLS[s]?.effect ?? '') || (SPELLS[s]?.target === 'empty' && SPELLS[s].maxR > 1))) continue;
      b.aiTurn(e);
      const B = await withStubs(P, async () => {
        const B = scenario(seed); protoFor(B, seed * 3);
        await P.aiTurn(B.board.ents[ei]);
        return B;
      });
      expect(A.board.ents.map(view), `tour graine ${seed}`).toEqual(B.board.ents.map(view));
      expect(b.rng.state).toBe(P.gState);
      turns++;
    }
    expect(turns).toBeGreaterThan(300);
  });
});

describe('combat complet', () => {
  it('se termine presque toujours, et la même graine donne exactement le même combat', () => {
    const outcomes = { won: 0, lost: 0, play: 0 };
    for (let seed = 1; seed <= 150; seed++) {
      const run = () => {
        const s = scenario(seed), log: string[] = [];
        const b = new C.Battle({ board: s.board, rng: new C.Rng(seed), factory: s.factory, party: s.party, wave: WAVE,
          emit: ev => log.push(ev.type) });
        b.begin(600);
        return { b, log, s };
      };
      const r1 = run(), r2 = run();
      outcomes[r1.b.result]++;
      expect(r1.log).toEqual(r2.log);
      expect(r1.s.board.ents.map(view)).toEqual(r2.s.board.ents.map(view));
      if (r1.b.result !== 'play') expect(r1.b.result).toBe(r1.b.heroes().length ? 'won' : 'lost');
    }
    expect(outcomes.won).toBeGreaterThan(20);
    expect(outcomes.lost).toBeGreaterThan(20);
    // les têtes d'Hydre ne repoussent que 2 fois : les combats encore en cours après 600 tours se font rares
    expect(outcomes.play).toBeLessThan(10);
  }, 120000);

  it("un humain peut jouer : déplacement, sort, fin de tour", () => {
    const s = scenario(5);
    s.party[0].controller = 'human';
    const b = new C.Battle({ board: s.board, rng: new C.Rng(5), factory: s.factory, party: s.party, wave: 1 });
    b.begin();
    if (b.result !== 'play') return;
    expect(b.waitingHuman()).toBe(true);
    const h = b.cur!;
    const reach = C.reachOf(b.board, h);
    const [k] = [...reach.dist.keys()].filter(k => k !== h.y * 12 + h.x);
    if (k != null) { const en = h.en; expect(b.humanMove(k % 12, (k / 12) | 0)).toBe(true); expect(h.en).toBeLessThan(en); }
    expect(b.humanMove(-1, -1)).toBe(false);
    expect(b.humanEndTurn()).toBe(true);
  });
});
